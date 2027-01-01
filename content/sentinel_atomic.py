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


def _parent(tid):
    """Technique parente (sans la sous-technique) : 'T1110.003' -> 'T1110'."""
    return tid.split(".")[0] if tid else tid


def detection_validation(detection_techniques, catalog):
    """Boucle DETECTION <-> VALIDATION : pour chaque technique que la plateforme sait
    DETECTER (detection_techniques, p.ex. sentinel_detections.rules()), dit si un test
    d'emulation Atomic existe pour la PROUVER. Repond a « puis-je valider ce que je
    detecte ? » (DORA art. 24, NIS2 art. 21(2)(f) : evaluation de l'efficacite).

    Appariement tolerant aux sous-techniques : une detection T1110.003 est validee s'il
    existe un atomic pour T1110.003 OU pour le parent T1110, et reciproquement.

    Retourne :
      - validated               : detections disposant d'un test BAS (preuve possible)
      - unvalidated_detections  : detections sans test BAS (detection non prouvee)
      - untested_emulations     : atomics visant une technique NON detectee (angle mort
                                  revele par le BAS)
      - detections_total / validated_count / validation_ratio (0..1, honnete)."""
    det = {t for t in (detection_techniques or []) if t}
    atomic = {t for t in (catalog or {}) if t}
    atomic_all = atomic | {_parent(t) for t in atomic}
    det_all = det | {_parent(t) for t in det}

    validated = sorted(t for t in det if t in atomic_all or _parent(t) in atomic_all)
    unvalidated = sorted(t for t in det if t not in atomic_all and _parent(t) not in atomic_all)
    untested = sorted(t for t in atomic if t not in det_all and _parent(t) not in det_all)
    ratio = round(len(validated) / len(det), 3) if det else 0.0
    return {
        "validated": validated,
        "unvalidated_detections": unvalidated,
        "untested_emulations": untested,
        "detections_total": len(det),
        "validated_count": len(validated),
        "validation_ratio": ratio,
    }


def format_validation(val):
    """Rend la posture de VALIDATION (detection <-> emulation BAS) en texte lisible
    (sentinel-soc validation). Pur : prend le dict de detection_validation() et retourne
    des lignes. Montre les detections NON prouvees, sans les masquer (honnete)."""
    pct = round(val["validation_ratio"] * 100)
    lines = [
        "Posture de validation (detection <-> emulation BAS)",
        f"  Detections au catalogue    : {val['detections_total']}",
        f"  Prouvables par un test BAS  : {val['validated_count']} ({pct}%)",
        f"  Non prouvees (sans test)    : {len(val['unvalidated_detections'])}",
        f"  Emulations sans detection   : {len(val['untested_emulations'])} (angles morts reveles par le BAS)",
    ]
    if val["unvalidated_detections"]:
        sample = ", ".join(val["unvalidated_detections"][:8])
        lines.append(f"  A outiller en priorite      : {sample}")
    return "\n".join(lines)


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


def _detection_techniques():
    """Techniques que la plateforme sait detecter (catalogue ATT&CK), si disponible."""
    try:
        import sentinel_detections as _det
        return [r["technique"] for r in _det.rules()]
    except Exception:
        return []


if __name__ == "__main__":
    import sys
    args = sys.argv[1:]
    human = "--human" in args
    positional = [a for a in args if not a.startswith("--")]
    d = positional[0] if positional else "/opt/atomic-red-team/atomics"
    cat = load_catalog(d)
    det_techs = _detection_techniques()
    if human:
        if det_techs:
            print(format_validation(detection_validation(det_techs, cat)))
        else:
            print("Posture de validation indisponible : catalogue de detection introuvable.")
        raise SystemExit(0)
    out = {"techniques": len(cat), "sample": dict(list(cat.items())[:2])}
    if det_techs:
        val = detection_validation(det_techs, cat)
        out["validation"] = {
            "detections_total": val["detections_total"],
            "validated_count": val["validated_count"],
            "validation_ratio": val["validation_ratio"],
            "unvalidated_detections": val["unvalidated_detections"],
            "untested_emulations": val["untested_emulations"][:10],
        }
    print(json.dumps(out, indent=2, ensure_ascii=False))
