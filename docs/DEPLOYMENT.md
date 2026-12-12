# Déploiement — SENTINEL-AGENTIC-SOC

Procédure industrialisée de déploiement de la plateforme sur une VM dédiée.

## 1. Pré-requis

| Élément | Minimum | Recommandé |
|---|---|---|
| OS | Ubuntu 22.04 / Debian 11 | Ubuntu 24.04 / Debian 12 |
| vCPU | 4 | 8 |
| RAM | 8 Go | 16 Go |
| Disque | 50 Go | 100 Go SSD |
| Réseau | sortant (paquets) | + entrant 443 (console) |

Ports exposés : **443** (console + dashboard), **1514/1515** (agents), **55000**
(API manager, restreinte par `ADMIN_CIDR`). SSH **22** restreint par `ADMIN_CIDR`.

## 2. Récupération

```bash
git clone https://github.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC.git
cd SENTINEL-AGENTIC-SOC
```

## 3. Configuration (optionnelle)

```bash
cp config/sentinel-soc.conf.example sentinel-soc.conf
nano sentinel-soc.conf
```
Variables les plus utiles : `SIEM_FQDN`, `MULTI_TENANT`, `TENANTS`, `AI_PROVIDER`,
`ADMIN_CIDR`. Un fichier vide = installation complète avec les défauts.

## 4. Lancement

```bash
sudo ./bootstrap.sh                      # défauts
sudo ./bootstrap.sh -c sentinel-soc.conf # config personnalisée
```

Options utiles (transmises à l'installateur) :

| Option | Effet |
|---|---|
| `--dry-run` | contrôle des prérequis + plan, sans rien modifier |
| `--force` | rejoue les phases déjà terminées |
| `--only p1,p2` | n'exécute que ces phases |
| `--skip p1,p2` | ignore ces phases |
| `-y` | aucune confirmation interactive |

## 5. Phases

L'installation est découpée en phases idempotentes, reprises automatiquement en
cas d'interruption. Liste : `sudo sentinel-soc phases`. Principales :

`preflight → wazuh (indexer/manager/dashboard) → reverse_proxy → brand/rebrand →
ai_engine → ai_pipeline → ai_copilot → ai_reports → rule_sync → vuln_detector →
trivy_scanner → soar → pentest → soc_modules → console → agent_kit → firewall →
ops → autolock → healthcheck`.

Déploiement ciblé (ex. ne régénérer que la console) :
```bash
sudo ./install/sentinel-agentic-soc-install.sh --only console --force
```

## 6. Validation post-déploiement

```bash
sudo sentinel-soc status
sudo sentinel-soc healthcheck
sudo /var/ossec/bin/wazuh-control status      # démons Wazuh "is running"
```
Accès :
- Console SOC : `https://<SIEM_FQDN>/console/`
- Dashboard : `https://<SIEM_FQDN>/`
- Identifiant admin : `admin` / `sudo sentinel-soc show-password admin`

## 7. Mise à jour

Récupérez la nouvelle version du dépôt et relancez l'installateur (idempotent) :
```bash
git pull
sudo ./bootstrap.sh --force
```
Le CLI `sentinel-soc` se resynchronise automatiquement sur la nouvelle version.
