#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Content pack · generateur VEX CycloneDX 1.5 (stdlib).

Produit un document VEX (Vulnerability Exploitability eXchange) conforme a
CycloneDX 1.5 a partir de l'inventaire de vulnerabilites de la plateforme. Le VEX
declare, pour chaque CVE, si le deploiement est reellement exploitable, et porte
les signaux de priorisation (CVSS, EPSS, KEV, exposition) en proprietes.

Enums respectes (CycloneDX 1.5) :
  analysis.state : resolved | resolved_with_pedigree | exploitable | in_triage
                   | false_positive | not_affected
  analysis.justification (si not_affected) : code_not_present | code_not_reachable
                   | requires_configuration | requires_dependency
                   | requires_environment | protected_by_compiler
                   | protected_at_runtime | protected_at_perimeter
                   | protected_by_mitigating_control
  analysis.response : can_not_fix | will_not_fix | update | rollback
                   | workaround_available
  ratings.severity : critical | high | medium | low | info | none | unknown
  ratings.method   : CVSSv2 | CVSSv3 | CVSSv31 | CVSSv4 | OWASP | SSVC | other

Aucune action : ce module ne fait que produire un document. Entree = liste de
vulnerabilites (telle que renvoyee par sentinelai.technical_detail) ; sortie =
dict CycloneDX (ou JSON).
"""
import datetime
import hashlib
import json
import uuid

SPEC_VERSION = "1.5"
TOOL = {"vendor": "Optimium Nexus", "name": "SENTINEL-AGENTIC-SOC"}

STATE_ENUM = {"resolved", "resolved_with_pedigree", "exploitable", "in_triage",
              "false_positive", "not_affected"}
JUSTIFICATION_ENUM = {"code_not_present", "code_not_reachable",
                      "requires_configuration", "requires_dependency",
                      "requires_environment", "protected_by_compiler",
                      "protected_at_runtime", "protected_at_perimeter",
                      "protected_by_mitigating_control"}
RESPONSE_ENUM = {"can_not_fix", "will_not_fix", "update", "rollback",
                 "workaround_available"}
SEVERITY_ENUM = {"critical", "high", "medium", "low", "info", "none", "unknown"}

# alias conviviaux -> etat CycloneDX
_STATE_ALIAS = {
    "open": "exploitable", "affected": "exploitable", "exploitable": "exploitable",
    "fixed": "resolved", "resolved": "resolved", "patched": "resolved",
    "not_affected": "not_affected", "notaffected": "not_affected",
    "investigating": "in_triage", "under_investigation": "in_triage",
    "in_triage": "in_triage", "triage": "in_triage",
    "false_positive": "false_positive", "fp": "false_positive",
}


def _now():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _severity(sev, cvss=None):
    s = str(sev or "").strip().lower()
    if s in SEVERITY_ENUM:
        return s
    if isinstance(cvss, (int, float)):
        if cvss >= 9:
            return "critical"
        if cvss >= 7:
            return "high"
        if cvss >= 4:
            return "medium"
        if cvss > 0:
            return "low"
    return "unknown"


def priority(cvss=None, epss=None, kev=False):
    """Bande de priorite deterministe P1..P4 (cf. docs/VULN-PRIORITIZATION.md)."""
    c = cvss if isinstance(cvss, (int, float)) else 0
    e = epss if isinstance(epss, (int, float)) else 0
    if kev or e >= 0.7 or (c >= 9 and e >= 0.5):
        return "P1"
    if e >= 0.5 or c >= 9:
        return "P2"
    if c >= 7:
        return "P3"
    return "P4"


# --- Modèle de priorité composite (dossier technique §7) --------------------
# P = 100 × (0,35·E + 0,25·S + 0,20·C + 0,20·X)
#   E exploitation · S sévérité · C criticité de l'actif · X exposition
_CRIT_W = {"faible": 0.25, "moyenne": 0.5, "haute": 0.75, "vitale": 1.0}
_EXPO_W = {"internet": 1.0, "interne-etendu": 0.6, "segment-isole": 0.3, "local": 0.1}


def _finite(v):
    """float fini (0.0 pour None, non-numérique, NaN ou inf)."""
    try:
        v = float(v)
    except (TypeError, ValueError):
        return 0.0
    return v if (v == v and v not in (float("inf"), float("-inf"))) else 0.0


def priority_score(cvss=None, epss=None, kev=False, exploited=False,
                   criticality="moyenne", exposure="interne-etendu",
                   component_active=True):
    """Score de priorité composite 0..100 + bande P1..P4 (dossier §7).

    E=1 si KEV/exploité, sinon EPSS ; S=CVSS/10 ; C par criticité d'actif ;
    X par exposition. Renvoie (score:int, band:str).

    Dépassements : KEV exposé à Internet -> toujours P1 ; composant inactif
    -> descend d'une bande. Bornes : P1>=80, P2 60-79, P3 40-59, P4<40.
    Note : C et X exigent des métadonnées d'actif (criticité, exposition) que
    la console ne trace pas encore ; à défaut elles prennent un défaut prudent
    (moyenne / interne-étendu). Le modèle à seuils priority() reste le défaut.
    """
    e = 1.0 if (kev or exploited) else _finite(epss)
    e = min(max(e, 0.0), 1.0)
    s = min(max(_finite(cvss) / 10.0, 0.0), 1.0)
    c = _CRIT_W.get(str(criticality).lower(), 0.5)
    x = _EXPO_W.get(str(exposure).lower(), 0.6)
    score = int(round(100 * (0.35 * e + 0.25 * s + 0.20 * c + 0.20 * x)))
    if score >= 80:
        band = "P1"
    elif score >= 60:
        band = "P2"
    elif score >= 40:
        band = "P3"
    else:
        band = "P4"
    if kev and str(exposure).lower() == "internet":
        band = "P1"                      # dépassement : KEV + Internet
    elif not component_active:
        band = {"P1": "P2", "P2": "P3", "P3": "P4", "P4": "P4"}[band]
    return score, band


# Délais de correction par défaut par bande (dossier §7)
SLA_DAYS = {"P1": 2, "P2": 7, "P3": 30, "P4": 90}


def _purl(rec):
    if rec.get("purl"):
        return rec["purl"]
    name = rec.get("package") or rec.get("package_name")
    eco = rec.get("ecosystem")
    if not name:
        return None
    return f"pkg:{eco}/{name}" if eco else f"pkg:generic/{name}"


def _state(rec):
    raw = str(rec.get("state") or rec.get("status") or "open").strip().lower()
    return _STATE_ALIAS.get(raw, "exploitable")


def _bom_ref(prefix, value):
    h = hashlib.sha1(str(value).encode("utf-8")).hexdigest()[:10]
    return f"{prefix}:{h}"


def _vuln_entry(rec, comp_ref):
    cve = rec.get("cve") or rec.get("id")
    cvss = rec.get("cvss")
    epss = rec.get("epss")
    kev = bool(rec.get("kev"))
    state = _state(rec)
    analysis = {"state": state}
    if state == "not_affected":
        just = rec.get("justification")
        analysis["justification"] = just if just in JUSTIFICATION_ENUM else "requires_environment"
    resp = rec.get("response")
    if resp:
        resp = [resp] if isinstance(resp, str) else list(resp)
        resp = [r for r in resp if r in RESPONSE_ENUM]
        if resp:
            analysis["response"] = resp
    elif state == "exploitable":
        analysis["response"] = ["update"]
    detail = rec.get("detail")
    if not detail:
        bits = []
        if rec.get("package"):
            bits.append(str(rec["package"]))
        if rec.get("agents") is not None:
            bits.append(f"{rec['agents']} agent(s)")
        if kev:
            bits.append("KEV")
        if isinstance(epss, (int, float)):
            bits.append(f"EPSS {epss:.2f}")
        if rec.get("enrichment_error"):
            bits.append("enrichissement indisponible")
        bits.append(priority(cvss, epss, kev))
        detail = " · ".join(bits)
    analysis["detail"] = detail

    entry = {
        "bom-ref": _bom_ref("vuln", cve),
        "id": cve,
        "source": {"name": "NVD",
                   "url": f"https://nvd.nist.gov/vuln/detail/{cve}"},
        "analysis": analysis,
        "affects": [{"ref": comp_ref}],
    }
    ratings = []
    if isinstance(cvss, (int, float)):
        ratings.append({"source": {"name": "NVD"}, "score": float(cvss),
                        "severity": _severity(rec.get("severity"), cvss),
                        "method": rec.get("cvss_method", "CVSSv31")})
    else:
        ratings.append({"source": {"name": "SENTINEL-AGENTIC-SOC"},
                        "severity": _severity(rec.get("severity"))})
    entry["ratings"] = ratings
    # signaux de priorisation en proprietes namespacees (hors schema de rating)
    props = [{"name": "sentinel:priority", "value": priority(cvss, epss, kev)}]
    if isinstance(epss, (int, float)):
        props.append({"name": "sentinel:epss", "value": f"{epss:.4f}"})
    props.append({"name": "sentinel:kev", "value": "true" if kev else "false"})
    if rec.get("agents") is not None:
        props.append({"name": "sentinel:exposed_agents", "value": str(rec["agents"])})
    if rec.get("tenant"):
        props.append({"name": "sentinel:tenant", "value": str(rec["tenant"])})
    entry["properties"] = props
    return entry


def build_vex(vulnerabilities, subject_name="SENTINEL-AGENTIC-SOC deployment",
              subject_version=None, tool_version=None):
    """Construit un document VEX CycloneDX 1.5.
    vulnerabilities : liste de records {cve, severity, cvss?, epss?, kev?,
    package?, purl?, agents?, state?, justification?, response?, detail?}."""
    comp_ref = _bom_ref("subject", subject_name)
    components, seen = [], set()
    vulns = []
    for rec in (vulnerabilities or []):
        if not isinstance(rec, dict):
            continue
        if not (rec.get("cve") or rec.get("id")):
            continue
        purl = _purl(rec)
        if purl and purl not in seen:
            seen.add(purl)
            components.append({"type": "library", "bom-ref": purl,
                               "name": rec.get("package") or purl, "purl": purl})
        vulns.append(_vuln_entry(rec, comp_ref))
    tool = dict(TOOL)
    if tool_version:
        tool["version"] = str(tool_version)
    subject = {"type": "application", "bom-ref": comp_ref, "name": subject_name}
    if subject_version:
        subject["version"] = str(subject_version)
    doc = {
        "bomFormat": "CycloneDX",
        "specVersion": SPEC_VERSION,
        "serialNumber": "urn:uuid:" + str(uuid.uuid4()),
        "version": 1,
        "metadata": {"timestamp": _now(), "tools": [tool], "component": subject},
        "components": components,
        "vulnerabilities": vulns,
    }
    return doc


def from_technical_detail(detail, subject_name="SENTINEL-AGENTIC-SOC", tenant=None,
                          enrich=None, tool_version=None):
    """Construit un VEX depuis la sortie de sentinelai.technical_detail().
    'enrich' : fonction optionnelle cve -> {cvss, epss, kev} (ex: via Ansvar)."""
    recs = []
    for v in (detail or {}).get("vulnerabilities", []):
        rec = {"cve": v.get("cve"), "severity": v.get("severity"),
               "package": v.get("package"), "agents": v.get("agents"),
               "tenant": tenant}
        if enrich and rec["cve"]:
            try:
                rec.update({k: val for k, val in (enrich(rec["cve"]) or {}).items()
                            if val is not None})
            except Exception:  # l'enrichissement ne doit jamais casser la generation
                rec["enrichment_error"] = True
        recs.append(rec)
    return build_vex(recs, subject_name=subject_name, tool_version=tool_version)


def validate(doc):
    """Validation structurelle + enums. Retourne (ok, erreurs)."""
    errs = []
    if doc.get("bomFormat") != "CycloneDX":
        errs.append("bomFormat invalide")
    if doc.get("specVersion") != SPEC_VERSION:
        errs.append("specVersion invalide")
    for v in doc.get("vulnerabilities", []):
        if not v.get("id"):
            errs.append("vuln sans id")
        a = v.get("analysis") or {}
        if a.get("state") not in STATE_ENUM:
            errs.append(f"state invalide: {a.get('state')}")
        if a.get("state") == "not_affected" and a.get("justification") not in JUSTIFICATION_ENUM:
            errs.append(f"justification manquante/invalide pour {v.get('id')}")
        for r in (a.get("response") or []):
            if r not in RESPONSE_ENUM:
                errs.append(f"response invalide: {r}")
        for rt in v.get("ratings", []):
            if rt.get("severity") and rt["severity"] not in SEVERITY_ENUM:
                errs.append(f"severity invalide: {rt['severity']}")
            if rt.get("method") and rt["method"] not in {
                    "CVSSv2", "CVSSv3", "CVSSv31", "CVSSv4", "OWASP", "SSVC", "other"}:
                errs.append(f"method invalide: {rt['method']}")
    return (not errs, errs)


def to_json(doc, indent=2):
    return json.dumps(doc, ensure_ascii=False, indent=indent)


if __name__ == "__main__":
    sample = [
        {"cve": "CVE-2024-3094", "severity": "Critical", "cvss": 10.0, "epss": 0.94,
         "kev": True, "package": "xz-utils", "ecosystem": "deb", "agents": 4},
        {"cve": "CVE-2023-4863", "severity": "High", "cvss": 8.8, "epss": 0.71,
         "package": "libwebp", "agents": 3},
        {"cve": "CVE-2021-9999", "severity": "Medium", "cvss": 5.3, "epss": 0.02,
         "package": "demo", "agents": 1, "state": "not_affected",
         "justification": "code_not_reachable"},
    ]
    doc = build_vex(sample, subject_name="Tenant Défense", tool_version="4.28.0")
    ok, errs = validate(doc)
    print(to_json(doc))
    print(f"\nvalid={ok} errors={errs}", file=__import__("sys").stderr)
