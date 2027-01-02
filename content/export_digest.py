#!/usr/bin/env python3
"""Exporte la SYNTHESE DE POSTURE de detection-engineering de la plateforme (la face portail de
`sentinel-soc digest`) vers un JSON consomme par le portail Vigie. Source UNIQUE : le catalogue
Python (content/sentinel_detections.py). GENERE -- ne pas editer a la main.

L'angle validation BAS (runtime operateur, dependant du depot Atomic installe) est EXCLU de
l'artefact committe (digest(include_validation=False)) : l'export doit etre deterministe et
independant de l'environnement de build. La garde CI verifie qu'il ne derive pas du catalogue.

Usage : python3 -I content/export_digest.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sentinel_detections as det  # noqa: E402

OUT = os.path.join(HERE, "..", "vigie", "apps", "portal", "src", "lib", "posture-digest.json")


def build():
    d = det.digest(include_validation=False)
    crit = d["data_sources"]["most_critical"]
    return {
        "generated_by": "content/export_digest.py",
        "source": "content/sentinel_detections.py",
        "techniques_total": d["techniques_total"],
        "tactics": d["tactics"],
        "completeness_ratio": d["completeness_ratio"],
        "detection_only": d["detection_only"],
        "data_sources": {
            "total": d["data_sources"]["total"],
            "spof_count": d["data_sources"]["spof_count"],
            "most_critical": {"source": crit["source"], "sole_source": crit["sole_source"]} if crit else None,
        },
        "maturity": d["maturity"],
        "headline_risks": d["headline_risks"],
    }


def main():
    data = build()
    with open(os.path.abspath(OUT), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2, sort_keys=False)
        f.write("\n")
    print(f"ecrit {os.path.abspath(OUT)} : note {data['maturity']['grade']} "
          f"({data['maturity']['score']}/100), {len(data['headline_risks'])} risque(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
