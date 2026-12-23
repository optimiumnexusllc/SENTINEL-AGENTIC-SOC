#!/usr/bin/env python3
"""Anti-rot du runbook : vérifie que chaque chemin de fichier et chaque endpoint
cités dans docs/RUNBOOK.md existent réellement dans le dépôt. Une référence
cassée fait échouer la CI — le runbook ne peut pas mentir.

Lancer : python3 -I vigie/docs/validate_runbook.py
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))  # racine du dépôt
RUNBOOK = os.path.join(HERE, "RUNBOOK.md")

# Chemins repo-relatifs commençant par vigie/ (fichiers ou dossiers référencés).
PATH_RE = re.compile(r"vigie/[A-Za-z0-9_./-]+")
# Endpoints cités : on vérifie que le segment de contrôleur existe dans le code.
ENDPOINT_RE = re.compile(r"/v1/([a-z-]+)")

# Segments d'URL -> marqueur à retrouver dans les contrôleurs de l'API.
CONTROLLER_MARKERS = {
    "playbook-runs": "playbook-runs",
    "incidents": "incidents",
    "platform": "platform",
}

problems: list[str] = []


def check_paths(text: str) -> None:
    for ref in sorted(set(PATH_RE.findall(text))):
        # Retire une ponctuation de fin éventuelle.
        ref = ref.rstrip(".,);:")
        if not os.path.exists(os.path.join(REPO, ref)):
            problems.append(f"chemin cité introuvable : {ref}")


def check_endpoints(text: str) -> None:
    src = os.path.join(REPO, "vigie", "apps", "api", "src")
    api_blob = ""
    for root, _dirs, files in os.walk(src):
        for fn in files:
            if fn.endswith(".controller.ts"):
                with open(os.path.join(root, fn), encoding="utf-8") as fh:
                    api_blob += fh.read()
    for seg in sorted(set(ENDPOINT_RE.findall(text))):
        marker = CONTROLLER_MARKERS.get(seg, seg)
        if marker not in api_blob:
            problems.append(f"endpoint /v1/{seg} sans contrôleur correspondant")


def main() -> int:
    with open(RUNBOOK, encoding="utf-8") as fh:
        text = fh.read()
    check_paths(text)
    check_endpoints(text)
    if problems:
        print(f"ÉCHEC : {len(problems)} référence(s) cassée(s) dans le runbook :")
        for p in problems:
            print(f"  - {p}")
        return 1
    print("OK : toutes les références du runbook (chemins + endpoints) existent.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
