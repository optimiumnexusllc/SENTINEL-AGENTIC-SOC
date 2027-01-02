#!/usr/bin/env python3
"""Exporte la COMPLETUDE DE DETECTION de la plateforme (part des detections actionnables
de bout en bout : source de donnees ET playbook de reponse) vers un JSON consomme par le
portail Vigie. Source UNIQUE : le catalogue Python (content/sentinel_detections.py).
GENERE -- ne pas editer a la main.

Pendant << reponse >> de attack-capability.json / datasource-coverage.json : non seulement
quelles techniques on detecte et sur quelles sources, mais lesquelles on sait traiter
jusqu'au bout. La garde CI verifie qu'il ne derive pas du catalogue.

Usage : python3 -I content/export_quality.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sentinel_detections as det  # noqa: E402

OUT = os.path.join(HERE, "..", "vigie", "apps", "portal", "src", "lib", "detection-quality.json")


def build():
    q = det.detection_quality()
    return {
        "generated_by": "content/export_quality.py",
        "source": "content/sentinel_detections.py",
        "techniques_total": q["techniques_total"],
        "complete": q["complete"],
        "detection_only": q["detection_only"],
        "sourceless": q["sourceless"],
        "completeness_ratio": q["completeness_ratio"],
        "detection_only_techniques": q["detection_only_techniques"],
        "sourceless_techniques": q["sourceless_techniques"],
    }


def main():
    data = build()
    with open(os.path.abspath(OUT), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2, sort_keys=False)
        f.write("\n")
    pct = round(data["completeness_ratio"] * 100)
    print(f"ecrit {os.path.abspath(OUT)} : {data['complete']}/{data['techniques_total']} "
          f"completes ({pct}%), {data['detection_only']} sans reponse, "
          f"{data['sourceless']} sans source")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
