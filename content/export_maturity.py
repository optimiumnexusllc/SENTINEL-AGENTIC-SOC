#!/usr/bin/env python3
"""Exporte l'INDICE DE MATURITE de detection de la plateforme (score 0-100 + lettre, et ses
trois axes ponderes) vers un JSON consomme par le portail Vigie. Source UNIQUE : le catalogue
Python (content/sentinel_detections.py). GENERE -- ne pas editer a la main.

Chiffre directeur synthetique de la posture de detection, explicable par axe. La garde CI
verifie qu'il ne derive pas du catalogue.

Usage : python3 -I content/export_maturity.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sentinel_detections as det  # noqa: E402

OUT = os.path.join(HERE, "..", "vigie", "apps", "portal", "src", "lib", "maturity-index.json")


def build():
    m = det.maturity_index()
    return {
        "generated_by": "content/export_maturity.py",
        "source": "content/sentinel_detections.py",
        "score": m["score"],
        "grade": m["grade"],
        "axes": m["axes"],
        "weights": m["weights"],
    }


def main():
    data = build()
    with open(os.path.abspath(OUT), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2, sort_keys=False)
        f.write("\n")
    print(f"ecrit {os.path.abspath(OUT)} : {data['score']}/100 note {data['grade']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
