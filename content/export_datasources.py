#!/usr/bin/env python3
"""Exporte la COUVERTURE PAR SOURCE DE DONNEES de la plateforme (par source de log :
combien de techniques du catalogue en dependent, et pour combien elle est la SEULE
source), plus la source la plus critique et les points de defaillance uniques de
collecte, vers un JSON consomme par le portail Vigie. Source UNIQUE : le catalogue
Python (content/sentinel_detections.py). GENERE -- ne pas editer a la main.

Pendant << collecte >> de attack-capability.json : ou repose la detection, et ou
elle est fragile. La garde CI verifie qu'il ne derive pas du catalogue.

Usage : python3 -I content/export_datasources.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sentinel_detections as det  # noqa: E402

OUT = os.path.join(HERE, "..", "vigie", "apps", "portal", "src", "lib", "datasource-coverage.json")


def build():
    cov = det.data_source_coverage()
    by_source = [
        {"source": s["source"], "techniques": s["techniques"], "sole_source": s["sole_source"]}
        for s in cov["by_source"]
    ]
    return {
        "generated_by": "content/export_datasources.py",
        "source": "content/sentinel_detections.py",
        "summary": {
            "sources_total": cov["sources_total"],
            "techniques_total": cov["techniques_total"],
            "spof_sources": cov["spof_sources"],
            "most_critical": cov["most_critical"],
        },
        "by_source": by_source,
    }


def main():
    data = build()
    with open(os.path.abspath(OUT), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2, sort_keys=False)
        f.write("\n")
    s = data["summary"]
    top = s["most_critical"]
    print(f"ecrit {os.path.abspath(OUT)} : {s['sources_total']} sources, "
          f"{s['techniques_total']} techniques, "
          f"critique {top['source']} (seule source de {top['sole_source']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
