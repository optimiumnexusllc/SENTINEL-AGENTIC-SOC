#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Content pack · feeds CTI abuse.ch (stdlib only).

Recupere des indicateurs de compromission (IOC) aupres des services gratuits
d'abuse.ch et les normalise dans un store JSONL dedupe, consommable par la couche
Threat Intel de la console et par le bus de l'edition Scale.

Sources prises en charge :
  - ThreatFox   (IOC malware : IP, domaines, URL, hash)      API JSON
  - URLhaus     (URL malveillantes)                           dump JSON
  - Feodo Tracker (IP de C2 botnet)                           blocklist JSON

IMPORTANT (a jour) : depuis 2024, l'API ThreatFox et certains dumps abuse.ch
exigent une cle d'authentification gratuite (Auth-Key). Renseignez-la via la
variable d'environnement ABUSECH_AUTH_KEY ; sans elle, les sources qui l'exigent
sont ignorees proprement (les autres continuent).

Reseau : la VM SOC doit autoriser la sortie HTTPS vers *.abuse.ch. Les echecs
reseau n'interrompent jamais le traitement — chaque source est independante.

Format d'un IOC normalise (une ligne JSON) :
  {"type": "ip-dst"|"domain"|"url"|"sha256"|"md5",
   "value": "...", "threat": "...", "malware": "...",
   "source": "threatfox"|"urlhaus"|"feodo", "confidence": 0-100,
   "first_seen": "ISO", "tags": [...], "ingested": "ISO"}
"""
import json
import os
import ssl
import time
import urllib.error
import urllib.request
from pathlib import Path

USER_AGENT = "SENTINEL-AGENTIC-SOC/content-cti"
TIMEOUT = 30
MAX_RESPONSE_BYTES = 64 * 1024 * 1024   # garde-fou memoire sur donnees reseau non fiables

THREATFOX_URL = "https://threatfox-api.abuse.ch/api/v1/"
URLHAUS_URL = "https://urlhaus.abuse.ch/downloads/json_recent/"
FEODO_URL = "https://feodotracker.abuse.ch/downloads/ipblocklist.json"


def _store_dir(cfg):
    return Path((cfg or {}).get("CTI_DIR", "/var/lib/sentinel-soc/content/intel"))


def _auth_key(cfg):
    return (cfg or {}).get("ABUSECH_AUTH_KEY") or os.environ.get("ABUSECH_AUTH_KEY", "")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Ne suit AUCUNE redirection : urllib recopierait les en-tetes custom
    (dont la cle Auth-Key abuse.ch) vers la cible d'un 3xx, y compris cross-host,
    ce qui exfiltrerait la cle. Les endpoints abuse.ch sont directs ; une
    redirection est donc anormale et traitee comme une erreur."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise urllib.error.HTTPError(
            req.full_url, code, "redirection refusee (fuite de credential evitee)",
            headers, fp)


_OPENER = urllib.request.build_opener(
    _NoRedirect, urllib.request.HTTPSHandler(context=ssl.create_default_context()))


def _http(url, data=None, headers=None, timeout=TIMEOUT):
    """GET/POST JSON via stdlib, sans suivre les redirections (anti-fuite de la
    cle Auth-Key). Leve urllib.error.URLError sur echec reseau."""
    hdrs = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if headers:
        hdrs.update(headers)
    body = None
    if data is not None:
        body = json.dumps(data).encode("utf-8")
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=body, headers=hdrs,
                                 method="POST" if body else "GET")
    with _OPENER.open(req, timeout=timeout) as resp:
        # lecture bornee : une reponse reseau est une donnee non fiable
        out = resp.read(MAX_RESPONSE_BYTES + 1)
    if len(out) > MAX_RESPONSE_BYTES:
        raise ValueError("reponse CTI trop volumineuse (garde-fou memoire)")
    return out.decode("utf-8", "replace")


# --------------------------------------------------------------------- parsers
def _iso(ts):
    return (ts or "").replace(" ", "T")[:19] if ts else ""


def parse_threatfox(payload):
    """payload = dict JSON de l'API ThreatFox -> liste d'IOC normalises."""
    out = []
    data = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(data, list):
        data = []
    for row in data:
        if not isinstance(row, dict):
            continue
        raw_type = row.get("ioc_type")
        if not isinstance(raw_type, str):
            raw_type = ""
        ioc_type = {
            "ip:port": "ip-dst", "domain": "domain", "url": "url",
            "md5_hash": "md5", "sha256_hash": "sha256",
        }.get(raw_type, raw_type or "unknown")
        value = row.get("ioc")
        if not isinstance(value, str):
            value = str(value) if value not in (None, "", [], {}) else None
        if ioc_type == "ip-dst" and value and ":" in value:
            value = value.split(":")[0]
        if not value:
            continue
        out.append({
            "type": ioc_type, "value": value,
            "threat": row.get("threat_type_desc") or row.get("threat_type") or "",
            "malware": row.get("malware_printable") or row.get("malware") or "",
            "source": "threatfox",
            "confidence": int(row.get("confidence_level") or 50),
            "first_seen": _iso(row.get("first_seen")),
            "tags": row.get("tags") or [],
        })
    return out


def parse_urlhaus(payload):
    """URLhaus json_recent : dict {id: [ {url, ...} ]} -> IOC url."""
    out = []
    if not isinstance(payload, dict):
        return out
    for _id, entries in payload.items():
        if not isinstance(entries, (list, tuple)):
            continue
        for e in entries:
            if not isinstance(e, dict):
                continue
            url = e.get("url")
            if not url:
                continue
            out.append({
                "type": "url", "value": url,
                "threat": e.get("threat") or "malware_download",
                "malware": ",".join(e.get("tags") or []),
                "source": "urlhaus",
                "confidence": 75 if e.get("url_status") == "online" else 50,
                "first_seen": _iso(e.get("dateadded")),
                "tags": e.get("tags") or [],
            })
    return out


def parse_feodo(payload):
    """Feodo ipblocklist.json : liste de dicts {ip_address, ...} -> IOC ip."""
    out = []
    if not isinstance(payload, (list, tuple)):
        return out
    for row in payload:
        ip = row.get("ip_address") if isinstance(row, dict) else None
        if not ip:
            continue
        out.append({
            "type": "ip-dst", "value": ip,
            "threat": "botnet_cc",
            "malware": row.get("malware") or "",
            "source": "feodo",
            "confidence": 90,
            "first_seen": _iso(row.get("first_seen")),
            "tags": ["c2", (row.get("malware") or "").lower()],
        })
    return out


# --------------------------------------------------------------------- fetchers
def fetch_threatfox(cfg, days=1):
    key = _auth_key(cfg)
    if not key:
        return ("skipped", "ThreatFox exige ABUSECH_AUTH_KEY (cle gratuite abuse.ch)")
    raw = _http(THREATFOX_URL, data={"query": "get_iocs", "days": int(days)},
                headers={"Auth-Key": key})
    return ("ok", parse_threatfox(json.loads(raw)))


def fetch_urlhaus(cfg):
    key = _auth_key(cfg)
    headers = {"Auth-Key": key} if key else {}
    raw = _http(URLHAUS_URL, headers=headers)
    return ("ok", parse_urlhaus(json.loads(raw)))


def fetch_feodo(cfg):
    raw = _http(FEODO_URL)
    return ("ok", parse_feodo(json.loads(raw)))


FEEDS = {"threatfox": fetch_threatfox, "urlhaus": fetch_urlhaus, "feodo": fetch_feodo}


# --------------------------------------------------------------------- store
class IOCStore:
    """Store JSONL dedupe par (type,value), avec TTL (retention en jours)."""

    def __init__(self, cfg=None):
        self.dir = _store_dir(cfg)
        self.dir.mkdir(parents=True, exist_ok=True)
        self.path = self.dir / "iocs.jsonl"
        self.ttl_days = int((cfg or {}).get("CTI_TTL_DAYS", 30))

    def load(self):
        """Retourne {(type,value): record} depuis le store."""
        index = {}
        if not self.path.exists():
            return index
        with open(self.path, "r", encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    r = json.loads(line)
                except ValueError:
                    continue
                index[(r.get("type"), r.get("value"))] = r
        return index

    def merge(self, records):
        """Fusionne de nouveaux IOC (dedupe, garde la meilleure confiance).
        Retourne (ajoutes, mis_a_jour)."""
        index = self.load()
        added = updated = 0
        now = time.strftime("%Y-%m-%dT%H:%M:%S")
        for r in records:
            key = (r.get("type"), r.get("value"))
            if key[0] is None or not key[1]:
                continue
            r["ingested"] = now
            if key in index:
                if r.get("confidence", 0) >= index[key].get("confidence", 0):
                    index[key].update(r)
                    updated += 1
            else:
                index[key] = r
                added += 1
        self._rewrite(index)
        return (added, updated)

    def _rewrite(self, index):
        cutoff = time.time() - self.ttl_days * 86400
        tmp = self.path.with_suffix(".tmp")
        kept = 0
        with open(tmp, "w", encoding="utf-8") as fh:
            for r in index.values():
                ing = r.get("ingested", "")
                try:
                    t = time.mktime(time.strptime(ing[:19], "%Y-%m-%dT%H:%M:%S"))
                    if t < cutoff:
                        continue
                except (ValueError, TypeError):
                    pass
                fh.write(json.dumps(r, ensure_ascii=False) + "\n")
                kept += 1
        os.replace(tmp, self.path)
        return kept

    def stats(self):
        idx = self.load()
        by_type, by_source = {}, {}
        for r in idx.values():
            by_type[r.get("type")] = by_type.get(r.get("type"), 0) + 1
            by_source[r.get("source")] = by_source.get(r.get("source"), 0) + 1
        return {"total": len(idx), "by_type": by_type, "by_source": by_source}

    def export_csv(self, out_path):
        import csv
        idx = self.load()
        with open(out_path, "w", encoding="utf-8", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["type", "value", "threat", "malware", "source",
                        "confidence", "first_seen"])
            for r in idx.values():
                w.writerow([r.get("type"), r.get("value"), r.get("threat"),
                            r.get("malware"), r.get("source"),
                            r.get("confidence"), r.get("first_seen")])
        return out_path


def pull(cfg=None, feeds=None):
    """Recupere les feeds demandes (defaut: tous) et met a jour le store.
    Retourne un rapport par source. Ne leve jamais sur erreur reseau."""
    cfg = cfg or {}
    feeds = feeds or list(FEEDS)
    store = IOCStore(cfg)
    report = {}
    for name in feeds:
        fn = FEEDS.get(name)
        if not fn:
            report[name] = {"status": "unknown"}
            continue
        try:
            status, data = fn(cfg)
            if status == "skipped":
                report[name] = {"status": "skipped", "reason": data}
                continue
            added, updated = store.merge(data)
            report[name] = {"status": "ok", "fetched": len(data),
                            "added": added, "updated": updated}
        except (urllib.error.URLError, ValueError, OSError) as exc:
            report[name] = {"status": "error", "error": str(exc)[:200]}
    report["_store"] = store.stats()
    return report


if __name__ == "__main__":
    import sys
    cfg = {"CTI_DIR": os.environ.get("CTI_DIR", "/tmp/sentinel-cti-demo")}
    print(json.dumps(pull(cfg, feeds=sys.argv[1:] or None), indent=2, ensure_ascii=False))
