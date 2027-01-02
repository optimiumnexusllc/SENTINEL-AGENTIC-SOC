#!/usr/bin/env python3
"""Exporte l'inventaire des chaines de correlation (source : scale/sentinel_correlate.py)
vers vigie/apps/portal/src/lib/correlation-chains.json, ordonne selon la kill-chain ATT&CK.
Source de verite unique ; un controle de derive en CI rejoue cet export et compare au JSON."""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sentinel_correlate as sc  # noqa: E402

# Ordre kill-chain ATT&CK (du plus amont au plus aval).
TACTIC_ORDER = (
    "TA0001", "TA0002", "TA0003", "TA0004", "TA0005", "TA0006",
    "TA0007", "TA0008", "TA0009", "TA0010", "TA0011", "TA0040",
)
TACTIC_LABELS = {
    "TA0003": "Persistance", "TA0004": "Elevation de privileges",
    "TA0005": "Evasion defensive", "TA0006": "Acces aux identifiants",
    "TA0007": "Decouverte",
    "TA0008": "Deplacement lateral", "TA0010": "Exfiltration", "TA0040": "Impact",
}


def build():
    def key(chain):
        tactic = chain["tactic"]
        idx = TACTIC_ORDER.index(tactic) if tactic in TACTIC_ORDER else len(TACTIC_ORDER)
        return (idx, chain["id"])
    chains = [
        {
            "id": c["id"],
            "label": c["label"],
            "technique": c["technique"],
            "techniques": list(c["techniques"]),
            "rule_id": c["rule_id"],
            "tactic": c["tactic"],
            "tactic_label": TACTIC_LABELS.get(c["tactic"], c["tactic"]),
            "severity": c["severity"],
        }
        for c in sorted(sc.CORRELATION_CHAINS, key=key)
    ]
    return {"version": 1, "count": len(chains), "chains": chains}


# --- Couverture observee (superposition des detections d'un tenant sur l'inventaire) ---
# Memes semantiques que le portail (buildChainCoverage) : une detection compte pour la
# chaine dont l'ensemble de techniques contient sa technique PARENTE (sous-technique repliee
# sur T####) ; comptage cloisonne (ensembles disjoints) ; fenetres 7/30 j par horodatage ;
# une detection sans horodatage compte au total mais dans aucune fenetre (honnetete) ; une
# detection future (horloge decalee) ne gonfle aucune fenetre.
_MS_PER_DAY = 86_400_000
_WINDOW_7D = 7 * _MS_PER_DAY
_WINDOW_30D = 30 * _MS_PER_DAY
_SUBTECH_SEP = "."


def _parent_technique(mitre):
    """Technique parente (T#### sans sous-technique), ou None si absente/vide."""
    if not mitre or not isinstance(mitre, str):
        return None
    return mitre.split(_SUBTECH_SEP)[0]


def _detection_technique(det):
    """Technique MITRE portee par une detection Scale (finding.mitre) ou generique (mitre)."""
    if not isinstance(det, dict):
        return None
    finding = det.get("finding")
    if isinstance(finding, dict) and finding.get("mitre"):
        return finding.get("mitre")
    return det.get("mitre")


def _detection_time_ms(det):
    """Horodatage de la detection en ms epoch, ou None si absent/invalide."""
    if not isinstance(det, dict):
        return None
    ts = det.get("time")
    if isinstance(ts, (int, float)) and not isinstance(ts, bool):
        return int(ts)
    return None


def coverage(detections, tenant=None, now_ms=None):
    """Superpose la couverture observee sur l'inventaire ordonne (build()). Renvoie le meme
    objet que build(), chaque chaine enrichie de count / count7d / count30d / active. Pur et
    deterministe. `tenant` (optionnel) filtre les detections par champ `tenant`."""
    if now_ms is None:
        now_ms = int(time.time() * 1000)
    per_parent = {}
    for det in detections or []:
        if tenant is not None and isinstance(det, dict) and det.get("tenant") != tenant:
            continue
        parent = _parent_technique(_detection_technique(det))
        if parent is None:
            continue
        entry = per_parent.setdefault(parent, {"total": 0, "w7": 0, "w30": 0})
        entry["total"] += 1
        ts = _detection_time_ms(det)
        if ts is not None:
            age = now_ms - ts
            if 0 <= age <= _WINDOW_7D:
                entry["w7"] += 1
            if 0 <= age <= _WINDOW_30D:
                entry["w30"] += 1
    data = build()
    for chain in data["chains"]:
        total = w7 = w30 = 0
        for tech in chain["techniques"]:
            e = per_parent.get(tech)
            if e is not None:
                total += e["total"]
                w7 += e["w7"]
                w30 += e["w30"]
        chain["count"] = total
        chain["count7d"] = w7
        chain["count30d"] = w30
        chain["active"] = total > 0
    data["observed"] = True
    if tenant is not None:
        data["tenant"] = tenant
    data["active_count"] = sum(1 for c in data["chains"] if c["active"])
    return data


def main():
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..",
                       "vigie", "apps", "portal", "src", "lib", "correlation-chains.json")
    out = os.path.normpath(out)
    data = build()
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    print("wrote", out, "-", data["count"], "chains")


if __name__ == "__main__":
    main()
