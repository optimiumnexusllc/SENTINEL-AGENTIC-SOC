#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Scale edition · connecteurs d'ingestion multi-source.

Le pont historique (sentinel_bus_bridge) n'ingere que des alertes Wazuh. Un SOC
managé corrèle bien au-dela : EDR, cloud, identité. Ce module est la couche
d'ADAPTATION : il mappe un evenement d'une source tierce vers la MEME enveloppe
OCSF-lite que `sentinel_ocsf.normalize` (Wazuh), de sorte que toutes les sources
convergent vers le meme bus cloisonné par tenant, puis le meme pipeline de
detection (content/sentinel_detections.enrich) et de playbooks.

Sources prises en charge (schemas JSON reels) :
  - wazuh       : delegue a sentinel_ocsf.normalize (canonique) ;
  - cloudtrail  : AWS CloudTrail (plan de controle cloud, identite/API) ;
  - entra_id    : Microsoft Entra ID / Azure AD — journaux de connexion ;
  - crowdstrike : CrowdStrike Falcon — DetectionSummaryEvent (EDR endpoint) ;
  - okta, google_workspace, microsoft365 : identité / collaboration SaaS ;
  - cloudflare  : bordure — WAF/firewall, rate limit, L7 DDoS, Zero Trust Access ;
  - github      : journal d'audit Enterprise — VCS/CI-CD, supply-chain logicielle ;
  - proofpoint  : securite email (TAP) — hameconnage piece jointe/lien (sous-technique).

Principes : fonctions PURES, stdlib uniquement, deterministes (aucun effet). Le
document source est conserve sous "raw" (enrichir, jamais appauvrir). Une source
inconnue ou un evenement illisible leve ValueError — a charge de l'appelant de le
router en DLQ (jamais perdre, jamais bloquer).
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import sentinel_ocsf as ocsf  # noqa: E402

PRODUCT = "SENTINEL-AGENTIC-SOC"
VENDOR = "Optimium Nexus"
SOURCES = ("wazuh", "cloudtrail", "entra_id", "crowdstrike", "okta", "google_workspace", "microsoft365", "cloudflare", "github", "proofpoint")

# Libelle de severite -> OCSF severity_id (1 Informational .. 6 Critical).
_SEV_LABEL = {
    "info": 1, "informational": 1, "low": 3, "medium": 4, "moderate": 4,
    "high": 5, "critical": 6, "severe": 6,
}


def _sev(label, default=4):
    return _SEV_LABEL.get(str(label).strip().lower(), default)


def _dedupe_observables(pairs):
    """[(type, value), ...] -> observables OCSF dedupliquees, ordre stable."""
    seen, out = set(), []
    for kind, value in pairs:
        if value in (None, ""):
            continue
        item = (kind, str(value)[:256])
        if item not in seen:
            seen.add(item)
            out.append({"type": item[0], "value": item[1]})
    return out


def _envelope(family, *, severity_id, time, message, feature, tenant, raw,
              mitre=None, tactic=None, rule_id=None, level=None,
              device=None, observables=None):
    """Construit l'enveloppe OCSF-lite — MEME schema que sentinel_ocsf.normalize."""
    class_uid, class_name = ocsf.CLASS.get(family, ocsf.CLASS["security"])
    return {
        "class_uid": class_uid,
        "class_name": class_name,
        "family": family,
        "severity_id": severity_id,
        "time": time,
        "time_ms": ocsf._ts_ms(time),
        "message": message,
        "finding": {"rule_id": rule_id, "level": level, "mitre": mitre, "tactic": tactic},
        "device": device or {"hostname": None, "uid": None, "ip": None},
        "observables": observables or [],
        "metadata": {
            "product": {"name": PRODUCT, "vendor_name": VENDOR, "feature": feature},
            "version": "ocsf-lite/1.0",
        },
        "tenant": tenant,
        "raw": raw,
    }


def _tenant(event, keys, default):
    """Premier identifiant de tenant non vide parmi `keys`, sinon `default`."""
    override = event.get("sentinel_tenant")
    if isinstance(override, str) and override.strip():
        return override.strip().lower()
    for k in keys:
        v = event.get(k)
        if isinstance(v, str) and v.strip():
            return v.strip().lower()
    return str(default).lower()


# --------------------------------------------------------------------------
# AWS CloudTrail — plan de controle (identite/API). eventName -> (famille, ATT&CK).
# Techniques restreintes au catalogue de detection (content/sentinel_detections).
_CLOUDTRAIL = {
    "CreateUser": ("authentication", "T1136", "TA0003", "high"),
    "CreateAccessKey": ("authentication", "T1136", "TA0003", "high"),
    "CreateLoginProfile": ("authentication", "T1136", "TA0003", "high"),
    "StopLogging": ("detection", "T1562", "TA0005", "high"),
    "DeleteTrail": ("detection", "T1562", "TA0005", "high"),
    "DeleteFlowLogs": ("detection", "T1562", "TA0005", "high"),
    "GetSecretValue": ("authentication", "T1552", "TA0006", "medium"),
    "BatchGetSecretValue": ("authentication", "T1552", "TA0006", "high"),
    "DeleteBucket": ("file", "T1485", "TA0040", "critical"),
    "DeleteDBInstance": ("file", "T1485", "TA0040", "critical"),
    "AuthorizeSecurityGroupIngress": ("network", "T1562", "TA0005", "medium"),
}


def from_cloudtrail(event, default_tenant="default"):
    if not isinstance(event, dict) or "eventName" not in event:
        raise ValueError("evenement CloudTrail invalide")
    name = str(event.get("eventName"))
    err = event.get("errorCode")
    if name == "ConsoleLogin":
        failed = str(_result(event)).lower() == "failure" or err
        fam, mitre, tactic, sev = (
            ("authentication", "T1110", "TA0006", "high") if failed
            else ("authentication", "T1078", "TA0001", "medium"))
    else:
        fam, mitre, tactic, sev = _CLOUDTRAIL.get(
            name, ("security", None, None, "low"))
    actor = ocsf._dig(event, "userIdentity.arn") or ocsf._dig(event, "userIdentity.userName")
    obs = _dedupe_observables([
        ("ip", event.get("sourceIPAddress")),
        ("user", actor),
        ("hostname", event.get("recipientAccountId")),
    ])
    msg = f"CloudTrail {name}" + (f" ({err})" if err else "")
    return _envelope(
        fam, severity_id=_sev(sev), time=event.get("eventTime"), message=msg,
        feature="AWS CloudTrail", tenant=_tenant(event, ("recipientAccountId",), default_tenant),
        raw=event, mitre=mitre, tactic=tactic, rule_id=name,
        device={"hostname": event.get("recipientAccountId"),
                "uid": event.get("awsRegion"), "ip": None},
        observables=obs)


def _result(event):
    re = event.get("responseElements")
    if isinstance(re, dict):
        return re.get("ConsoleLogin")
    return None


# --------------------------------------------------------------------------
# Microsoft Entra ID / Azure AD — journaux de connexion.
# Codes d'echec d'authentification classiques (invalid/locked/expired/MFA).
_ENTRA_FAIL = {50126, 50053, 50055, 50056, 50074, 50076}


def from_entra_id(event, default_tenant="default"):
    if not isinstance(event, dict) or "userPrincipalName" not in event:
        raise ValueError("evenement Entra ID invalide")
    code = ocsf._dig(event, "status.errorCode")
    try:
        code = int(code)
    except (TypeError, ValueError):
        code = None
    risky = str(event.get("riskState", "")).lower() in ("atrisk", "confirmed")
    if code in _ENTRA_FAIL:
        mitre, tactic, sev = "T1110", "TA0006", "high"
        msg = "Entra ID: echec d'authentification"
    elif risky:
        mitre, tactic, sev = "T1078", "TA0001", "high"
        msg = "Entra ID: connexion a risque (compte valide)"
    else:
        mitre, tactic, sev = None, None, "info"
        msg = "Entra ID: connexion"
    obs = _dedupe_observables([
        ("ip", event.get("ipAddress")),
        ("user", event.get("userPrincipalName")),
    ])
    return _envelope(
        "authentication", severity_id=_sev(sev), time=event.get("createdDateTime"),
        message=msg, feature="Microsoft Entra ID",
        tenant=_tenant(event, ("resourceTenantId", "homeTenantId"), default_tenant),
        raw=event, mitre=mitre, tactic=tactic, rule_id=event.get("appId") or "signin",
        device={"hostname": event.get("appDisplayName"), "uid": None, "ip": event.get("ipAddress")},
        observables=obs)


# --------------------------------------------------------------------------
# CrowdStrike Falcon — DetectionSummaryEvent. Porte directement la technique ATT&CK.
_CS_SEV = {1: "info", 2: "low", 3: "medium", 4: "high", 5: "critical"}


def from_crowdstrike(event, default_tenant="default"):
    if not isinstance(event, dict):
        raise ValueError("evenement CrowdStrike invalide")
    body = event.get("event") if isinstance(event.get("event"), dict) else event
    if "DetectName" not in body and "TechniqueId" not in body and "Technique" not in body:
        raise ValueError("evenement CrowdStrike invalide")
    technique = body.get("TechniqueId") or body.get("Technique")
    mitre = str(technique).strip() if technique else None
    sev_label = body.get("SeverityName") or _CS_SEV.get(body.get("Severity"), "medium")
    obs = _dedupe_observables([
        ("ip", body.get("LocalIP")),
        ("hostname", body.get("ComputerName")),
        ("user", body.get("UserName")),
        ("hash", body.get("SHA256HashData")),
        ("file", body.get("FileName") or body.get("FilePath")),
    ])
    msg = f"CrowdStrike: {body.get('DetectName') or body.get('DetectDescription') or 'detection'}"
    ts = (body.get("timestamp") or ocsf._dig(event, "metadata.eventCreationTime")
          or body.get("ProcessStartTime"))
    return _envelope(
        "detection", severity_id=_sev(sev_label), time=ts,
        message=msg, feature="CrowdStrike Falcon",
        tenant=_tenant(body, ("cid",), default_tenant), raw=event,
        mitre=mitre, tactic=body.get("Tactic"), rule_id=body.get("DetectId") or body.get("DetectName"),
        device={"hostname": body.get("ComputerName"), "uid": body.get("AgentIdString"),
                "ip": body.get("LocalIP")},
        observables=obs)


# --------------------------------------------------------------------------
# Okta — System Log (fournisseur d'identite). eventType -> (famille, ATT&CK).
# Techniques restreintes au catalogue de detection (invariant 0 lacune preserve).
_OKTA = {
    "user.account.lock": ("authentication", "T1110", "TA0006", "high"),
    "user.mfa.factor.deactivate": ("detection", "T1562", "TA0005", "high"),
    "user.mfa.factor.reset_all": ("detection", "T1562", "TA0005", "high"),
    "policy.lifecycle.deactivate": ("detection", "T1562", "TA0005", "high"),
    "system.api_token.create": ("authentication", "T1552", "TA0006", "medium"),
    "user.lifecycle.create": ("authentication", "T1136", "TA0003", "high"),
    "user.account.privilege.grant": ("authentication", "T1136", "TA0003", "high"),
}


def from_okta(event, default_tenant="default"):
    if not isinstance(event, dict) or "eventType" not in event or "actor" not in event:
        raise ValueError("evenement Okta invalide")
    et = str(event.get("eventType"))
    outcome = str(ocsf._dig(event, "outcome.result") or "").upper()
    if et in _OKTA:
        fam, mitre, tactic, sev = _OKTA[et]
    elif et.startswith("user.authentication") or et == "user.session.start":
        fam, mitre, tactic, sev = (
            ("authentication", "T1110", "TA0006", "high") if outcome == "FAILURE"
            else ("authentication", "T1078", "TA0001", "medium"))
    else:
        fam, mitre, tactic, sev = "security", None, None, "low"
    actor = ocsf._dig(event, "actor.alternateId") or ocsf._dig(event, "actor.displayName")
    ip = ocsf._dig(event, "client.ipAddress")
    obs = _dedupe_observables([("ip", ip), ("user", actor)])
    return _envelope(
        fam, severity_id=_sev(sev), time=event.get("published"),
        message=f"Okta {et}" + (f" ({outcome})" if outcome else ""),
        feature="Okta", tenant=_tenant(event, ("orgId",), default_tenant), raw=event,
        mitre=mitre, tactic=tactic, rule_id=et,
        device={"hostname": None, "uid": None, "ip": ip}, observables=obs)


# --------------------------------------------------------------------------
# Google Workspace — Reports API (Admin/Login audit). events[].name -> ATT&CK.
_GWS = {
    "login_failure": ("authentication", "T1110", "TA0006", "high"),
    "login_success": ("authentication", "T1078", "TA0001", "medium"),
    "2sv_disable": ("detection", "T1562", "TA0005", "high"),
    "CREATE_USER": ("authentication", "T1136", "TA0003", "high"),
    "GRANT_ADMIN_PRIVILEGE": ("authentication", "T1136", "TA0003", "high"),
    "ADD_PRIVILEGE": ("authentication", "T1136", "TA0003", "high"),
}


def from_google_workspace(event, default_tenant="default"):
    events = event.get("events")
    if not isinstance(event, dict) or not isinstance(events, list) or "id" not in event:
        raise ValueError("evenement Google Workspace invalide")
    name = next((e.get("name") for e in events if isinstance(e, dict) and e.get("name")), None)
    fam, mitre, tactic, sev = _GWS.get(name, ("security", None, None, "low"))
    actor = ocsf._dig(event, "actor.email")
    ip = event.get("ipAddress")
    app = ocsf._dig(event, "id.applicationName")
    obs = _dedupe_observables([("ip", ip), ("user", actor)])
    return _envelope(
        fam, severity_id=_sev(sev), time=ocsf._dig(event, "id.time"),
        message=f"Google Workspace {app}: {name or 'activite'}",
        feature="Google Workspace",
        tenant=_tenant(event, (), default_tenant) if "sentinel_tenant" in event
        else str(ocsf._dig(event, "id.customerId") or default_tenant).lower(),
        raw=event, mitre=mitre, tactic=tactic, rule_id=name or app,
        device={"hostname": app, "uid": None, "ip": ip}, observables=obs)


# --------------------------------------------------------------------------
# Microsoft 365 — Unified Audit Log (Exchange/SharePoint/AAD). Operation -> ATT&CK.
# Surface la collaboration/email : regles de transfert, telechargements, roles.
_M365 = {
    "New-InboxRule": ("email", "T1114", "TA0009", "high"),
    "Set-InboxRule": ("email", "T1114", "TA0009", "high"),
    "UpdateInboxRules": ("email", "T1114", "TA0009", "high"),
    "FileSyncDownloadedFull": ("cloud", "T1530", "TA0009", "high"),
    "FileDownloaded": ("cloud", "T1530", "TA0009", "medium"),
    "Add member to role.": ("authentication", "T1098", "TA0003", "high"),
    "Add-MailboxPermission": ("authentication", "T1098", "TA0003", "high"),
    "Consent to application.": ("authentication", "T1098", "TA0003", "high"),
    "Set-AdminAuditLogConfig": ("detection", "T1562", "TA0005", "high"),
    "UserLoginFailed": ("authentication", "T1110", "TA0006", "high"),
}


def from_microsoft365(event, default_tenant="default"):
    if not isinstance(event, dict) or "Operation" not in event or "Workload" not in event:
        raise ValueError("evenement Microsoft 365 invalide")
    op = str(event.get("Operation"))
    fam, mitre, tactic, sev = _M365.get(op, ("security", None, None, "low"))
    user = event.get("UserId")
    ip = event.get("ClientIP") or event.get("ClientIPAddress")
    obs = _dedupe_observables([("ip", ip), ("user", user)])
    status = event.get("ResultStatus")
    return _envelope(
        fam, severity_id=_sev(sev), time=event.get("CreationTime"),
        message=f"Microsoft 365 {event.get('Workload')}: {op}" + (f" ({status})" if status else ""),
        feature="Microsoft 365",
        tenant=_tenant(event, ("OrganizationId",), default_tenant), raw=event,
        mitre=mitre, tactic=tactic, rule_id=op,
        device={"hostname": event.get("Workload"), "uid": None, "ip": ip}, observables=obs)


# --------------------------------------------------------------------------
# Cloudflare — bordure (edge). Deux familles d'evenements :
#   * Security Events (WAF / firewall rules / rate limit / L7 DDoS / bot) :
#     tentatives d'exploitation ou de deni de service en peripherie ;
#   * Zero Trust Access : acces (autorise/refuse) aux applications internes
#     via ZTNA (services distants externes).
# Source WAF -> ATT&CK (techniques restreintes au catalogue de detection).
_CF_SOURCE = {
    "waf": ("network", "T1190", "TA0001", "high"),
    "firewallrules": ("network", "T1190", "TA0001", "high"),
    "firewallmanaged": ("network", "T1190", "TA0001", "high"),
    "l7ddos": ("network", "T1498", "TA0040", "high"),
    "ratelimit": ("network", "T1498", "TA0040", "medium"),
    "bic": ("network", "T1595", "TA0043", "medium"),
    "botfight": ("network", "T1595", "TA0043", "medium"),
    "sanitycheck": ("network", "T1595", "TA0043", "low"),
}
# Action Cloudflare qui BLOQUE/defie la requete (l'attaque a ete contree).
_CF_MITIGATED = {"block", "challenge", "jschallenge", "managed_challenge", "drop"}


def from_cloudflare(event, default_tenant="default"):
    if not isinstance(event, dict):
        raise ValueError("evenement Cloudflare invalide")
    # Zero Trust Access : acces applicatif (autorise/refuse) via ZTNA.
    if "AppDomain" in event and "Email" in event:
        allowed = bool(event.get("Allowed"))
        fam, mitre, tactic, sev = (
            ("authentication", None, None, "info") if allowed
            else ("authentication", "T1133", "TA0001", "medium"))
        user = event.get("Email")
        ip = event.get("IPAddress")
        app = event.get("AppDomain")
        obs = _dedupe_observables([("ip", ip), ("user", user), ("domain", app)])
        return _envelope(
            fam, severity_id=_sev(sev), time=event.get("CreatedAt"),
            message=f"Cloudflare Access {app}: {'autorise' if allowed else 'refuse'}",
            feature="Cloudflare Zero Trust",
            tenant=_tenant(event, ("AccountID", "account_id"), default_tenant), raw=event,
            mitre=mitre, tactic=tactic, rule_id="access_" + ("allow" if allowed else "deny"),
            device={"hostname": app, "uid": None, "ip": ip}, observables=obs)
    # Security Events (WAF / firewall / rate limit / DDoS / bot).
    if "Action" not in event or "Source" not in event:
        raise ValueError("evenement Cloudflare invalide")
    src = str(event.get("Source")).strip().lower()
    action = str(event.get("Action")).strip().lower()
    fam, mitre, tactic, sev = _CF_SOURCE.get(src, ("network", None, None, "low"))
    host = event.get("ClientRequestHost")
    path = event.get("ClientRequestPath")
    ip = event.get("ClientIP")
    ua = event.get("ClientRequestUserAgent")
    obs = _dedupe_observables([("ip", ip), ("hostname", host), ("url", path), ("user_agent", ua)])
    mitigated = action in _CF_MITIGATED
    return _envelope(
        fam, severity_id=_sev(sev), time=event.get("Datetime") or event.get("EdgeStartTimestamp"),
        message=f"Cloudflare {src}: {action}" + (" (contre)" if mitigated else "") + (f" {host or ''}{path or ''}".rstrip()),
        feature="Cloudflare WAF",
        tenant=_tenant(event, ("AccountID", "ZoneName", "account_id"), default_tenant), raw=event,
        mitre=mitre, tactic=tactic, rule_id=event.get("RuleId") or src,
        device={"hostname": host, "uid": None, "ip": ip}, observables=obs)


# --------------------------------------------------------------------------
# GitHub Enterprise — journal d'audit (VCS / CI-CD / supply-chain). action -> ATT&CK.
# Couvre le detournement de la chaine d'approvisionnement logicielle : desactivation
# des garde-fous, creation de secrets/PAT, destruction de depot, export massif.
_GITHUB = {
    "protected_branch.destroy": ("detection", "T1562", "TA0005", "high"),
    "protected_branch.policy_override": ("detection", "T1562", "TA0005", "high"),
    "branch_protection_rule.destroy": ("detection", "T1562", "TA0005", "high"),
    "repo.disable_security_feature": ("detection", "T1562", "TA0005", "high"),
    "workflows.disable": ("detection", "T1562", "TA0005", "medium"),
    "org.add_member": ("authentication", "T1098", "TA0003", "high"),
    "team.add_member": ("authentication", "T1098", "TA0003", "medium"),
    "org.update_member": ("authentication", "T1098", "TA0003", "high"),
    "personal_access_token.create": ("authentication", "T1098", "TA0003", "medium"),
    "oauth_application.create": ("authentication", "T1098", "TA0003", "high"),
    "integration_installation.create": ("authentication", "T1098", "TA0003", "medium"),
    "repo.destroy": ("file", "T1485", "TA0040", "critical"),
    "org.delete": ("file", "T1485", "TA0040", "critical"),
    "repo.download_zip": ("file", "T1213", "TA0009", "medium"),
    "repo.export": ("file", "T1213", "TA0009", "high"),
    "actions_secret.create": ("process", "T1195", "TA0001", "high"),
    "repository_secret.create": ("process", "T1195", "TA0001", "medium"),
    "workflow_run.created_by_fork": ("process", "T1195", "TA0001", "high"),
    "user.failed_login": ("authentication", "T1110", "TA0006", "high"),
    "account.failed_login": ("authentication", "T1110", "TA0006", "high"),
}


def from_github(event, default_tenant="default"):
    if not isinstance(event, dict) or "action" not in event or not isinstance(event.get("actor"), str):
        raise ValueError("evenement GitHub invalide")
    action = str(event.get("action"))
    fam, mitre, tactic, sev = _GITHUB.get(action, ("security", None, None, "low"))
    actor = event.get("actor")
    ip = event.get("actor_ip")
    repo = event.get("repo") or event.get("repository")
    obs = _dedupe_observables([("ip", ip), ("user", actor), ("repo", repo)])
    return _envelope(
        fam, severity_id=_sev(sev),
        time=event.get("@timestamp") or event.get("created_at"),
        message=f"GitHub {action}" + (f" sur {repo}" if repo else ""),
        feature="GitHub Enterprise",
        tenant=_tenant(event, ("org", "business", "enterprise"), default_tenant), raw=event,
        mitre=mitre, tactic=tactic, rule_id=action,
        device={"hostname": repo, "uid": None, "ip": ip}, observables=obs)


# --------------------------------------------------------------------------
# Proofpoint TAP (Targeted Attack Protection) — securite email. Chaque message
# porte son VECTEUR de menace (piece jointe / lien / texte), ce qui permet un
# tag de SOUS-TECHNIQUE honnete par evenement : hameconnage piece jointe
# (T1566.001) vs lien (T1566.002). Sous-techniques presentes au catalogue.
_PP_CLASS_SEV = {"malware": "critical", "phish": "high", "impostor": "high", "spam": "low"}
_PP_CLASS_RANK = {"malware": 0, "phish": 1, "impostor": 2, "spam": 3}


def _pp_primary(threats):
    """Menace prioritaire d'un message : active d'abord, puis malware > phish >
    impostor > spam. None si aucune."""
    best_key, best = None, None
    for th in threats or []:
        if not isinstance(th, dict):
            continue
        active = str(th.get("threatStatus", "active")).lower() == "active"
        key = (0 if active else 1, _PP_CLASS_RANK.get(str(th.get("classification", "")).lower(), 9))
        if best_key is None or key < best_key:
            best_key, best = key, th
    return best


def from_proofpoint(event, default_tenant="default"):
    if not isinstance(event, dict) or not isinstance(event.get("threatsInfoMap"), list):
        raise ValueError("evenement Proofpoint invalide")
    th = _pp_primary(event.get("threatsInfoMap")) or {}
    cls = str(th.get("classification", "")).lower()
    ttype = str(th.get("threatType", "")).lower()
    # Sous-technique selon le VECTEUR porte par l'evenement (deterministe, honnete).
    if cls in ("", "spam"):
        mitre, tactic, sev = None, None, "low"
    elif ttype == "attachment":
        mitre, tactic, sev = "T1566.001", "TA0001", _PP_CLASS_SEV.get(cls, "high")
    elif ttype == "url":
        mitre, tactic, sev = "T1566.002", "TA0001", _PP_CLASS_SEV.get(cls, "high")
    else:  # texte seul (ex. impostor/BEC) : hameconnage generique
        mitre, tactic, sev = "T1566", "TA0001", _PP_CLASS_SEV.get(cls, "high")
    sender = event.get("sender") or event.get("fromAddress")
    ip = event.get("senderIP")
    recips = event.get("recipient")
    recip = recips[0] if isinstance(recips, list) and recips else recips
    obs = _dedupe_observables([("ip", ip), ("email", sender), ("email", recip)])
    subject = event.get("subject")
    return _envelope(
        "email", severity_id=_sev(sev), time=event.get("messageTime"),
        message=f"Proofpoint {cls or 'message'}" + (f"/{ttype}" if ttype else "")
        + (f": {subject}" if subject else ""),
        feature="Proofpoint TAP",
        tenant=_tenant(event, ("orgId", "cluster", "org"), default_tenant), raw=event,
        mitre=mitre, tactic=tactic, rule_id=cls or "clean",
        device={"hostname": None, "uid": None, "ip": ip}, observables=obs)


_ADAPTERS = {
    "cloudtrail": from_cloudtrail,
    "entra_id": from_entra_id,
    "crowdstrike": from_crowdstrike,
    "okta": from_okta,
    "google_workspace": from_google_workspace,
    "microsoft365": from_microsoft365,
    "cloudflare": from_cloudflare,
    "github": from_github,
    "proofpoint": from_proofpoint,
}


def detect_source(event):
    """Devine la source d'un evenement par ses champs signature. None si indecis."""
    if not isinstance(event, dict):
        return None
    if isinstance(event.get("rule"), dict) and "id" in event["rule"]:
        return "wazuh"
    if "eventName" in event and "eventSource" in event:
        return "cloudtrail"
    if "userPrincipalName" in event and "status" in event:
        return "entra_id"
    if "eventType" in event and "actor" in event:
        return "okta"
    if isinstance(event.get("events"), list) and "id" in event and "actor" in event:
        return "google_workspace"
    if "Operation" in event and "Workload" in event:
        return "microsoft365"
    if "AppDomain" in event and "Email" in event and "Allowed" in event:
        return "cloudflare"
    if "Action" in event and "Source" in event and ("ClientIP" in event or "RayID" in event or "RayName" in event):
        return "cloudflare"
    if "action" in event and isinstance(event.get("actor"), str) and ("@timestamp" in event or "org" in event or "repo" in event):
        return "github"
    if isinstance(event.get("threatsInfoMap"), list):
        return "proofpoint"
    body = event.get("event") if isinstance(event.get("event"), dict) else event
    if isinstance(body, dict) and ("DetectName" in body or "TechniqueId" in body):
        return "crowdstrike"
    return None


def normalize(event, source=None, default_tenant="default"):
    """Normalise un evenement (toute source) en enveloppe OCSF-lite. `source`
    force l'adaptateur ; sinon auto-detection. Leve ValueError si la source est
    inconnue ou l'evenement illisible."""
    src = (source or detect_source(event) or "").lower()
    if src == "wazuh":
        env = ocsf.normalize(event)
        if default_tenant != "default" and env.get("tenant") == "default":
            env["tenant"] = str(default_tenant).lower()
        return env
    adapter = _ADAPTERS.get(src)
    if adapter is None:
        raise ValueError(f"source inconnue: {src or '?'}")
    return adapter(event, default_tenant=default_tenant)


def ingest(events, source=None, default_tenant="default"):
    """Normalise un lot. Retourne (enveloppes, erreurs) — les evenements
    illisibles sont collectes, jamais levés (pour un routage DLQ par l'appelant)."""
    envelopes, errors = [], []
    for i, ev in enumerate(events):
        try:
            envelopes.append(normalize(ev, source=source, default_tenant=default_tenant))
        except ValueError as exc:
            errors.append({"index": i, "error": str(exc)})
    return envelopes, errors
