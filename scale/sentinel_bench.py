#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Scale edition · banc d'essai de debit d'ingestion.

Un acheteur SOCaaS demande « combien d'evenements par seconde ? ». Jusqu'ici les
cibles de volume etaient des criteres, pas des mesures. Ce module mesure le debit
REEL du pipeline d'ingestion — normalisation multi-source, publication sur le bus
(avec latences p50/p99), consommation (sans perte), et bout-en-bout — en
reutilisant exactement le code de production (sentinel_connectors + sentinel_bus),
jamais un faux chemin.

HONNETE par conception : le rapport inclut le materiel (nombre de cœurs, backend,
fsync). Les chiffres sont RELATIFS a l'environnement de mesure ; un chiffre de bac
a sable 2 cœurs n'est pas une promesse de production. stdlib uniquement.
"""
import os
import sys
import time
import tempfile
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import sentinel_connectors as conn  # noqa: E402
import sentinel_bus as bus          # noqa: E402

BENCH_TENANT = "bench"
BENCH_TOPIC = "events"


# --- generateurs synthetiques : evenements realistes, varies, qui normalisent
#     PROPREMENT (aucun DLQ) — le banc est branche sur le vrai pipeline.
def _gen_cloudtrail(i):
    return {"eventSource": "iam.amazonaws.com", "eventName": "CreateUser",
            "eventTime": "2026-12-28T00:00:00Z", "sourceIPAddress": f"203.0.113.{i % 256}",
            "userIdentity": {"arn": f"arn:aws:iam::111:user/u{i}"},
            "recipientAccountId": "acct-bench", "awsRegion": "eu-west-1"}


def _gen_entra(i):
    return {"userPrincipalName": f"user{i}@corp.com", "status": {"errorCode": 50126},
            "ipAddress": f"198.51.100.{i % 256}", "createdDateTime": "2026-12-28T00:00:00Z",
            "appDisplayName": "Office365", "resourceTenantId": "corp"}


def _gen_crowdstrike(i):
    return {"event": {"DetectName": "Ransomware", "TechniqueId": "T1486",
                      "ComputerName": f"WS-{i}", "LocalIP": f"10.0.0.{i % 256}",
                      "SHA256HashData": f"{i:064x}", "SeverityName": "Critical", "cid": "corp"}}


def _gen_wazuh(i):
    return {"rule": {"id": "100901", "level": 10, "groups": ["authentication_failed"],
                     "mitre": {"id": ["T1110"]}, "description": "brute"},
            "agent": {"id": str(i), "name": f"srv{i}", "ip": f"10.0.1.{i % 256}"},
            "data": {"srcip": f"203.0.113.{i % 256}"}, "timestamp": "2026-12-28T00:00:00+0000"}


_GENERATORS = {
    "cloudtrail": _gen_cloudtrail,
    "entra_id": _gen_entra,
    "crowdstrike": _gen_crowdstrike,
    "wazuh": _gen_wazuh,
}


def _percentile(sorted_vals, q):
    """Rang le plus proche (nearest-rank). sorted_vals non vide, trie croissant."""
    if not sorted_vals:
        return 0.0
    idx = min(len(sorted_vals) - 1, max(0, int(round(q * (len(sorted_vals) - 1)))))
    return sorted_vals[idx]


def _eps(events, seconds):
    return round(events / seconds, 1) if seconds > 0 else 0.0


def _make_raw(n, sources):
    """Produit n evenements bruts repartis cycliquement sur les sources choisies."""
    gens = [_GENERATORS[s] for s in sources]
    return [gens[i % len(gens)](i) for i in range(n)]


def bench_normalize(n, sources):
    """Debit de normalisation pure (connecteurs multi-source)."""
    raw = _make_raw(n, sources)
    t0 = time.perf_counter()
    envs, errs = conn.ingest(raw)
    dt = time.perf_counter() - t0
    return {"events": len(envs), "errors": len(errs), "seconds": round(dt, 4), "eps": _eps(len(envs), dt)}


def bench_bus(n, root, fsync=False):
    """Debit de publication (avec latences p50/p99) et de consommation (sans perte)."""
    b = bus.Bus(cfg={"BUS_DIR": root, "BUS_FSYNC": str(fsync).lower()})
    envs, _ = conn.ingest(_make_raw(n, ["crowdstrike"]))
    # Publication, latence par operation.
    lat = []
    t0 = time.perf_counter()
    for env in envs:
        s = time.perf_counter()
        b.publish(BENCH_TOPIC, env, tenant=BENCH_TENANT)
        lat.append((time.perf_counter() - s) * 1000.0)
    pub_dt = time.perf_counter() - t0
    lat.sort()
    # Consommation : tout relire, verifier l'absence de perte.
    t1 = time.perf_counter()
    got = b.consumer("bench-g", BENCH_TOPIC, tenant=BENCH_TENANT).poll(max_records=n)
    con_dt = time.perf_counter() - t1
    return {
        "publish": {"events": len(envs), "seconds": round(pub_dt, 4), "eps": _eps(len(envs), pub_dt),
                    "p50_ms": round(_percentile(lat, 0.50), 3), "p99_ms": round(_percentile(lat, 0.99), 3)},
        "consume": {"events": len(got), "seconds": round(con_dt, 4), "eps": _eps(len(got), con_dt),
                    "loss": len(envs) - len(got)},
    }


def bench_end_to_end(n, root, sources, fsync=False):
    """Debit bout-en-bout : normalisation + publication sur le bus cloisonne."""
    b = bus.Bus(cfg={"BUS_DIR": root, "BUS_FSYNC": str(fsync).lower()})
    raw = _make_raw(n, sources)
    t0 = time.perf_counter()
    published, dropped = 0, 0
    for ev in raw:
        try:
            env = conn.normalize(ev)
        except ValueError:
            dropped += 1
            continue
        b.publish(BENCH_TOPIC, env, tenant=env.get("tenant"), key=env["finding"].get("rule_id"))
        published += 1
    dt = time.perf_counter() - t0
    return {"events": published, "dropped": dropped, "seconds": round(dt, 4), "eps": _eps(published, dt)}


def run(n=5000, sources=None, root=None, fsync=False):
    """Execute toutes les etapes et rend un rapport structure. Si `root` est None,
    un repertoire temporaire est cree puis nettoye."""
    sources = sources or list(_GENERATORS)
    owns_root = root is None
    root = root or tempfile.mkdtemp(prefix="sentinel-bench-")
    try:
        bus_res = bench_bus(n, root, fsync=fsync)
        return {
            "host": {"cpu_count": os.cpu_count(), "backend": "file", "fsync": fsync},
            "events": n,
            "sources": sources,
            "stages": {
                "normalize": bench_normalize(n, sources),
                "publish": bus_res["publish"],
                "consume": bus_res["consume"],
                "end_to_end": bench_end_to_end(n, root, sources, fsync=fsync),
            },
        }
    finally:
        if owns_root:
            shutil.rmtree(root, ignore_errors=True)
