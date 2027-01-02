<div align="center">

![SENTINEL-AGENTIC-SOC](docs/screenshots/hero.png)

**Le SOC agentique que vous déployez en une commande — et que vous vendez sous votre marque.**

SIEM · XDR · SOAR · détection de vulnérabilités priorisée par le risque · triage par IA · copilot en langage naturel · multi-tenant MSSP — le tout sur **une seule VM**, par **un seul script Bash idempotent**, **sans Docker**.

[![Version](https://img.shields.io/badge/version-4.38.96-22D3EE?style=flat-square)](VERSION)
[![CI](https://img.shields.io/badge/CI-bash%20·%20shellcheck%20·%20tests-22C55E?style=flat-square)](.github/workflows/ci.yml)
[![Conformité](https://img.shields.io/badge/conformité-CRA%20·%20NIS2%20·%20RGPD%20·%20DORA-7C3AED?style=flat-square)](docs/REGULATORY-OBLIGATIONS.md)
[![Deploy](https://img.shields.io/badge/déploiement-all--in--one-22D3EE?style=flat-square)](docs/DEPLOYMENT.md)

🏢 **Édition enterprise (en construction)** : [`vigie/`](vigie/) — SOC‑as‑a‑Service multi‑clients (microservices, PostgreSQL + RLS, SSO/Keycloak, Kubernetes), bâtie par phases et réutilisant le métier de SENTINEL. Feuille de route : [`vigie/docs/PROGRAM-PLAN.md`](vigie/docs/PROGRAM-PLAN.md).
[![Wazuh](https://img.shields.io/badge/Wazuh-4.14-7C3AED?style=flat-square)](https://wazuh.com)
[![Python](https://img.shields.io/badge/Python-stdlib%20only-22D3EE?style=flat-square)](#)
[![White-label](https://img.shields.io/badge/white--label-complet-7C3AED?style=flat-square)](#)
[![License](https://img.shields.io/badge/licence-propriétaire-64789a?style=flat-square)](LICENSE)

</div>

---

> **Sommaire** · [Pourquoi](#pourquoi-sentinel-agentic-soc) · [Voir en action](#voir-en-action) · [Architecture](#architecture) · [Fonctionnalités](#fonctionnalités) · [Déploiement](#déploiement-all-in-one) · [Exploitation](#exploitation-cli-sentinel-soc) · [Tenants & agents](#tenants--agents-mssp) · [Édition Scale](#monter-en-charge--édition-scale-optionnelle) · [Pack de contenu](#pack-de-contenu-enterprise-optionnel) · [Conformité UE](#conformité-ue--obligations-citées) · [Qualité & CI](#qualité-sécurité--ci) · [Documentation](#documentation) · [Licence](#licence--attribution)

---

## Pourquoi SENTINEL-AGENTIC-SOC ?

Monter un SOC, c'est d'habitude des semaines d'intégration : SIEM ici, SOAR là, un scanner de vulnérabilités à brancher, un moteur d'enrichissement à écrire, du multi-tenant à bricoler, et une pile de conteneurs à maintenir. **SENTINEL-AGENTIC-SOC réduit tout cela à une seule plateforme auto-installée.** Vous lancez `bootstrap.sh`, vous revenez 20 minutes plus tard, et vous avez un centre d'opérations de sécurité complet, rebrandé à vos couleurs, avec une IA qui trie vos alertes et un copilot qui répond à vos questions.

- 🧠 **Agentique, pas juste « avec de l'IA »** — un moteur local (Ollama) ou distant (OpenAI/Anthropic-compatible) analyse, contextualise et priorise *chaque* alerte, écrit des règles de corrélation à partir de logs bruts, et alimente un copilot qui traduit vos questions en requêtes SIEM.
- 🛰️ **Souverain** — tourne entièrement sur votre VM, modèle IA inclus. Aucune donnée de santé ne quitte votre périmètre.
- 🏷️ **White-label jusqu'à l'os** — marque, thème, console, et jusqu'au GRUB / Plymouth / MOTD du système.
- 🧩 **Tout-en-un, zéro conteneur** — Python stdlib uniquement, aucune dépendance exotique, un seul artefact à auditer.
- 🏢 **Multi-tenant MSSP** — un tenant = un groupe d'agents + isolation RBAC/DLS + rapports IA dédiés. Hébergez autant de clients que vous voulez.
- 📈 **Prêt à grandir** — l'[édition Scale](#monter-en-charge--édition-scale-optionnelle) ajoute un bus sémantique et l'architecture en couches, **sans jamais casser** le chemin mono-VM.

---

## Voir en action

### Console unifiée

Tout le SOC dans une seule interface — vue d'ensemble temps réel, SOAR, incidents, threat intel, hunting, vulnérabilités priorisées par le risque réel (CVSS × EPSS × KEV), pentest/BAS, tenants, conformité et rapports.

![Console unifiée SENTINEL-AGENTIC-SOC](docs/screenshots/console.png)

### Copilot SOC — investigation en langage naturel

Posez vos questions en français ; le copilot génère la requête SIEM, l'exécute dans votre périmètre de droits, puis répond avec les événements à l'appui. L'enchaînement conversationnel (« et sur cet agent ? ») est géré, et le plan de requête est auditable.

![Copilot SOC](docs/screenshots/copilot.png)

### Rapports automatisés — deux par tenant

Chaque tenant reçoit **un rapport exécutif** (pour la direction) et **un rapport technique** (pour les analystes), générés par l'IA et illustrés de graphiques natifs (jauge de risque, tendances, camemberts, barres), sans dépendance externe.

| Rapport exécutif (direction) | Rapport technique (analystes) |
|---|---|
| ![Rapport exécutif](docs/screenshots/rapport-executif.png) | ![Rapport technique](docs/screenshots/rapport-technique.png) |
| Jauge de posture de risque, tendance d'activité, répartition par sévérité, agents les plus exposés, tactiques MITRE — langage clair, orienté décision. | Événements notables, IOC, vulnérabilités ouvertes priorisées, règles déclenchées, MITRE ATT&CK, sources IP — dense et opérationnel. |

### Minuteur réglementaire — délais de notification UE, dans la console

À l'ouverture d'un incident grave, l'onglet Incidents calcule les **échéances de notification** (CRA, NIS2, RGPD, DORA) à partir de l'instant de connaissance : alerte 24 h, notification 72 h, rapport final — avec statut (à venir / imminent / **dépassé**), liens EUR-Lex, et **export d'un dossier de notification** pré-rempli depuis l'incident. Les délais proviennent du **texte officiel cité**, jamais de mémoire.

![Minuteur réglementaire](docs/screenshots/regtimer.png)

![Minuteur réglementaire — **synthèse transverse** des échéances : au-delà du détail par régime, une synthèse déterministe donne la **prochaine échéance actionnable** (la plus proche non dépassée, **tous régimes confondus**) et le **décompte par état** (dépassées / imminentes ≤ 6 h / à venir). Répond d'un coup d'œil à « **que dois-je notifier, et dans combien de temps ?** » — ex. « Prochaine échéance : NIS2 art. 23 / early_warning dans 3,1 h », « 1 déjà dépassée ». Calcul `sentinel_reg_timer.summary()` (pur, testé), surfacé en tête du rendu texte **et** dans la réponse de la console (`/api/regtimer`). Les échéances non horaires (conditionnelles) n'entrent pas dans le « prochain » ; **dégradation honnête** si le pack de contenu est absent. Content : 87 tests](docs/screenshots/regtimer_summary.png)

> Captures réelles de la plateforme, sur données de démonstration.

---

## Architecture

![Architecture](docs/screenshots/architecture.png)

Les agents du parc remontent vers `wazuh-manager`, qui corrèle (règles natives + **Sigma** + **YARA**) et indexe dans **OpenSearch**. Le moteur agentique enrichit et priorise, le détecteur de vulnérabilités score au **risque réel (CVSS × EPSS × KEV)**, et tout converge dans **une console unifiée** : SOAR, incidents, threat intel, playbooks, hunting, vulnérabilités, pentest/BAS, tenants, conformité et rapports.

### Vue déterministe — deux produits, ponts SSOT, trois boucles

![Architecture déterministe — les deux produits (SENTINEL-AGENTIC-SOC et Vigie), les **ponts SSOT** gardés en CI (`attack-map.json`, `correlation-chains.json`, `attack-capability.json`, `datasource-coverage.json` : le catalogue Python est la source, le portail consomme le JSON exporté, `git diff --exit-code` interdit la dérive), et les **trois boucles déterministes** qui vont du signal à la note, chacune avec une source unique. **Persistance** (durée) : `chain_persistence`/`attack-persistence` → tuile → rapport « Menace » → SOAR `pb-persistent-campaign` → note −6/chaîne. **Largeur** (multi-techniques) : `kill_chain_progression`/`attack-breadth` → tuile → rapport « Menace (largeur) » → SOAR `pb-multi-stage-campaign` → note −5/entité. **Gouvernance** (4-eyes) : `engine` → décision `needs_approval` → file transverse actionnable (rôle `responder`) → SLA + rapport « Gouvernance » → note −4/action hors délai → `audit_log` (append-only, lisible). Le principe « l'IA propose, le code vérifie » : aucune action à effet sans contrôle déterministe en amont, `tenant_id` issu de l'identité, RLS forcée (19 contrôles), hors tenant → 404. Conformité NIS2 + DORA + CRA reliée aux mêmes contrôles, scellée et horodatée dans le relevé. Tests : API 496 · RLS 19 · portail 249 · content 81 · scale 165](vigie/docs/screenshots/deterministic_architecture.png)

> Détails : [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Fonctionnalités

| Domaine | Ce que vous obtenez |
|---|---|
| **Triage par IA** | Analyse, contextualisation et priorisation automatiques de chaque alerte (règles `100900+`). |
| **Copilot SOC** | Questions en langage naturel → requête SIEM générée, exécutée, puis réponse. **Planificateur heuristique de secours + recherche auto-réparante + réponse déterministe de repli** : le copilot renvoie toujours les événements, même si le modèle local est lent, hors service, ou si le mapping d'index est dégradé. Garanti par des tests de non-régression. |
| **SOAR agentique** | Blocage d'IP, isolation d'hôte, désactivation de compte — avec approbation humaine, double validation (4-eyes) et SLA. |
| **Vulnérabilités** | Détecteur natif Wazuh (chaque poste) **+** Trivy (conteneurs & dépendances), scan à la demande depuis la console, priorisation par risque réel. |
| **Détection-as-code** | Règles **Sigma** et **YARA** (CRUD, import, absorption depuis sources tierces) + génération de règles de corrélation depuis des logs bruts. |
| **Multi-tenant** | Cloisonnement RBAC/DLS, synchro avec les groupes d'agents, 2 rapports IA par tenant, isolation vérifiée automatiquement. |
| **Conformité & GRC** | Contrôles NIST, PCI-DSS, ISO 27001/27002 évalués sur preuves réelles **+** minuteur réglementaire UE (CRA/NIS2/RGPD/DORA) ancré dans le texte officiel cité, avec export du dossier de notification. |
| **Rapports** | Exécutif + technique, par tenant, planifiés ou à la demande, avec graphiques natifs. |
| **White-label** | De la console jusqu'au boot de l'OS. |
| **Scale (opt-in)** | Bus sémantique (DLQ, replay, topics par tenant) + normalisation OCSF-lite + **connecteurs multi-source** (CloudTrail, Entra ID, Okta, Google Workspace, Microsoft 365, CrowdStrike, Cloudflare) ; architecture en couches activable par capacités. |
| **Contenu (opt-in)** | Feeds CTI abuse.ch, catalogue Atomic Red Team (BAS), sources Sigma/YARA curées, playbooks IR, générateur **VEX CycloneDX**. |

---

## Déploiement all-in-one

**Pré-requis** : Ubuntu 22.04/24.04 ou Debian 11/12 (VM dédiée) · 8 Go RAM, 4 vCPU, 50 Go disque (minimum) · root/sudo + accès réseau sortant.

> **Socle Wazuh 4.14.x** (paquets gelés). **Wazuh 5.0 n'est pas encore pris en charge** : c'est un changement d'architecture cassant (Filebeat supprimé, `analysisd` remplacé, OpenSearch 3). Le preflight refuse un socle déjà en 5.x avec la marche à suivre ; n'appliquez pas l'« upgrade » 5.0 depuis la console. Détails et feuille de route : [`docs/WAZUH-5-COMPAT.md`](docs/WAZUH-5-COMPAT.md).

![Garde-fou de série Wazuh — SENTINEL reste sur 4.14.x et refuse un socle 5.0](docs/screenshots/wazuh5-compat.png)

### Option A — en une commande (recommandé)
```bash
git clone https://github.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC.git
cd SENTINEL-AGENTIC-SOC
sudo ./bootstrap.sh check    # (optionnel) hôte prêt ? ports 80/443, série Wazuh, posture, ressources
sudo ./bootstrap.sh
```
> **`command not found` ?** Depuis la v4.38.3, `bootstrap.sh` est livré exécutable.
> Si c'est un **ancien clone** (`git pull` pour le mettre à jour) ou un support qui
> dépouille le bit d'exécution (ZIP, partage réseau), utilisez un point d'entrée
> insensible au bit : `sudo bash ./bootstrap.sh` **ou** `sudo make install`
> (diagnostic seul : `sudo make preflight`).

![Points d'entrée insensibles au bit exécutable — make install / preflight](docs/screenshots/entrypoints.png)

### Option B — avec configuration personnalisée
```bash
cp config/sentinel-soc.conf.example sentinel-soc.conf
# éditez : FQDN, multi-tenant, fournisseur IA, SMTP, white-label…
sudo ./bootstrap.sh -c sentinel-soc.conf
```

### Option C — bootstrap distant (sans cloner)
```bash
curl -fsSL https://raw.githubusercontent.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC/main/bootstrap.sh | sudo bash
```

L'installation est **idempotente** : relancer `bootstrap.sh` reprend là où elle s'est arrêtée. Durée typique : 15–30 min (selon le réseau et le tirage du modèle IA).

![Installation de bout en bout — healthcheck tout vert](docs/screenshots/install-success.png)

![Healthcheck conscient du verrouillage — plateforme verrouillée, le frontal nginx sert volontairement un 503 (page de verrouillage) sur les routes applicatives ; le contrôle « console via frontal TLS » accepte désormais ce 503 attendu (fin d'un faux échec), tout en exigeant 200/302 en état déverrouillé. Fonction nommée `_console_tls_ok` + 7 cas de non-régression](docs/screenshots/healthcheck_lock.png)

![Couverture du verrou du frontal — plateforme verrouillée, chaque route proxy vers un backend (`/`, `/console/`, `/copilot/`, et le repli favicons `@osd`) renvoie 503. Correctif : la named location `@osd` proxifiait le backend OSD sans la garde de verrouillage (contournement étroit via `/ui/favicons/<non-fichier>`), désormais gardée. Invariant vérifié par `tests/test_lock_coverage.sh` : tout bloc `location` qui proxifie un backend doit porter la garde `LOCK_FLAG`](docs/screenshots/lock_coverage.png)

![Déverrouiller la plateforme — `sudo sentinel-soc unlock` supprime le drapeau `/var/lib/sentinel-soc/autolock/locked` **et** réinitialise le compteur d'inactivité (en mode PoC, demande le code super-administrateur). Éditer ou supprimer le drapeau à la main ne convient pas (le verrou = présence du fichier ; le minuteur le recrée). Correctif `lock-status` v4.38.13 : seuil d'inactivité désormais interpolé et commande de déverrouillage affichée quand verrouillée](docs/screenshots/unlock_guide.png)

![Angles morts BAS comblés — la validation BAS signalait 3 angles morts (useradd/groupadd/userdel non détectés : persistance + impact). Trois règles SENTINEL niveau 8 (`100910`/`100911`/`100912`) sur les événements de cycle de vie des comptes locaux font passer la couverture à 10/10. Test `tests/test_account_rules.sh` : chaque règle est liée à la ligne injectée par sa sonde](docs/screenshots/bas_coverage.png)

![Boucle **détection ↔ validation** — `sentinel_atomic.detection_validation` répond, de façon déterministe, à « **puis-je prouver ce que je détecte ?** » : pour chaque technique du catalogue de détection (74 techniques ATT&CK), dit s'il existe un test **Atomic Red Team** pour la **valider**, avec un appariement tolérant aux sous-techniques (une détection `T1003.001` est validée par un atomic `T1003`). Trois résultats honnêtes : **validées** (détection + test BAS, ex. 69/74, ratio 0,93), **non prouvées** (détection sans test BAS — angle mort de la validation, listé sans le masquer), et **émulations sans détection** (le BAS **révèle** des techniques rejouables sans règle de détection → à couvrir en priorité, boucle vertueuse). Réponse directe à **DORA art. 24** (tests de résilience) et **NIS2 art. 21(2)(f)** (évaluation de l'efficacité des mesures). Pur, stdlib, sans réseau ; exécution d'émulation pilotée/confirmée/tracée par le module BAS. Test `content/tests/test_atomic.py` (7 cas). Content : 75 tests](docs/screenshots/detection_validation.png)

![Console — `sentinel-soc coverage` expose la **posture de detection-engineering ATT&CK** en une commande déterministe, lisible par un opérateur ou un auditeur : **techniques au catalogue** (74), **tactiques couvertes** (13/14), **techniques avec playbook** (74), **détections sans réponse** (0, lacune à combler) et **tactiques aveugles** (1 : TA0042 Développement de ressources, pré-compromission). **Honnête par construction** : les angles morts et les détections sans playbook sont **montrés, jamais masqués** (CLAUDE.md §4). Le calcul vit dans le pack de contenu (`sentinel_detections.format_coverage`, testé) et la console ne fait que le relayer. La sortie porte aussi la **priorité de detection-engineering** (tactique la moins détectable à renforcer, ex. TA0043 Reconnaissance, 2 détectables) — **même source déterministe** que la tuile analyste Vigie, côté opérateur. Tests : `content/tests/test_detections.py` + `tests/test_coverage_cmd.sh` (4 cas, garde pack absent + invocation `coverage --human`), câblés en CI. Content : 78 tests](docs/screenshots/coverage_cli.png)

![Console — `sentinel-soc datasources` expose la **couverture par source de données** : sur quelles sources de log repose la détection (**10 sources**), **combien de techniques** chacune soutient, et surtout pour combien elle est la **seule source** (`sole_source`) — ses **points de défaillance uniques** de collecte. Si `process` (seule source de **17** techniques) cesse d'être collecté, ces 17 techniques deviennent aveugles : la commande **nomme la source la plus critique** et invite à **diversifier** (redondance, sources croisées). **Montre la fragilité, ne la masque pas** (CLAUDE.md §4) — le pendant « collecte » de la posture de détection. Calcul déterministe dans le pack de contenu (`sentinel_detections.data_source_coverage` / `format_data_sources`, testé : total par source = total des sources par technique, `sole_source ≤ techniques`, source critique = max des seules-sources), relayé par la console ; **contrat CLI vérifié en CI** (`coverage` et `datasources`, humain + JSON). Content : 80 tests](docs/screenshots/datasources_cli.png)

![Console — `sentinel-soc quality` expose la **complétude de détection** : le 3ᵉ angle de la posture, après « détecte-t-on ? » (`coverage`) et « peut-on le prouver ? » (`validation`), répond « **sait-on RÉPONDRE ?** ». Une détection est **complète** si elle a **une source de données ET un playbook de réponse** (détecter + répondre de bout en bout). Trois catégories honnêtes : **complètes** (avec le %), **détection sans réponse** (vue mais pas de réponse auto — à doter d'un playbook), **sans source de données** (collecte non définie). Le catalogue livré est **100% actionnable** (74/74 complètes, 0 sans réponse, 0 sans source) — affiché honnêtement ; une détection incomplète serait **listée pour être outillée**, pas masquée. Mapping playbook **dérivé** de `sentinel_playbooks` (source unique). Calcul pur et testé (`detection_quality` / `format_quality`, partition du catalogue + ratio) ; **contrat CLI vérifié en CI**. Content : 89 tests](docs/screenshots/quality_cli.png)

![Console — `sentinel-soc maturity` agrège les angles de posture en **un indice unique** (0–100 + lettre A–F) : une **moyenne pondérée déterministe** de trois axes — **couverture des tactiques** (breadth, ×0.4), **détection actionnable** (depth, ×0.4) et **résilience de collecte** (resilience, ×0.2, = 1 − exposition au point de collecte le plus critique). Sur le catalogue livré : **93/100, note A** (tactiques 93%, actionnable 100%, résilience 77%). **Explicable, pas une boîte noire** : chaque axe est montré avec son poids (les poids somment à 1), et tout dérive des **mêmes sources déterministes** que `coverage` / `quality` / `datasources` — un chiffre directeur synthétique sans perdre la traçabilité. Calcul pur et testé (`maturity_index` / `format_maturity` : score = somme pondérée des axes, bornes, poids = 1) ; **contrat CLI vérifié en CI**. Content : 92 tests](docs/screenshots/maturity_index.png)

![Portail Vigie — tuile **« Posture de détection (plateforme) »**, la **face portail de `sentinel-soc digest`** : la synthèse condensée (note globale 93/100 A, chiffres clés, **risques en tête** classés par sévérité) lue depuis le catalogue **EXPORTÉ** (`posture-digest.json`, **source unique**, garde anti-dérive CI). **Parité console ↔ portail** du récapitulatif sans divergence possible. L'angle **validation BAS** (runtime opérateur, dépendant du dépôt Atomic installé) est **volontairement absent** de l'artefact committé — `digest(include_validation=False)` — pour un export **déterministe et indépendant de l'environnement de build** ; le portail montre les angles de build (couverture, sources, qualité, maturité) et les risques dérivés des faits. Niveau **plateforme** (indépendant du tenant, jamais une pénalité factice) ; sévérité **en toutes lettres** (Élevé/Moyen), le sens ne passe pas que par la couleur (WCAG). Tuile `PostureDigestPanel` + lib `posture-digest.ts`, testées (vitest) ; export `export_digest.py` gardé en CI. Portail : 263 tests](docs/screenshots/posture_digest.png)

![Portail Vigie — tuile **« Prochaines actions »**, la **face portail de `sentinel-soc remediate`** : le **plan de remédiation priorisé** (note courante → **potentielle**, gain chiffrable, actions ordonnées avec priorité, axe et gain) lu depuis le catalogue **EXPORTÉ** (`remediation.json`, **source unique**, garde anti-dérive CI). **Parité console ↔ portail** du plan. Le bandeau montre **93 → 95.9/100** (gain chiffrable **+2.9**) ; chaque action relie une lacune réelle à l'axe de maturité qu'elle lèverait. **Honnêteté** (CLAUDE.md §4) : le gain n'est **chiffré que pour largeur/profondeur**, **qualitatif** (« gain non chiffré ») pour la résilience ; la **priorité est un mot** (Prioritaire/Secondaire, WCAG), pas seulement une couleur. Niveau **plateforme** (indépendant du tenant). Tuile `RemediationPanel` + lib `remediation.ts`, testées (vitest) ; export `export_remediation.py` gardé en CI. Portail : 266 tests](docs/screenshots/remediation_panel.png)

![Console — `sentinel-soc digest` **condense en un seul écran** toute la posture de detection-engineering : **note globale** (93/100, note A), **chiffres clés** (74 techniques, 13/14 tactiques, complétude 100%, 10 sources) et surtout les **risques en tête**, dérivés **déterministes** des postures sous-jacentes. `digest()` **compose** les fonctions pures existantes (`coverage` + `datasources` + `quality` + `maturity`) — **mêmes chiffres** que chaque commande détaillée, aucune divergence possible. **Honnête, pas une note de façade** (CLAUDE.md §4) : les risques sont **calculés à partir des faits** et classés par sévérité — tactique **aveugle** (`high` : TA0042), **source unique** (`high` : process, 17 techniques), **points de défaillance uniques** (`medium` : 8 sources) — jamais masqués ; sans risque réel, « aucun ». Idéal pour un coup d'œil opérateur ou direction, avant de plonger dans une commande détaillée. Calcul pur et testé (`digest` / `format_digest` : composition cohérente avec les sources, risques honnêtes) ; **contrat CLI vérifié en CI** (humain + JSON). Le digest porte aussi le **5ᵉ angle — validation BAS** (`sentinel_atomic.detection_validation`) : ratio de détections **prouvables** par un test Atomic Red Team, avec **dégradation honnête** (« indisponible (dépôt Atomic absent ou vide) », **aucun faux chiffre**) quand le dépôt n'est pas installé ; quand il l'est, les détections **non prouvées** deviennent un risque `medium`. Content : 98 tests](docs/screenshots/digest_cli.png)

![Console — `sentinel-soc remediate` transforme la posture en **plan de remédiation priorisé et chiffré** : au lieu de seulement constater, il répond « **quoi faire d'abord ?** ». Chaque lacune réelle devient une **action concrète** reliée à l'**axe de maturité** qu'elle lèverait — tactique aveugle → ajouter une détection (largeur), détection sans réponse → doter d'un playbook (profondeur), source unique / SPOF → diversifier la collecte (résilience). Le plan est trié **high → medium**, et porte une **note potentielle** (93 → 95.9/100). **Chiffrage honnête** (CLAUDE.md §4) : le gain de note n'est **chiffré que pour la largeur et la profondeur** (effet direct et borné sur l'axe : `poids × part × 100`, explicable) ; pour la **résilience** il reste **qualitatif** (« gain non chiffré ») — aucun chiffre inventé. Calcul pur et testé (`remediation_plan` / `format_remediation` : items reliés aux lacunes réelles, gain = formule des poids, note potentielle = courante + gain chiffrable, tri par priorité) ; **contrat CLI vérifié en CI** (humain + JSON). Content : 104 tests](docs/screenshots/remediate_cli.png)

![Console — `sentinel-soc remediate --target <N>` vise une **note précise** : il retient le **minimum d'actions chiffrables** pour l'atteindre (sélection **gloutonne**, plus gros gains d'abord), le reste bascule en **appui**. Trois statuts honnêtes : **ATTEINTE** (cible ≤ note courante), **ATTEIGNABLE** (avec la projection, ex. cible 95 → projection 95.9), **NON ATTEIGNABLE par les actions chiffrables seules** (ex. cible 96 : « max +2.9 → 95.9/100 »). **Honnêteté** (CLAUDE.md §4) : **seules** les actions à gain **borné et direct** (largeur/profondeur) comptent dans la cible ; la **résilience** reste en appui, **jamais promise en chiffres** — et une cible inatteignable le dit clairement, sans fausse garantie. L'installeur **transmet** l'argument (`remediate --target 95`). Calcul pur et testé (`remediation_to_target` : cible atteinte/atteignable/inatteignable, sélection minimale, actions requises toutes chiffrables, rejet des cibles hors \[0,100\]) ; **contrat CLI vérifié en CI** (JSON + honnêteté de l'inatteignable). Content : 110 tests](docs/screenshots/remediate_target_cli.png)

![Console — la posture gagne la **dimension temps**. `sentinel-soc posture-log` enregistre un **instantané horodaté** (score, note, axes, nombre de risques) dans un **journal append-only** (JSONL) ; `sentinel-soc posture-trend` en lit l'**évolution** : premier → dernier point, **delta** (ex. `85 → 93/100 (+8) ↑ hausse, note B → A`), direction (hausse/baisse/stable), **amplitude** (min/max) et changement de note. Les points sont **ordonnés par horodatage** avant calcul. **Dégradation honnête** (CLAUDE.md §4) : journal absent ou **moins de deux points** → **aucune tendance fabriquée** (« indisponible : au moins deux instantanés requis »). L'instantané est **déterministe** (mêmes chiffres que le digest, sans la validation BAS runtime). Le journal est un artefact **opérateur runtime** (non committé) ; chemin via `POSTURE_LOG` ou `--file`. Calcul pur et testé (`posture_snapshot` / `posture_trend` : instantané déterministe, aller-retour journal, tri, directions hausse/baisse/stable, seuil de deux points, lignes illisibles ignorées) ; **contrat CLI vérifié en CI** (journal vide honnête + tendance sur deux points). Content : 118 tests](docs/screenshots/posture_trend_cli.png)

![Console — `sentinel-soc validation` expose la **posture de validation BAS** : au-delà de « est-ce que je détecte ? » (`coverage`), elle répond « **puis-je PROUVER que la détection se déclenche ?** » en croisant le catalogue de détection avec les tests d'émulation **Atomic Red Team**. Sortie : **détections au catalogue** (74), **prouvables par un test BAS** (avec le **pourcentage**), **non prouvées** (détection sans test — à outiller), et **émulations sans détection** (angles morts révélés par le BAS). Appariement **tolérant aux sous-techniques** (une détection `T1110.003` est prouvée par un atomic `T1110` ou `T1110.003`). **Montre les détections non prouvées, sans les masquer** — l'évaluation de l'efficacité demandée par **DORA art. 24** et **NIS2 art. 21(2)(f)**. Sans dépôt Atomic installé : **dégradation honnête** (posture indisponible, pas de faux chiffre). Calcul déterministe dans le pack de contenu (`sentinel_atomic.format_validation` / `detection_validation`, testé) ; **contrat CLI vérifié en CI**. Content : 83 tests](docs/screenshots/validation_cli.png)

![Posture admin au résumé post-install — la surface d'administration (SSH 22 + API 55000) est désormais remontée au résumé que l'opérateur conserve, pas seulement au preflight. `ADMIN_CIDR=any` (défaut) affiche `[!] OUVERTE A TOUS` avec la marche à suivre pour durcir ; une plage affiche `restreinte a <cidr>`. Nouvelle sous-commande `sentinel-soc firewall` pour réappliquer le pare-feu UFW après avoir restreint `ADMIN_CIDR`. Non-régression `tests/test_admin_posture.sh` : l'expression réelle du résumé est évaluée pour les deux états](docs/screenshots/admin_posture.png)

![Récapitulatif du pare-feu — après application, `sentinel-soc firewall` ne dit plus seulement « N règles » : il liste chaque port ouvert (22, 55000, 443, 80, 1514, 1515), sa source (`ADMIN_CIDR`/`USER_CIDR`/`AGENT_CIDR`) et sa posture (`[!] ouvert a tous` vs `restreint (<cidr>)`). Récapitulatif piloté par la configuration, donc vérifiable hors UFW par `tests/test_firewall_recap.sh`](docs/screenshots/firewall_recap.png)

![Remontée de posture automatique — la posture réseau est transmise à Vigie **sans action manuelle** : `phase_firewall` (installation ou `sudo sentinel-soc firewall`) appelle `cmd_report_posture` (best-effort) puis (ré)installe un **timer systemd** `sentinel-posture.timer` (`OnCalendar=hourly`, `Persistent`, service oneshot durci `NoNewPrivileges`, `EnvironmentFile` optionnel). La posture — et donc la **note du rapport** — reste à jour en continu. Planification `POSTURE_REPORT_TIME` paramétrable ; dégradation honnête sans `VIGIE_API_*`. Non-régression `tests/test_posture_timer.sh` (12/12)](docs/screenshots/posture_timer.png)

![`sentinel-soc report-posture` — fermeture **opérationnelle** de la boucle : l'installateur SENTINEL calcule la posture réseau depuis `ADMIN_CIDR` (`any` → `open`/`admin_cidr=null` ; une plage → `restricted` avec la plage) et la transmet au portail Vigie via `PUT /v1/admin/network-posture` (jeton `Bearer`, upsert tenant-scopé RLS, `tenant_id` depuis l'identité). **Dégradation honnête** : sans `VIGIE_API_URL`/`VIGIE_API_TOKEN`, la commande affiche le corps et n'échoue pas — l'installation ne dépend jamais de la disponibilité de Vigie. Non-régression `tests/test_report_posture.sh` (10/10)](docs/screenshots/report_posture.png)

![Durcissement du défaut ADMIN_CIDR — en installation **interactive**, si `ADMIN_CIDR=any`, l'opérateur est invité au préflight à saisir une plage (CIDR/IPv4 validé : octets + préfixe) ou à confirmer l'ouverture ; saisie invalide → re-demande (3 essais). Le chemin **non-interactif** (`curl|bash`, `--yes`, `--dry-run`) n'est **jamais** bloqué (trace `WARN` conservée). Couture `_is_interactive_install` testable sans pseudo-TTY. Non-régression `tests/test_admin_cidr_prompt.sh` (13/13)](docs/screenshots/admin_cidr_prompt.png)

![Détection de dérive pare-feu — le récap lit l'état **réel** d'UFW (`ufw status`) et le compare au modèle (ports ouverts par la conf) : toute **règle résiduelle** (port ouvert hors modèle, ex. `8080`) et tout **port du modèle absent** (ex. `1514`/`1515`) sont signalés ; UFW inactif → dégradation honnête. Couture `_ufw_status_raw`, non-régression `tests/test_firewall_drift.sh` (5/5)](docs/screenshots/firewall_drift.png)

> Procédure détaillée, phases et déploiement ciblé (`--only`, `--dry-run`) : [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## Après l'installation

- **Console SOC** : `https://<SIEM_FQDN>/console/`
- **Copilot IA** : `https://<SIEM_FQDN>/copilot/`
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
| `check` | diagnostic rapide **en lecture seule** avant/après install : ports 80/443, série Wazuh, posture de sécurité (ADMIN_CIDR), ressources (sort non‑zéro si blocage) |
| `status` / `healthcheck` | état synthétique / contrôles de santé |
| `set-address <fqdn-ou-ip>` | change l'adresse publiée et l'applique partout |
| `tenant-list` / `tenant-del <id>` | gestion des tenants (création depuis la console) |
| `scan-now` | scan de vulnérabilités Trivy immédiat (aussi disponible dans la console) |
| `rule-sync` | absorbe les règles Sigma/YARA des sources tierces activées |
| `agent-build` / `agent-cmds` | construit / affiche les commandes d'enrôlement d'agents |
| `resync-api-password` | réaligne les comptes API Wazuh + dashboard sur les secrets stockés |
| `fix-index-mapping [--delete]` | répare le mapping d'index (et supprime les indices cassés) |
| `soar-list` / `soar-approve <id>` / `soar-deny <id>` | file d'approbation SOAR |
| `pentest-run` / `pentest-report` | validation de détection (BAS) |
| `backup` | sauvegarde immédiate de la configuration |

![sentinel-soc check — diagnostic préflight en lecture seule](docs/screenshots/check-command.png)

> Référence complète : [`docs/OPERATIONS.md`](docs/OPERATIONS.md).

---

## Tenants & agents (MSSP)

Un **tenant** représente un client/une entité et peut accueillir **autant de PC et serveurs que nécessaire**. Vous le créez depuis la console (onglet **Tenants**) ; la plateforme provisionne alors le rôle RBAC, l'isolation DLS, le groupe d'agents `tenant_<id>` et le compte de service des rapports. Il ne reste qu'à enrôler les machines :

```powershell
# Windows
.\install.ps1 -Manager '<SIEM_FQDN>' -Group 'tenant_<id>'
```
```bash
# Linux (.deb rebrandé)
sudo WAZUH_MANAGER='<SIEM_FQDN>' WAZUH_AGENT_GROUP='tenant_<id>' dpkg -i sentinel-agentic-soc-agent_*.deb
```

Toutes les alertes d'un agent sont automatiquement taguées et isolées sur son tenant. L'étanchéité inter-tenant est **vérifiée automatiquement** à chaque build (voir [Qualité & CI](#qualité-sécurité--ci)).

---

## Monter en charge — édition Scale (optionnelle)

Besoin d'aller au-delà de la VM unique ? L'**édition Scale** introduit l'architecture en couches (ingestion fabric → bus sémantique → ontologie → maillage d'agents → runtime de mission → delivery) **par capacités activables, désactivées par défaut**, sans jamais casser le chemin mono-VM.

La **Couche 0 est livrée (GA)** : un **bus sémantique** durable (DLQ, replay, topics par tenant) avec normalisation **OCSF-lite**, **stdlib-only** (backend fichier par défaut, bascule Kafka/Redpanda sans changement de code applicatif).

**Ingestion multi-source** — un SOC managé ne corrèle pas que Wazuh. **Dix sources** via des **connecteurs** (`sentinel_connectors.py`) : **AWS CloudTrail** (cloud/identité), **Microsoft Entra ID** et **Okta** (identité/IdP), **Google Workspace** et **Microsoft 365** (SaaS/email), **CrowdStrike Falcon** (EDR), **Cloudflare** (bordure — WAF/firewall, rate limit, L7 DDoS, Zero Trust Access), **GitHub Enterprise** (VCS/CI-CD, supply-chain logicielle), **Proofpoint TAP** (sécurité email — avec **granularité sous-technique** : hameçonnage pièce jointe `T1566.001` vs lien `T1566.002`, selon le vecteur porté par chaque message) et **Wazuh** (SIEM canonique) — toutes mappées vers la **même enveloppe OCSF-lite** : elles convergent vers le **même bus cloisonné par tenant**, puis la **même détection ATT&CK** et les **mêmes playbooks**. Un événement illisible part en DLQ — jamais perdu, jamais bloquant.

**Corrélation multi-événements (honnête)** — un connecteur voit *un* événement : sur un échec d'authentification, il ne peut affirmer que `T1110` (force brute générique). Le **motif** — une source frappant plusieurs comptes, ou un compte frappé en rafale — n'émerge qu'en **agrégeant**. Le corrélateur (`sentinel_correlate.py`) agrège par (tenant, IP source) sur une fenêtre glissante et **dérive la sous-technique précise seulement quand l'agrégat la prouve** : `T1110.001` (devinette : un compte, essais répétés), `T1110.003` (**pulvérisation** : ≥ 5 comptes distincts, peu d'essais chacun), `T1110.004` (bourrage d'identifiants : éventail très large), et `T1078` (**compromission probable** : une rafale d'échecs pour un compte **puis un succès** depuis la même IP — comptes valides). Cloisonné par tenant (une IP frappant A ne corrèle jamais avec B). La détection dérivée est une **enveloppe OCSF-lite identique** → même bus, même enrichissement ATT&CK, même playbook (`pb-brute-force`). C'est la différence entre *deviner* et *prouver* : la granularité sous-technique là où elle est méritée. La boucle se **referme sur le bus** : `events.<tenant>` → corréler → publier sur `detections.<tenant>` (`sentinel-scale connectors detect`), offsets commités pour une reprise exacte, cloisonnement par tenant de bout en bout.

**Débit mesuré, pas promis** — un banc d'essai (`sentinel-scale bench`) mesure le débit **réel** du pipeline d'ingestion sur le code de production : normalisation multi-source, publication sur le bus (latences p50/p99), consommation (perte vérifiée à 0) et bout-en-bout. Sur un bac à sable **2 cœurs, backend fichier**, il mesure **~140 k ev/s** en normalisation et **~2 500 ev/s** en bout-en-bout (≈ 200 M événements/jour par cellule) — la publication fichier est le goulet, qu'un backend Kafka/Redpanda lève sans changer le code. Les chiffres sont **relatifs à l'environnement de mesure** (toujours reportés avec le matériel), jamais une promesse de production.

```bash
sudo ./scale/install-scale.sh        # installateur opt-in, idempotent
sentinel-scale status                # carte des capacités (Couche 0→5)
sentinel-scale connectors sources    # 10 sources : wazuh, cloudtrail, entra_id, crowdstrike, okta, google_workspace, microsoft365, cloudflare, github, proofpoint
sentinel-scale connectors ingest okta.jsonl --source okta             # IdP -> bus
sentinel-scale bench --events 50000  # banc d'essai de débit (chiffres mesurés)
sentinel-scale bus replay events.ingest.dlq --to events.<tenant>     # rejeu
```

![La boucle inter-produits complète — d'un échec d'authentification brut jusqu'à l'alerte webhook chez le client : SENTINEL détecte et corrèle, Vigie priorise, répond et alerte, cloisonné à chaque saut](vigie/docs/screenshots/closed_loop.png)

![Connecteurs d'ingestion multi-source — EDR/cloud/identité vers une enveloppe OCSF commune, un seul pipeline détection → playbooks](vigie/docs/screenshots/connectors.png)

![Banc d'essai de débit d'ingestion — chiffres réels mesurés sur le pipeline de production (normalisation, bus, bout-en-bout)](vigie/docs/screenshots/bench.png)

> Guide complet, ordre de déploiement par ROI, et chemin de montée en charge : [`docs/SCALE.md`](docs/SCALE.md).

---

## Pack de contenu enterprise (optionnel)

Du moteur au **contenu prêt à l'emploi** : renseignement sur les menaces, émulation d'adversaire, sources de détection et playbooks de réponse — opt-in, idempotent, stdlib.

```bash
sudo ./content/install-content.sh
sentinel-content status
```

- **Feeds CTI abuse.ch** (ThreatFox/URLhaus/Feodo) → store IOC dédoublonné.
- **Atomic Red Team** (MIT) → couverture BAS par technique MITRE, croisée avec le SIEM.
- **Sources Sigma/YARA curées** (avec licences) → `rule-sync`.
- **12 playbooks IR** (ransomware, phishing, exfiltration, brute force, malware, exploitation web/web shell, élévation de privilèges, vol de tickets Kerberos, persistance, reconnaissance/découverte, compromission de messagerie/BEC, compromission de la chaîne d'approvisionnement) mappés automatiquement aux alertes.
- **Bibliothèque de détection ATT&CK** — catalogue curé de **74 techniques sur 13/14 tactiques** qui enrichit un ID MITRE brut (tagué par le moteur) en détection *actionnable* : tactique, sévérité, sources de données et **playbook de réponse** associé. Le mapping technique → playbook est **dérivé** des playbooks livrés (source unique). **100 % des 74 techniques disposent d'un playbook de réponse** (0 lacune detection-only). La couverture reste rapportée **honnêtement** : les 14 tactiques sont toujours affichées, et la seule tactique sans technique (*Développement de ressources*, pré-compromission) reste un **angle mort visible**.
- **Générateur VEX CycloneDX** + minuteur réglementaire (voir ci-dessous).

```bash
sentinel-content detections coverage          # matrice ATT&CK : techniques, tactiques, lacunes
sentinel-content detections list --tactic TA0040   # techniques d'une tactique (Impact)
echo '{"finding":{"mitre":["T1486"]}}' | sentinel-content detections enrich -   # enrichit un événement OCSF
```

![Bibliothèque de détection — couverture ATT&CK (74 techniques, 13/14 tactiques, 100% avec playbook)](vigie/docs/screenshots/detections.png)

![Corrélation multi-événements — d'un T1110 générique par événement à la sous-technique (pulvérisation/devinette/bourrage) prouvée par l'agrégat, cloisonnée par tenant](vigie/docs/screenshots/correlation.png)

![Moteur Scale — **persistance d'attaque bornée honnêtement** : chaque enveloppe de corrélation porte désormais `first_seen` (plus ancien signal encore en fenêtre), `last_seen` (signal déclencheur) et `span_seconds` dans son champ `raw`, sur les **8 détecteurs**. La fonction publique `chain_persistence(detections)` les **agrège** par (tenant, motif) — `min(first_seen)` / `max(last_seen)` à travers plusieurs salves — et répond « depuis combien de temps cette chaîne est-elle active ? » **sans re-corréler**. Honnêteté (CLAUDE.md §4) : une enveloppe sans bornes (non corrélée) est ignorée, une signature mono-événement donne `first == last` (`span 0`), et la garde d'horloge interdit tout `span` négatif. Pose la brique d'un indicateur « active depuis N jours » côté portail. Non-régression : Scale 160, API 423, portail 215](vigie/docs/screenshots/chain_persistence.png)

![Moteur Scale — **progression kill-chain** (largeur de l'attaque) : `chain_persistence` mesure la **durée** d'une chaîne ; `kill_chain_progression` mesure la **largeur** — combien de **tactiques ATT&CK distinctes** frappent un **même hôte**. Un hôte qui cumule plusieurs tactiques (accès initial TA0001 → élévation TA0004 → mouvement latéral TA0008…) est une **campagne multi-étapes en cours**, au-delà d'une seule chaîne corrélée : `stage_count ≥ 3` ⇒ `multi_stage`. **Déterministe, sans re-corréler** (agrège les enveloppes existantes) ; **cloisonné par `(tenant, hôte)`** — même nom d'hôte dans deux tenants jamais fusionné ; une tactique répétée ne compte qu'**une étape** (les techniques sont listées à part). Largeur + durée = deux lectures complémentaires d'une même campagne. Scale : 165 tests](vigie/docs/screenshots/kill_chain.png)

![Chaîne XDR « altération des défenses » (T1562/TA0005) — l'aveuglement du SOC avant l'impact (coupe pare-feu/EDR/audit, efface les journaux) : la détection n'est dérivée que lorsqu'un **même hôte** cumule **plusieurs actions distinctes** dans la fenêtre — deux variantes d'une même action (comptage par étiquette) ne comptent qu'une, une coupure isolée reste silencieuse. Cloisonnée par tenant, elle mappe TA0005 dans la couverture ATT&CK du portail. 7ᵉ chaîne du moteur de corrélation (Scale : 139 tests)](vigie/docs/screenshots/defense_evasion.png)

![Chaîne XDR « prise de pied » (Exécution TA0002 → Persistance TA0003) — une exécution suspecte (interpréteur de script, exécution distante) suivie, sur le **même hôte** et dans la fenêtre, de l'établissement d'une **persistance** (tâche planifiée `schtasks`/`crontab`, service, clé Run) : foothold durable. Honnête « requiert les deux maillons » — une persistance seule (admin légitime possible) ou une exécution seule restent silencieuses. Maillons reconnus par technique MITRE ou par commande ; T1547/T1543 mappent TA0003 dans la couverture ATT&CK du portail. 8ᵉ chaîne du moteur (Scale : 148 tests)](vigie/docs/screenshots/foothold.png)

![Chaîne XDR « rafale de reconnaissance sur hôte » (T1087/TA0007) — après un accès, l'attaquant **cartographie l'hôte** avant la suite : énumération de comptes (`whoami`, `net user`), du système (`systeminfo`, `uname -a`), du réseau (`ipconfig`, `netstat`), des processus, des partages/AD… La détection n'est dérivée que lorsqu'un **même hôte** cumule **≥ 3 catégories distinctes** de découverte dans la fenêtre (300 s) — comptage **par catégorie** : `whoami` et `net user` relèvent tous deux de « comptes » et ne comptent qu'une. Honnête « requiert N catégories » : une commande d'admin isolée est du bruit légitime → silencieux ; seule l'accumulation, **cloisonnée par tenant**, déclenche. Mappe TA0007 dans la couverture ATT&CK du portail. 9ᵉ chaîne du moteur, 9ᵉ détecteur au bus (Scale : 170 tests)](vigie/docs/screenshots/discovery_burst.png)

![Console Scale — `sentinel-scale chains` expose l'**inventaire des 9 chaînes de corrélation XDR** directement depuis la console, **ordonné selon la kill-chain** (tactique ATT&CK, motif, technique MITRE, sévérité), en rendu humain **et** JSON. Point clé : la commande consomme **exactement le même export** que la vue analyste du portail (`export_correlation_chains.build`) — une **seule source de vérité** (`sentinel_correlate.CORRELATION_CHAINS`), avec un **contrôle anti-dérive en CI** qui rejoue l'export, et un **contrat CLI** qui vérifie l'en-tête humain et la validité du JSON. **Parité console ↔ portail** sans divergence possible : un opérateur sur la machine et un analyste sur le portail voient la même capacité, y compris la 9ᵉ chaîne (reconnaissance, TA0007, sévérité **moyenne**) ni masquée ni surclassée. Non-régression : Scale 176 (+6)](vigie/docs/screenshots/chains_cli.png)

![Console Scale — `sentinel-scale chains --detections <jsonl> --tenant <id>` superpose la **couverture OBSERVÉE** d'un tenant sur l'inventaire de capacité : l'inventaire devient une carte de ce qui a **réellement frappé** le tenant (marquage **actif/inactif**, total et **ventilation 7/30 j** par chaîne). La fonction `coverage()` est **pure et déterministe** et reproduit **exactement les sémantiques du portail** (`buildChainCoverage`) : une détection compte pour la chaîne de sa **technique parente** (sous-technique `T1110.001` repliée sur `T1110`), comptage **disjoint** (une détection → une seule chaîne), **cloisonné par tenant** (l'autre tenant est écarté). Honnêteté (CLAUDE.md §4) : une détection **sans horodatage** compte au total mais dans aucune fenêtre ; une détection **future** (horloge décalée) n'en gonfle aucune — ainsi une évasion défensive vieille de 40 j reste *active* mais **hors** fenêtres 7/30 j. Contrat CLI couverture vérifié en CI. Non-régression : Scale 186 (+10)](vigie/docs/screenshots/chains_coverage_cli.png)

![Contrat de parité console ↔ portail — la couverture observée a **deux implémentations indépendantes** (`coverage()` en Python pour la console, `buildChainCoverage()` en TypeScript pour le portail). Une **golden fixture partagée** (`scale/tests/fixtures/coverage-parity.json`) fige **12 détections neutres** + un `now_ms` et le **vecteur de compteurs attendu** ; un test Python (`test_coverage_parity`) **et** son jumeau TS (`coverage-parity.test.ts`) lisent **la même fixture** et vérifient que leur implémentation reproduit **exactement** `count/count7d/count30d/active` — toute divergence future d'un des deux côtés **casse un test**. La fixture est construite pour rester discriminante : repli de sous-technique (`T1110.001`→`T1110`), détection à cheval 7 j/30 j, sans horodatage (total seul), **future** (aucune fenêtre), hors catalogue (`T9999`) et MITRE nul ignorés, comptage disjoint. C'est le **verrou anti-dérive** des deux vues d'une même vérité. Non-régression : Scale 189 + portail 260](vigie/docs/screenshots/coverage_parity.png)

![Console Scale — `sentinel-scale chains --from-bus --tenant <id>` lit la couverture observée **directement sur le bus sémantique** (topic `detections.<tenant>`), **sans fichier intermédiaire** : la console reflète les détections **réelles** que le moteur a publiées. Boucle complète **moteur → bus → console** : `correlate_bus()` dérive et publie les détections (cloisonnées par tenant via `topic_for`, non traversable), la console lit le topic (offset 0 → tête) et applique la **même fonction `coverage()`** que le mode fichier — donc les **mêmes sémantiques que le portail**. **Dégradation honnête** (CLAUDE.md §4) : un topic **absent ou vide** donne une couverture **à zéro** (pas d'erreur, rien masqué, `bus_records=0` exposé). `--from-bus` et `--detections` sont **mutuellement exclusifs** ; `--from-bus` exige `--tenant`. Smoke-test `--from-bus` en CI (publie puis lit). Non-régression : Scale 193 (+4)](vigie/docs/screenshots/chains_from_bus.png)

![Console Scale — `sentinel-scale chains --from-bus --all-tenants` agrège la couverture observée sur **tous les tenants** du bus (topics `detections.*`) : **vue plateforme** pour l'opérateur MSSP, la posture globale en une commande. `bus.topics()` énumère les topics `detections.*`, **écarte les DLQ** (`detections.*.dlq`), lit chacun et somme par chaîne via la **même `coverage()`** (donc mêmes sémantiques que le portail). **Transparence** : la liste des `tenants` agrégés et le `bus_records` total sont exposés (le JSON comme le pied de page nomment chaque tenant). **Dégradation honnête** : aucun topic `detections.*` → couverture **à zéro**, rien masqué. Garde-fous : `--all-tenants` exige `--from-bus` et est **exclusif** avec `--tenant` (l'agrégation cross-tenant est un choix explicite, clairement étiqueté). Smoke-test `--all-tenants` en CI (deux tenants → agrégat). Non-régression : Scale 199 (+6)](vigie/docs/screenshots/chains_platform.png)

![La posture réseau pèse sur le KPI directeur — la carte de score (A→F) du rapport exécutif intègre désormais la surface d'administration : une **surface ouverte à tous retranche 8 points** (note A/100 → B/92) et apparaît en constat « surface d'administration ouverte à tous (SSH 22 + API 55000) », visible par la direction. Pénalité **unique** (exposition structurelle, pas par élément) ; seule `open` pénalise — `restricted`/`unknown`/non remontée n'affectent pas la note (on ne pénalise pas ce qu'on ne mesure pas). Calcul pur et reproductible. Boucle sémantique complète : pare-feu → posture → **score** → rapport. Non-régression scorecard (6). API : 416 tests](vigie/docs/screenshots/posture_score.png)

![Une **attaque persistante** pèse sur le KPI directeur — la carte de score pénalise désormais chaque **chaîne d'attaque encore active dans la durée** (−6 par chaîne) et la signale « N chaîne(s) d'attaque persistante(s) (campagne active > 24 h) ». Contrôle **déterministe** (`attack-persistence.ts`, pur) dérivé des détections SENTINEL : une technique parente ATT&CK est jugée persistante quand ses détections cumulent **≥ 2 signaux**, un **écart première→dernière ≥ 24 h** et une **dernière détection < 7 jours** (campagne soutenue, encore active) — un pic isolé, une rafale < 24 h ou une campagne éteinte ne pèsent pas. Horodatages tirés de `aware_at` ; une détection sans horodatage est ignorée (jamais d'invention de durée, CLAUDE.md §4). Hiérarchie des pénalités : sécurité (surface −8, campagne persistante −6) avant retards SLA avant absence d'assignation. Bout en bout prouvé (e2e DB → pénalité : 2 détections T1110 espacées de 3 j → score 94). Non-régression : API 434, RLS 19, portail 215](vigie/docs/screenshots/scorecard.png)

![Tuile analyste « Campagnes d'attaque actives » — le **pendant analyste** de la pénalité de scorecard : `GET /v1/dashboard/attack-persistence` (contrat OpenAPI, cloisonné RLS) expose chaque **chaîne persistante** en détail — technique parente ATT&CK, **durée couverte**, nombre de détections, dernière vue — pour que l'analyste priorise. **Même source** que la pénalité (contrôle déterministe `attack-persistence`, pas de double vérité). **État vide explicite et rassurant** (« Aucune campagne d'attaque persistante active ») plutôt que masqué : un analyste veut la confirmation qu'aucune campagne ne court. La boucle de persistance est désormais complète de bout en bout : moteur (bornes `first_seen`/`last_seen`) → agrégat `chain_persistence` → **pénalité scorecard** → **tuile analyste**. Non-régression : API 435, RLS 19, portail 217](vigie/docs/screenshots/active_campaigns.png)

![Tuile analyste « Campagnes multi-techniques » — la **largeur d'attaque** côté Vigie, **complément** des campagnes persistantes (durée) : `GET /v1/dashboard/attack-breadth` (contrat OpenAPI, cloisonné RLS) mesure, pour chaque **entité (IP source)** extraite de la référence `SENTINEL-<technique>-<ip>`, le nombre de **techniques ATT&CK parentes distinctes** qui la visent. Une entité frappée par **≥ 3 techniques distinctes** est une **campagne multi-techniques** (`multiStage`), triée par nombre d'étapes puis activité récente. **Déterministe** (`attack-breadth`, résumeur pur) : une technique répétée — sous-techniques comprises — ne compte qu'**une étape**, une détection sans technique ou sans entité est **ignorée** (CLAUDE.md §4). C'est l'**analogue plateforme de `kill_chain_progression`** du moteur Scale : largeur (techniques distinctes par cible) **et** durée (persistance) = deux lectures complémentaires d'une même campagne, **même source SENTINEL**, zéro double vérité. Dégradation honnête (tuile masquée si l'amont échoue ; absente si aucune campagne). Non-régression : API 486, RLS 19, portail 249](vigie/docs/screenshots/multistage_campaigns.png)

![Rapport exécutif — la menace lue sous **deux faces** : la synthèse direction porte désormais, **juste après** la ligne « Menace » (persistance = **durée**), une ligne « **Menace (largeur)** » quand une **campagne multi-techniques** est active — « entité `203.0.113.5` visée par 3 techniques distinctes — attaque multi-étapes, à corréler ». Une campagne se lit ainsi en **durée** (depuis combien de temps) **et** en **largeur** (combien de techniques distinctes sur une même cible), **deux contrôles déterministes** (`attack-persistence` + `attack-breadth`) alimentant la **même synthèse** depuis la **même source SENTINEL**. Chaque ligne est **absente si son contrôle ne déclenche pas** (pas de ligne mensongère, CLAUDE.md §4). Non-régression : API 490, RLS 19](vigie/docs/screenshots/report_breadth.png)

![Réponse SOAR « campagne multi-techniques » (`pb-multi-stage-campaign`) — la **largeur d'attaque arme sa propre réponse**, en miroir de `pb-persistent-campaign` (durée) : à l'ingestion, si une entité franchit le seuil de largeur (**≥ 3 techniques distinctes**, contrôle déterministe `attack-breadth`), le 11ᵉ playbook du catalogue s'arme — **ouvrir un dossier** et **notifier le CSIRT** (sans effet → `auto`), **escalader** et **isoler l'hôte** ciblé par plusieurs techniques (actions à effet → **approbation 4-eyes**). « L'IA propose, le code vérifie » : sans agent enrôlé, `isolate_host` est **bloqué** (jamais exécutable), même garde que les autres playbooks de confinement. Le drapeau `multiStageEntities` est calculé à l'ingestion par le **même contrôle** (`attack-breadth`) que l'endpoint et la tuile analyste — source unique. Miroir `soar-catalog.json` resté **synchrone** avec le moteur (test dédié). Largeur **et** durée arment chacune leur réponse, depuis la même source SENTINEL. API : 493 tests](vigie/docs/screenshots/multistage_soar.png)

![Largeur d'attaque — **la boucle est fermée** : une campagne multi-techniques active (une entité frappée par **≥ 3 techniques distinctes**) n'est plus seulement affichée dans la tuile, le rapport et le playbook SOAR — elle **pèse sur la note de sécurité**, en miroir exact de la persistance. Le scorecard applique une **pénalité déterministe** `W_MULTI_STAGE_CAMPAIGN = 5` **par entité** concernée, au côté de la persistance (−6/chaîne) et de la surface d'administration ouverte (−8), et ajoute le constat « N entité(s) sous campagne multi-techniques ». **Même contrôle déterministe** (`summarizeAttackBreadth`, scope RLS) de la tuile analyste à la note — une seule vérité, du portail au score. **Durée ET largeur** pèsent désormais chacune : `attack-persistence` (−6) et `attack-breadth` (−5) donnent aux deux faces d'une campagne un coût mesurable. La largeur se lit maintenant à **tous les niveaux** : tuile → rapport → SOAR → **note**. Non-régression : API 496, RLS 19](vigie/docs/screenshots/breadth_penalty.png)

![Tuile analyste « File d'approbation 4-eyes » — vue **transverse** des actions à effet en attente : `GET /v1/playbook-runs/pending-approvals` (contrat OpenAPI, cloisonné RLS) remonte **toutes** les actions dont la décision déterministe est `needs_approval` et qui restent à l'état `proposed`, **tous runs confondus**, jointes à leur run (playbook, constat). Jusqu'ici l'approbation 4-eyes existait par run (`/approve`, `/reject`) mais l'analyste devait **ouvrir chaque run** pour savoir ce qui l'attendait ; la file donne la charge d'un coup, **triée par risque** (élevé avant faible) puis ancienneté, avec un **résumé** (total, par risque, par playbook). Une action `auto` ou **bloquée par la garde** n'y figure **jamais** (CLAUDE.md §5 : l'IA propose, le code vérifie). **Aucune action n'est déclenchée depuis la tuile** — elle informe, la décision reste sur la route dédiée (rôle `responder`, idempotente). **État vide explicite** (« Aucune action à effet en attente ») plutôt que masqué, et **dégradation honnête** (tuile masquée si l'amont échoue, jamais une file vide mensongère — §4). Risque en **toutes lettres**, jamais la couleur seule (WCAG). **Même source** que l'endpoint et que `approve`/`reject` — zéro double vérité. Chaque action porte son **âge** et l'endpoint expose un bloc **SLA** (en attente, plus ancienne, dépassements du seuil 24 h) — **calculés côté serveur** (horloge unique, aucune dérive d'horloge cliente), **même mesure** que la ligne « Gouvernance » du rapport. Les actions **hors délai** sont marquées « hors délai » **en toutes lettres** et encadrées. La tuile est **actionnable** pour le rôle `responder` : **approuver / rejeter** (derrière un `<details>` « Décider… » = décision délibérée en deux gestes, sans JavaScript) relaie vers les **routes existantes** `/approve` et `/reject` via une server action — **validation, rôle et audit restent côté API** (l'IA propose, l'humain décide, le code vérifie). **Lecture seule** sans le rôle : aucun bouton trompeur (CLAUDE.md §3). L'action décidée quitte la file (revalidation) et un retour explicite s'affiche (décision enregistrée / rôle requis / déjà décidée). Non-régression : API 476, RLS 19, portail 240](vigie/docs/screenshots/approval_queue.png)

![Décision 4-eyes — **idempotente par état**, feedback **exhaustif** : une action à effet ne bascule qu'**une seule fois**. Rejouer la **même** décision (double-clic) renvoie `201` avec le même état (`replayed`) — **aucun double effet** ; décider dans l'**autre sens** après coup renvoie `409` (conflit) — **pas de bascule silencieuse**. L'idempotence vient de la **transition d'état en base** (`proposed → approved/rejected`) vérifiée en amont, sans clé d'idempotence externe (l'IA propose, le code vérifie). Côté portail, **chaque issue a un message** via un mapping pur exhaustif (`approval-feedback`) — ok / rôle requis / conflit / introuvable / requête invalide / erreur — **jamais de bannière vide** (CLAUDE.md §4, pas d'échec silencieux), là où le conflit restait muet auparavant. Non-régression : API 479, RLS 19, portail 244](vigie/docs/screenshots/decision_idempotency.png)

![Gouvernance 4-eyes — **la boucle est fermée** : une action à effet laissée en attente d'approbation **au-delà du seuil** (> 24 h) n'est plus seulement affichée dans la tuile et le rapport, elle **pèse sur la note de sécurité**. Le scorecard applique une **pénalité déterministe** `W_APPROVAL_OVERDUE = 4` **par action en dépassement**, cumulative, au côté de la persistance (−6/chaîne) et de la surface d'administration ouverte (−8), et ajoute le constat « N action(s) SOAR à effet en attente d'approbation au-delà du délai ». **Même contrôle déterministe** (`summarizeApprovalSla`, champ `breaching`, scope RLS) que la tuile analyste et la ligne « Gouvernance » du rapport — **une seule vérité, du portail à la note**. Concrétise CLAUDE.md §5 au-delà de la proposition : non seulement « l'IA propose, le code vérifie », mais **ne pas décider à temps a un coût mesurable**. La gouvernance est désormais lue à **tous les niveaux** : tuile (âge + hors-délai) → rapport (ligne Gouvernance) → **note (pénalité)**. Non-régression : API 478, RLS 19, portail 233](vigie/docs/screenshots/approval_penalty.png)

![Rapport exécutif — la menace active dans la **synthèse direction** : une campagne d'attaque persistante remonte désormais dans les 3-5 lignes déterministes de la synthèse, **avant** l'exposition structurelle. La ligne « Menace : campagne d'attaque active sur T… depuis N j — compromission possible en cours, à investiguer » nomme la **chaîne la plus récemment active** (technique + durée) et, le cas échéant, le nombre total. **Même contrôle déterministe** (`attack-persistence`) que la pénalité de scorecard et la tuile analyste — une seule source, zéro divergence entre la note, la tuile et le rapport. Absente si aucune campagne persistante. La persistance est maintenant lue à **tous les niveaux** : tuile analyste → pénalité (note) → **synthèse direction**. Synthèse pure et déterministe (mêmes entrées → même texte). Non-régression : API 439, RLS 19, portail 217](vigie/docs/screenshots/report_threat.png)

![Rapport exécutif — la **gouvernance 4-eyes** dans la synthèse direction : l'**arriéré d'approbation** des actions à effet retarde la réponse réelle, il remonte donc dans les 3-5 lignes déterministes, **juste après la menace** et **avant** l'exposition structurelle. La ligne « Gouvernance : N action(s) à effet en attente d'approbation 4-eyes, dont M au-delà de 24 h (la plus ancienne depuis H h) — à décider » donne le **nombre en attente**, l'**âge de la plus ancienne** et ce qui **dépasse le seuil** (résumé déterministe `approval-sla`). **Même source** que la tuile analyste et les routes `approve`/`reject` (`pending-approvals`, scope RLS) — aucune divergence entre la file, la tuile et le rapport. **Absente si la file est vide** (honnêteté : pas de ligne mensongère). La persistance (menace) et la file (gouvernance) sont désormais lues **au même niveau** dans la synthèse. Non-régression : API 476, RLS 19, portail 232](vigie/docs/screenshots/report_governance.png)

![Historique de posture réseau — traçabilité d'audit : chaque **évolution réelle** de la surface d'administration est journalisée dans une table **append-only** `network_posture_history` (RLS forcée, contrôle 19), affichée du plus récent au plus ancien avec la date, l'état et la plage. **Change-log, pas heartbeat** : le service n'écrit une entrée que si la posture change (surface/plage) — le timer horaire qui renvoie la même valeur n'ajoute rien. Endpoint `GET /v1/admin/network-posture/history` (contrat OpenAPI), cloisonné par tenant. e2e : 3 changements pour 5 écritures + isolation. API : 421 ; portail : 211](vigie/docs/screenshots/posture_history.png)

![Piste d'audit **lisible** — la table d'audit (réservée admin, tenant-scopée RLS, append-only, export CSV, déjà exposée) traduit désormais les **codes machine** en **catégorie + libellé français** : l'auditeur lit « Action SOAR approuvée » (catégorie « Décision SOAR ») au lieu de `playbook_action_approved`, « Risque accepté » au lieu de `risk_accept`, etc. Le **code brut reste en info-bulle** (fidélité, rien n'est perdu). Classifieur **pur et déterministe** (`audit-label`) : un code **inconnu** est catégorisé **par préfixe** (`playbook_action_`, `incident_`, `vuln_`/`risk_`, `notification_`) et **garde son code brut comme libellé** plutôt qu'être masqué ou mal nommé (CLAUDE.md §4 : honnêteté face à l'inconnu). La piste d'audit — écrite par tout le système (décisions SOAR, incidents, vulnérabilités, notifications) — devient ainsi **exploitable par un auditeur non technique**. Non-régression : portail 247](vigie/docs/screenshots/audit_readable.png)

![Boucle fermée posture réseau SENTINEL → portail — la surface d'administration mesurée par SENTINEL (récap pare-feu) alimente désormais la tuile de score du portail **de bout en bout** : `PUT /v1/admin/network-posture` (tenant_id depuis l'identité, jamais le corps ; upsert dans la table `network_posture` à **RLS forcée, fail-closed**) → `GET` → tuile de score (ouverte à tous / restreinte / inconnue, sens porté par le texte). **404 quand rien n'est remonté** (dégradation honnête, pas de valeur par défaut) ; contrat OpenAPI mis à jour dans le même changement (contracts-first). Non-régression : e2e API (7), **RLS 18 contrôles** (dont posture réseau). Scale 155 · API 414 · portail 209](vigie/docs/screenshots/network_posture_loop.png)

![Rapport exécutif — **historique de posture figé** dans l'instantané mensuel : le rapport embarque désormais le journal des changements de la surface d'administration (10 derniers), **figé à la génération**. L'instantané mensuel étant scellé (digest, au plus un par (tenant, période), jamais réécrit), l'historique y est **immuable** — preuve d'audit pour l'autorité. Lu à tous les niveaux : tuile → note → synthèse → constats → historique figé. Non-régression : 2 tests (`report-summary`). API : 423 tests](vigie/docs/screenshots/report_posture_history.png)

![Rapport exécutif — la posture réseau dans la **synthèse narrative** : la surface d'administration remonte désormais dans les 3-5 lignes déterministes de la synthèse (lecture direction immédiate), pas seulement dans la liste de constats. Une surface ouverte affiche « Exposition : surface d'administration ouverte à tous (SSH 22 + API 55000) — exposition structurelle à restreindre, elle pèse sur la note » ; une surface restreinte indique la conformité ; aucune ligne si la posture est inconnue/non remontée. Synthèse pure et déterministe (mêmes entrées → même texte). Non-régression : 3 tests (`report-summary`). API : 419 tests](vigie/docs/screenshots/report_narrative.png)

![Rapport exécutif — section « Couverture détection → réponse » (imprimable / PDF, niveau direction / ANSSI) : les 8 chaînes de corrélation couvertes, chacune avec son étape de la kill-chain, son motif, sa technique MITRE et son **playbook de réponse SOAR** associé. Capacité indépendante du tenant, avec le rappel « toute action à effet reste soumise à approbation humaine ». Source unique : `correlation-chains.json` (export du moteur Scale) + `soar-catalog.json` (miroir vérifié du moteur SOAR) — aucune dérive entre le rapport et le code](vigie/docs/screenshots/report_coverage.png)

![Portail — panneau « Chaînes de corrélation XDR », vue **détection → réponse** avec **ventilation temporelle** : chaque chaîne (étape kill-chain, motif, technique) affiche son **playbook de réponse SOAR** et son **nombre de déclenchements** décomposé en **total, 7 jours et 30 jours** (ex. `5 (7j 2 · 30j 4)`). Le comptage par fenêtre lit `aware_at` de chaque détection ; une détection **sans horodatage compte au total mais dans aucune fenêtre** (honnêteté, CLAUDE.md §4). La vue détections n'est pas tronquée (toutes les détections SENTINEL, triées par `aware_at`), donc l'agrégation 7/30j est exacte côté portail, sans appel API supplémentaire. La liaison chaîne → playbook se fait par intersection des **jetons** (`rule_id` + techniques) avec les `respondsTo` déclarés ; **les 8 chaînes ont une réponse dédiée**. Catalogue issu de `soar-catalog.json` (**miroir du moteur SOAR vérifié par test API**) et chaînes de `correlation-chains.json` **exporté du moteur Scale** — zéro dérive. Scale : 155 ; API : 423 ; portail : 215](vigie/docs/screenshots/correlation_chains.png)

![Catalogue SOAR complet (10 playbooks) — **les 8 chaînes de détection ont leur réponse orchestrée**, plus la réponse transverse **`pb-persistent-campaign`** : `pb-ransomware`, `pb-defense-evasion`, `pb-foothold`, `pb-exfiltration`, `pb-lateral-movement`, `pb-privilege-escalation`, `pb-credential-access`, `pb-persistent-campaign`, `pb-data-breach`, `pb-critical-vuln`. Chaque playbook est déclenché par un groupe de règle/technique **ou le contexte** (`persistentChains > 0` pour la campagne persistante, `personalData` pour la violation RGPD, bande P1 pour la vulnérabilité), les actions sans effet sont automatiques et les actions à effet soumises à approbation 4-eyes sous garde déterministe (`requireAgent` / `requireSevere`). « L'IA propose, le code vérifie » (API : 443 tests)](vigie/docs/screenshots/soar_catalog.png)

![Détection → réponse : playbook SOAR « campagne persistante » — ferme la boucle pour la **persistance**. À l'ingestion d'une détection SENTINEL, le contrôle déterministe `attack-persistence` est évalué sur le tenant ; si une chaîne est soutenue (`persistentChains > 0`), `pb-persistent-campaign` s'arme : **escalade au responsable sécurité** et **isolation de l'hôte** de la chaîne active (à effet → approbation 4-eyes, `isolate_host` gardée par `requireAgent`), **ouvrir un dossier** et **notifier le CSIRT** (sans effet → auto). Déclenché par le **contexte** (agrégat tenant), non par un groupe de règle — même mesure déterministe que la pénalité de scorecard, la tuile analyste et la ligne « Menace » du rapport. Atteignabilité prouvée de bout en bout (e2e : ingestion d'une détection prolongeant la campagne → run créé). « L'IA propose, le code vérifie » (API : 443 tests)](vigie/docs/screenshots/persistent_campaign_soar.png)

![Détection → réponse : playbook SOAR « prise de pied » — la chaîne exécution→persistance (`rule_id=persistence`) déclenche `pb-foothold` : **inspecter** la tâche/service/clé de persistance (sans effet → auto), **désactiver la persistance** et **isoler l'hôte** (à effet → approbation 4-eyes, gardées par `requireAgent`), **ouvrir un ticket** et **notifier le CSIRT** (auto). Sans agent enrôlé, désactivation et isolation sont **bloquées**. Symétrique de `pb-defense-evasion` ; boucle détection → réponse fermée pour la 8ᵉ chaîne (API : 396 tests)](vigie/docs/screenshots/foothold_soar.png)

![Détection → réponse : playbook SOAR « défenses altérées » — la détection T1562 (`rule_id=defense_evasion`) déclenche un playbook dédié `pb-defense-evasion` : **isoler l'hôte** et **ré-armer EDR/audit/pare-feu** (actions à effet → approbation 4-eyes), **ouvrir un ticket** et **notifier le CSIRT** (sans effet → auto). « L'IA propose, le code vérifie » : sans agent enrôlé, isolation et ré-armement sont **bloqués** (jamais exécutables). Hors groupe `defense_evasion`, le playbook n'est pas attaché. Boucle détection → réponse fermée (API : 393 tests)](vigie/docs/screenshots/defense_evasion_soar.png)

![Corrélation déplacement latéral (T1021) — un même compte qui ouvre des sessions distantes (RDP/SSH/SMB) vers de **nombreux hôtes distincts** en peu de temps : on compte les hôtes distincts dans la fenêtre, au-delà du seuil → T1021/TA0008 ; une connexion isolée, le même hôte répété, hors fenêtre ou autre tenant → rien ; cloisonnée par (tenant, compte)](vigie/docs/screenshots/lateral.png)

![Corrélation chaîne persistance → escalade — un compte fraîchement créé/manipulé (`T1136`/`T1098`, TA0003) qui obtient aussitôt des privilèges (`T1068`/`T1548`, TA0004) sur le **même compte** dans la fenêtre : schéma classique de porte dérobée (admin fantôme). Dérivée seulement quand les deux maillons sont prouvés ; élévation seule ou création seule → silence ; cloisonnée par (tenant, compte)](vigie/docs/screenshots/priv_chain.png)

![Corrélation inhibition de restauration (T1490) — suppression de clichés (Volume Shadow Copies) et sauvegardes, précurseur du rançongiciel : déclenche uniquement sur les phrases de commande destructrices connues (`delete shadows`, `shadowcopy delete`, `wbadmin delete catalog`, `recoveryenabled no`…), jamais sur un inventaire légitime (`vssadmin list shadows`) ; publiée avec `rule_id=ransomware` → enrôle le playbook SOAR anti-rançongiciel côté Vigie ; anti-flood et cloisonnée par (tenant, hôte)](vigie/docs/screenshots/restore_inhibit.png)

![Corrélation rançongiciel (T1486) — le chiffrement de masse (de nombreux fichiers distincts modifiés par un même hôte dans la fenêtre) est la signature comportementale : on compte les fichiers distincts, au-delà du seuil → T1486 ; un fichier seul, une lecture, un même fichier touché N fois, ou une dispersion hors fenêtre → rien. Cloisonné par (tenant, hôte) ; alimente le chemin `high_risk`/RGPD art. 34 côté Vigie](vigie/docs/screenshots/ransomware.png)

![Corrélation d'exfiltration (T1041) — honnête par construction : jamais affirmée sur le volume sortant seul (une sauvegarde l'est aussi), seulement si accès préalable (compte valide / accès initial) ET volume cumulé au-delà du seuil sur le même hôte, dans la fenêtre, cloisonnée par tenant](vigie/docs/screenshots/exfil.png)

![Boucle du bus fermée — events.<tenant> → corréler → detections.<tenant>, offsets commités, cloisonnée de bout en bout](vigie/docs/screenshots/bus_loop.png)

![Pont SENTINEL → Vigie — une détection corrélée du bus devient un incident + plan SOAR dans le portail managé, tenant résolu par slug validé, idempotent](vigie/docs/screenshots/detection_bridge.png)

![Vue analyste des détections SENTINEL — incidents d'origine corrélée avec technique ATT&CK, IP source et statut d'acquittement, cloisonnée par tenant](vigie/docs/screenshots/detections_view.png)

![Instantanés mensuels du rapport exécutif — un CronJob gèle chaque mois la note A→F de chaque tenant : historique immuable et preuve de production à l'heure](vigie/docs/screenshots/report_snapshots.png)

![Instantanés scellés — condensat SHA-256 canonique posé à l'émission et vérifiable à tout moment : toute altération en base est détectée (historique infalsifiable)](vigie/docs/screenshots/report_seal.png)

![Tuile de posture d'accueil — regroupe en un bloc la note globale (A→F + score/100), sa tendance mensuelle (▲/▼/▬ vs le dernier instantané scellé) et la sparkline navigable des instantanés (chaque point → rapport figé) ; l'instant, la trajectoire et le lien d'un coup d'œil, sens porté par le texte (WCAG)](vigie/docs/screenshots/posture_tile.png)

![Badge de tendance de la note — direction ▲/▼/▬ et écart vs le dernier instantané mensuel scellé ; sans référence, direction « none » honnête](vigie/docs/screenshots/trend_badge.png)

![Sparkline navigable de la note — mini-courbe des instantanés mensuels (ancien→récent) dont chaque point renvoie au rapport figé scellé `/reports/{période}` ; liste de liens réels focusables au clavier et lus par le lecteur d'écran, courbe SVG décorative (aria-hidden), sens jamais porté par la couleur/position seule (WCAG) ; < 2 points mesurés → pas de courbe inventée](vigie/docs/screenshots/sparkline.png)

![Pont d'exécution (forwarder) — lit detections.<tenant> du bus et POST /ingest/detection, offsets exactement-une-fois, déployé en unité systemd](vigie/docs/screenshots/forwarder.png)

![Exfiltration → obligation RGPD art. 33 — l'ingestion dérive `personal_data` de la technique/tactique ATT&CK (exfiltration = violation de données probable) au lieu d'un `false` codé en dur ; le SOAR enrôle alors `pb-data-breach` (notifier le DPO + armer le minuteur de notification 72 h). La jonction détection → obligation réglementaire, déterministe et honnête](vigie/docs/screenshots/exfil_rgpd.png)

![Dossier réglementaire — nature de l'atteinte : la nature (confidentialité/disponibilité/intégrité) est persistée sur l'incident (`breach_nature`), dérivée de la technique ATT&CK, et affichée dans le dossier avec une consigne de rédaction adaptée (ex. disponibilité → évaluer la perte irréversible et la restauration) ; guide l'analyste sans remplacer l'appréciation juridique](vigie/docs/screenshots/dossier_nature.png)

![Taxonomie des violations RGPD — une violation (art. 4(12)) n'est pas que de la confidentialité : exfiltration (confidentialité), destruction/rançongiciel/effacement (disponibilité) et manipulation (intégrité) arment toutes `personal_data` (art. 33) ; la perte irréversible arme en plus `high_risk` (art. 34, communication aux personnes). Dérivé de façon déterministe et conservatrice de la technique ATT&CK, sous-techniques héritées](vigie/docs/screenshots/rgpd_breach.png)

![Synthèse **multi-cadres** de conformité (vue d'ensemble) — capstone : une vue consolidée avant le détail. Par cadre, le **taux de couverture** (NIS2 4/10 → 40 %, DORA 5/8 → 63 %, CRA 6/11 → 55 %) en texte et en barre ; un **total consolidé** (15 couverts, 12 partiels, 2 hors périmètre, sur 29 mesures, **3 cadres**) ; et surtout une **feuille de route** : chaque **mesure partielle** (ni couverte, ni hors-périmètre) porte l'**étape concrète qui la ferait passer à « couverte »** (ex. NIS2 21(2)(h) → chiffrement des données au repos au déploiement ; CRA II.1 → étendre le SBOM à tout le périmètre) — des gains actionnables, pas seulement un constat. `GET /v1/compliance/frameworks-summary` (contrat OpenAPI, réservé admin/plateforme), **même source déterministe** que les couvertures détaillées (`measures-coverage`). La feuille de route est aussi écrite dans le **relevé PDF scellé**. Ajouter un cadre = un catalogue ; la synthèse, le scellement et le portail l'absorbent sans effort. Traçabilité technique — ni certification ni avis juridique. API : 465 tests](vigie/docs/screenshots/frameworks_summary.png)

![Couverture des **exigences essentielles CRA** (Cyber Resilience Act, Annexe I) — 3ᵉ cadre, ajouté grâce au schéma généralisé. Le **CRA s'applique au produit lui-même** (SENTINEL/Vigie est un « produit comportant des éléments numériques ») : chaque exigence essentielle — Partie I (propriétés du produit : config sécurisée par défaut, protection contre l'accès non autorisé, intégrité, limitation de la surface d'attaque, journalisation…) et Partie II (traitement des vulnérabilités : identification + SBOM, remédiation sans délai, tests réguliers) — est reliée au **contrôle d'ingénierie réellement livré**, avec un **statut honnête** : 6 couverts, 4 partiels, 1 **hors périmètre** assumé (divulgation coordonnée — processus organisationnel). `GET /v1/compliance/cra-measures` (contrat OpenAPI, réservé admin/plateforme), **scellé et horodaté** dans le relevé au côté de NIS2 et DORA. Textes **vérifiés via EUR-Lex** (CRA, CELEX 32024R2847, Annexe I). Traçabilité technique — ni certification ni avis juridique. API : 465 tests](vigie/docs/screenshots/cra_measures.png)

![Couverture des mesures de gestion des risques NIS2 (art. 21.2) — **complément de la matrice des obligations de signalement** (art. 23) : chacune des **10 mesures de sécurité exigées** par NIS2 art. 21(2)(a-j) est reliée au **contrôle technique déterministe réellement livré** par la plateforme, avec un **statut honnête** — 4 couverts (gestion des incidents, traitement des vulnérabilités, évaluation de l'efficacité, contrôle d'accès/actifs), 5 partiels (analyse des risques, continuité, chaîne d'approvisionnement, cryptographie, MFA) et 1 **hors périmètre** assumé (hygiène/formation, organisationnelle). Pas de sur-déclaration : une mesure purement organisationnelle est marquée hors périmètre, pas revendiquée (CLAUDE.md §3/§4). `GET /v1/compliance/nis2-measures` (contrat OpenAPI, réservé admin/plateforme), capacité produit statique. Texte et citation **vérifiés via EUR-Lex** (NIS2, CELEX 32022L2555, art_21). Traçabilité technique — ni certification ni avis juridique. API : 449 tests](vigie/docs/screenshots/nis2_measures.png)

![Couverture **DORA** (gestion du risque TIC, chap. II) — la matrice de couverture devient **multi-cadres** : les exigences DORA pertinentes pour un SOC (art. 8 identification, 9 protection, 10 détection, 11 réponse/reprise, 12 sauvegarde, 13 apprentissage, 17 gestion des incidents, 24 tests) sont reliées aux **mêmes contrôles déterministes** de la plateforme — **5 couverts, 3 partiels**, aucun hors périmètre, avec statut honnête. Pertinent pour les **entités financières**. `GET /v1/compliance/dora-measures` (contrat OpenAPI, réservé admin/plateforme) ; **schéma généralisé** (`measures-coverage`) partagé avec NIS2, un seul composant portail. **Scellée et horodatée** dans le relevé au côté de NIS2 (preuve d'audit opposable). Textes et intitulés **vérifiés via EUR-Lex** (DORA, CELEX 32022R2554). API : 456 tests](vigie/docs/screenshots/dora_measures.png)

![Relevé de conformité **scellé** — la couverture NIS2 (art. 21.2) devient une **preuve d'audit opposable** : elle est désormais embarquée dans le relevé PDF et **scellée avec lui** via le contenu canonique, donc l'**empreinte SHA-256**, le **sceau HMAC** (origine de l'instance) et le **jeton d'horodatage RFC 3161** (date certaine) la couvrent toute. Un auditeur (ANSSI) vérifie **hors-ligne, à une date certaine**, ce que la plateforme déclarait couvrir, et **toute altération de la couverture casse l'empreinte** — le sceau et l'horodatage ne vérifient plus. Même source déterministe que l'endpoint et la tuile portail (une seule vérité). Non-régression : API 451, RLS 19, portail 219](vigie/docs/screenshots/compliance_seal_nis2.png)

![Couverture ATT&CK du tenant, **observé sur détectable** — chaque tactique de la chaîne d'attaque (ordre kill-chain) affiche l'**observé** du tenant (détections corrélées) **sur le détectable** de la plateforme (`obs / det.`, ex. Identifiants 4 / 10 : 4 détections observées sur 10 techniques que la plateforme sait voir). On ne lit plus seulement *où* l'adversaire est passé, mais **sur combien** de techniques détectables — la profondeur réelle de couverture. Le **détectable** vient de `attack-capability.json`, **exporté du catalogue** (`content/export_attack_coverage.py`, source unique, **garde anti-dérive CI** comme `attack-map.json`) ; l'**observé** des détections du tenant. Une technique inconnue n'est comptée nulle part (aucune invention) ; sens porté par le texte (WCAG). Le panneau dégage en plus une **priorité de detection-engineering** déterministe — la tactique **la moins couverte en capacité** (ex. « Reconnaissance », 2 techniques détectables) à renforcer, et les tactiques aveugles — surlignée dans la grille. Content : 77 tests ; portail : 226](vigie/docs/screenshots/attack_coverage.png)

![Maturité de détection de la **plateforme** (pont SENTINEL → Vigie) — la **face portail de `sentinel-soc coverage`** : l'état de la capacité de détection du produit, lu depuis le **catalogue exporté** (`attack-capability.json`, source unique, garde anti-dérive CI). Cartes : **tactiques couvertes** (13/14), **techniques au catalogue** (74), **avec playbook** (74), **détection sans réponse** (0). Plus la **priorité** de renforcement (Reconnaissance, 2 détectables) et les **tactiques aveugles** (TA0042 Développement de ressources, pré-compromission). **Niveau plateforme, indépendant du tenant** — donc jamais transformé en pénalité de note factice (honnêteté, CLAUDE.md §3) ; les angles morts sont montrés, pas masqués. **Même source déterministe** que la console SENTINEL et la tuile analyste : opérateur, analyste et auditeur voient la même posture. Portail : 230 tests](vigie/docs/screenshots/detection_maturity.png)

![Tuile « Sources de collecte de la **plateforme** » (pont SENTINEL → Vigie) — la **face portail de `sentinel-soc datasources`** : sur quelles sources de log repose la détection (**10 sources**, 74 techniques), combien de techniques chacune soutient, et surtout pour combien elle est la **seule source** — ses **points de défaillance uniques** de collecte (**8 sources** concernées), marqués « seule source » **en toutes lettres** (jamais la couleur seule — WCAG). La **source la plus critique** (`process`, seule source de **17** techniques) est nommée : sa perte rendrait ces 17 techniques aveugles, d'où l'invitation à **diversifier la collecte**. Lu depuis le **catalogue exporté** (`datasource-coverage.json`, source unique, **garde anti-dérive CI** + test content miroir), **niveau plateforme indépendant du tenant** — jamais une pénalité factice (CLAUDE.md §3), la fragilité est **montrée, pas masquée** (§4). **Même source déterministe** que la console SENTINEL : opérateur et auditeur voient la même posture de collecte. Content : 81 tests ; portail : 238](vigie/docs/screenshots/datasource_panel.png)

![Tuile « Détection actionnable de la **plateforme** » (pont SENTINEL → Vigie) — la **face portail de `sentinel-soc quality`** : part des détections **complètes** (source de données **ET** playbook de réponse), lue depuis le **catalogue exporté** (`detection-quality.json`, source unique, **garde anti-dérive CI** + test content miroir). Cartes : **complètes** (74/74), **détection sans réponse** (0), **sans source de données** (0) — catalogue **100% actionnable**. Les détections incomplètes seraient **nommées** (techniques à doter d'un playbook), pas masquées (CLAUDE.md §4). **Niveau plateforme, indépendant du tenant** — jamais une pénalité factice (§3). C'est le **pendant « réponse »** des tuiles de maturité (détection) et de sources de collecte : **même source déterministe** que la console SENTINEL. Content : 90 tests ; portail : 256](vigie/docs/screenshots/quality_panel.png)

![Tuile directrice « Indice de maturité SOC de la **plateforme** » (pont SENTINEL → Vigie) — la **face portail de `sentinel-soc maturity`** : un **chiffre directeur** (0–100 + lettre, ex. **93/100 note A**) lu depuis le **catalogue exporté** (`maturity-index.json`, source unique, **garde anti-dérive CI** + test miroir), avec le **détail par axe pondéré** affiché en barres — **couverture des tactiques** (×0.4, 93%), **détection actionnable** (×0.4, 100%), **résilience de collecte** (×0.2, 77%). **Explicable, pas une boîte noire** : le score se relit depuis ses composantes, et tout dérive des **mêmes sources déterministes** que les autres tuiles de posture. **Niveau plateforme, indépendant du tenant** ; le sens passe par le texte (score, note, % par axe), pas seulement la barre (WCAG). Content : 93 tests ; portail : 258](vigie/docs/screenshots/maturity_panel.png)

![Filtre par nature d'atteinte — barre de filtres en tête de la liste des incidents (Toutes / Confidentialité / Disponibilité / Intégrité) avec compteurs, pour une revue ciblée ; filtre côté client les lignes déjà chargées (aucune requête supplémentaire), n'offre que les natures présentes, boutons accessibles (`aria-pressed`)](vigie/docs/screenshots/nature_filter.png)

![Synthèse transverse des échéances réglementaires (portail) — un **bandeau déterministe** (calculé côté serveur) coiffe le compte à rebours vivant : la **prochaine échéance actionnable** (la plus proche non dépassée, **tous incidents et régimes confondus**) et l'**arriéré** (dépassées / imminentes), ex. « Prochaine : NIS2 art. 23 / early_warning dans 3 h · 1 dépassée(s), 1 imminente(s) ». C'est l'**analogue plateforme** de `sentinel_reg_timer.summary()` côté SENTINEL — résumeur pur et testé `summarizeDeadlines`, exposé dans `GET /v1/incidents/deadlines`. Le tableau garde son **tic à la seconde** (détail par échéance) ; le bandeau répond « quoi d'abord ? ». Si le service regtimer est indisponible, l'endpoint remonte **503** — **aucune échéance masquée** (CLAUDE.md §4), jamais un arriéré faussement nul. Sens porté par le texte (WCAG). Non-régression : API 500, portail 250](vigie/docs/screenshots/deadline_summary.png)

![Échéance réglementaire dans la liste des incidents — bandeau d'alerte en tête (`role="alert"`) dès qu'une notification est dépassée, la nature de l'atteinte (confidentialité/disponibilité/intégrité) affichée dans « Données perso. », puis par incident l'échéance en cours la plus urgente (dépassé > proche > à venir) : pastille « art. 33 — … » reliée au dossier, données réelles de `/incidents/deadlines` (aucune échéance inventée), sens porté par le texte et la lecture d'écran (WCAG), la couleur n'étant qu'un renfort](vigie/docs/screenshots/reg_pill.png)

> Guide complet et licences : [`docs/CONTENT.md`](docs/CONTENT.md).

---

## Conformité UE — obligations citées

![Annexe technique de conformité (mémo ANSSI, .docx) — un document d'accompagnement du relevé scellé, **généré de façon reproductible** (`docs/compliance/make_anssi_memo.py`, python-docx), destiné à un auditeur : il cartographie chaque cadre (**NIS2** art. 21.2 — 4 couverts / 5 partiels / 1 hors périmètre ; **DORA** chap. II — 5 / 3 ; **CRA** annexe I — 6 / 4 / 1) vers les **contrôles déterministes** de la plateforme, avec les références EUR-Lex (CELEX 32022L2555, 32022R2554, 32024R2847). Il décrit la **preuve scellée** (SHA-256 canonique + HMAC-SHA256 + horodatage RFC 3161), la **gouvernance 4-eyes** (file, SLA, pénalité, décision idempotente), la **piste d'audit** append-only, la **posture de détection + validation BAS** (NIS2 21(2)(f), DORA art. 24) et les **échéances de notification** (NIS2 art. 23, CRA art. 14, DORA art. 19, RGPD art. 33). Honnête sur le partiel et le hors-périmètre ; **cartographie technique, non un avis juridique**. Le mémo est **scellé** : une **empreinte SHA-256 du contenu de conformité** (`compliance-measures.json`, source unique gardée en CI) et le **millésime de plateforme** (`Vigie vX.Y.Z`, traçabilité) figurent **en pied de chaque page**, en `.docx` comme en **PDF** — toute altération d'un catalogue change le JSON, donc l'empreinte (le millésime trace le document sans entrer dans le hash). Un **manifeste `sha256sum` standard** accompagne les livrables : l'auditeur vérifie le contenu par `sha256sum -c memo-anssi-vigie.sha256` dans `docs/compliance/`. Livrables : [`memo-anssi-vigie.docx`](docs/compliance/memo-anssi-vigie.docx), [`memo-anssi-vigie.pdf`](docs/compliance/memo-anssi-vigie.pdf), [`memo-anssi-vigie.sha256`](docs/compliance/memo-anssi-vigie.sha256), régénérables (`python3 docs/compliance/make_anssi_memo.py`)](docs/screenshots/anssi_memo.png)

![Vérification du scellement (preuve reproductible côté auditeur) — `verify_anssi_memo.py` **recalcule** le SHA-256 du contenu de conformité (`compliance-measures.json`) et confirme qu'il **correspond à l'empreinte estampillée en pied de page** du mémo : sortie « OK … » et **code 0** si concordant, « DIVERGENCE … » et **code 1** sinon (avec attendu vs trouvé). Toute altération d'un catalogue change le JSON, donc l'empreinte — une divergence révèle un mémo périmé ou un contenu modifié après scellement. L'auditeur **rejoue la preuve** sans faire confiance au document. La vérification couvre **le `.docx` ET le PDF** (`pdftotext`) — le PDF est une **preuve autonome**, vérifiable sans l'archive Office ; un PDF présent mais divergent échoue, un PDF absent ne fait pas échouer (le `.docx` reste la source scellée). **Testé** (`docs/compliance/test_memo_seal.py` : concordance `.docx` et PDF, format SHA-256, détection d'altération) et **vérifié en CI** à chaque push](docs/screenshots/memo_verify.png)

![Mémo ANSSI — **détail mesure-par-mesure** : le mémo embarque désormais, pour chaque cadre, un tableau **référence → statut → contrôles de plateforme / reste à faire**, généré depuis les **catalogues de conformité** (`nis2/dora/cra-measures.ts`) via un **export SSOT** (`compliance-measures.json`) gardé anti-dérive en CI — le document ne peut pas mentir sur ce que la plateforme déclare. Ex. NIS2 `21(2)(b)` Gestion des incidents → **Couvert** (cycle de vie SLA/MTTA/MTTR, détections corrélées SENTINEL, playbooks SOAR gouvernés) ; `21(2)(d)` Chaîne d'approvisionnement → **Partiel** (veille CTI, VEX exploitabilité) avec « à faire : évaluation sécurité fournisseurs + SBOM contractuel ». Chaque mesure partielle porte son **reste à faire** (champ `path`), les hors-périmètre sont **assumés** (ex. hygiène/formation organisationnelle). 7 pages, NIS2 a–j + DORA + CRA](docs/screenshots/anssi_memo_measures.png)

La plateforme ne se contente pas de détecter : elle aide à **tenir les délais réglementaires**. Les obligations de notification sont ancrées dans le **texte officiel** récupéré depuis EUR-Lex (via le connecteur Ansvar) — **jamais de mémoire** — et outillées de bout en bout.

- **6 provisions citées** : CRA art. 13/14, NIS2 art. 23, RGPD art. 33/34, DORA art. 19.
- **Cadence commune 24 h / 72 h / rapport final** (CRA + NIS2) calculée automatiquement.
- **Minuteur réglementaire** dans la console (onglet Incidents) : statut par échéance, liens EUR-Lex.
- **Export du dossier de notification** pré-rempli depuis l'incident (format machine-readable, CRA art. 14(8)).

![KPI « prochaine échéance réglementaire » sur le tableau de bord — la rangée de tuiles gagne une tuile dédiée, dérivée de la **synthèse serveur** (`summarizeDeadlines`) : le **temps avant la prochaine notification due** (ex. « 3 h ») ou, s'il y en a, le **nombre d'échéances dépassées** (« 2 dépassée(s) »). Passe en **tone d'alerte** quand une échéance est imminente (≤ 6 h) ou dépassée, le sens porté par le **texte** (WCAG). **Même source** que le bandeau de `LiveDeadlines` et le détail par régime — une seule vérité. **Dégradation honnête** : la tuile est **omise** si le service regtimer est indisponible (pas de tuile factice) ou si rien n'est en attente. Non-régression : portail 253](vigie/docs/screenshots/kpi_deadline.png)
- **Priorisation des vulnérabilités** CVSS × EPSS × KEV + **VEX CycloneDX** sur données CVE réelles citées (NVD/FIRST/CISA).

```bash
sentinel-content regtimer --aware 2026-12-13T03:40:00Z --manufacturer --severe-incident \
  --essential-entity --significant-incident --personal-data --notify-md   # dossier de notification
sentinel-content vex --input vulns.json --out vex.json                    # VEX CycloneDX 1.5
```

> Détails et citations : [`docs/REGULATORY-OBLIGATIONS.md`](docs/REGULATORY-OBLIGATIONS.md) · [`docs/VULN-PRIORITIZATION.md`](docs/VULN-PRIORITIZATION.md) · [`docs/COMPLIANCE.md`](docs/COMPLIANCE.md).
>
> ⚠️ Calcul d'échéances et aide à la décision — **pas un avis juridique**. La qualification du rôle (fabricant, entité essentielle/importante, responsable de traitement) reste à l'appréciation de l'analyste.

---

## Qualité, sécurité & CI

Chaque *commit* est validé automatiquement par l'intégration continue ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) :

- **Syntaxe & lint shell** — `bash -n` et `shellcheck -S error` sur l'installateur, le bootstrap et l'installateur Scale.
- **Intégrité de l'installateur** — équilibre des *heredocs* embarqués et compilation (`py_compile`) des 11 modules Python embarqués.
- **Non-régression du Copilot** — [`tests/test_copilot_pipeline.py`](tests/test_copilot_pipeline.py) rejoue la séquence réelle `plan → requête → recherche → réponse` et verrouille : réponse toujours fondée sur de vrais événements (même LLM en panne ou JSON invalide), auto-réparation sur mapping dégradé, **filtre tenant forcé toujours présent, aucune fuite inter-tenant**.
- **Démarrage robuste du frontal** — [`tests/test_nginx_up.sh`](tests/test_nginx_up.sh) (11 cas) couvre la phase `reverse_proxy` et le preflight : le frontal nginx démarre proprement, ou **échoue avec un diagnostic actionnable** (config invalide, ou port 80/443 tenu par un autre service — nommé). Le conflit de port frontal est détecté **dès le preflight** (en ~30 s, avant l'installation Wazuh), pas après 10 min.

![Correctif reverse_proxy — démarrage robuste du frontal nginx](docs/screenshots/reverse-proxy-fix.png)
- **Diagnostic `check`** — [`tests/test_check_command.sh`](tests/test_check_command.sh) (9 cas) couvre les blocages (port tenu, mauvaise série Wazuh, état mixte, cumul) **et** la posture de sécurité : `ADMIN_CIDR=any` est signalé comme recommandation de durcissement (SSH + API 55000 ouverts) sans bloquer l'installation, tandis qu'un CIDR restreint est confirmé OK.
- **Édition Scale** — 129 tests : le bus sémantique (offsets, isolation tenant, DLQ, replay, rotation de segment, lecture résiliente, normalisation OCSF, capacités), **les connecteurs multi-source** (`test_connectors.py` : parité de schéma des **10 sources**, mappings ATT&CK CloudTrail/Entra/Okta/Google Workspace/Microsoft 365/CrowdStrike/Cloudflare/GitHub/Proofpoint (dont sous-techniques), robustesse, intégration bus multi-source) **le corrélateur multi-événements** (`test_correlate.py` : pulvérisation/devinette/bourrage/compromission d'identifiants **exfiltration T1041** (accès préalable + volume sortant, jamais le volume seul) **rançongiciel T1486** (chiffrement de masse : fichiers distincts > seuil) **inhibition de restauration T1490** (suppression de clichés/sauvegardes) **chaîne persistance→escalade** (compte créé T1136/T1098 puis élévation T1068/T1548) **et déplacement latéral T1021** (un compte → nombreux hôtes distincts), cloisonnement tenant, fenêtre glissante, déduplication, boucle du bus), **le pont bus → Vigie** (`test_detection_forwarder.py` : idempotence par offset, blocage/retente sur échec transitoire, saut du 404, isolation inter-topics) **et le banc d'essai de débit** (`test_bench.py` : les événements synthétiques traversent le vrai pipeline sans erreur, consommation sans perte, bout-en-bout sans rejet, nettoyage du répertoire temporaire).
- **Pack de contenu** — 68 tests stdlib (CTI, store, Atomic, playbooks, scoring de priorité, fuzz) dont la **bibliothèque de détection ATT&CK** (`test_detections.py` : intégrité du catalogue de 74 techniques, cohérence de la couverture, enrichissement OCSF trié par sévérité, robustesse aux entrées hostiles).
- **Cohérence de version** — `VERSION`, la version de l'installateur **et le badge du README** sont alignés (garde CI anti-dérive).
- **Installateur prêt à l'emploi** — `bootstrap.sh` et les installateurs sont versionnés **exécutables** (une garde CI vérifie le bit `+x`), donc `sudo ./bootstrap.sh` fonctionne dès le `git clone`.
- **Porte locale en une commande** — `make test` rejoue **118 tests** (44 shell + 74 Python : copilot, Scale, pack de contenu) ; `make check` ajoute lint + équilibre des heredocs. Mêmes contrôles qu'en CI, avant de pousser.

Côté exécution, la plateforme applique le moindre privilège (services dédiés, actions privilégiées désactivées par défaut, secrets hors dépôt) et fournit `sudo sentinel-soc healthcheck` pour un contrôle de santé complet, test IA et isolation multi-tenant inclus.

---

## Documentation

| Document | Contenu |
|---|---|
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Procédure de déploiement, phases, options ciblées |
| [`docs/OPERATIONS.md`](docs/OPERATIONS.md) | Exploitation quotidienne, CLI, sauvegardes |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Composants, flux de données, choix de conception |
| [`docs/SCALE.md`](docs/SCALE.md) | Édition Scale, couches, ordre de déploiement par ROI |
| [`docs/CONTENT.md`](docs/CONTENT.md) | Pack de contenu enterprise (CTI, BAS, règles, playbooks) |
| [`docs/THREAT-MODEL.md`](docs/THREAT-MODEL.md) | Modèle de menace STRIDE + risques résiduels |
| [`docs/VULN-PRIORITIZATION.md`](docs/VULN-PRIORITIZATION.md) | Priorisation CVSS×EPSS×KEV + VEX |
| [`docs/COMPLIANCE.md`](docs/COMPLIANCE.md) | Experts réglementaires (ISO, CRA, NIS2…) et statut |
| [`docs/SECURITY-AUDIT.md`](docs/SECURITY-AUDIT.md) | Audit de sécurité (findings + validation) |
| [`docs/ACCESSIBILITY-AUDIT.md`](docs/ACCESSIBILITY-AUDIT.md) | Audit d'accessibilité WCAG 2.1 AA |
| [`docs/TESTING.md`](docs/TESTING.md) | Stratégie de test et couverture |
| [`docs/OWASP-AUDIT-2025.md`](docs/OWASP-AUDIT-2025.md) | Audit OWASP Top 10:2025 (console/API) |
| [`docs/FINECOMB-AUDIT.md`](docs/FINECOMB-AUDIT.md) | Audit finecomb (concurrence, ReDoS, atomicité fichier) |
| [`docs/DISHONEST-CODE-AUDIT.md`](docs/DISHONEST-CODE-AUDIT.md) | Audit « code malhonnête » (failles silencieuses, stubs) |
| [`docs/COMPLIANCE-GAP-ANALYSIS.md`](docs/COMPLIANCE-GAP-ANALYSIS.md) | Gap-analysis NIS2 art.21 (score de couverture) |
| [`docs/TECH-DEBT.md`](docs/TECH-DEBT.md) | Registre de dette technique priorisé |
| [`docs/api/openapi.yaml`](docs/api/openapi.yaml) | Spec OpenAPI de l'API console (+ guide 42Crunch) |
| [`docs/ALIGNMENT-DOSSIER-TECHNIQUE.md`](docs/ALIGNMENT-DOSSIER-TECHNIQUE.md) | Alignement sur le dossier technique « SOC as a Service » + feuille de route |
| [`SECURITY.md`](SECURITY.md) | Politique de divulgation coordonnée |
| [`docs/adr/0001-single-artifact-installer.md`](docs/adr/0001-single-artifact-installer.md) | ADR — installateur mono-artefact |
| [`docs/REGULATORY-OBLIGATIONS.md`](docs/REGULATORY-OBLIGATIONS.md) | Obligations de notification CRA/NIS2 (texte officiel cité) |
| [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) | Incidents fréquents et correctifs |
| [`docs/WAZUH-5-COMPAT.md`](docs/WAZUH-5-COMPAT.md) | Compatibilité Wazuh 5.0 : impact, garde-fou, feuille de route |
| [`config/sentinel-soc.conf.example`](config/sentinel-soc.conf.example) | Référence de configuration commentée |

---

## Licence & attribution

SENTINEL-AGENTIC-SOC s'appuie sur des logiciels libres (Wazuh, OpenSearch, Trivy…) sous leurs licences respectives — voir [`NOTICE`](NOTICE). Les scripts de déploiement et d'industrialisation de ce dépôt sont distribués selon la [`LICENSE`](LICENSE). Vérifiez la compatibilité des licences avant toute redistribution commerciale.

© Optimium Nexus LLC — SENTINEL-AGENTIC-SOC.
