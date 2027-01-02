#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Content pack · bibliotheque de detection ATT&CK.

Le normaliseur OCSF (scale/sentinel_ocsf.py) produit une enveloppe portant un
`finding.mitre` (ID de technique, tel que tague par le moteur de regles). Un ID
brut n'est pas actionnable. Cette bibliotheque est la couche de DETECTION
ENGINEERING de la plateforme : un catalogue CURE de techniques ATT&CK, chacune
enrichie d'une tactique, d'une severite, de sources de donnees et d'un groupe de
regle qui la relie a un playbook de reponse. Elle fournit aussi un rapport de
COUVERTURE honnete (techniques detectables vs. techniques dotees d'un playbook),
pour piloter le detection-engineering continu.

stdlib uniquement. Aucune E/S reseau, aucun effet : enrichir un evenement est
une operation deterministe (CLAUDE.md §5). Le mapping technique -> playbook est
DERIVE des playbooks livres (sentinel_playbooks), jamais recopie : source unique.
"""
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import sentinel_playbooks as playbooks  # noqa: E402

# Tactiques ATT&CK Enterprise (id -> libelle). Ordre de la kill chain.
TACTICS = {
    "TA0043": "Reconnaissance",
    "TA0042": "Developpement de ressources",
    "TA0001": "Acces initial",
    "TA0002": "Execution",
    "TA0003": "Persistance",
    "TA0004": "Elevation de privileges",
    "TA0005": "Evasion defensive",
    "TA0006": "Acces aux identifiants",
    "TA0007": "Decouverte",
    "TA0008": "Deplacement lateral",
    "TA0009": "Collecte",
    "TA0011": "Commande et controle",
    "TA0010": "Exfiltration",
    "TA0040": "Impact",
}

SEVERITIES = ("info", "low", "medium", "high", "critical")
_SEV_RANK = {s: i for i, s in enumerate(SEVERITIES)}

# Groupes de regle de la plateforme (families Wazuh/SENTINEL) utilises pour relier
# une technique a un playbook. Doivent correspondre aux trigger.rule_groups des
# playbooks livres ; la coherence est verifiee par validate() et les tests.
#
# Chaque entree : (technique, tactique, libelle, severite, groupe, sources)
_CATALOG = (
    # Reconnaissance
    ("T1595", "TA0043", "Scan actif", "low", "recon", ("network",)),
    ("T1589", "TA0043", "Collecte d'infos d'identite", "low", "recon", ("network", "email")),
    # Acces initial
    ("T1566", "TA0001", "Hameconnage", "high", "phishing", ("email",)),
    ("T1190", "TA0001", "Exploitation d'appli exposee", "critical", "exploit", ("network", "web")),
    ("T1133", "TA0001", "Services distants externes", "high", "authentication", ("authentication", "network")),
    ("T1078", "TA0001", "Comptes valides", "high", "authentication_success", ("authentication",)),
    ("T1200", "TA0001", "Ajout materiel", "medium", "device", ("host",)),
    ("T1195", "TA0001", "Compromission de la chaine d'approvisionnement", "critical", "supply_chain", ("process", "file")),
    # Execution
    ("T1059", "TA0002", "Interpreteur de commandes/scripts", "high", "sentinel_ai", ("process",)),
    ("T1204", "TA0002", "Execution par l'utilisateur", "medium", "sentinel_ai", ("process", "email")),
    ("T1053", "TA0002", "Tache/job planifie", "medium", "persistence", ("process", "file")),
    ("T1047", "TA0002", "Instrumentation WMI", "medium", "sentinel_ai", ("process",)),
    ("T1569", "TA0002", "Services systeme", "medium", "sentinel_ai", ("process",)),
    # Persistance
    ("T1136", "TA0003", "Creation de compte", "high", "authentication", ("authentication",)),
    ("T1543", "TA0003", "Creation/modif de processus systeme", "high", "persistence", ("process", "registry")),
    ("T1547", "TA0003", "Autostart au demarrage/ouverture", "medium", "persistence", ("registry", "file")),
    ("T1505", "TA0003", "Composant logiciel serveur (web shell)", "critical", "web", ("web", "file")),
    ("T1098", "TA0003", "Manipulation de compte (role, consentement OAuth)", "high", "persistence", ("authentication", "cloud")),
    # Elevation de privileges
    ("T1068", "TA0004", "Exploitation pour elevation", "critical", "exploit", ("process",)),
    ("T1548", "TA0004", "Abus de controle d'elevation", "high", "sentinel_ai", ("process",)),
    ("T1055", "TA0004", "Injection de processus", "high", "sentinel_ai", ("process",)),
    # Evasion defensive
    ("T1070", "TA0005", "Effacement d'indicateurs (logs)", "high", "sentinel_ai", ("host", "file")),
    ("T1562", "TA0005", "Degradation des defenses", "high", "sentinel_ai", ("host", "process")),
    ("T1027", "TA0005", "Fichiers/informations obfusques", "medium", "yara", ("file",)),
    ("T1112", "TA0005", "Modification du registre", "medium", "sentinel_ai", ("registry",)),
    ("T1218", "TA0005", "Execution par binaire systeme (LOLBAS)", "high", "sentinel_ai", ("process",)),
    # Acces aux identifiants
    ("T1110", "TA0006", "Force brute", "high", "authentication_failed", ("authentication",)),
    ("T1003", "TA0006", "Vidage d'identifiants OS", "critical", "sentinel_ai", ("process", "file")),
    ("T1552", "TA0006", "Identifiants non securises", "high", "sentinel_ai", ("file",)),
    ("T1558", "TA0006", "Vol/forge de tickets Kerberos", "critical", "authentication", ("authentication",)),
    ("T1056", "TA0006", "Capture de saisie", "high", "sentinel_ai", ("process",)),
    # Decouverte
    ("T1087", "TA0007", "Decouverte de comptes", "low", "recon", ("process",)),
    ("T1083", "TA0007", "Decouverte fichiers/repertoires", "low", "recon", ("process", "file")),
    ("T1046", "TA0007", "Decouverte de services reseau", "medium", "recon", ("network",)),
    ("T1018", "TA0007", "Decouverte de systemes distants", "low", "recon", ("network",)),
    ("T1082", "TA0007", "Decouverte d'infos systeme", "low", "recon", ("process",)),
    # Deplacement lateral
    ("T1021", "TA0008", "Services distants (RDP/SSH/SMB)", "high", "authentication_success", ("authentication", "network")),
    ("T1570", "TA0008", "Transfert lateral d'outil", "medium", "firewall", ("network", "file")),
    # Collecte
    ("T1560", "TA0009", "Archivage des donnees collectees", "medium", "sentinel_ai", ("file", "process")),
    ("T1005", "TA0009", "Donnees du systeme local", "low", "sentinel_ai", ("file",)),
    ("T1113", "TA0009", "Capture d'ecran", "medium", "sentinel_ai", ("process",)),
    ("T1114", "TA0009", "Collecte de courriel (regle de transfert)", "high", "email_rule", ("email",)),
    ("T1530", "TA0009", "Donnees depuis le stockage cloud", "high", "cloud_storage", ("cloud",)),
    ("T1213", "TA0009", "Donnees depuis depots d'information", "high", "supply_chain", ("file", "cloud")),
    # Commande et controle
    ("T1071", "TA0011", "Protocole de couche applicative", "high", "firewall", ("network", "dns")),
    ("T1105", "TA0011", "Transfert d'outil entrant", "high", "virustotal", ("network", "file")),
    ("T1572", "TA0011", "Tunnel de protocole", "high", "firewall", ("network",)),
    ("T1090", "TA0011", "Proxy", "medium", "firewall", ("network",)),
    ("T1095", "TA0011", "Protocole hors couche applicative", "medium", "firewall", ("network",)),
    # Exfiltration
    ("T1041", "TA0010", "Exfiltration via le canal C2", "critical", "sentinel_ai", ("network",)),
    ("T1048", "TA0010", "Exfiltration via protocole alternatif", "high", "firewall", ("network", "dns")),
    ("T1567", "TA0010", "Exfiltration via service web", "high", "firewall", ("network",)),
    ("T1030", "TA0010", "Limitation de taille de transfert", "medium", "firewall", ("network",)),
    # Impact
    ("T1486", "TA0040", "Donnees chiffrees (rancongiciel)", "critical", "ransomware", ("file",)),
    ("T1490", "TA0040", "Inhibition de la restauration", "critical", "ransomware", ("process", "file")),
    ("T1489", "TA0040", "Arret de service", "high", "ransomware", ("process",)),
    ("T1485", "TA0040", "Destruction de donnees", "critical", "ransomware", ("file",)),
    ("T1498", "TA0040", "Deni de service reseau", "high", "firewall", ("network",)),
    ("T1496", "TA0040", "Detournement de ressources", "medium", "sentinel_ai", ("process",)),
    # --- Sous-techniques (granularite fine). Chacune herite du groupe de regle de
    #     sa technique parente, donc du meme playbook de reponse (invariant 0 lacune).
    ("T1566.001", "TA0001", "Hameconnage : piece jointe", "high", "phishing", ("email",)),
    ("T1566.002", "TA0001", "Hameconnage : lien", "high", "phishing", ("email",)),
    ("T1059.001", "TA0002", "PowerShell", "high", "sentinel_ai", ("process",)),
    ("T1059.003", "TA0002", "Interpreteur cmd Windows", "high", "sentinel_ai", ("process",)),
    ("T1059.004", "TA0002", "Interpreteur Unix (shell)", "high", "sentinel_ai", ("process",)),
    ("T1110.001", "TA0006", "Devinette de mot de passe", "high", "authentication_failed", ("authentication",)),
    ("T1110.003", "TA0006", "Pulverisation de mots de passe", "high", "authentication_failed", ("authentication",)),
    ("T1110.004", "TA0006", "Bourrage d'identifiants", "high", "authentication_failed", ("authentication",)),
    ("T1048.003", "TA0010", "Exfiltration via protocole non chiffre", "high", "firewall", ("network",)),
    ("T1021.001", "TA0008", "Bureau a distance (RDP)", "high", "authentication_success", ("authentication", "network")),
    ("T1021.002", "TA0008", "Partages admin SMB/Windows", "high", "authentication_success", ("authentication", "network")),
    ("T1021.004", "TA0008", "SSH", "high", "authentication_success", ("authentication", "network")),
    ("T1003.001", "TA0006", "Memoire LSASS", "critical", "sentinel_ai", ("process",)),
    ("T1003.003", "TA0006", "NTDS (annuaire AD)", "critical", "sentinel_ai", ("file",)),
    ("T1070.001", "TA0005", "Effacement des journaux Windows", "high", "sentinel_ai", ("host",)),
)


def rules():
    """Catalogue complet, une entree-dict par technique."""
    return [
        {"technique": t, "tactic": tac, "tactic_name": TACTICS[tac],
         "name": name, "severity": sev, "rule_group": grp,
         "data_sources": list(src)}
        for (t, tac, name, sev, grp, src) in _CATALOG
    ]


def _index():
    return {r["technique"]: r for r in rules()}


def by_technique(technique):
    """Fiche d'une technique (None si hors catalogue)."""
    if not isinstance(technique, str):
        return None
    return _index().get(technique.strip().upper())


def severity_rank(severity):
    """Rang numerique d'une severite (info=0 .. critical=4) ; -1 si inconnue."""
    return _SEV_RANK.get(str(severity).lower(), -1)


def _event_techniques(event):
    """Extrait les IDs de technique d'une enveloppe OCSF-lite. Accepte une liste,
    une chaine, ou un champ absent. Retourne une liste dedupliquee, ordre stable."""
    mitre = ((event or {}).get("finding") or {}).get("mitre")
    if mitre is None:
        return []
    raw = mitre if isinstance(mitre, list) else [mitre]
    seen, out = set(), []
    for m in raw:
        if m is None:
            continue
        tid = str(m).strip().upper()
        if tid and tid not in seen:
            seen.add(tid)
            out.append(tid)
    return out


def enrich(event, pbs=None):
    """Enrichit une enveloppe OCSF-lite : pour chaque technique taguee et connue
    du catalogue, rend une detection actionnable (tactique, severite, sources,
    playbook recommande). Les playbooks sont DERIVES de sentinel_playbooks (source
    unique). Techniques non cataloguees -> ignorees mais comptees dans `unknown`.
    Deterministe, trie par severite decroissante puis par ID de technique."""
    catalog = _index()
    loaded = pbs if pbs is not None else playbooks.load_all()
    detections, unknown = [], []
    for tid in _event_techniques(event):
        rule = catalog.get(tid)
        if rule is None:
            unknown.append(tid)
            continue
        matched = playbooks.match(alert_groups=[rule["rule_group"]],
                                  mitre_ids=[tid], playbooks=loaded)
        detections.append({
            "technique": tid,
            "tactic": rule["tactic"],
            "tactic_name": rule["tactic_name"],
            "name": rule["name"],
            "severity": rule["severity"],
            "rule_group": rule["rule_group"],
            "data_sources": rule["data_sources"],
            "playbooks": matched,
            "covered": bool(matched),
        })
    detections.sort(key=lambda d: (-severity_rank(d["severity"]), d["technique"]))
    return {"detections": detections, "unknown": unknown}


def coverage(pbs=None):
    """Rapport de couverture HONNETE. Par tactique : nombre de techniques du
    catalogue et combien disposent d'un playbook de reponse. Expose la liste des
    techniques DETECTABLES MAIS SANS PLAYBOOK (lacune de detection-engineering a
    combler), conformement a l'exigence « pas d'echec silencieux »."""
    loaded = pbs if pbs is not None else playbooks.load_all()
    # Toutes les tactiques sont enumerees, meme a zero technique : un angle mort
    # (ex. Developpement de ressources, pre-compromission) doit rester VISIBLE.
    per_tactic = {t: {"tactic": t, "tactic_name": TACTICS[t],
                      "techniques": 0, "with_playbook": 0} for t in TACTICS}
    gaps = []
    for r in rules():
        matched = playbooks.match(alert_groups=[r["rule_group"]],
                                  mitre_ids=[r["technique"]], playbooks=loaded)
        slot = per_tactic[r["tactic"]]
        slot["techniques"] += 1
        if matched:
            slot["with_playbook"] += 1
        else:
            gaps.append({"technique": r["technique"], "name": r["name"],
                         "tactic": r["tactic"]})
    ordered = [per_tactic[t] for t in TACTICS]
    covered = sum(1 for s in ordered if s["techniques"] > 0)
    total = len(_CATALOG)
    with_pb = sum(s["with_playbook"] for s in ordered)
    blind = [s["tactic"] for s in ordered if s["techniques"] == 0]
    # Priorite de detection-engineering : la tactique NON aveugle qui compte le moins de
    # techniques detectables (la plus fine a renforcer). Symetrie avec la tuile analyste ;
    # meme source deterministe. None si tout est aveugle (impossible en pratique).
    non_blind = [s for s in ordered if s["techniques"] > 0]
    least = min(non_blind, key=lambda s: s["techniques"]) if non_blind else None
    return {
        "techniques_total": total,
        "tactics_covered": covered,
        "tactics_total": len(TACTICS),
        "techniques_with_playbook": with_pb,
        "detection_only": len(gaps),
        "blind_tactics": blind,
        "least_detectable": least,
        "by_tactic": ordered,
        "gaps": sorted(gaps, key=lambda g: g["technique"]),
    }


def data_source_coverage():
    """Couverture par SOURCE DE DONNEES (ATT&CK-lite). Pour chaque source de log
    (process, file, network, authentication, email, host...), combien de techniques
    du catalogue en DEPENDENT, et pour combien elle est la SEULE source (sole_source) :
    si cette source tombe, ces techniques deviennent aveugles -- un point de
    defaillance unique (SPOF) de collecte. Honnete : montre la fragilite, ne la
    masque pas. Deterministe, sans E/S."""
    per_source = {}
    for r in rules():
        srcs = r["data_sources"]
        sole = len(srcs) == 1
        for s in srcs:
            slot = per_source.setdefault(s, {"source": s, "techniques": 0, "sole_source": 0})
            slot["techniques"] += 1
            if sole:
                slot["sole_source"] += 1
    ordered = sorted(per_source.values(), key=lambda x: (-x["techniques"], x["source"]))
    spofs = [s for s in ordered if s["sole_source"] > 0]
    # Source la plus critique : seule source du plus grand nombre de techniques. En cas
    # d'egalite, la premiere par ordre alphabetique (deterministe).
    top = min(spofs, key=lambda s: (-s["sole_source"], s["source"])) if spofs else None
    return {
        "sources_total": len(ordered),
        "techniques_total": len(_CATALOG),
        "by_source": ordered,
        "spof_sources": sorted(s["source"] for s in spofs),
        "most_critical": top,
    }


def detection_quality(pbs=None):
    """Mesure la COMPLETUDE de chaque detection (au-dela de son existence) : une detection
    est COMPLETE si elle a au moins une source de donnees ET un playbook de reponse (detecter
    + repondre). Trois categories honnetes, sans rien masquer :
      - complete            : source + playbook (detection actionnable de bout en bout)
      - detection_only      : source mais AUCUN playbook (on voit, on ne repond pas auto)
      - sourceless          : aucune source de donnees (collecte non definie)
    Retourne les comptes, le ratio de completude (0..1) et les techniques a outiller.
    Deterministe ; le mapping playbook est DERIVE (source unique sentinel_playbooks)."""
    loaded = pbs if pbs is not None else playbooks.load_all()
    complete, detection_only, sourceless = [], [], []
    for r in rules():
        has_source = len(r["data_sources"]) > 0
        has_pb = bool(playbooks.match(alert_groups=[r["rule_group"]],
                                      mitre_ids=[r["technique"]], playbooks=loaded))
        entry = {"technique": r["technique"], "name": r["name"], "tactic": r["tactic"]}
        if not has_source:
            sourceless.append(entry)
        elif has_pb:
            complete.append(entry)
        else:
            detection_only.append(entry)
    total = len(_CATALOG)
    ratio = round(len(complete) / total, 3) if total else 0.0
    return {
        "techniques_total": total,
        "complete": len(complete),
        "detection_only": len(detection_only),
        "sourceless": len(sourceless),
        "completeness_ratio": ratio,
        "detection_only_techniques": sorted(detection_only, key=lambda g: g["technique"]),
        "sourceless_techniques": sorted(sourceless, key=lambda g: g["technique"]),
    }


def format_quality(q):
    """Rend la completude de detection en texte lisible (sentinel-soc quality). Pur : prend
    le dict de detection_quality(). Montre les detections incompletes, sans les masquer."""
    pct = round(q["completeness_ratio"] * 100)
    lines = [
        "Completude de detection (source + playbook)",
        f"  Techniques au catalogue    : {q['techniques_total']}",
        f"  Completes (source+reponse)  : {q['complete']} ({pct}%)",
        f"  Detection sans reponse      : {q['detection_only']}",
        f"  Sans source de donnees      : {q['sourceless']}",
    ]
    if q["detection_only_techniques"]:
        sample = ", ".join(g["technique"] for g in q["detection_only_techniques"][:8])
        lines.append(f"  A doter d'un playbook       : {sample}")
    return "\n".join(lines)


# Indice de maturite SOC : trois axes deterministes, ponderes. Les poids somment a 1.
_MATURITY_WEIGHTS = (("breadth", 0.4), ("depth", 0.4), ("resilience", 0.2))
# Seuils de lettre (score minimal), alignes sur l'esprit de la scorecard Vigie.
_MATURITY_GRADES = ((90, "A"), (80, "B"), (70, "C"), (60, "D"), (0, "F"))


def maturity_index(pbs=None):
    """Indice de maturite de detection (0..100) + lettre, agrege DETERMINISTE de trois axes :
      - breadth    : part des tactiques ATT&CK couvertes (coverage)
      - depth      : part des detections actionnables de bout en bout (detection_quality)
      - resilience : 1 - exposition au point de collecte le plus critique (data_source_coverage)
    Chaque axe dans [0,1], pondere (_MATURITY_WEIGHTS), puis *100 arrondi. Pur, sans E/S ;
    les composantes sont montrees pour que le score soit explicable, jamais une boite noire."""
    loaded = pbs if pbs is not None else playbooks.load_all()
    cov = coverage(loaded)
    q = detection_quality(loaded)
    ds = data_source_coverage()
    total = cov["techniques_total"] or 1
    breadth = cov["tactics_covered"] / cov["tactics_total"] if cov["tactics_total"] else 0.0
    depth = q["complete"] / total
    worst = ds["most_critical"]["sole_source"] if ds["most_critical"] else 0
    resilience = 1 - (worst / total)
    axes = {"breadth": round(breadth, 3), "depth": round(depth, 3), "resilience": round(resilience, 3)}
    score_frac = sum(weight * axes[name] for name, weight in _MATURITY_WEIGHTS)
    score = round(score_frac * 100)
    grade = next(letter for threshold, letter in _MATURITY_GRADES if score >= threshold)
    return {"score": score, "grade": grade, "axes": axes,
            "weights": {name: weight for name, weight in _MATURITY_WEIGHTS}}


def format_maturity(m):
    """Rend l'indice de maturite en texte lisible (sentinel-soc maturity). Pur : prend le dict
    de maturity_index(). Montre chaque axe pondere pour que le score soit explicable."""
    a, w = m["axes"], m["weights"]
    return "\n".join([
        f"Indice de maturite de detection : {m['score']}/100 (note {m['grade']})",
        f"  Couverture des tactiques (x{w['breadth']})   : {round(a['breadth'] * 100)}%",
        f"  Detection actionnable   (x{w['depth']})   : {round(a['depth'] * 100)}%",
        f"  Resilience de collecte  (x{w['resilience']})   : {round(a['resilience'] * 100)}%",
    ])


_ATOMIC_DEFAULT_DIR = "/opt/atomic-red-team/atomics"


def _validation_posture(atomics_dir=None):
    """Angle validation BAS pour le digest (detection <-> emulation Atomic Red Team). DEGRADATION
    HONNETE : si le depot Atomic est absent, vide ou illisible, renvoie available=False avec une
    raison, sans inventer de chiffre (CLAUDE.md §4). Sinon, ratio de detections prouvables."""
    path = atomics_dir or os.environ.get("ATOMIC_DIR") or _ATOMIC_DEFAULT_DIR
    try:
        import sentinel_atomic
        cat = sentinel_atomic.load_catalog(path)
        if not cat:
            return {"available": False, "reason": "depot Atomic absent ou vide"}
        det_techs = [r["technique"] for r in rules()]
        val = sentinel_atomic.detection_validation(det_techs, cat)
        return {
            "available": True,
            "detections_total": val["detections_total"],
            "validated_count": val["validated_count"],
            "validation_ratio": val["validation_ratio"],
        }
    except Exception as exc:  # degradation honnete, jamais un faux chiffre
        return {"available": False, "reason": f"validation indisponible ({type(exc).__name__})"}


def digest(pbs=None, include_validation=True):
    """Synthese operateur en un ecran : compose les postures deja calculees (couverture ATT&CK,
    sources de collecte, qualite de detection, indice de maturite, validation BAS) et degage les
    RISQUES EN TETE de facon deterministe. Pur hors lecture optionnelle du depot Atomic. Ne masque
    rien : tactiques aveugles, source unique et points de defaillance uniques sont remontes
    explicitement (honnetete, CLAUDE.md §4) ; la validation BAS degrade honnetement si absente.

    include_validation=False omet l'angle validation BAS (runtime operateur, dependant du depot
    Atomic) : utilise pour l'EXPORT SSOT vers le portail, qui doit etre deterministe et
    independant de l'environnement de build."""
    loaded = pbs if pbs is not None else playbooks.load_all()
    cov = coverage(loaded)
    ds = data_source_coverage()
    q = detection_quality(loaded)
    m = maturity_index(loaded)
    blind = cov["blind_tactics"]
    crit = ds["most_critical"]
    spof = ds["spof_sources"]
    risks = []
    if blind:
        names = ", ".join(f"{tac} {TACTICS.get(tac, tac)}" for tac in blind)
        risks.append({"kind": "blind_tactic", "severity": "high",
                      "text": f"{len(blind)} tactique(s) aveugle(s) : {names}"})
    if crit and crit["sole_source"] > 0:
        risks.append({"kind": "sole_source", "severity": "high",
                      "text": f"{crit['source']} est source unique de {crit['sole_source']} technique(s)"})
    if q["detection_only"] > 0:
        risks.append({"kind": "detection_only", "severity": "medium",
                      "text": f"{q['detection_only']} technique(s) detectee(s) sans reponse"})
    if spof:
        risks.append({"kind": "spof_sources", "severity": "medium",
                      "text": f"{len(spof)} source(s) a point de defaillance unique"})
    val = _validation_posture() if include_validation else None
    if val and val["available"]:
        unproven = val["detections_total"] - val["validated_count"]
        if unproven > 0:
            risks.append({"kind": "unvalidated", "severity": "medium",
                          "text": f"{unproven} detection(s) non prouvee(s) par un test BAS"})
    out = {
        "techniques_total": cov["techniques_total"],
        "tactics": {"covered": cov["tactics_covered"], "total": cov["tactics_total"], "blind": blind},
        "completeness_ratio": q["completeness_ratio"],
        "detection_only": q["detection_only"],
        "data_sources": {"total": ds["sources_total"], "most_critical": crit, "spof_count": len(spof)},
        "maturity": {"score": m["score"], "grade": m["grade"], "axes": m["axes"]},
        "headline_risks": risks,
    }
    if include_validation:
        out["validation"] = val
    return out


_SEVERITY_RANK = {"high": 0, "medium": 1, "low": 2}
_SCORE_FULL = 100


def remediation_plan(pbs=None):
    """Derive de la posture un PLAN DE REMEDIATION priorise et, quand c'est honnetement calculable,
    CHIFFRE. Chaque item relie une lacune reelle (tactique aveugle, detection sans reponse, source
    unique, point de defaillance unique) a une action concrete et a l'axe de maturite qu'elle
    leverait. Le gain de note n'est chiffre que pour la largeur et la profondeur (effet direct et
    borne sur l'axe) ; pour la resilience il reste qualitatif -- aucun chiffre invente (§4)."""
    loaded = pbs if pbs is not None else playbooks.load_all()
    cov = coverage(loaded)
    ds = data_source_coverage()
    q = detection_quality(loaded)
    m = maturity_index(loaded)
    w = m["weights"]
    total_tac = cov["tactics_total"]
    total_tech = cov["techniques_total"]
    plan = []
    if cov["blind_tactics"]:
        names = ", ".join(f"{tac} {TACTICS.get(tac, tac)}" for tac in cov["blind_tactics"])
        gain = round(w["breadth"] * (len(cov["blind_tactics"]) / total_tac) * _SCORE_FULL, 1)
        plan.append({
            "priority": "high", "kind": "cover_blind_tactic", "axis": "breadth",
            "action": f"Ajouter au moins une detection couvrant : {names}",
            "rationale": f"{len(cov['blind_tactics'])} tactique(s) ATT&CK sans aucune detection (angle mort).",
            "score_gain": gain,
        })
    if q["detection_only"] > 0:
        gain = round(w["depth"] * (q["detection_only"] / total_tech) * _SCORE_FULL, 1)
        plan.append({
            "priority": "high", "kind": "add_response", "axis": "depth",
            "action": f"Doter d'un playbook de reponse les {q['detection_only']} detection(s) sans reponse",
            "rationale": "Une detection sans reponse est vue mais pas traitee (profondeur incomplete).",
            "score_gain": gain,
        })
    crit = ds["most_critical"]
    if crit and crit["sole_source"] > 0:
        plan.append({
            "priority": "high", "kind": "diversify_critical_source", "axis": "resilience",
            "action": f"Diversifier la collecte de '{crit['source']}' : ajouter une source corroborante "
                      f"pour ses {crit['sole_source']} technique(s) en source unique",
            "rationale": f"Si '{crit['source']}' cesse d'etre collecte, {crit['sole_source']} technique(s) "
                         f"deviennent aveugles.",
            "score_gain": None,
        })
    spof = ds["spof_sources"]
    if spof:
        plan.append({
            "priority": "medium", "kind": "reduce_spof", "axis": "resilience",
            "action": f"Ajouter une source redondante pour les {len(spof)} source(s) a point de "
                      f"defaillance unique",
            "rationale": "Chaque source a point unique est un maillon de collecte non redonde.",
            "score_gain": None,
        })
    plan.sort(key=lambda it: (_SEVERITY_RANK.get(it["priority"], 9),
                              -(it["score_gain"] if it["score_gain"] is not None else -1)))
    quantified = sum(it["score_gain"] for it in plan if it["score_gain"] is not None)
    potential = min(_SCORE_FULL, round(m["score"] + quantified, 1))
    return {
        "current_score": m["score"],
        "grade": m["grade"],
        "quantified_gain": round(quantified, 1),
        "potential_score": potential,
        "plan": plan,
    }


def remediation_to_target(target, pbs=None):
    """Retient le MINIMUM d'actions CHIFFRABLES (gain de note borne et direct) pour atteindre une
    note visee, par selection gloutonne (plus gros gains d'abord). Les actions qualitatives
    (resilience) ne comptent pas dans la cible : elles restent en APPUI, leviers complementaires
    non garantis. Honnete si la cible n'est pas atteignable par les seules actions chiffrables :
    aucune promesse de chiffre (CLAUDE.md §4)."""
    if not isinstance(target, (int, float)) or isinstance(target, bool):
        raise SystemExit("remediate --target : valeur numerique attendue (0-100)")
    if target < 0 or target > _SCORE_FULL:
        raise SystemExit("remediate --target : la cible doit etre entre 0 et 100")
    base = remediation_plan(pbs)
    current = base["current_score"]
    plan = base["plan"]
    quantified = sorted((it for it in plan if it["score_gain"] is not None),
                        key=lambda it: -it["score_gain"])
    max_quantified = min(_SCORE_FULL, round(current + sum(it["score_gain"] for it in quantified), 1))
    already_met = current >= target
    selected = []
    acc = 0.0
    if not already_met:
        needed = target - current
        for it in quantified:
            if acc >= needed:
                break
            selected.append(it)
            acc += it["score_gain"]
    projected = min(_SCORE_FULL, round(current + acc, 1))
    reachable = already_met or projected >= target
    required_kinds = {it["kind"] for it in selected}
    supporting = [it for it in plan if it["kind"] not in required_kinds]
    return {
        "target_score": target,
        "current_score": current,
        "grade": base["grade"],
        "already_met": already_met,
        "reachable": reachable,
        "projected_score": projected,
        "max_quantified_score": max_quantified,
        "required": selected,
        "supporting": supporting,
    }


def format_remediation_target(r):
    """Rend le plan cible en texte lisible (sentinel-soc remediate --target N). Statut de la cible
    en tete, puis actions requises (minimum chiffrable) et actions en appui."""
    if r["already_met"]:
        status = f"ATTEINTE (note courante {r['current_score']}/100)"
    elif r["reachable"]:
        status = f"ATTEIGNABLE — projection {r['projected_score']}/100"
    else:
        status = (f"NON ATTEIGNABLE par les actions chiffrables seules "
                  f"(max +{round(r['max_quantified_score'] - r['current_score'], 1)} -> "
                  f"{r['max_quantified_score']}/100)")
    lines = [
        f"Plan de remediation — cible {r['target_score']}/100",
        f"  Note courante : {r['current_score']}/100 (note {r['grade']})",
        f"  Cible         : {status}",
    ]
    lines.append("  Actions requises (minimum chiffrable) :")
    if r["required"]:
        for idx, it in enumerate(r["required"], start=1):
            lines.append(f"    {idx}. [{it['priority']}] ({it['axis']}, +{it['score_gain']} pts) {it['action']}")
    else:
        lines.append("    (aucune — cible deja atteinte)")
    if r["supporting"]:
        lines.append("  Actions en appui (non comptees dans la cible) :")
        for it in r["supporting"]:
            gain = f"+{it['score_gain']} pts" if it["score_gain"] is not None else "gain non chiffre"
            lines.append(f"    - [{it['priority']}] ({it['axis']}, {gain}) {it['action']}")
    return "\n".join(lines)


def format_remediation(r):
    """Rend le plan de remediation en texte lisible (sentinel-soc remediate). Pur : prend le dict
    de remediation_plan(). Note courante et potentielle en tete, puis les actions priorisees."""
    lines = [
        "Plan de remediation de posture",
        f"  Note courante   : {r['current_score']}/100 (note {r['grade']})",
        f"  Gain chiffrable : +{r['quantified_gain']} -> {r['potential_score']}/100"
        " (largeur/profondeur ; resilience non chiffree)",
        "  Actions priorisees :",
    ]
    if not r["plan"]:
        lines.append("    (aucune — posture sans lacune residuelle)")
    for idx, it in enumerate(r["plan"], start=1):
        gain = f"+{it['score_gain']} pts" if it["score_gain"] is not None else "gain non chiffre"
        lines.append(f"    {idx}. [{it['priority']}] ({it['axis']}, {gain}) {it['action']}")
        lines.append(f"       -> {it['rationale']}")
    return "\n".join(lines)


_DEFAULT_POSTURE_LOG = "/var/lib/sentinel/posture-log.jsonl"


def posture_snapshot(pbs=None, now_ms=None):
    """Instantane compact et HORODATE de la posture de detection, pour historisation. Pur (le temps
    est injectable). Ne retient que des chiffres deterministes (pas la validation BAS runtime)."""
    d = digest(pbs, include_validation=False)
    ts = now_ms if now_ms is not None else int(time.time() * 1000)
    return {
        "ts_ms": ts,
        "score": d["maturity"]["score"],
        "grade": d["maturity"]["grade"],
        "axes": d["maturity"]["axes"],
        "techniques_total": d["techniques_total"],
        "tactics_covered": d["tactics"]["covered"],
        "tactics_total": d["tactics"]["total"],
        "risk_count": len(d["headline_risks"]),
    }


def append_posture_log(path, snapshot):
    """Ajoute un instantane au journal de posture (JSONL append-only). Cree le dossier parent au
    besoin. Renvoie le chemin absolu ecrit."""
    target = os.path.abspath(path)
    parent = os.path.dirname(target)
    if parent and not os.path.isdir(parent):
        os.makedirs(parent, exist_ok=True)
    with open(target, "a", encoding="utf-8") as fh:
        fh.write(json.dumps(snapshot, ensure_ascii=False) + "\n")
    return target


def read_posture_log(path):
    """Lit le journal de posture (JSONL). Fichier absent -> []. Lignes vides/illisibles ignorees
    (degradation honnete : on ne fabrique pas d'historique)."""
    target = os.path.abspath(path)
    if not os.path.isfile(target):
        return []
    out = []
    with open(target, encoding="utf-8") as fh:
        for line in fh:
            if not line.strip():
                continue
            try:
                rec = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(rec, dict) and "ts_ms" in rec and "score" in rec:
                out.append(rec)
    return out


def posture_trend(entries):
    """Tendance de la posture a partir d'une liste d'instantanes. Pur. Une tendance exige AU MOINS
    deux points -> sinon available False avec raison (aucune fausse tendance, CLAUDE.md §4). Les
    points sont ordonnes par horodatage avant calcul."""
    if not entries or len(entries) < 2:
        return {"available": False, "points": len(entries or []),
                "reason": "au moins deux instantanes requis pour une tendance"}
    ordered = sorted(entries, key=lambda e: e["ts_ms"])
    first, last = ordered[0], ordered[-1]
    delta = round(last["score"] - first["score"], 1)
    if delta > 0:
        direction = "hausse"
    elif delta < 0:
        direction = "baisse"
    else:
        direction = "stable"
    scores = [e["score"] for e in ordered]
    return {
        "available": True,
        "points": len(ordered),
        "first": {"ts_ms": first["ts_ms"], "score": first["score"], "grade": first["grade"]},
        "last": {"ts_ms": last["ts_ms"], "score": last["score"], "grade": last["grade"]},
        "score_delta": delta,
        "direction": direction,
        "min_score": min(scores),
        "max_score": max(scores),
        "grade_changed": first["grade"] != last["grade"],
    }


_TREND_ARROW = {"hausse": "^", "baisse": "v", "stable": "="}


def format_posture_trend(t):
    """Rend la tendance de posture en texte lisible (sentinel-soc posture-trend). Honnete si
    l'historique est insuffisant."""
    if not t["available"]:
        return (f"Tendance de posture indisponible : {t['reason']} "
                f"({t['points']} instantane(s) dans le journal).")
    sign = "+" if t["score_delta"] > 0 else ""
    arrow = _TREND_ARROW.get(t["direction"], "")
    grade_note = (f" (note {t['first']['grade']} -> {t['last']['grade']})"
                  if t["grade_changed"] else f" (note {t['last']['grade']})")
    return "\n".join([
        "Tendance de posture de detection",
        f"  Points au journal : {t['points']}",
        f"  Evolution         : {t['first']['score']} -> {t['last']['score']}/100 "
        f"({sign}{t['score_delta']}) {arrow} {t['direction']}{grade_note}",
        f"  Amplitude         : min {t['min_score']} · max {t['max_score']} /100",
    ])


def format_digest(d):
    """Rend la synthese de posture en un ecran lisible (sentinel-soc digest). Pur : prend le dict
    de digest(). Met la note globale en tete, puis les chiffres cles, puis les risques en tete."""
    tac = d["tactics"]
    crit = d["data_sources"]["most_critical"]
    crit_txt = (f"{crit['source']} (source unique de {crit['sole_source']})"
                if crit else "n/d")
    lines = [
        "Posture de detection — synthese",
        f"  Note globale            : {d['maturity']['score']}/100 (note {d['maturity']['grade']})",
        f"  Techniques au catalogue : {d['techniques_total']}",
        f"  Tactiques couvertes     : {tac['covered']}/{tac['total']}"
        + (f"  (aveugles : {', '.join(tac['blind'])})" if tac["blind"] else ""),
        f"  Completude de detection : {round(d['completeness_ratio'] * 100)}%"
        f"  (sans reponse : {d['detection_only']})",
        f"  Sources de collecte     : {d['data_sources']['total']}"
        f"  (plus critique : {crit_txt})",
    ]
    val = d.get("validation", {})
    if val.get("available"):
        vpct = round(val["validation_ratio"] * 100)
        lines.append(f"  Validation BAS          : {val['validated_count']}/{val['detections_total']}"
                     f" prouvables ({vpct}%)")
    else:
        lines.append(f"  Validation BAS          : indisponible ({val.get('reason', 'n/d')})")
    if d["headline_risks"]:
        lines.append("  Risques en tete :")
        for r in d["headline_risks"]:
            lines.append(f"    - [{r['severity']}] {r['text']}")
    else:
        lines.append("  Risques en tete : aucun")
    return "\n".join(lines)


def format_data_sources(cov):
    """Rend la couverture par source de donnees en texte lisible (sentinel-soc datasources).
    Pur : prend le dict de data_source_coverage() et retourne des lignes. Montre les points
    de defaillance uniques de collecte, sans les masquer."""
    lines = [
        "Couverture par source de donnees (ATT&CK)",
        f"  Sources de donnees       : {cov['sources_total']}",
        f"  Techniques au catalogue  : {cov['techniques_total']}",
        "  Techniques par source    :",
    ]
    for s in cov["by_source"]:
        sole = f" (seule source de {s['sole_source']})" if s["sole_source"] > 0 else ""
        lines.append(f"    - {s['source']:<16} {s['techniques']} technique(s){sole}")
    top = cov.get("most_critical")
    if top:
        lines.append(f"  Source la plus critique  : {top['source']} "
                     f"(seule source de {top['sole_source']} technique(s) -- sa perte les rend aveugles)")
    return "\n".join(lines)


def validate(pbs=None):
    """Controle d'integrite du catalogue (utilise par les tests). Retourne
    (ok, erreurs). Verifie : IDs de technique uniques et bien formes, tactiques
    connues, severites valides, et coherence du mapping vers les playbooks."""
    errs = []
    seen = set()
    for (t, tac, name, sev, grp, src) in _CATALOG:
        if t in seen:
            errs.append(f"technique dupliquee: {t}")
        seen.add(t)
        if not (t.startswith("T") and t[1:].split(".")[0].isdigit()):
            errs.append(f"ID de technique malforme: {t}")
        if tac not in TACTICS:
            errs.append(f"tactique inconnue: {tac} ({t})")
        if sev not in SEVERITIES:
            errs.append(f"severite invalide: {sev} ({t})")
        if not name or not src:
            errs.append(f"fiche incomplete: {t}")
    # Les techniques declencheuses des playbooks doivent exister au catalogue.
    loaded = pbs if pbs is not None else playbooks.load_all()
    for pb in loaded.values():
        for m in (pb.get("trigger") or {}).get("mitre") or []:
            if m.strip().upper() not in seen:
                errs.append(f"technique de playbook absente du catalogue: {m} ({pb['id']})")
    return (not errs, errs)


def format_coverage(cov):
    """Rend la couverture HONNETE en texte lisible pour la console (sentinel-soc coverage).
    Pur (aucune E/S) : prend le dict de coverage() et retourne des lignes. Montre aussi les
    lacunes (detection sans playbook) et les tactiques aveugles, sans les masquer."""
    lines = [
        "Posture de detection-engineering (ATT&CK)",
        f"  Techniques au catalogue  : {cov['techniques_total']}",
        f"  Tactiques couvertes      : {cov['tactics_covered']}/{cov['tactics_total']}",
        f"  Techniques avec playbook : {cov['techniques_with_playbook']}",
        f"  Detection sans reponse   : {cov['detection_only']} (lacune a combler)",
    ]
    blind = cov.get("blind_tactics") or []
    if blind:
        names = ", ".join(f"{b} {TACTICS.get(b, b)}" for b in blind)
        lines.append(f"  Tactiques aveugles       : {len(blind)} ({names})")
    else:
        lines.append("  Tactiques aveugles       : 0")
    least = cov.get("least_detectable")
    if least:
        lines.append(f"  Priorite (renforcer)     : {least['tactic']} {least['tactic_name']} "
                     f"({least['techniques']} technique(s) detectable(s))")
    gaps = cov.get("gaps") or []
    if gaps:
        lines.append("  Detections sans playbook :")
        for g in gaps:
            lines.append(f"    - {g['technique']} {g['name']}")
    return "\n".join(lines)


if __name__ == "__main__":
    _cmd = sys.argv[1] if len(sys.argv) > 1 else "coverage"
    if _cmd == "validate":
        _ok, _errs = validate()
        print(json.dumps({"ok": _ok, "errors": _errs}, ensure_ascii=False, indent=2))
        raise SystemExit(0 if _ok else 1)
    if _cmd == "datasources":
        _ds = data_source_coverage()
        if "--human" in sys.argv[2:]:
            print(format_data_sources(_ds))
        else:
            print(json.dumps(_ds, ensure_ascii=False, indent=2))
        raise SystemExit(0)
    if _cmd == "quality":
        _q = detection_quality()
        if "--human" in sys.argv[2:]:
            print(format_quality(_q))
        else:
            print(json.dumps(_q, ensure_ascii=False, indent=2))
        raise SystemExit(0)
    if _cmd == "maturity":
        _m = maturity_index()
        if "--human" in sys.argv[2:]:
            print(format_maturity(_m))
        else:
            print(json.dumps(_m, ensure_ascii=False, indent=2))
        raise SystemExit(0)
    if _cmd == "digest":
        _d = digest()
        if "--human" in sys.argv[2:]:
            print(format_digest(_d))
        else:
            print(json.dumps(_d, ensure_ascii=False, indent=2))
        raise SystemExit(0)
    if _cmd in ("posture-log", "posture-trend"):
        _rest = sys.argv[2:]
        _human = "--human" in _rest
        _file = os.environ.get("POSTURE_LOG") or _DEFAULT_POSTURE_LOG
        for _i, _a in enumerate(_rest):
            if _a == "--file" and _i + 1 < len(_rest):
                _file = _rest[_i + 1]
            elif _a.startswith("--file="):
                _file = _a.split("=", 1)[1]
        if _cmd == "posture-log":
            _snap = posture_snapshot()
            _path = append_posture_log(_file, _snap)
            if _human:
                print(f"Instantane enregistre : {_snap['score']}/100 (note {_snap['grade']}), "
                      f"{_snap['risk_count']} risque(s) -> {_path}")
            else:
                print(json.dumps({"written": _path, "snapshot": _snap}, ensure_ascii=False, indent=2))
        else:
            _tr = posture_trend(read_posture_log(_file))
            print(format_posture_trend(_tr) if _human else json.dumps(_tr, ensure_ascii=False, indent=2))
        raise SystemExit(0)
    if _cmd == "remediate":
        _rest = sys.argv[2:]
        _human = "--human" in _rest
        _target = None
        for _i, _a in enumerate(_rest):
            if _a == "--target" and _i + 1 < len(_rest):
                _target = _rest[_i + 1]
            elif _a.startswith("--target="):
                _target = _a.split("=", 1)[1]
        if _target is not None:
            try:
                _tval = float(_target)
            except ValueError:
                raise SystemExit("remediate --target : valeur numerique attendue (0-100)")
            _r = remediation_to_target(_tval)
            print(format_remediation_target(_r) if _human else json.dumps(_r, ensure_ascii=False, indent=2))
        else:
            _r = remediation_plan()
            print(format_remediation(_r) if _human else json.dumps(_r, ensure_ascii=False, indent=2))
        raise SystemExit(0)
    _cov = coverage()
    if "--human" in sys.argv[2:]:
        print(format_coverage(_cov))
    else:
        print(json.dumps(_cov, ensure_ascii=False, indent=2))
