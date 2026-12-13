#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Content pack · playbooks de reponse a incident.

Charge les modeles de playbooks IR (JSON) livres avec le pack, les valide, et
associe le playbook pertinent a une alerte/un incident (via rule_groups ou
techniques MITRE). Contenu original, inspire de la methodologie NIST SP 800-61 et
de l'approche CERT-SG IRM (aucun texte licencie copie).

Les playbooks sont des MODELES : ils guident l'analyste. Aucune action n'est
executee ici ; l'execution reste pilotee par le module SOAR/Playbooks de la
plateforme (approbation humaine, 4-eyes).
"""
import glob
import json
import os
from pathlib import Path

PHASE_ORDER = ["Détection & analyse", "Confinement", "Éradication",
               "Rétablissement", "Post-incident"]


def _playbooks_dir(cfg=None):
    return Path((cfg or {}).get(
        "PLAYBOOKS_DIR",
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "playbooks")))


def load_all(cfg=None):
    """Charge et valide tous les playbooks. Retourne {id: playbook}."""
    out = {}
    for path in sorted(glob.glob(str(_playbooks_dir(cfg) / "*.json"))):
        try:
            pb = json.loads(Path(path).read_text(encoding="utf-8"))
        except ValueError:
            continue
        ok, _ = validate(pb)
        if ok:
            out[pb["id"]] = pb
    return out


def validate(pb):
    """Validation structurelle minimale. Retourne (ok, erreurs)."""
    errs = []
    if not isinstance(pb, dict):
        return (False, ["non-objet"])
    for field in ("id", "name", "severity", "trigger", "phases"):
        if field not in pb:
            errs.append(f"champ manquant: {field}")
    if isinstance(pb.get("phases"), list):
        for i, ph in enumerate(pb["phases"]):
            if not isinstance(ph, dict) or "phase" not in ph or "steps" not in ph:
                errs.append(f"phase {i} invalide")
            elif not isinstance(ph.get("steps"), list) or not ph["steps"]:
                errs.append(f"phase {i} sans etapes")
    else:
        errs.append("phases n'est pas une liste")
    return (not errs, errs)


def _trigger_sets(pb):
    tr = pb.get("trigger") or {}
    groups = set(g.lower() for g in (tr.get("rule_groups") or []))
    mitre = set(m.upper() for m in (tr.get("mitre") or []))
    return groups, mitre


def match(alert_groups=None, mitre_ids=None, cfg=None, playbooks=None):
    """Retourne la liste des playbooks pertinents, tries par score decroissant.
    alert_groups : groupes de regle de l'alerte ; mitre_ids : techniques MITRE."""
    ag = set(str(g).lower() for g in (alert_groups or []) if g is not None)
    mi = set(str(m).upper() for m in (mitre_ids or []) if m is not None)
    pbs = playbooks if playbooks is not None else load_all(cfg)
    scored = []
    for pb in pbs.values():
        groups, mitre = _trigger_sets(pb)
        score = len(ag & groups) * 2 + len(mi & mitre) * 3
        if score > 0:
            scored.append((score, pb))
    scored.sort(key=lambda x: (-x[0], x[1]["id"]))
    return [{"id": pb["id"], "name": pb["name"], "severity": pb["severity"],
             "score": score} for score, pb in scored]


def to_markdown(pb):
    """Rend un playbook en Markdown (pour export ou affichage console)."""
    lines = [f"# {pb['name']}", "",
             f"**Sévérité :** {pb['severity']} · **ID :** {pb['id']} · "
             f"**v{pb.get('version', '1.0')}**", ""]
    tr = pb.get("trigger") or {}
    if tr.get("mitre"):
        lines.append(f"**MITRE :** {', '.join(tr['mitre'])}")
    if tr.get("rule_groups"):
        lines.append(f"**Déclencheurs :** {', '.join(tr['rule_groups'])}")
    lines.append("")
    phases = sorted(pb.get("phases", []),
                    key=lambda p: PHASE_ORDER.index(p["phase"])
                    if p["phase"] in PHASE_ORDER else 99)
    for ph in phases:
        lines.append(f"## {ph['phase']}")
        for i, st in enumerate(ph["steps"], 1):
            owner = f" _(responsable : {st['owner']})_" if st.get("owner") else ""
            lines.append(f"{i}. **{st['action']}** — {st.get('detail', '')}{owner}")
        lines.append("")
    if pb.get("references"):
        lines.append("---")
        lines.append("_Références : " + " · ".join(pb["references"]) + "_")
    return "\n".join(lines)


def catalog(cfg=None):
    pbs = load_all(cfg)
    return [{"id": p["id"], "name": p["name"], "severity": p["severity"],
             "phases": len(p.get("phases", [])),
             "steps": sum(len(ph["steps"]) for ph in p.get("phases", []))}
            for p in pbs.values()]


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1 and sys.argv[1] == "match":
        print(json.dumps(match(alert_groups=sys.argv[2:]), indent=2, ensure_ascii=False))
    else:
        print(json.dumps(catalog(), indent=2, ensure_ascii=False))
