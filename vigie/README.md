# Vigie — SOC‑as‑a‑Service enterprise, multi‑clients

Plateforme SOC managée **multi‑tenant**, enterprise‑grade, construite selon le
dossier technique « Plateforme SOC as a Service ». Vigie est le produit
**enterprise** ; [SENTINEL‑AGENTIC‑SOC](https://github.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC)
reste le SKU **Lite / mono‑tenant / une‑commande**. Les deux partagent les mêmes
**librairies métier** (`packages/content/`), portées depuis SENTINEL.

| Facturation à l'usage | Réponse SOAR (4‑eyes, idempotente) |
| --- | --- |
| ![Facturation](docs/screenshots/portal.png) | ![SOAR](docs/screenshots/soar.png) |

![Flux agent compagnon — expédition exactement‑une‑fois](docs/screenshots/agent-flow.png)

![Découverte réseau en 3 passes](docs/screenshots/discovery.png)

![Clustering & haute disponibilité — actif/actif et actif/passif](docs/screenshots/ha.png)

![Drill de reprise après sinistre — RPO=0, RTO mesuré](docs/screenshots/dr.png)

![Chaîne d'attestation des binaires d'agent](docs/screenshots/supplychain.png)

![Couverture conformité — obligations citées ↔ preuves livrées](docs/screenshots/compliance.png)

![Échéances réglementaires en cours — par urgence](docs/screenshots/deadlines.png)

![Conformité du parc — vue plateforme multi-tenant](docs/screenshots/parc.png)

![Runbook d'exploitation — procédures reliées aux artefacts](docs/screenshots/runbook.png)

| Export PDF du relevé de conformité (rendu réel) |
| --- |
| ![Relevé PDF](docs/screenshots/pdf.png) |

![Test de fumée E2E — détection → conformité](docs/screenshots/smoke.png)

![Horodatage RFC 3161 du relevé de conformité](docs/screenshots/tsa.png)

![Registre d'émissions de relevés — append-only, tenant-scopé](docs/screenshots/issuance.png)

![Archivage WORM du relevé à l'émission — coffre S3, signature SigV4](docs/screenshots/archive.png)

![Vérification d'archive côté auditeur — openssl seul, altération détectée](docs/screenshots/verify.png)

![Émission groupée sous leadership — ferme la boucle d'archivage](docs/screenshots/issueall.png)

![Émission groupée planifiée — archivage continu et automatique](docs/screenshots/cron.png)

![Observabilité — /metrics Prometheus + alertes sur la posture d'archivage](docs/screenshots/metrics.png)

![Tableau de bord opérateur — santé d'archivage du parc](docs/screenshots/health.png)

![Export probant scellé — posture d'archivage du parc à un instant T](docs/screenshots/snapshot.png)

![Vérification en lot d'un export du coffre — rapport d'audit](docs/screenshots/batch.png)

![Export du coffre en tar.gz — récupérer et vérifier en deux commandes](docs/screenshots/export.png)

![Index d'export signé — cataloguer un export sans l'ouvrir](docs/screenshots/index.png)

![Journal d'exports — piste d'audit append-only](docs/screenshots/exportlog.png)

![Registre chaîné des exports — piste d'audit infalsifiable](docs/screenshots/chain.png)

![Tête de chaîne scellée + horodatée — ancrage externe](docs/screenshots/head.png)

![Vérificateur d'ancre autonome — openssl seul, sans Vigie](docs/screenshots/anchor.png)

![Supervision de l'intégrité de la piste d'audit — portail plateforme](docs/screenshots/integrity.png)

![Sonde d'intégrité automatique — /integrityz fail-closed vers alerte Prometheus](docs/screenshots/probe.png)

![Ancrage à la demande — la tête scellée archivée dans le coffre WORM](docs/screenshots/anchor-now.png)

![Ancrage planifié — CronJob quotidien vigie-anchor vers le coffre WORM](docs/screenshots/anchor-cron.png)

![Historique des ancrages — table append-only anchor_log + dernier ancrage au portail](docs/screenshots/anchor-log.png)

![Fraîcheur d'ancrage — métrique + alerte si le CronJob s'arrête silencieusement](docs/screenshots/anchor-freshness.png)

![Vérificateur de couverture d'ancrage — côté auditeur, sans Vigie ni jq](docs/screenshots/anchor-coverage.png)

![Bundle d'audit complet — l'export inclut anchors.json, vérifiable sans Vigie](docs/screenshots/audit-bundle.png)

![Export du bundle d'audit au portail — en un clic, sans CLI](docs/screenshots/portal-export.png)

![Versionnage de la clé de sceau — rotation vérifiable côté auditeur](docs/screenshots/key-rotation.png)

![Procédure de rotation de clé outillée — build-keyring.sh + trousseau d'audit](docs/screenshots/rotation-procedure.png)

![Posture de conformité agrégée — un verdict décisionnel + export du rapport d'audit](docs/screenshots/compliance-posture.png)

![Fraîcheur du renseignement CTI — un signal périmé est signalé, jamais appliqué en silence](docs/screenshots/cti-freshness.png)

![Posture de fraîcheur CTI du parc — métrique Prometheus + alerte sur signaux périmés](docs/screenshots/cti-posture.png)

![Upsert CTI en lot — rafraîchissement de flux atomique, idempotent, tout-ou-rien](docs/screenshots/cti-bulk.png)

![Gouvernance des SLA de remédiation — dépassements par bande + bandeau portail](docs/screenshots/sla-summary.png)

![Posture SLA du parc — métrique Prometheus + alerte, agrégée sans fuite de données (SECURITY DEFINER)](docs/screenshots/sla-parc.png)

![Santé opérationnelle de la plateforme — quatre fronts de supervision agrégés en un verdict](docs/screenshots/platform-health.png)

![Acceptation de risque outillée — bornée, avec ré-entrée automatique au SLA à l'expiration](docs/screenshots/risk-accept.png)

![Acceptation de risque depuis le portail — formulaire responder par ligne, validé côté API](docs/screenshots/accept-portal.png)

![Registre des acceptations de risque — audité, tenant-scopé, avec statut (active/expiring_soon/expired)](docs/screenshots/accept-register.png)

![Registre des acceptations au portail — suivi dans le temps, statut porté par le texte (WCAG)](docs/screenshots/accept-register-portal.png)

![Piste d'audit — lecture tenant-scopée, append-only, réservée admin, filtrable](docs/screenshots/audit-trail.png)

![Piste d'audit au portail — rendue dans la page Administration, réservée admin](docs/screenshots/audit-portal.png)

![Export CSV de la piste d'audit — RFC 4180, échappement correct, téléchargé via le BFF](docs/screenshots/audit-csv.png)

![SLA de prise en charge des incidents — délai par gravité, acquittement audité, dépassements mesurés](docs/screenshots/incident-sla.png)

![Acquittement d'incident au portail — résumé SLA + bouton Acquitter par incident ouvert](docs/screenshots/incident-ack-portal.png)

![Posture SLA d'acquittement du parc — métrique Prometheus + alerte, agrégée sans fuite (SECURITY DEFINER)](docs/screenshots/incident-parc.png)

![Cycle de vie de l'incident — assignation, résolution, et temps moyens MTTA/MTTR par tenant + agrégat Prometheus](docs/screenshots/incident-lifecycle.png)

![Cycle de remédiation des vulnérabilités — assignation, correction, et MTTR par tenant + agrégat Prometheus](docs/screenshots/remediation.png)

![Carte de score du tenant — note globale A→F unifiant réponse incidents, remédiation vulnérabilités, posture réseau et **chaînes d'attaque persistantes** (capstone KPI)](docs/screenshots/scorecard.png)

![Posture réseau dans la tuile de score — la surface d'administration remontée par SENTINEL (`ADMIN_CIDR`) devient un signal de posture dans le portail : `ouverte à tous` (warn) / `restreinte` (ok) / `inconnue` (neutre, non remontée). Le sens passe par le texte, jamais la couleur seule (WCAG). Lib pure `describeNetworkPosture` ; prop optionnelle omise quand la posture n'est pas remontée. Boucle de visibilité SENTINEL → Vigie. Tests `test/network-posture.test.ts` + `PostureTile.test.tsx` (portail : 190 tests)](docs/screenshots/network_posture.png)

![Rapport exécutif imprimable — document archivable consolidant scorecard, MTTA/MTTR, posture et détail SLA (export PDF)](docs/screenshots/report.png)

![Outbox de notifications — alertes dérivées de façon déterministe, idempotentes, acquittables, cloisonnées par tenant](docs/screenshots/notifications.png)

![Scan de notifications planifié — CronJob horaire qui balaie tous les tenants et remplit l'outbox automatiquement](docs/screenshots/scan-schedule.png)

![Dispatcher de webhooks sortants signés — livre l'outbox au webhook du tenant avec une signature HMAC-SHA256, marque livré sur 2xx](docs/screenshots/webhook.png)

![Livraison webhook — backoff exponentiel (un endpoint en panne n'est pas martelé) et journal de livraison tracé, cloisonné par tenant](docs/screenshots/delivery_journal.png)

![Supervision de la livraison webhook — métriques Prometheus agrégées sur le parc (tentatives, échecs, backoff en cours) et alerte opérateur, sans franchir la RLS](docs/screenshots/webhook_observability.png)

![Ré-essai manuel de livraison — après réparation d'un endpoint, ré-arme le backoff et re-dispatche en un appel audité, cloisonné par tenant](docs/screenshots/delivery_retry.png)

![Livraison webhook — cycle de vie complet : configurer, livrer, journaliser, backoff, superviser, rejouer, retenir (purge 90j), cloisonné par tenant](docs/screenshots/webhook_lifecycle.png)

![Posture du tenant sur le tableau de bord — verdict ok/dégradé par tenant, dérivé des SLA remédiation + acquittement](docs/screenshots/tenant-posture.png)

![Worklist « à traiter » du tenant — éléments réellement en dépassement, triés du plus urgent au moins urgent](docs/screenshots/worklist.png)

> **Exploitation** : le [runbook](docs/RUNBOOK.md) relie chaque procédure (DR,
> supply‑chain, réponse SOAR, échéances, migration Wazuh) à un script ou endpoint
> réel ; un validateur CI (`docs/validate_runbook.py`) casse le build si une
> référence n'existe plus.

> **Conformité citable** : la matrice de traçabilité
> [`docs/COMPLIANCE-MATRIX.md`](docs/COMPLIANCE-MATRIX.md) relie chaque obligation
> (CRA, NIS2, RGPD, DORA — textes cités depuis EUR‑Lex) à la preuve livrée et
> testée. C'est une traçabilité technique, pas une certification.

> **État : phases 1 à 4 livrées et testées** (fondations + plateforme + contenu +
> commercialisation), **durabilité (phase 3) en cours**. L'**API** (NestJS,
> PostgreSQL + RLS, OIDC/Keycloak), le **portail** (Next.js), l'**ingestion
> Wazuh** priorisée par le risque, les **notifications réglementaires**
> (CRA/NIS2/DORA/RGPD), le **moteur SOAR** gouverné (4‑eyes, idempotent), le
> **CTI**, l'**onboarding self‑service**, la **facturation à l'usage**, le
> **clustering & la haute disponibilité** (actif/actif multi‑zone **et**
> actif/passif inter‑région, CloudNativePG standby synchrone RPO=0, élection de
> leader par verrou consultatif, `GET /v1/cluster/status`), la **chaîne de
> conformité probante** (relevé scellé → horodaté RFC 3161 → registre append‑only
> → archivage WORM S3 → vérifiable par un tiers) et l'**ingestion idempotente**
> (exactement‑une‑fois) sont **réels et couverts par tests** (API **390** +
> portail **184** + isolation RLS **17 contrôles** + overlays HA validés par schéma
> en CI). Chaque brique est livrée « réelle et testée », jamais factice (principe
> hérité de l'audit dishonest‑code). Détail et reste à faire :
> [`docs/PROGRAM-PLAN.md`](docs/PROGRAM-PLAN.md).

## Arborescence

```
vigie/
├── apps/
│   ├── portal/           # ✅ Portail Next.js 15 (vulns, incidents, SOAR,
│   │                     #    admin, onboarding, facturation)
│   ├── api/              # ✅ API NestJS/TS (RLS, OIDC, SOAR, CTI, HA,
│   │                     #    ingestion idempotente, facturation)
│   └── regtimer/         # ✅ Service notifications réglementaires (Python)
├── agent-gateway/        # ✅ Ingress mTLS des agents (Go, identité
│                         #    autoritative par certificat, anti‑usurpation)
├── agent/                # ✅ Agent compagnon Go (expédition idempotente ;
│                         #    collecte/découverte à enrichir — phase 3)
├── packages/
│   ├── contracts/        # ★ OpenAPI 3.1 — source de vérité de l'API
│   ├── db/               # ★ Schéma PostgreSQL + RLS (isolation tenant)
│   ├── authz/            # ★ Modèle d'autorisation (rôles × ressources × actions)
│   └── content/          # ★ Librairies métier PORTÉES de SENTINEL (prouvées)
│       ├── vex.py        #   VEX CycloneDX + priority_score (§7)
│       ├── reg_timer.py  #   Notifications CRA/NIS2/DORA/RGPD (§10)
│       ├── playbooks.py  #   Playbooks IR
│       ├── cti_feeds.py  #   CTI abuse.ch
│       └── atomic.py     #   Atomic Red Team (BAS)
├── infra/
│   ├── helm/             # Charts Kubernetes (phase 1)
│   └── opentofu/         # IaC (phase 1)
├── docs/
│   ├── PROGRAM-PLAN.md   # ★ Phases, critères de sortie, ops/cert/juridique
│   ├── ARCHITECTURE.md   # ★ Architecture cible (3 zones, composants, flux)
│   └── adr/              # Décisions d'architecture
├── .claude/              # ★ Kit d'automatisation (hooks, sous‑agents, skills)
└── CLAUDE.md             # ★ Conventions de construction (garde‑fous)
```

★ = contrats, source de vérité ; ✅ = applicatif livré et testé.

## Par où commencer
1. `docs/PROGRAM-PLAN.md` — la feuille de route, l'état des phases et ce que « enterprise‑grade » exige.
2. `docs/ARCHITECTURE.md` / `docs/ARCHITECTURE-HA.md` — la cible technique et la haute disponibilité.
   `docs/COMPLIANCE-CHAIN.md` — la chaîne probante (tamper-evidence) de bout en bout et sa supervision.
3. `packages/contracts/openapi.yaml` + `packages/db/schema.sql` — les contrats (API + schéma/RLS).
4. `apps/api` + `apps/portal` — le code livré, avec ses tests (`npm run verify`).
5. `CLAUDE.md` — comment on construit (et comment l'IA est garde‑fouée).
