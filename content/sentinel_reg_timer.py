#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Content pack · minuteur réglementaire (stdlib).

À l'ouverture d'un incident grave, calcule les régimes de notification UE
applicables et leurs échéances (24 h / 72 h / rapport final) à partir de l'instant
où l'entité a « eu connaissance » (becoming aware), et pré-remplit le squelette de
notification depuis les données de l'incident.

Les délais et le contenu requis proviennent du TEXTE OFFICIEL cité (EUR-Lex),
récupéré via le connecteur Ansvar — jamais de mémoire. Chaque régime porte sa
référence (ELI). Ce module calcule des échéances ; il ne constitue pas un avis
juridique et ne détermine pas le rôle de l'entité (fabricant, entité
essentielle/importante, responsable de traitement) : ces indicateurs sont des
ENTRÉES fournies par l'analyste.

Références (Publications Office of the EU, licence EUR-Lex-Decision-2011-833) :
  - CRA art. 14  : https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14
  - NIS2 art. 23 : https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_23
  - RGPD art. 33 : https://eur-lex.europa.eu/eli/reg/2016/679/oj#art_33
  - RGPD art. 34 : https://eur-lex.europa.eu/eli/reg/2016/679/oj#art_34
  - DORA art. 19 : https://eur-lex.europa.eu/eli/reg/2022/2554/oj#art_19
"""
import datetime
import json

HOUR = datetime.timedelta(hours=1)
DAY = datetime.timedelta(days=1)

# Régimes : conditions d'applicabilité + étapes datées + contenu requis (cités).
REGIMES = {
    "CRA_art14_vuln": {
        "label": "CRA art. 14 — vulnérabilité activement exploitée",
        "ref": "https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14",
        "recipients": "CSIRT coordinateur + ENISA (plateforme unique, art. 16)",
        "applies_if": lambda f: f.get("manufacturer") and f.get("actively_exploited_vuln"),
        "steps": [
            ("early_warning", 24 * HOUR, "Alerte précoce (≤ 24 h)"),
            ("notification", 72 * HOUR, "Notification de vulnérabilité (≤ 72 h)"),
            ("final_report", None, "Rapport final : ≤ 14 jours après disponibilité d'un correctif"),
        ],
        "content": ["produit concerné", "nature de l'exploit et de la vulnérabilité",
                    "mesures correctives/d'atténuation prises et actionnables par l'utilisateur",
                    "sensibilité des informations notifiées"],
    },
    "CRA_art14_incident": {
        "label": "CRA art. 14 — incident grave",
        "ref": "https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14",
        "recipients": "CSIRT coordinateur + ENISA (plateforme unique, art. 16)",
        "applies_if": lambda f: f.get("manufacturer") and f.get("severe_incident"),
        "steps": [
            ("early_warning", 24 * HOUR, "Alerte précoce (≤ 24 h), nature illicite/malveillante suspectée"),
            ("notification", 72 * HOUR, "Notification d'incident (≤ 72 h), évaluation initiale"),
            ("final_report", 30 * DAY, "Rapport final (≤ 1 mois après la notification)"),
        ],
        "content": ["nature de l'incident", "évaluation initiale",
                    "type de menace / cause racine", "mesures d'atténuation appliquées et en cours"],
    },
    "NIS2_art23": {
        "label": "NIS2 art. 23 — incident significatif",
        "ref": "https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_23",
        "recipients": "CSIRT ou autorité compétente",
        "applies_if": lambda f: f.get("essential_or_important_entity") and f.get("significant_incident"),
        "steps": [
            ("early_warning", 24 * HOUR, "Alerte précoce (≤ 24 h), impact transfrontière suspecté"),
            ("notification", 72 * HOUR, "Notification (≤ 72 h), sévérité, impact, IoC si disponibles"),
            ("final_report", 30 * DAY, "Rapport final (≤ 1 mois après la notification)"),
        ],
        "content": ["évaluation initiale", "sévérité et impact",
                    "indicateurs de compromission (IoC) si disponibles",
                    "type de menace / cause racine", "mesures d'atténuation", "impact transfrontière"],
    },
    "GDPR_art33": {
        "label": "RGPD art. 33 — violation de données personnelles",
        "ref": "https://eur-lex.europa.eu/eli/reg/2016/679/oj#art_33",
        "recipients": "autorité de contrôle compétente (art. 55)",
        "applies_if": lambda f: f.get("personal_data_breach") and f.get("risk_to_rights", True),
        "steps": [
            ("notification", 72 * HOUR,
             "Notification à l'autorité de contrôle (≤ 72 h ; au-delà, motiver le retard)"),
        ],
        "content": ["nature de la violation (catégories et nombre approx. de personnes et d'enregistrements)",
                    "coordonnées du DPO / point de contact",
                    "conséquences probables de la violation",
                    "mesures prises ou proposées, y compris pour atténuer les effets"],
    },
    "GDPR_art34": {
        "label": "RGPD art. 34 — communication aux personnes concernées (risque élevé)",
        "ref": "https://eur-lex.europa.eu/eli/reg/2016/679/oj#art_34",
        "recipients": "personnes concernées (data subjects)",
        "applies_if": lambda f: f.get("personal_data_breach") and f.get("high_risk"),
        "steps": [
            ("communication", None,
             "Communication aux personnes concernées « without undue delay » (sauf exceptions art. 34(3) : chiffrement, mesures, effort disproportionné → communication publique)"),
        ],
        "content": ["nature de la violation en langage clair",
                    "coordonnées du DPO / point de contact (art. 33(3)(b))",
                    "conséquences probables (art. 33(3)(c))",
                    "mesures prises ou proposées (art. 33(3)(d))"],
    },
    "DORA_art19": {
        "label": "DORA art. 19 — incident TIC majeur (entité financière)",
        "ref": "https://eur-lex.europa.eu/eli/reg/2022/2554/oj#art_19",
        "recipients": "autorité compétente (art. 46) ; délais fixés par le RTS (art. 20)",
        "applies_if": lambda f: f.get("financial_entity") and f.get("major_ict_incident"),
        "steps": [
            ("initial_notification", None,
             "Notification initiale (modèle art. 20 ; délai fixé par le RTS sous art. 20(1)(a)(ii))"),
            ("intermediate_report", None,
             "Rapport intermédiaire dès que le statut change significativement"),
            ("final_report", None,
             "Rapport final une fois l'analyse de cause racine terminée et les impacts réels connus"),
        ],
        "content": ["informations permettant de déterminer la significativité et l'impact transfrontière",
                    "analyse de cause racine (rapport final)",
                    "chiffres d'impact réels (remplacent les estimations)",
                    "information des clients « without undue delay » si impact sur leurs intérêts (art. 19(3))"],
    },
}


def _parse_iso(ts):
    s = str(ts).strip().replace("Z", "+00:00")
    # offset '+0100' -> '+01:00'
    if len(s) >= 5 and s[-5] in "+-" and s[-3] != ":":
        s = s[:-2] + ":" + s[-2:]
    dt = datetime.datetime.fromisoformat(s)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=datetime.timezone.utc)
    return dt


def _fmt(dt):
    return dt.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _status(deadline, now):
    if deadline is None:
        return {"state": "conditional", "note": "échéance non horaire (voir description)"}
    remaining = deadline - now
    secs = remaining.total_seconds()
    if secs < 0:
        return {"state": "overdue", "remaining_h": round(secs / 3600, 1),
                "note": f"DÉPASSÉ de {abs(round(secs / 3600, 1))} h"}
    if secs <= 6 * 3600:
        return {"state": "due_soon", "remaining_h": round(secs / 3600, 1),
                "note": f"échéance dans {round(secs / 3600, 1)} h"}
    return {"state": "upcoming", "remaining_h": round(secs / 3600, 1),
            "note": f"dans {round(secs / 3600, 1)} h"}


def assess(incident, now=None):
    """Évalue les régimes applicables et leurs échéances.
    incident = {aware_at, severity?, flags:{manufacturer, actively_exploited_vuln,
    severe_incident, essential_or_important_entity, significant_incident,
    personal_data_breach, risk_to_rights}}. Retourne un dict structuré."""
    flags = incident.get("flags") or {}
    aware = _parse_iso(incident["aware_at"])
    now = _parse_iso(now) if isinstance(now, str) else (
        now or datetime.datetime.now(datetime.timezone.utc))
    out = {"aware_at": _fmt(aware), "assessed_at": _fmt(now),
           "severity": incident.get("severity"), "regimes": [],
           "disclaimer": "Calcul d'échéances, non un avis juridique. Les indicateurs "
                         "de rôle sont fournis par l'analyste."}
    for key, reg in REGIMES.items():
        if not reg["applies_if"](flags):
            continue
        steps = []
        for name, delta, desc in reg["steps"]:
            deadline = (aware + delta) if delta is not None else None
            steps.append({"step": name, "description": desc,
                          "deadline": _fmt(deadline) if deadline else None,
                          "status": _status(deadline, now)})
        out["regimes"].append({
            "id": key, "label": reg["label"], "ref": reg["ref"],
            "recipients": reg["recipients"], "steps": steps,
            "required_content": reg["content"],
        })
    out["applicable_count"] = len(out["regimes"])
    return out


def summary(assessment):
    """Synthese TRANSVERSE des echeances : la PROCHAINE echeance actionnable (la plus
    proche non depassee, tous regimes confondus) et le decompte par etat. Deterministe,
    sans E/S. Une echeance non horaire (conditional) n'entre pas dans le 'prochain'.
    Repond d'un coup d'oeil : 'que dois-je notifier, et dans combien de temps ?'."""
    counts = {"overdue": 0, "due_soon": 0, "upcoming": 0, "conditional": 0}
    timed = []
    for reg in assessment.get("regimes", []):
        for st in reg.get("steps", []):
            state = st["status"]["state"]
            counts[state] = counts.get(state, 0) + 1
            if state in ("due_soon", "upcoming"):
                timed.append((st["status"]["remaining_h"], reg["label"], st["step"], st["deadline"]))
    nxt = min(timed, key=lambda x: x[0]) if timed else None
    return {
        "counts": counts,
        "overdue": counts["overdue"],
        "applicable_count": assessment.get("applicable_count", len(assessment.get("regimes", []))),
        "next": None if nxt is None else {
            "remaining_h": nxt[0], "regime": nxt[1], "step": nxt[2], "deadline": nxt[3],
        },
    }


def prefill(incident, assessment=None):
    """Pré-remplit un squelette de notification depuis l'incident, aligné sur le
    contenu requis par chaque régime applicable (champs vides à compléter)."""
    a = assessment or assess(incident)
    ev = incident.get("evidence") or {}
    skeleton = {
        "incident_ref": incident.get("id") or incident.get("ref"),
        "becoming_aware": a["aware_at"],
        "severity": incident.get("severity"),
        "nature": ev.get("nature") or "",
        "affected_assets": ev.get("agents") or ev.get("assets") or "",
        "indicators_of_compromise": ev.get("iocs") or [],
        "initial_assessment": ev.get("assessment") or "",
        "root_cause": ev.get("root_cause") or "",
        "mitigations": ev.get("mitigations") or [],
        "personal_data": ev.get("personal_data") or {"categories": "", "approx_subjects": "",
                                                      "approx_records": "", "dpo_contact": ""},
        "regimes": [{"id": r["id"], "recipients": r["recipients"],
                     "required_content": r["required_content"], "ref": r["ref"]}
                    for r in a["regimes"]],
    }
    return skeleton


def render_notification_md(incident, assessment=None):
    """Produit un dossier de notification en Markdown, prêt à compléter puis à
    transmettre. Combine les éléments de l'incident (IoC, mesures, actifs) avec,
    par régime applicable, les destinataires, les échéances datées et une
    checklist du contenu requis (cité). Exportable (format texte lisible et
    machine-processable, cf. CRA art. 14(8))."""
    a = assessment or assess(incident)
    ev = incident.get("evidence")
    if not isinstance(ev, dict):
        ev = {}
    ref = incident.get("id") or incident.get("ref") or "(sans référence)"

    def _val(x, empty="— à compléter"):
        if x in (None, "", [], {}):
            return empty
        if isinstance(x, (list, tuple)):
            return ", ".join(str(i) for i in x) or empty
        return str(x)

    pd = ev.get("personal_data")
    if not isinstance(pd, dict):
        pd = {}
    lines = [f"# Dossier de notification — {ref}", "",
             f"**Connaissance :** {a['aware_at']} · **Sévérité :** "
             f"{_val(incident.get('severity'), '—')} · **Régimes applicables :** "
             f"{a['applicable_count']}",
             "_Généré par SENTINEL-AGENTIC-SOC · calcul d'échéances, non un avis juridique._",
             "", "## Éléments de l'incident", "",
             f"- **Nature :** {_val(ev.get('nature'))}",
             f"- **Actifs affectés :** {_val(ev.get('agents') or ev.get('assets'))}",
             f"- **Indicateurs de compromission :** {_val(ev.get('iocs'))}",
             f"- **Évaluation initiale :** {_val(ev.get('assessment'))}",
             f"- **Cause racine :** {_val(ev.get('root_cause'))}",
             f"- **Mesures d'atténuation :** {_val(ev.get('mitigations'))}"]
    if pd or any(r["id"].startswith("GDPR") for r in a["regimes"]):
        lines.append(f"- **Données personnelles :** catégories {_val(pd.get('categories'))} ; "
                     f"personnes {_val(pd.get('approx_subjects'))} ; enregistrements "
                     f"{_val(pd.get('approx_records'))} ; DPO {_val(pd.get('dpo_contact'))}")
    lines.append("")
    if not a["regimes"]:
        lines.append("_Aucun régime déclenché par les indicateurs fournis._")
        return "\n".join(lines)
    for r in a["regimes"]:
        lines.append(f"## {r['label']}")
        lines.append(f"Référence : {r['ref']}")
        lines.append(f"**Destinataires :** {r['recipients']}")
        lines.append("")
        lines.append("**Échéances :**")
        for s in r["steps"]:
            dl = s["deadline"] or "(non horaire)"
            lines.append(f"- {s['description']} — **{dl}** ({s['status']['note']})")
        lines.append("")
        lines.append("**Contenu requis :**")
        for c in r["required_content"]:
            lines.append(f"- [ ] {c}")
        lines.append("")
    return "\n".join(lines)


def render_text(assessment):
    sm = summary(assessment)
    if sm["next"]:
        n = sm["next"]
        head = f"Prochaine échéance : {n['regime']} / {n['step']} dans {n['remaining_h']} h (≤ {n['deadline']})"
    elif sm["overdue"] > 0:
        head = f"Aucune échéance à venir — {sm['overdue']} déjà DÉPASSÉE(s)"
    else:
        head = "Aucune échéance horaire à venir"
    lines = [f"Minuteur réglementaire — connaissance : {assessment['aware_at']} "
             f"(évalué {assessment['assessed_at']})",
             f"Régimes applicables : {assessment['applicable_count']}"
             f"  ·  {head}"
             f"  ·  {sm['overdue']} dépassée(s), {sm['counts']['due_soon']} imminente(s)", ""]
    tag = {"overdue": "⛔ DÉPASSÉ", "due_soon": "⚠ IMMINENT", "upcoming": "•",
           "conditional": "…"}
    for r in assessment["regimes"]:
        lines.append(f"▸ {r['label']}  [{r['ref']}]")
        lines.append(f"  destinataires : {r['recipients']}")
        for s in r["steps"]:
            t = tag.get(s["status"]["state"], "•")
            dl = s["deadline"] or "(relative)"
            lines.append(f"    {t} {s['description']} — échéance {dl} ({s['status']['note']})")
        lines.append("")
    if assessment["regimes"]:
        lines.append("Contenu requis (72 h / rapport final) : voir required_content par régime.")
    else:
        lines.append("Aucun régime déclenché par les indicateurs fournis.")
    return "\n".join(lines)


if __name__ == "__main__":
    import sys
    inc = {"id": "INC-2026-0042", "aware_at": "2026-12-13T03:40:00Z", "severity": "critical",
           "flags": {"manufacturer": True, "severe_incident": True,
                     "essential_or_important_entity": True, "significant_incident": True,
                     "personal_data_breach": True, "risk_to_rights": True},
           "evidence": {"nature": "exfiltration de données de santé",
                        "agents": "db-prod", "iocs": ["203.0.113.9"],
                        "mitigations": ["isolation hôte", "révocation compte svc_backup"]}}
    a = assess(inc, now=sys.argv[1] if len(sys.argv) > 1 else None)
    print(render_text(a))
    print("\n--- skeleton ---\n" + json.dumps(prefill(inc, a), indent=2, ensure_ascii=False))
