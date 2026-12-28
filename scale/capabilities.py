#!/usr/bin/env python3
"""SENTINEL-AGENTIC-SOC — Scale edition · registre des capacites (Couche 0-5).

L'edition Scale introduit l'architecture en couches par CAPACITES ACTIVABLES,
toutes desactivees par defaut. Rien ici ne remplace la plateforme mono-VM : on
ajoute des briques, dans l'ordre de ROI, sans jamais casser le chemin existant.

Chaque capacite declare :
  - layer   : la couche (0..5) ;
  - flag    : la variable de conf qui l'active (defaut false) ;
  - backend : option de backend (mono-VM par defaut, scale-out optionnel) ;
  - status  : 'ga' (livre et teste), 'beta', ou 'planned' (cadre pose, add-on a
              deployer avec l'infrastructure correspondante).

Ce module lit la configuration (variables d'env chargees depuis scale.env /
sentinel-soc.conf) et expose l'etat des capacites pour la CLI et la console.
"""
import os

# layer, key, flag, default_backend, backends, status, resume
CAPABILITIES = [
    # ---- Couche 0 : Ingestion fabric -> normalisation -> bus semantique
    dict(layer=0, key="bus", flag="SCALE_BUS_ENABLED",
         backend_flag="BUS_BACKEND", default_backend="file",
         backends=["file", "kafka", "redpanda"], status="ga",
         name="Bus semantique (DLQ, replay, topics par tenant)",
         roi=1,
         detail="Journaux append-only segmentes stdlib par defaut ; bascule "
                "Kafka/Redpanda sans changement de code applicatif."),
    dict(layer=0, key="ocsf", flag="SCALE_OCSF_ENABLED",
         backend_flag=None, default_backend="builtin", backends=["builtin"],
         status="ga", roi=1,
         name="Normalisation OCSF-lite",
         detail="Enveloppe inspiree d'OCSF au-dessus des alertes Wazuh ; "
                "document original conserve."),
    dict(layer=0, key="connectors", flag="SCALE_CONNECTORS_ENABLED",
         backend_flag=None, default_backend="builtin",
         backends=["builtin"], status="ga", roi=1,
         name="Connecteurs multi-source (EDR/cloud/identite/SaaS)",
         detail="Adaptateurs CloudTrail, Entra ID, Okta, Google Workspace, "
                "Microsoft 365, CrowdStrike (+ Wazuh canonique) vers la meme OCSF-lite : "
                "toutes les sources convergent vers le bus et le pipeline de "
                "detection ATT&CK. Source inconnue -> DLQ."),
    # ---- Couche 1 : Operational ontology (graphe + memoire + CTI)
    dict(layer=1, key="cti", flag="SCALE_CTI_ENABLED",
         backend_flag="CTI_BACKEND", default_backend="builtin",
         backends=["builtin", "opencti", "misp"], status="beta", roi=2,
         name="Threat intelligence (CTI)",
         detail="Enrichissement IOC local par defaut ; connecteur OpenCTI/MISP "
                "en option pour la correlation TTP/MITRE."),
    dict(layer=1, key="memory", flag="SCALE_MEMORY_ENABLED",
         backend_flag="MEMORY_BACKEND", default_backend="file",
         backends=["file", "qdrant"], status="beta", roi=2,
         name="Memoire vectorielle (RAG copilot)",
         detail="Index vectoriel fichier (cosinus) pour le RAG du copilot ; "
                "bascule Qdrant a l'echelle."),
    dict(layer=1, key="graph", flag="SCALE_GRAPH_ENABLED",
         backend_flag="GRAPH_BACKEND", default_backend="none",
         backends=["none", "neo4j"], status="planned", roi=4,
         name="Ontologie graphe (Asset/Identity/Threat/Incident)",
         detail="Requetes de correlation sur index par defaut ; Neo4j quand un "
                "grand compte finance le graphe."),
    # ---- Couche 2 : Cognitive agent mesh
    dict(layer=2, key="agent_mesh", flag="SCALE_AGENT_MESH_ENABLED",
         backend_flag="AGENT_MESH_BACKEND", default_backend="builtin",
         backends=["builtin", "langgraph"], status="planned", roi=4,
         name="Maillage d'agents (Triage/Correlation/Hunting/Response)",
         detail="Moteur IA mono-process par defaut ; orchestration LangGraph "
                "multi-agents en option."),
    # ---- Couche 3 : Mission runtime
    dict(layer=3, key="workflows", flag="SCALE_WORKFLOWS_ENABLED",
         backend_flag="WORKFLOWS_BACKEND", default_backend="systemd",
         backends=["systemd", "temporal"], status="planned", roi=4,
         name="Workflows durables (Saga, audit trail)",
         detail="Path-units systemd + file SOAR par defaut ; Temporal pour les "
                "workflows longue duree distribues."),
    # ---- Couche 4 : SaaS fabric (IAM / secrets)
    dict(layer=4, key="iam", flag="SCALE_IAM_ENABLED",
         backend_flag="IAM_BACKEND", default_backend="builtin",
         backends=["builtin", "keycloak"], status="planned", roi=3,
         name="IAM / RBAC / SSO",
         detail="Comptes indexeur + RBAC par defaut ; Keycloak (SSO) a l'echelle "
                "MSSP multi-operateurs."),
    dict(layer=4, key="secrets", flag="SCALE_SECRETS_ENABLED",
         backend_flag="SECRETS_BACKEND", default_backend="file",
         backends=["file", "vault"], status="planned", roi=3,
         name="Secrets / PKI",
         detail="Secrets fichiers 0600 + PKI interne par defaut ; HashiCorp Vault "
                "en option."),
    # ---- Couche 5 : Reporting & delivery (deja GA dans le coeur)
    dict(layer=5, key="reporting", flag="SCALE_REPORTING_ENABLED",
         backend_flag=None, default_backend="builtin", backends=["builtin"],
         status="ga", roi=1,
         name="Reporting IA (executif + technique par tenant)",
         detail="Deja livre dans la plateforme coeur ; liste ici pour la "
                "completude de la carte des couches."),
    dict(layer=5, key="notifications", flag="SCALE_NOTIFY_ENABLED",
         backend_flag="NOTIFY_CHANNELS", default_backend="email",
         backends=["email", "slack", "teams", "telegram", "whatsapp"],
         status="beta", roi=2,
         name="Notifications multi-canal",
         detail="E-mail par defaut ; webhooks Slack/Teams/Telegram en option."),
]

LAYER_NAMES = {
    0: "Couche 0 — Ingestion & bus semantique",
    1: "Couche 1 — Ontologie operationnelle",
    2: "Couche 2 — Maillage d'agents cognitifs",
    3: "Couche 3 — Runtime de mission",
    4: "Couche 4 — Fabric SaaS (IAM/secrets)",
    5: "Couche 5 — Reporting & delivery",
}


def _truthy(v):
    return str(v).strip().lower() in ("1", "true", "yes", "on")


def resolve(env=None):
    """Retourne l'etat resolu de chaque capacite depuis l'environnement."""
    env = env or os.environ
    master = _truthy(env.get("SCALE_ENABLED", "false"))
    out = []
    for cap in CAPABILITIES:
        enabled = master and _truthy(env.get(cap["flag"], "false"))
        backend = cap["default_backend"]
        if cap.get("backend_flag"):
            backend = env.get(cap["backend_flag"], cap["default_backend"]) or cap["default_backend"]
        out.append({**cap, "enabled": enabled, "active_backend": backend,
                    "master": master})
    return out


def summary_rows(env=None):
    """Lignes (layer, name, status, enabled, backend) triees par couche puis ROI."""
    rows = resolve(env)
    rows.sort(key=lambda c: (c["layer"], c["roi"], c["key"]))
    return rows


if __name__ == "__main__":
    import json
    print(json.dumps(summary_rows(), indent=2, ensure_ascii=False, default=str))
