#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Scale edition · normalisation OCSF-lite.

Transforme une alerte Wazuh en une enveloppe inspiree d'OCSF (Open Cybersecurity
Schema Framework), suffisante pour un bus semantique et un routage par tenant,
sans embarquer tout le schema OCSF. Le document original est conserve sous "raw"
pour ne perdre aucune information (principe : enrichir, jamais appauvrir).

Mapping (sous-ensemble) :
  - class_uid / class_name : famille d'evenement derivee des groupes de regle ;
  - severity_id (1..6) : derive de rule.level (0-15) ;
  - time : timestamp de l'alerte (ISO) + time_ms epoch ;
  - metadata.product : SENTINEL-AGENTIC-SOC / Wazuh ;
  - observables[] : IP, utilisateur, hote, hash, fichier, CVE reperes ;
  - tenant : data.sentinel_tenant (sinon 'default').

Rien ici n'est specifique a un deploiement : fonction pure, testable hors-ligne.
"""

# OCSF class_uid (valeurs du schema officiel, reutilisees pour compat)
CLASS = {
    "authentication": (3002, "Authentication"),
    "process": (1007, "Process Activity"),
    "file": (1001, "File System Activity"),
    "network": (4001, "Network Activity"),
    "email": (4009, "Email Activity"),
    "cloud": (6003, "API Activity"),
    "detection": (2004, "Detection Finding"),
    "vulnerability": (2002, "Vulnerability Finding"),
    "compliance": (2003, "Compliance Finding"),
    "security": (2001, "Security Finding"),
}

# groupes de regle Wazuh -> famille OCSF-lite (premier match gagne)
_GROUP_MAP = [
    (("vulnerability-detector", "sentinel_trivy", "vulnerability"), "vulnerability"),
    (("authentication_failed", "authentication_success", "win_authentication_failed",
      "authentication_failures", "sshd", "pam"), "authentication"),
    (("syscheck", "fim"), "file"),
    (("firewall", "ids", "web", "attack", "netflow"), "network"),
    (("rootcheck", "yara", "virustotal", "malware", "sentinel_ai"), "detection"),
    (("ossec", "pci_dss", "gdpr", "hipaa", "nist_800_53", "compliance"), "compliance"),
    (("windows", "sysmon", "powershell", "process"), "process"),
]


def severity_id(level):
    """rule.level (0-15) -> OCSF severity_id (1 Informational .. 6 Critical)."""
    try:
        lv = int(level)
    except (TypeError, ValueError):
        return 1
    if lv >= 15:
        return 6   # Critical
    if lv >= 12:
        return 5   # High
    if lv >= 8:
        return 4   # Medium
    if lv >= 4:
        return 3   # Low
    if lv >= 1:
        return 2   # Informational+
    return 1       # Informational


def _dig(doc, path):
    cur = doc
    for part in path.split("."):
        if not isinstance(cur, dict):
            return None
        cur = cur.get(part)
    return cur


def _family(alert):
    groups = _dig(alert, "rule.groups") or []
    if isinstance(groups, str):
        groups = [groups]
    gset = {str(g).lower() for g in groups}
    for keys, fam in _GROUP_MAP:
        if gset & set(keys):
            return fam
    return "security"


def _observables(alert):
    obs = []

    def add(kind, value):
        if value:
            obs.append({"type": kind, "value": str(value)[:256]})

    add("ip", _dig(alert, "data.srcip"))
    add("ip", _dig(alert, "data.dstip"))
    add("ip", _dig(alert, "agent.ip"))
    add("user", _dig(alert, "data.srcuser"))
    add("user", _dig(alert, "data.dstuser"))
    add("hostname", _dig(alert, "agent.name"))
    add("file", _dig(alert, "syscheck.path"))
    add("hash", _dig(alert, "syscheck.sha256_after"))
    add("cve", _dig(alert, "data.vulnerability.cve"))
    # dedupe en gardant l'ordre
    seen, uniq = set(), []
    for o in obs:
        key = (o["type"], o["value"])
        if key not in seen:
            seen.add(key)
            uniq.append(o)
    return uniq


def tenant_of(alert, default="default"):
    t = _dig(alert, "data.sentinel_tenant")
    if isinstance(t, str) and t.strip():
        return t.strip().lower()
    return default


def normalize(alert):
    """Alerte Wazuh (dict) -> enveloppe OCSF-lite (dict). Leve ValueError si
    l'entree n'est pas un objet exploitable."""
    if not isinstance(alert, dict):
        raise ValueError("alerte non-objet")
    fam = _family(alert)
    class_uid, class_name = CLASS.get(fam, CLASS["security"])
    level = _dig(alert, "rule.level")
    env = {
        "class_uid": class_uid,
        "class_name": class_name,
        "family": fam,
        "severity_id": severity_id(level),
        "time": _dig(alert, "timestamp"),
        "time_ms": _ts_ms(_dig(alert, "timestamp")),
        "message": _dig(alert, "rule.description"),
        "finding": {
            "rule_id": _dig(alert, "rule.id"),
            "level": level,
            "mitre": _dig(alert, "rule.mitre.id"),
            "tactic": _dig(alert, "rule.mitre.tactic"),
        },
        "device": {
            "hostname": _dig(alert, "agent.name"),
            "uid": _dig(alert, "agent.id"),
            "ip": _dig(alert, "agent.ip"),
        },
        "observables": _observables(alert),
        "metadata": {
            "product": {"name": "SENTINEL-AGENTIC-SOC", "vendor_name": "Optimium Nexus",
                        "feature": "Wazuh"},
            "version": "ocsf-lite/1.0",
        },
        "tenant": tenant_of(alert),
        "raw": alert,
    }
    if fam == "vulnerability":
        env["vulnerability"] = {
            "cve": _dig(alert, "data.vulnerability.cve"),
            "severity": _dig(alert, "data.vulnerability.severity"),
            "package": _dig(alert, "data.vulnerability.package.name"),
            "status": _dig(alert, "data.vulnerability.status"),
        }
    return env


def _ts_ms(ts):
    """ISO8601 Wazuh -> epoch ms (best effort, stdlib only)."""
    if not isinstance(ts, str) or not ts:
        return None
    import datetime
    s = ts.strip().replace("Z", "+00:00")
    # Wazuh: 2026-12-12T03:14:00.123+0100  -> normaliser l'offset sans ':'
    try:
        if len(s) >= 5 and (s[-5] in "+-") and s[-3] != ":":
            s = s[:-2] + ":" + s[-2:]
        dt = datetime.datetime.fromisoformat(s)
        return int(dt.timestamp() * 1000)
    except ValueError:
        return None


if __name__ == "__main__":
    import json
    sample = {
        "timestamp": "2026-12-12T03:14:00.000+0100",
        "rule": {"id": "100901", "level": 12, "description": "Brute force SSH",
                 "groups": ["authentication_failed", "sshd"],
                 "mitre": {"id": ["T1110"], "tactic": ["Credential Access"]}},
        "agent": {"id": "003", "name": "srv-web-01", "ip": "10.0.0.7"},
        "data": {"srcip": "203.0.113.9", "srcuser": "root", "sentinel_tenant": "defense"},
    }
    print(json.dumps(normalize(sample), indent=2, ensure_ascii=False))
