# Exploitation — SENTINEL-AGENTIC-SOC

Toute l'exploitation passe par la CLI `sentinel-soc` (copie idempotente de
l'installateur, resynchronisée à chaque déploiement) et par la console web.

## État & santé
```bash
sudo sentinel-soc status          # services + pipeline
sudo sentinel-soc healthcheck     # contrôles de bout en bout (IA, isolation tenant, API)
sudo sentinel-soc show-password admin   # n'imprime QUE le mot de passe (logs sur stderr)
```

## Adresse de la plateforme
```bash
sudo sentinel-soc set-address 192.168.11.200   # IP ou FQDN : met à jour cert, nginx, /etc/hosts, ai.env
```
Les agents déjà enrôlés pointent vers l'ancienne adresse : gardez-la routable ou
re-pointez-les (`<address>` dans leur `ossec.conf`).

## Tenants (MSSP)
```bash
sudo sentinel-soc tenant-add clinique-a --name "Clinique A"
sudo sentinel-soc tenant-list
sudo sentinel-soc tenant-del clinique-a
```
Ou via la console (onglet **Tenants → Provisionner**), qui crée le rôle DLS, le
groupe d'agents, le compte de rapport et affiche les commandes d'enrôlement.

## Agents
```bash
sudo sentinel-soc agent-build        # construit les paquets rebrandés (deb/rpm/win/mac/unix)
sudo sentinel-soc agent-cmds         # commandes d'enrôlement prêtes à l'emploi
```
Les paquets atterrissent dans `/opt/sentinel-soc/agents/dist/`.

## Vulnérabilités
```bash
sudo sentinel-soc scan-now           # scan Trivy immédiat (ou bouton « Scan Trivy immédiat » dans la console)
```
Scoring automatique CVSS × EPSS × KEV, priorisation P1–P4, corrélation menace.

## Règles (détection-as-code)
- Import manuel : console **Hunting** → coller / uploader / dossier serveur.
- Génération depuis logs bruts : console **Hunting → Générateur de règle de corrélation**.
- Absorption externe (SigmaHQ…) : activez `RULE_SYNC_ENABLED=true`, éditez
  `/etc/sentinel-soc/rule-sources.tsv`, puis `sudo sentinel-soc rule-sync`.

## SOAR (réponse)
```bash
sudo sentinel-soc soar-list          # actions en attente d'approbation
sudo sentinel-soc soar-approve <id>  # approuver (4-eyes si high-risk)
sudo sentinel-soc soar-deny <id>
sudo sentinel-soc soar-history
```

## Pentest / BAS
```bash
sudo sentinel-soc pentest-run        # validation de détection (+ scan actif si autorisé)
sudo sentinel-soc pentest-report
```

## Sauvegarde
```bash
sudo sentinel-soc backup             # sauvegarde immédiate de la configuration
```

## Verrouillage
```bash
sudo sentinel-soc lock               # verrou léger des consoles web
sudo sentinel-soc poc-lock           # verrouillage total (web + OS + arrêt services)
sudo sentinel-soc unlock [CODE]
sudo sentinel-soc lock-status
```

## Maintenance des comptes API
```bash
sudo sentinel-soc resync-api-password  # réaligne wazuh/wazuh-wui + dashboard sur les secrets stockés
```
