#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Content pack · Atomic Red Team (BAS).

Charge le catalogue Atomic Red Team (licence MIT) et l'expose au module
Pentest/BAS de la plateforme : par technique MITRE ATT&CK, la liste des tests
d'emulation disponibles (nom, plateformes, executeur, description). Permet de
repondre a la question « ai-je une detection pour ce que je peux emuler ? » en
croisant avec les tactiques/techniques deja vues dans le SIEM.

Entree : un clone local du depot redcanaryco/atomic-red-team (ou au moins son
dossier `atomics/`). Aucune execution de test n'est faite ici — ce module ne
fait que cataloguer et cartographier ; l'execution reste pilotee, confirmee et
tracee par le module BAS de SENTINEL (actions privilegiees off par defaut).

Dependance : PyYAML si disponible (les atomics sont au format YAML). Le module
fonctionne sans, en mode degrade (parseur de secours sur les champs simples).
install-content.sh installe PyYAML quand la capacite Atomic est activee.
"""
import glob
import json
import os
import re
from pathlib import Path

try:
    import yaml  # PyYAML, optionnel
    _HAVE_YAML = True
except ImportError:  # pragma: no cover
    _HAVE_YAML = False

_TID_RE = re.compile(r"T\d{4}(?:\.\d{3})?")


def _load_yaml(path):
    text = Path(path).read_text(encoding="utf-8", errors="replace")
    if _HAVE_YAML:
        try:
            return yaml.safe_load(text)
        except yaml.YAMLError:
            return None
    return _fallback_parse(text)


def _fallback_parse(text):
    """Parseur de secours (sans PyYAML) : extrait attack_technique, display_name
    et les noms/plateformes des tests via des heuristiques de lignes. Suffisant
    pour le catalogue ; retombe sur rien si la structure est inattendue."""
    out = {"attack_technique": None, "display_name": None, "atomic_tests": []}
    cur = None
    for raw in text.splitlines():
        line = raw.rstrip()
        s = line.strip()
        if s.startswith("attack_technique:"):
            v = s.split(":", 1)[1].strip().strip("'\"")
            out["attack_technique"] = v
        elif s.startswith("display_name:"):
            out["display_name"] = s.split(":", 1)[1].strip().strip("'\"")
        elif re.match(r"-\s*name:", s):
            cur = {"name": s.split("name:", 1)[1].strip().strip("'\""),
                   "supported_platforms": [], "executor": {}}
            out["atomic_tests"].append(cur)
        elif cur is not None and re.match(r"-\s+[a-z]", s) and len(s) < 40 \
                and ":" not in s:
            cur["supported_platforms"].append(s.lstrip("- ").strip())
    return out


def _normalize(doc, source_file):
    if not isinstance(doc, dict):
        return None
    tid = doc.get("attack_technique")
    if isinstance(tid, list):
        tid = tid[0] if tid else None
    if not tid:
        m = _TID_RE.search(os.path.basename(source_file))
        tid = m.group(0) if m else None
    tests = []
    for t in (doc.get("atomic_tests") or []):
        if not isinstance(t, dict):
            continue
        execu = t.get("executor") or {}
        desc = (t.get("description") or "").strip().splitlines()
        tests.append({
            "name": t.get("name"),
            "guid": t.get("auto_generated_guid"),
            "platforms": t.get("supported_platforms") or [],
            "executor": execu.get("name") if isinstance(execu, dict) else None,
            "elevation_required": bool(execu.get("elevation_required")) if isinstance(execu, dict) else False,
            "description": desc[0] if desc else "",
        })
    return {"technique": tid, "name": doc.get("display_name"), "tests": tests}


def load_catalog(atomics_dir):
    """Parcourt atomics/T*/T*.yaml -> {technique: {name, tests[...]}}.
    Retourne {} si le dossier est absent."""
    atomics_dir = Path(atomics_dir)
    catalog = {}
    if not atomics_dir.is_dir():
        return catalog
    for path in sorted(glob.glob(str(atomics_dir / "T*" / "T*.yaml"))):
        doc = _load_yaml(path)
        norm = _normalize(doc, path)
        if norm and norm.get("technique"):
            catalog[norm["technique"]] = {"name": norm["name"],
                                          "tests": norm["tests"],
                                          "count": len(norm["tests"])}
    return catalog


def coverage(catalog, observed_techniques):
    """Croise le catalogue avec les techniques vues dans le SIEM.
    observed_techniques : iterable d'IDs MITRE (ex: ['T1110','T1041']).
    Retourne {emulable_et_observe, emulable_non_observe, observe_sans_atomic}."""
    obs = {t for t in (observed_techniques or []) if t}
    cat = set(catalog)
    return {
        "emulable_et_observe": sorted(cat & obs),
        "emulable_non_observe": sorted(cat - obs),
        "observe_sans_atomic": sorted(obs - cat),
        "total_atomic": len(cat), "total_observe": len(obs),
    }


def to_bas_plan(catalog, techniques, max_tests=3):
    """Construit un plan BAS (pour le module Pentest/BAS) : pour chaque technique
    demandee, les tests atomiques a proposer. Ne declenche rien."""
    plan = []
    for tid in techniques:
        entry = catalog.get(tid)
        if not entry:
            continue
        plan.append({"technique": tid, "name": entry.get("name"),
                     "tests": entry["tests"][:max_tests]})
    return {"generated_by": "atomic-red-team", "license": "MIT",
            "note": "Emulation pilotee/confirmee par le module BAS; rien n'est "
                    "execute automatiquement.", "items": plan}


if __name__ == "__main__":
    import sys
    d = sys.argv[1] if len(sys.argv) > 1 else "/opt/atomic-red-team/atomics"
    cat = load_catalog(d)
    print(json.dumps({"techniques": len(cat),
                      "sample": dict(list(cat.items())[:2])},
                     indent=2, ensure_ascii=False))
