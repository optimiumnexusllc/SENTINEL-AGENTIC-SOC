#!/usr/bin/env python3
"""Exporte la carte ATT&CK (tactique par technique + ordre des tactiques) du catalogue
SENTINEL vers un JSON consomme par le portail Vigie. Source UNIQUE : le catalogue Python
(content/sentinel_detections.py). Le JSON est GENERE -- ne pas l'editer a la main.

Usage : python3 -I content/export_attack_map.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sentinel_detections as det  # noqa: E402

OUT = os.path.join(HERE, "..", "vigie", "apps", "portal", "src", "lib", "attack-map.json")


def build():
    catalog = det._CATALOG
    # technique (et sous-technique) -> tactique
    techniques = {t[0]: t[1] for t in catalog}
    present = {t[1] for t in catalog}
    # tactiques dans l'ordre kill-chain (ordre d'insertion du catalogue), limitees a
    # celles effectivement couvertes.
    tactics = [{"id": tid, "label": label} for tid, label in det.TACTICS.items() if tid in present]
    return {
        "generated_by": "content/export_attack_map.py",
        "source": "content/sentinel_detections.py",
        "tactics": tactics,
        "techniques": dict(sorted(techniques.items())),
    }


def main():
    data = build()
    with open(os.path.abspath(OUT), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2, sort_keys=False)
        f.write("\n")
    print(f"ecrit {os.path.abspath(OUT)} : {len(data['techniques'])} techniques, "
          f"{len(data['tactics'])} tactiques")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
