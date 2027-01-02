#!/usr/bin/env python3
"""Exporte le PLAN DE REMEDIATION de posture de la plateforme (la face portail de
`sentinel-soc remediate`) vers un JSON consomme par le portail Vigie. Source UNIQUE : le
catalogue Python (content/sentinel_detections.py). GENERE -- ne pas editer a la main.

Entierement deterministe (derive de coverage/quality/datasources/maturity, sans E/S externe).
La garde CI verifie qu'il ne derive pas du catalogue.

Usage : python3 -I content/export_remediation.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sentinel_detections as det  # noqa: E402

OUT = os.path.join(HERE, "..", "vigie", "apps", "portal", "src", "lib", "remediation.json")


def build():
    r = det.remediation_plan()
    return {
        "generated_by": "content/export_remediation.py",
        "source": "content/sentinel_detections.py",
        "current_score": r["current_score"],
        "grade": r["grade"],
        "quantified_gain": r["quantified_gain"],
        "potential_score": r["potential_score"],
        "plan": r["plan"],
    }


def main():
    data = build()
    with open(os.path.abspath(OUT), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2, sort_keys=False)
        f.write("\n")
    print(f"ecrit {os.path.abspath(OUT)} : {len(data['plan'])} action(s), "
          f"{data['current_score']} -> {data['potential_score']}/100")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
