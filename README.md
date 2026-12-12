<div align="center">

# SENTINEL-AGENTIC-SOC

**Plateforme SOC agentique, souveraine et white-label — tout-en-un.**

SIEM + XDR + SOAR + détection de vulnérabilités + triage par IA + multi-tenant,
déployés sur une seule VM par un installateur idempotent, sans Docker.

</div>

---

## Qu'est-ce que c'est ?

SENTINEL-AGENTIC-SOC est une plateforme de sécurité opérationnelle complète,
bâtie sur **Wazuh 4.14** (SIEM/XDR) et **OpenSearch** (indexeur + dashboards),
entièrement rebrandée et augmentée de capacités agentiques :

- **Triage par IA** — chaque alerte est analysée, contextualisée et priorisée par un moteur IA local (Ollama) ou distant (OpenAI/Anthropic compatible).
- **Copilot SOC** — posez vos questions en langage naturel ; le copilot génère la requête, interroge l'indexeur et répond (avec audit du plan).
- **SOAR agentique** — réponse orchestrée (blocage d'IP, isolation d'hôte, désactivation de compte) avec approbation humaine, 4-eyes et SLA.
- **Détection de vulnérabilités avancée** — détecteur natif Wazuh (chaque poste) + Trivy (conteneurs & dépendances), priorisation par **risque réel** (CVSS × EPSS × KEV).
- **Détection-as-code** — règles **Sigma** (type SigmaHQ) et **YARA** (CRUD, import, génération de règles de corrélation depuis des logs bruts, absorption depuis des sources tierces).
- **Multi-tenant** — cloisonnement MSSP par RBAC/DLS : un tenant = un groupe d'agents, isolation des données, rapport IA par tenant.
- **Conformité** — contrôles NIST, PCI-DSS, ISO 27001/27002 évalués sur preuves réelles.
- **Console unifiée** — une interface SOC unique (SOAR, incidents, threat intel, playbooks, hunting, vulnérabilités, pentest/BAS, tenants, conformité, rapports).
- **White-label complet** — marque, thème, console, et jusqu'au GRUB/Plymouth/MOTD de l'OS.

Le tout est livré comme **un seul script Bash idempotent** (stdlib Python uniquement,
aucune dépendance exotique) qui embarque les modules, la console et le kit d'agents.

---

## Déploiement all-in-one

### Pré-requis
- **OS** : Ubuntu 22.04 / 24.04 ou Debian 11 / 12 (VM dédiée).
- **Ressources** : 8 Go RAM, 4 vCPU, 50 Go disque (minimum).
- **Accès** : root/sudo, et un accès réseau sortant (installation des paquets Wazuh/OpenSearch).

### Option A — en une commande (recommandé)
```bash
git clone https://github.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC.git
cd SENTINEL-AGENTIC-SOC
sudo ./bootstrap.sh
```

### Option B — avec configuration personnalisée
```bash
cp config/sentinel-soc.conf.example sentinel-soc.conf
# éditez sentinel-soc.conf (FQDN, multi-tenant, IA, etc.)
sudo ./bootstrap.sh -c sentinel-soc.conf
```

### Option C — bootstrap distant (sans cloner)
```bash
curl -fsSL https://raw.githubusercontent.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC/main/bootstrap.sh | sudo bash
```

L'installation est **idempotente** : relancer `bootstrap.sh` reprend là où elle
s'est arrêtée. Durée typique : 15–30 min (selon le réseau et le tirage du modèle IA).

> Voir [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) pour la procédure détaillée, les
> phases, et le déploiement ciblé (`--only`, `--dry-run`).

---

## Après l'installation

- **Console SOC** : `https://<SIEM_FQDN>/console/`
- **Dashboard SIEM** : `https://<SIEM_FQDN>/`
- **Mots de passe** générés : `sudo sentinel-soc show-password admin` (et `wazuh`, `wazuh-wui`…)

```bash
sudo sentinel-soc status        # état des services et du pipeline
sudo sentinel-soc healthcheck   # contrôles de santé (dont test IA et isolation multi-tenant)
```

---

## Exploitation (CLI `sentinel-soc`)

| Commande | Rôle |
|---|---|
| `status` / `healthcheck` | état synthétique / contrôles de santé |
| `set-address <fqdn-ou-ip>` | change l'adresse publiée et l'applique partout |
| `tenant-add <id> --name "Nom"` / `tenant-list` / `tenant-del <id>` | gestion des tenants |
| `scan-now` | scan de vulnérabilités Trivy immédiat |
| `rule-sync` | absorbe les règles Sigma/YARA des sources tierces activées |
| `agent-build` / `agent-cmds` | construit / affiche les commandes d'enrôlement d'agents |
| `resync-api-password` | réaligne les comptes API Wazuh + dashboard sur les secrets stockés |
| `soar-list` / `soar-approve <id>` / `soar-deny <id>` | file d'approbation SOAR |
| `pentest-run` / `pentest-report` | validation de détection (BAS) |
| `backup` | sauvegarde immédiate de la configuration |

> Référence complète : [`docs/OPERATIONS.md`](docs/OPERATIONS.md).

---

## Tenants & agents (MSSP)

Un **tenant** représente un client/une entité et peut accueillir **autant de PC et
serveurs que nécessaire**. Chaque tenant correspond à un groupe d'agents
`tenant_<id>` et à une isolation DLS côté indexeur.

Provisionner depuis la console (onglet **Tenants**), puis enrôler chaque machine
dans le groupe du tenant :

```powershell
# Windows
.\install.ps1 -Manager '<SIEM_FQDN>' -Group 'tenant_<id>'
```
```bash
# Linux (.deb rebrandé)
sudo WAZUH_MANAGER='<SIEM_FQDN>' WAZUH_AGENT_GROUP='tenant_<id>' dpkg -i sentinel-agentic-soc-agent_*.deb
```

Toutes les alertes d'un agent sont automatiquement taguées et isolées sur son tenant.

---

## Architecture

```
          ┌───────────────────────────── VM unique (Ubuntu/Debian) ─────────────────────────────┐
 Agents → │  wazuh-manager ──► analysisd ──► indexeur OpenSearch ──► dashboards (rebrandés)       │
 (parc)   │        │                 │                                                            │
          │        └─► spool IA ─► moteur IA (triage) ─► règles 100900+ ─► alertes enrichies      │
          │  Console unifiée (:443/console) ─ SOAR ─ modules SOC ─ copilot ─ rapports IA          │
          │  Trivy (vuln) ─ pentest/BAS ─ multi-tenant RBAC/DLS ─ white-label OS                  │
          └─────────────────────────────────────────────────────────────────────────────────────┘
```

> Détails : [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Dépannage

Les incidents fréquents (pare-feu/SSH, API Wazuh désalignée, mapping d'index,
manager qui ne démarre pas) et leurs correctifs sont documentés dans
[`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md).

---

## Licence & attribution

SENTINEL-AGENTIC-SOC s'appuie sur des logiciels libres (Wazuh, OpenSearch, Trivy…)
sous leurs licences respectives — voir [`NOTICE`](NOTICE). Les scripts de
déploiement et d'industrialisation de ce dépôt sont distribués selon la
[`LICENSE`](LICENSE). Vérifiez la compatibilité des licences avant toute
redistribution commerciale.

© Optimium Nexus LLC — SENTINEL-AGENTIC-SOC.
