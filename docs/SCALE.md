# SENTINEL-AGENTIC-SOC — Édition Scale

> **Principe directeur : on n'écrit rien par-dessus la plateforme mono-VM, on ajoute des capacités activables.**
> La plateforme tout-en-un reste le produit phare (une VM, un script Bash, sans Docker). L'édition Scale introduit l'architecture en couches (Couche 0→5) **brique par brique, dans l'ordre de ROI**, chaque capacité **désactivée par défaut** et dotée d'un backend mono-VM qui bascule vers son équivalent distribué sans changer le code applicatif.

Cette approche évite le piège du *big-bang* : vous ne troquez pas votre avantage concurrentiel (déploiement MSSP trivial) contre une pile Kubernetes à exploiter. Vous activez une capacité quand un besoin — ou un client — la finance.

---

## La carte des couches

| Couche | Capacité | Backend par défaut (mono-VM) | Scale-out optionnel | ROI | État |
|---|---|---|---|---|---|
| **0** | **Bus sémantique** (DLQ, replay, topics/tenant) | fichier (journaux segmentés) | Kafka / Redpanda | ⭐ 1 | **GA** |
| **0** | **Normalisation OCSF-lite** | intégré | — | ⭐ 1 | **GA** |
| **0** | **Connecteurs multi-source** (CloudTrail, Entra ID, Okta, Google Workspace, Microsoft 365, CrowdStrike, Cloudflare, GitHub, Proofpoint) | adaptateurs intégrés | — | ⭐ 1 | **GA** |
| **0** | **Corrélateur multi-événements** (pulvérisation / devinette / bourrage d'identifiants) | fenêtre glissante par (tenant, IP) | — | ⭐ 1 | **GA** |
| 1 | Threat intelligence (CTI) | enrichissement local | OpenCTI / MISP | 2 | beta |
| 1 | Mémoire vectorielle (RAG copilot) | index fichier (cosinus) | Qdrant | 2 | beta |
| 1 | Ontologie graphe | requêtes sur index | Neo4j | 4 | planned |
| 2 | Maillage d'agents cognitifs | moteur IA mono-process | LangGraph | 4 | planned |
| 3 | Workflows durables (Saga) | path-units systemd + file SOAR | Temporal | 4 | planned |
| 4 | IAM / RBAC / SSO | comptes indexeur + RBAC | Keycloak | 3 | planned |
| 4 | Secrets / PKI | secrets fichiers + PKI interne | HashiCorp Vault | 3 | planned |
| 5 | Reporting IA (exécutif + technique) | intégré (déjà livré) | — | ⭐ 1 | **GA** |
| 5 | Notifications multi-canal | e-mail | Slack / Teams / Telegram | 2 | beta |

`GA` = livré et testé · `beta` = utilisable, en durcissement · `planned` = cadre posé, add-on à déployer avec l'infrastructure correspondante.

Visualisez l'état réel sur votre instance :

```bash
sentinel-scale status
```

---

## Couche 0 — le bus sémantique (livré)

Le seul **vrai manque structurel** de la plateforme était la résilience d'ingestion et le rejeu. La Couche 0 le comble, **stdlib-only**, donc active dès le mono-VM.

### Ce que vous obtenez

- **Journaux append-only segmentés** par topic, offsets monotones, **topics cloisonnés par tenant** (`events.<tenant>`).
- **Groupes de consommateurs** avec offsets commités sur disque → reprise exacte après redémarrage (le copilot, un futur agent de corrélation, un exporteur… consomment chacun à leur rythme).
- **DLQ** : toute alerte illisible ou non normalisable part dans `events.ingest.dlq` avec le motif d'erreur — jamais perdue, jamais bloquante.
- **Replay** : rejeu par plage de temps, par offset, ou **depuis la DLQ** (on corrige le décodeur, on rejoue).
- **Rétention** : compaction automatique par âge (timer quotidien).
- **Normalisation OCSF-lite** : chaque alerte Wazuh devient une enveloppe inspirée d'OCSF (famille, sévérité 1–6, observables IP/user/host/hash/CVE), le document original conservé sous `raw`.
- **Connecteurs multi-source** (10 sources) : au-delà de Wazuh, des adaptateurs mappent **AWS CloudTrail** (cloud/identité), **Microsoft Entra ID** et **Okta** (identité/IdP), **Google Workspace** et **Microsoft 365** (SaaS/email), **CrowdStrike Falcon** (EDR) **Cloudflare** (bordure — WAF/firewall, rate limit, L7 DDoS, Zero Trust Access) **GitHub Enterprise** (VCS/CI-CD, supply-chain) et **Proofpoint TAP** (sécurité email, granularité sous-technique T1566.001/.002) vers la **même enveloppe OCSF-lite** — donc le même bus, la même détection ATT&CK et les mêmes playbooks. Auto-détection de la source par signature ; source inconnue → DLQ.
- **Corrélateur multi-événements** (`sentinel_correlate.py`) : agrège les échecs d'authentification par (tenant, IP source) sur une fenêtre glissante et **dérive honnêtement la sous-technique** de force brute que l'agrégat prouve — `T1110.001` (devinette), `T1110.003` (pulvérisation), `T1110.004` (bourrage d'identifiants), et — en corrélant aussi les **succès** (`T1078`) — `T1078` (**compromission probable** : rafale d'échecs pour un compte **puis un succès** depuis la même IP). Un second motif, inter-tactique, dérive `T1041` (**exfiltration** après accès) : un gros volume sortant n'est **jamais** affirmé seul — une sauvegarde l'est aussi — mais seulement lorsque la fenêtre prouve, **sur le même hôte**, un **accès préalable** (compte valide `T1078` ou accès initial `TA0001`) **et** un **volume sortant cumulé** au-delà du seuil. Un troisième motif dérive `T1486` (**rançongiciel**) : le chiffrement de masse se signale par de **nombreux fichiers distincts** modifiés/chiffrés par un même hôte en peu de temps — un fichier seul ne prouve rien, seul le compte de fichiers distincts au-delà du seuil fait foi (il alimente le `high_risk`/RGPD art. 34 côté Vigie). Un quatrième motif dérive `T1490` (**inhibition de la restauration**) : la suppression de clichés (Volume Shadow Copies) et sauvegardes, précurseur du rançongiciel, détectée par **correspondance de phrase** sur la ligne de commande (`delete shadows`, `shadowcopy delete`, `wbadmin delete catalog`, `recoveryenabled no`…) — jamais sur un inventaire légitime (`vssadmin list shadows`) ; publiée avec `rule_id=ransomware`, elle renforce la réponse rançongiciel côté Vigie. Un cinquième motif, **chaîne persistance → escalade**, corrèle une **création/manipulation de compte** (`T1136`/`T1098`, TA0003) **puis une élévation** (`T1068`/`T1548`, TA0004) sur le **même compte** dans la fenêtre — un compte fraîchement créé qui obtient aussitôt des privilèges (schéma de porte dérobée « admin fantôme ») ; chaque signal seul reste silencieux. Un sixième motif dérive `T1021` (**déplacement latéral**, TA0008) : un **même compte** qui ouvre des sessions distantes (RDP/SSH/SMB) vers de **nombreux hôtes distincts** en peu de temps — on compte les hôtes distincts dans la fenêtre, une connexion isolée ou le même hôte répété ne déclenchant jamais. La détection dérivée est une enveloppe OCSF-lite identique → même bus, même enrichissement, même playbook. Cloisonné par tenant. CLI : `sentinel-scale connectors correlate <jsonl>`.
- **Boucle du bus fermée** : `sentinel-scale connectors detect` consomme chaque topic `events.<tenant>`, corrèle **par tenant** (détecteur dédié, jamais de mélange inter-tenant) et **publie les détections dérivées sur `detections.<tenant>`**. Offsets commités pour une reprise exacte ; les topics `events.<tenant>.dlq` et de sortie sont ignorés. C'est la chaîne complète **ingérer → normaliser → corréler → router**.
- **Pont bus → Vigie** (`sentinel_detection_forwarder.py`) : lit `detections.<tenant>` et **POST chaque détection sur l'API Vigie** (`POST /v1/ingest/detection`, rôle machine `ingest`) — elle devient un incident + plan SOAR dans le portail. Clé d'idempotence `"<tenant>:<offset>"` déterministe (livraison au-moins-une-fois rendue exactement-une-fois) ; l'offset n'avance que sur `2xx` (accepté) ou `404` (tenant inconnu, terminal), un échec transitoire (`5xx`/réseau) **bloque et retente** au passage suivant. Déployé en unité systemd one-shot déclenchée par timer (`scale/systemd/`), secret du client via OpenBao. C'est la **glue d'exécution** qui fait tourner la boucle inter-produits.

### Architecture

```
Wazuh · CloudTrail · Entra ID · Okta · Google Workspace · Microsoft 365 · CrowdStrike
   │  tail idempotent (Wazuh) / lot JSONL (connecteurs)
   ▼
sentinel_connectors.normalize  ──►  enveloppe OCSF-lite commune  ──►  bus: events.<tenant>
                                     │ (source inconnue / illisible)          │
                                     ▼                                        ▼
                              events.ingest.dlq        détection ATT&CK → playbooks · copilot · exporteurs
```

### Ingestion multi-source

```bash
sentinel-scale connectors sources                                   # wazuh, cloudtrail, entra_id, crowdstrike
sentinel-scale connectors normalize event.json --source cloudtrail  # aperçu d'une enveloppe
sentinel-scale connectors ingest falcon.jsonl --source crowdstrike  # publie sur events.<tenant>
```

Chaque adaptateur produit un `finding.mitre` : une alerte EDR, un événement CloudTrail de suppression de trace (`StopLogging` → T1562) ou un échec de connexion Entra ID (code 50126 → T1110) atteignent automatiquement la bibliothèque de détection et le playbook associé. **Le cloisonnement par tenant est préservé** (`events.<tenant>`) et prouvé par test d'intégration.

### Débit mesuré (pas promis)

Un acheteur SOCaaS demande « combien d'événements par seconde ? ». Le banc d'essai `sentinel-scale bench` mesure le débit **réel** en réutilisant le code de production (`sentinel_connectors` + `sentinel_bus`), jamais un faux chemin :

```bash
sentinel-scale bench --events 50000           # tableau lisible
sentinel-scale bench --events 50000 --json    # rapport structuré
sentinel-scale bench --events 50000 --fsync   # durabilité stricte (plus lent)
```

Le rapport mesure quatre étapes et **inclut toujours le matériel** (cœurs, backend, fsync) car les chiffres y sont **relatifs** :

| Étape | Bac à sable 2 cœurs, backend fichier, fsync off |
|---|---|
| Normalisation (multi-source) | ~140 000 ev/s (borné CPU) |
| Consommation | ~65 000 ev/s, **perte 0** |
| Publication (bus fichier) | ~2 600 ev/s · p50 ~0,35 ms · p99 ~0,9 ms |
| **Bout-en-bout** (normalise + publie) | **~2 500 ev/s** (≈ 200 M événements/jour / cellule) |

> ⚠️ **Honnêteté** : ces chiffres sont ceux d'un bac à sable 2 cœurs, **pas une promesse de production**. La **publication fichier** (fsync off) est le goulet d'étranglement ; un backend **Kafka/Redpanda** le lève sans changer le code applicatif, et la montée en charge est **horizontale** par cellules. La consommation sans perte (`loss=0`) est vérifiée à chaque exécution.

![Banc d'essai de débit d'ingestion](../vigie/docs/screenshots/bench.png)

### Activer

Dans `/etc/sentinel-soc/scale.env` (ou votre `sentinel-soc.conf`) :

```ini
SCALE_ENABLED=true
SCALE_BUS_ENABLED=true
SCALE_OCSF_ENABLED=true
BUS_BACKEND=file          # défaut mono-VM, aucune dépendance
```

Puis, depuis le dépôt :

```bash
sudo ./scale/install-scale.sh
```

L'installateur est **idempotent** : il déploie les modules dans `/opt/sentinel-soc/scale`, crée la CLI `sentinel-scale`, les répertoires de données (propriété `sentinel-ai`), et — si le bus est activé — enregistre les services `sentinel-scale-bridge` (pont d'ingestion) et `sentinel-scale-retention.timer`.

### Exploiter

```bash
sentinel-scale status                     # carte des capacités
sentinel-scale bus stats                  # topics, offsets, taille, lag, DLQ
sentinel-scale bus tail events.defense    # derniers événements d'un tenant
sentinel-scale bus dlq                    # messages empoisonnés + motif
sentinel-scale bus replay events.ingest.dlq --to events.defense   # rejouer la DLQ
sentinel-scale bus replay events.defense --since-min 60 --to events.defense.rehydrate
sentinel-scale bridge --once              # drainer une fois (diagnostic)
```

### Monter en charge (quand c'est justifié)

Le code applicatif (producteur, consommateurs, replay) ne change pas. On bascule le backend :

```ini
BUS_BACKEND=redpanda
BUS_KAFKA_BROKERS=broker1:9092,broker2:9092
```

Tant que l'add-on `bus-kafka` n'est pas déployé, le backend Kafka **échoue proprement** avec les instructions d'activation plutôt que de dégrader silencieusement l'isolation ou la durabilité. Le mode fichier reste le défaut sûr.

---

## Couches 1→4 — cadre posé, activation à la demande

Les capacités `beta`/`planned` sont déclarées dans le registre (`scale/capabilities.py`) avec leur flag et leur backend. Elles n'imposent **aucune** infrastructure tant qu'elles ne sont pas activées. Ordre de déploiement recommandé :

1. **CTI + mémoire vectorielle (Couche 1, ROI 2)** — booster le copilot par du RAG sur vos propres alertes (le bus fournit déjà le flux normalisé à vectoriser) et de l'enrichissement IOC. Backend fichier d'abord, Qdrant/OpenCTI ensuite.
2. **IAM / secrets (Couche 4, ROI 3)** — Keycloak (SSO) + Vault (secrets/PKI) quand vous passez à l'échelle MSSP multi-opérateurs.
3. **Graphe, maillage d'agents, workflows durables (Couches 1/2/3, ROI 4)** — Neo4j, LangGraph, Temporal **seulement** si un grand compte finance ces briques.

Chaque palier suivra la même règle : un backend mono-VM par défaut, un backend distribué optionnel, zéro régression sur le chemin existant.

---

## Pourquoi pas tout, tout de suite ?

L'architecture Couche 0–5 complète (Kafka, Neo4j, Qdrant, OpenCTI, LangGraph, Temporal, Keycloak, Vault, K3s, ArgoCD, Prometheus, Loki, Grafana, MinIO, OPA) est juste **sur le papier** — c'est l'architecture d'un éditeur SOC en série B. Mais elle exige Kubernetes, des opérateurs Kafka/Temporal, des dizaines de Go de RAM, et elle **dissout** la promesse « une VM, un script, 20 minutes » qui fait la valeur de SENTINEL pour un MSSP.

L'édition Scale capture **80 % de la valeur pour 15 % du coût** : le bus (le vrai manque) est livré ; le reste s'active par capacité, là où un client paie pour la couche.
