#!/usr/bin/env python3
"""Exporte la CAPACITE de detection de la plateforme (par tactique ATT&CK : nombre de
techniques au catalogue et combien disposent d'un playbook de reponse), plus les tactiques
aveugles, vers un JSON consomme par le portail Vigie. Source UNIQUE : le catalogue Python
(content/sentinel_detections.py) + les playbooks livres. GENERE -- ne pas editer a la main.

Distinct de attack-map.json (technique->tactique, pour la couverture OBSERVEE d'un tenant) :
ici c'est ce que la plateforme SAIT detecter, independamment d'un tenant. La garde CI
verifie qu'il ne derive pas du catalogue.

Usage : python3 -I content/export_attack_coverage.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sentinel_detections as det  # noqa: E402

OUT = os.path.join(HERE, "..", "vigie", "apps", "portal", "src", "lib", "attack-capability.json")


def build():
    cov = det.coverage()
    by_tactic = [
        {"id": s["tactic"], "label": s["tactic_name"],
         "techniques": s["techniques"], "with_playbook": s["with_playbook"]}
        for s in cov["by_tactic"]
    ]
    return {
        "generated_by": "content/export_attack_coverage.py",
        "source": "content/sentinel_detections.py",
        "summary": {
            "techniques_total": cov["techniques_total"],
            "tactics_covered": cov["tactics_covered"],
            "tactics_total": cov["tactics_total"],
            "techniques_with_playbook": cov["techniques_with_playbook"],
            "detection_only": cov["detection_only"],
            "blind_tactics": cov["blind_tactics"],
        },
        "by_tactic": by_tactic,
    }


def main():
    data = build()
    with open(os.path.abspath(OUT), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2, sort_keys=False)
        f.write("\n")
    s = data["summary"]
    print(f"ecrit {os.path.abspath(OUT)} : {s['techniques_total']} techniques, "
          f"{s['tactics_covered']}/{s['tactics_total']} tactiques, "
          f"{len(s['blind_tactics'])} aveugle(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
