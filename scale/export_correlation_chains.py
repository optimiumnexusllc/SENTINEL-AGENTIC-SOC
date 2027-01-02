#!/usr/bin/env python3
"""Exporte l'inventaire des chaines de correlation (source : scale/sentinel_correlate.py)
vers vigie/apps/portal/src/lib/correlation-chains.json, ordonne selon la kill-chain ATT&CK.
Source de verite unique ; un controle de derive en CI rejoue cet export et compare au JSON."""
import json
import os
import sys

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
