# Vigie — Plan de programme

Objectif : **un vrai SOC‑as‑a‑Service enterprise, multi‑clients**, le plus
complet, le plus automatisé et le mieux enterprise‑grade possible — construit
par **phases à critères de sortie mesurables**, pas d'un bloc.

## Principe directeur

Évoluer par *strangler*, pas réécrire à l'aveugle : **réutiliser les actifs
métier prouvés** de SENTINEL (`packages/content/`) et bâtir autour un **socle
enterprise** (multi‑tenant dur, identité, résilience, observabilité, conformité
automatisée). « L'IA propose, le code vérifie » : toute autonomie passe un
contrôle déterministe.

## Ce que « enterprise‑grade » exige (définition de fait)

| Pilier | Exigence concrète | Preuve de sortie |
|---|---|---|
| Isolation multi‑tenant | PostgreSQL **RLS** + cellules Wazuh dédiées | Test role×route×tenant : 0 fuite inter‑tenant |
| Identité | SSO SAML/OIDC, **MFA**, SCIM, RBAC fin, audit inviolable, bris‑de‑glace | Connexion SSO + MFA réelle ; journal signé |
| Résilience | HA (pas de SPOF), RPO/RTO définis **et testés** | Bascule + restauration rejouées |
| Supply‑chain | Images signées, **SBOM**, SAST/SCA/DAST en CI, secrets en coffre | Build reproductible, 0 secret en clair |
| Observabilité | Traces/métriques/logs corrélés (OTel), SLO/SLA | Dashboard p95, alerting actif |
| Conformité | Preuves **NIS2/DORA/CRA/RGPD** générées en continu | Rapport d'écart + `reg_timer` branchés |
| Exploitation | Astreinte 24/7, runbooks, escalade | Ne **jamais** vendre « pleinement autonome » sans on‑call |

> **Enterprise‑grade n'est pas que du logiciel (~50 %).** Il faut aussi :
> certifications (ISO 27001 / SOC 2 ; **HDS** si données de santé), juridique
> (DPA, résidence des données), et — marché francophone / Afrique de l'Ouest —
> **résidence locale, mobile money (CinetPay) et résilience hors‑ligne**.

## Phases et critères de sortie

| Phase | Contenu | Critère de sortie |
|---|---|---|
| **0 — Fondations** (ici) | Plan, architecture, contrats (API/DB/authz), kit Claude Code, portage métier | Les contrats compilent/valident ; le kit garde‑fou fonctionne |
| **1 — Socle enterprise (MVP)** | K8s+GitOps+IaC, API NestJS, PostgreSQL+RLS, Keycloak (SSO/MFA), adaptateur Wazuh, observabilité OTel, CI (SAST/SCA/DAST, images signées) | Un tenant créé via SSO voit **ses** données uniquement ; déploiement GitOps reproductible |

> **Progression phase 1.** ✅ **Isolation RLS prouvée** : `packages/db/schema.sql`
> (RLS forcée, fail-closed, journal append-only) + `packages/db/test_rls.sql`
> (5 contrôles : fail-closed, isolation lecture, WITH CHECK écriture, retour
> tenant, append-only) exécuté en CI contre un service PostgreSQL 16
> (`.github/workflows/ci-vigie.yml`).
>
> ✅ **API NestJS (tranche verticale)** : `apps/api` — garde JWT (tenant issu du
> jeton vérifié, jamais du corps), DB scopée par tenant (`SET LOCAL app.tenant`
> par transaction → RLS active), filtre d'erreurs **RFC 9457**, routes
> `/v1/me` et `/v1/assets`. **4 tests e2e verts** contre PostgreSQL réel :
> liste scopée, **404‑hors‑tenant (pas 403)**, identité, 401 `problem+json`.
> Compilation TypeScript stricte + patterns enforcés.
>
> ✅ **Identité OIDC (Keycloak)** : la garde vérifie les jetons par **RS256 +
> JWKS** (signature + issuer + audience + expiration), tenant issu du claim
> vérifié. Config Keycloak livrée (`infra/keycloak/` : realm `vigie` avec
> rôles, **MFA TOTP**, mapper `tenant`, audience `vigie-api`, compose). **6
> tests e2e** prouvent accept/rejet (clé hors JWKS, issuer, audience, expiré,
> absent) avec un JWKS local — sans Keycloak vivant.
>
> ✅ **Adaptateur Wazuh (cœur SOC)** : `apps/api/src/wazuh` — normalise une
> alerte Wazuh, résout le **tenant depuis l'agent** (table `agent` sans RLS,
> lookup plateforme), puis écrit une `vulnerability` priorisée (`priorityScore`
> porté en TS, miroir du Python) ou un `incident` (sévérité S1‑S4), sous RLS.
> Ingestion gardée par le rôle `ingest`. **9 nouveaux tests** (6 priorité + 5
> adaptateur unités, 4 e2e : ingestion→bon tenant, isolation, 403 hors‑rôle,
> 404 agent inconnu). Endpoint `GET /v1/vulnerabilities` (tenant‑scopé) ajouté.
> **25/25 tests verts** au total.
>
> ✅ **Boucle de notification réglementaire** : service Python `apps/regtimer`
> expose le métier `reg_timer` (CRA art. 14 / NIS2 art. 23 / DORA art. 19 /
> RGPD art. 33‑34, échéances citées EUR‑Lex) — **source unique**, non dupliquée
> dans l'API. Profil réglementaire du tenant dans `tenant_profile` (sous RLS,
> jamais sur la table racine) ; rôles **déclarés**, jamais déduits. Endpoint
> `GET /v1/incidents/:id/notification` (tenant‑scopé, hors tenant → 404) qui
> calcule le dossier depuis l'incident + le profil. L'adaptateur Wazuh marque
> `personal_data` depuis les groupes de conformité (RGPD/PCI/HIPAA). Indispo du
> service → 503 (pas d'échec silencieux). **10 nouveaux tests** (6 service Python
> réel + 3 e2e : régimes depuis profil, isolation 404, profil non déclaré ;
> +1 adaptateur). Contrat OpenAPI enrichi (schéma `NotificationDossier`).
>
> ✅ **Observabilité OpenTelemetry (API)** : `apps/api/src/otel` — bootstrap
> `NodeSDK` (traces + métriques OTLP/HTTP) avec auto-instrumentation HTTP /
> Express / NestJS / **pg**, démarré avant tout import applicatif
> (`otel/instrumentation.ts`) pour patcher avant chargement. `TenantSpanInterceptor`
> enrichit chaque trace de `vigie.tenant_id` + `vigie.role_count` — **jamais** le
> jeton ni les noms de rôles (pas de PII). Destinations (Tempo/Prometheus) via
> `OTEL_EXPORTER_OTLP_ENDPOINT`, hors code. **5 nouveaux tests** (exporteur en
> mémoire : attributs posés, non-divulgation, robustesse sans span/sans auth,
> construction du SDK). **34/34 tests verts** au total.
>
> ✅ **API d'administration (self-service)** : `apps/api/src/admin` — remplit
> les tables jusque-là « seedables » en SQL seulement. `POST /v1/admin/agents`
> enrôle un agent (idempotent sur agent_id ; **409** si l'agent_id est détenu
> par un autre tenant — pas de revendication inter-tenant, imposée par le code
> car `agent` est hors RLS) ; l'actif lié est **validé sous RLS**. `PUT
> /v1/admin/profile` déclare le rôle réglementaire (`tenant_id = app_tenant()`,
> jamais depuis le corps). Tout gardé par le rôle `admin` (403 sinon), tenant
> depuis l'identité. **7 nouveaux tests** (enrôlement+liste, idempotence, 409
> inter-tenant, 400 actif d'un autre tenant, 403 hors-rôle, profil + isolation,
> 400 mal typé). **41/41 tests verts**. Contrat OpenAPI enrichi (Agent,
> TenantProfile, routes /admin/*).
>
> ✅ **Déploiement Kustomize + GitOps (ArgoCD)** : `vigie/deploy` — base durcie
> (API + regtimer : non-root uid 10001, `readOnlyRootFilesystem`, `cap drop ALL`,
> `seccomp RuntimeDefault`, requests/limits), sondes `/healthz` (liveness) et
> `/readyz` (readiness testant la base), PDB, et **NetworkPolicy** (regtimer
> joignable uniquement depuis l'API, refus d'entrée par défaut). Overlay `prod`
> (namespace PSA « restricted », tags, replicas) + `Application` ArgoCD
> (auto-sync + self-heal). **Aucun secret dans le dépôt** (OpenBao). Côté code :
> endpoints de santé **publics** via un marqueur `@Public()` honoré par la garde
> (le reste de l'API reste protégé). **3 nouveaux tests** (healthz/readyz publics,
> /v1 toujours 401 sans jeton) → **44/44 verts**. Validation : contrôle
> structurel `deploy/validate_manifests.py` (cohérences croisées) **exécuté ici**,
> + job CI `kustomize build | kubeconform -strict`.
>
> ✅ **Images conteneur + chaîne d'approvisionnement** : `Dockerfile` API
> multi-étapes **non-root** (uid 10001, sans dépendances de dev au runtime),
> `tsconfig.build.json` propre (sortie `dist/main.js`, tests exclus) — l'entrée
> `node dist/main.js` **démarre et sert /healthz** (prouvé en smoke-run, sans
> base). Pipeline `release-vigie.yml` : build+push GHCR, **signature keyless
> cosign**, **provenance SLSA** et **SBOM CycloneDX** attestés par digest.
> `docs/SUPPLY-CHAIN.md` (vérification cosign + épinglage par digest + politique
> d'admission). CI : job `images-build` construit les deux images à chaque push
> (valide les Dockerfiles). **44/44 tests verts**, build de prod vérifié.
>
> ✅ **Logs OTel (triade complète)** : `otel/otel-logger.ts` ponte le logger
> NestJS vers les logs OpenTelemetry (exportés OTLP, **corrélés à la trace**
> courante — trace_id attaché automatiquement) tout en gardant la sortie console.
> Branché dans `main.ts` (`useLogger` + `bufferLogs`), bootstrap OTel étendu
> (`logRecordProcessors`). **4 nouveaux tests** (exporteur de logs en mémoire :
> corps + contexte Nest, mapping des sévérités, sérialisation, corrélation de
> trace). **48/48 tests verts**. Observabilité traces+métriques+logs désormais
> complète (exigence CLAUDE.md).
>
> 🚧 **Portail Next.js — socle + verticale vulnérabilités** : `apps/portal`
> (Next.js 15 App Router, TS strict, sortie `standalone`). Logique de priorité
> pure (miroir des bandes §7), client API **côté serveur** (tenant jamais dans
> l'URL, erreur non 2xx → exception), composants accessibles (table sémantique,
> lien d'évitement, focus visible, sens porté par le texte, contrastes AA
> clair/sombre). Page `/vulnerabilities` dynamique ; état « connexion requise »
> honnête tant que l'OIDC n'est pas branché (aucune donnée factice). Image
> conteneur non-root + Deployment/Service durcis, sondes, PDB, NetworkPolicy
> (portail ↔ API). **15 tests vitest** (priorité, client API, formatage,
> composants + a11y), `tsc` strict et `next build` vérifiés localement ; CI :
> job `portal` (verify + build) et image dans `images-build`/release signé.
>
> ✅ **Portail — authentification OIDC** : Auth.js (next-auth v5) + Keycloak,
> client **public PKCE** (`vigie-portal`, aucun secret client à gérer ; seul
> `AUTH_SECRET` est un secret). Logique en fonctions pures testées : fusion du
> compte (jeton/échéance/tenant/rôles), détection d'expiration, **rafraîchissement
> de jeton** (erreur jamais silencieuse) et exposition sur la session. Route
> `/api/auth/[...nextauth]`, contrôle connexion/déconnexion (server actions),
> `getAccessToken()` lit la session. Le jeton porte l'audience `vigie-api` et le
> claim `tenant` → accepté tel quel par l'API. **7 nouveaux tests** (total
> portail **22**), `tsc` strict + `next build` OK. Variables câblées côté k8s
> (config + `AUTH_SECRET` via OpenBao).
>
> ✅ **Portail — incidents + dossier de notification** : `/incidents` (table
> accessible, lien vers le dossier) et `/incidents/[id]/notification` (vue
> conformité réutilisant `/v1/incidents/:id/notification`). `NotificationDossierView`
> rend chaque régime (CRA/NIS2/DORA/RGPD) avec ses étapes datées, l'état
> d'échéance (badge : en retard/imminent/à venir/conditionnel, sens porté par le
> texte), le contenu requis et le disclaimer ; avertissement `role=alert` si le
> profil n'est pas déclaré. 404 (hors tenant/absent) → `notFound()`. Client API
> étendu (`listIncidents`, `getNotification` → null sur 404). **11 nouveaux
> tests** (total portail **33**), `tsc` strict + `next build` OK (routes
> `/incidents`, `/incidents/[id]/notification`).
>
> ✅ **Portail — administration** : `/admin` (server actions, 100 % serveur).
> Déclaration du **profil réglementaire** (fabricant/entité essentielle/entité
> financière) — **ferme la boucle** « profil non déclaré » du dossier de
> notification — et **enrôlement d'agents** (identifiant + actif optionnel).
> Erreurs attendues mappées et affichées (403 rôle, 409 agent d'un autre tenant,
> 400 saisie/actif inconnu) ; non-admin signalé (`role=alert`), jamais masqué.
> Parsing des formulaires en fonctions pures testées. **9 nouveaux tests** (total
> portail **42**), `tsc` strict + `next build` OK (route `/admin`).
>
> **Portail feature-complet** pour les écrans prévus : vulnérabilités, incidents
> + dossier de notification, administration — le tout sous session OIDC.
>
> ✅ **Politique d'admission Sigstore (Kyverno)** : `deploy/policy/kyverno`
> `ClusterPolicy` `verifyImages` en mode **Enforce** — un pod de `vigie-prod` ne
> démarre que si ses images `ghcr.io/optimiumnexusllc/vigie-*` sont **signées**
> (cosign keyless, issuer GitHub Actions, identité = workflow de release, Rekor) ;
> `mutateDigest` réécrit le tag en digest, `required` refuse l'absence de
> signature. `Application` ArgoCD dédiée. Validation : `validate_policy.py`
> (structurel) exécuté ici + CI `kubeconform` contre le schéma CRD Kyverno.
>
> **Socle phase 1 complet** : la chaîne est contrainte de bout en bout — seules
> des images signées par le pipeline s'exécutent en production.

## Phase 2 — en cours

> ✅ **Intégration end-to-end** : test de **parcours analyste complet**
> (`apps/api/test/journey.e2e-spec.ts`) à travers l'API + PostgreSQL + regtimer
> RÉELS — l'admin déclare le profil et enrôle un agent, une alerte Wazuh est
> ingérée, puis l'incident, le **dossier de notification** (CRA+NIS2+RGPD) et la
> vulnérabilité **priorisée** sont relus. Prouve que toutes les briques
> fonctionnent ensemble ; exécuté en CI (service Postgres + python3). Stack
> **docker-compose** « entreprise-en-boîte » (`deploy/compose` : Postgres+RLS+seed,
> Keycloak realm importé, regtimer, API, portail) pour dev/démo, validée
> structurellement (`validate_compose.py`).

> ✅ **Moteur SOAR / playbooks** : `apps/api/src/soar` — « l'IA propose, le code
> vérifie ». À l'ingestion d'un constat, les playbooks applicables sont évalués
> (moteur **pur** : rançongiciel, violation de données, vulnérabilité critique)
> et chaque action reçoit une **décision déterministe** : `auto` (sans effet),
> `needs_approval` (action à effet → **4-eyes**), ou `blocked` (garde échouée —
> ex. confinement sans agent, action grave sur constat non grave). Runs + actions
> persistés **sous RLS**, journal **audit append-only**. Endpoints `/v1/playbook-runs`
> (+ approve/reject, rôle `responder`) : une action **bloquée ne peut jamais être
> approuvée**, une action déjà décidée renvoie 409, hors tenant 404. **10 tests**
> (5 moteur + 5 e2e : déclenchement à l'ingestion, 4-eyes, action bloquée, rôle,
> isolation). Bug de concurrence pg (requêtes parallèles sur un client) **détecté
> et corrigé** (sérialisation). **59 tests API verts.**
>
> La plateforme passe d'« observer » à « agir » — de façon gouvernée et auditée.

> ✅ **Portail — vue SOAR (4-eyes)** : `/playbooks` (liste des runs) et
> `/playbooks/[id]` (actions avec décision auto/à approuver/bloqué, motif de
> blocage affiché). Un `responder` peut **approuver/rejeter** les actions à
> effet (server actions) ; les autres sont en lecture seule (rôles exposés sur
> la session OIDC). Messages de retour mappés (ok/403/409/erreur). Le pendant
> humain du moteur SOAR est en place. **10 nouveaux tests** (helper SOAR, client
> API runs/décision, composants) → **52 tests portail**, `tsc` strict +
> `next build` OK (routes `/playbooks`, `/playbooks/[id]`).

> ✅ **Haute disponibilité & clustering** (`docs/ARCHITECTURE-HA.md`) :
> - **Actif/actif stateless** : API/regtimer/portail en HPA (min 2 → N),
>   `topologySpreadConstraints` (zone + nœud) + `podAntiAffinity`, PDB, rolling
>   `maxUnavailable: 0`.
> - **Actif/passif PostgreSQL** : cluster CloudNativePG 3 instances, 1 standby
>   **synchrone** (bascule auto sans perte), services `-rw`/`-ro`, pooler
>   PgBouncer, anti-affinité.
> - **Actif/actif en lecture** : `DbService` sépare écritures (primaire) et
>   lectures (`withTenantRead`, transaction **READ ONLY** vers les réplicas,
>   repli sur primaire si non configuré) ; endpoints de lecture re-routés.
> **4 nouveaux tests** (lecture RLS, isolation, écriture rejetée en READ ONLY,
> écriture OK primaire) → **63 tests API**. Validateurs `validate_ha.py` +
> `kubeconform` (CRD CloudNativePG) en CI. Plus de point de défaillance unique.

> ✅ **Tableau de bord analyste** : endpoint d'agrégat `GET /v1/dashboard/summary`
> (COUNT groupés sous RLS, en lecture) — incidents par sévérité, vulnérabilités
> par bande, runs et **actions SOAR en attente d'approbation**. Page d'accueil du
> portail = tuiles KPI (la tuile « à approuver » passe en alerte si > 0), liens
> vers les vues. **4 tests API** (agrégats après ingestion, isolation tenant) →
> **65 tests API** ; **5 tests portail** (client + KpiTiles) → **57 tests
> portail**. tsc strict + `next build` OK (accueil dynamique).

> ✅ **Audit & migration d'un Wazuh existant** (`packages/wazuh-migrate` +
> `POST /v1/admin/agents/import`) : module **lecture seule** côté Wazuh.
> `WazuhClient` (auth + `/manager/info` + `/agents`), `auditWazuh` (pur : version
> supportée, inventaire agents actifs/déconnectés/jamais connectés/en retard,
> config — détecteur de vulnérabilités, FIM, TLS d'enrôlement, mot de passe),
> `planMigration` (pur : agents→import, écarte les jamais‑connectés, gabarit
> `ossec.conf` de transfert vers l'ingestion), CLI (dry‑run / `--apply`).
> L'import en masse crée les actifs et enrôle sous RLS, résultat par agent
> (conflit inter‑tenant non bloquant). Cadre : Wazuh reste le moteur de
> détection ; « migrer » = auditer puis **adopter**. **11 tests** module
> (`node --test`, Node 22) + **2 e2e** import → **67 tests API**. Contrat
> OpenAPI + job CI `wazuh-migrate`.

> ✅ **Enrichissement CTI (renseignement → priorité)** : table **globale**
> `cti_signal` (par CVE : KEV, exploité, EPSS), hors RLS, écriture gardée par le
> rôle `cti`. Consultée **au scoring** de l'ingestion (élève le facteur
> « exploit » du §7, déclenche l'override KEV + exposé Internet → P1) et par le
> **recalcul** tenant‑scopé `POST /v1/vulnerabilities/recompute` (rôle
> `responder`, audité). `POST /v1/cti` / `GET /v1/cti/:cve`. **4 e2e**
> (band qui monte en P1 après KEV via recalcul, enrichissement dès l'ingestion,
> rôles 403, isolation du recalcul) → **71 tests API**. Contrat OpenAPI à jour.

> ✅ **Portail — CTI exploitable** : la liste des vulnérabilités porte le
> **badge KEV** (« activement exploité », sens par le texte) et un bouton
> **« Recalculer les priorités »** (server action → `/recompute`) réservé aux
> `responder`, avec message de retour. Au passage, **correction d'un décalage de
> contrat** : la liste API renvoie désormais les champs réellement consommés
> (cve, cvss, band, score, state, kev, sla_due, composant via jointure actif) et
> le type portail est aligné. **2 tests portail** (badge KEV, client recompute)
> → **59 tests portail** ; API **71** inchangés. tsc strict + `next build` OK.

> ✅ **Onboarding tenant (self‑service)** : `POST /v1/tenants` (rôle
> **`platform`**) crée un tenant (slug unique, format contrôlé) **et** initialise
> son profil réglementaire **sous le contexte RLS du nouveau tenant** (le
> WITH CHECK impose `tenant_id = app_tenant()`). `GET /v1/tenants` (liste,
> plateforme). Un descripteur de provisioning indique quoi créer dans Keycloak
> (premier administrateur : attribut `tenant` + rôle `admin`). GRANT ciblé
> `SELECT, INSERT ON tenant` ; opération plateforme, hors RLS, gardée par rôle.
> **4 e2e** (création + profil vérifié sous le nouveau tenant, 409 slug pris,
> 400 slug invalide, 403 hors‑plateforme, liste) → **75 tests API**. Contrat
> OpenAPI + RLS SQL (5 contrôles) verts. Dernier maillon multi‑clients du dossier.

> ✅ **Onboarding tenant — écran portail** : route `/onboarding` (Next 15, App
> Router, server action) pour les opérateurs **plateforme**. Formulaire (slug
> validé en miroir du `CHECK` SQL, nom, profil réglementaire initial optionnel
> via « déclarer maintenant »), bannière de succès affichant le **descripteur de
> provisioning Keycloak** (realm `vigie`, attribut `tenant=<claim>`, rôle
> `admin`), table des tenants provisionnés. Dégradation honnête : un 403
> (rôle non‑plateforme) est signalé, jamais masqué — l'API reste la seule
> autorité. Client API `createTenant`/`listTenants` (erreurs attendues renvoyées,
> jamais levées ; `listTenants` lève sur non‑2xx). **+10 tests portail** (parseur
> pur, client API, table) → **69 tests portail**. tsc strict + `next build` OK.
> La boucle self‑service est désormais visible de bout en bout.

> ✅ **Facturation à l'usage (phase 4)** : `GET /v1/billing/usage?period=YYYY‑MM`
> (rôle admin ou plateforme) produit un **relevé déterministe** — quantités
> mesurées sur la fenêtre du mois (incidents et vulnérabilités créés, agents
> enrôlés), **calculée par Postgres** (`interval '1 month'`, pas de date JS) et
> tenant‑scopée par la RLS. Montants en **centimes entiers** (jamais de flottant
> monétaire) calculés depuis une grille `billing_plan` stockée ; sans grille,
> `priced:false` + note — **aucun montant inventé**. `PUT /v1/billing/plans/{id}`
> (plateforme) pose la grille d'un tenant **nommé en chemin**, exécutée sous le
> contexte RLS de ce tenant (`tenant_id = app_tenant()`, WITH CHECK). La table
> `agent` étant hors RLS (résolution de tenant), son décompte porte un filtre
> `tenant_id = app_tenant()` **explicite** — pas de fuite inter‑tenant.
> **5 e2e** (pose plateforme, relevé déterministe total=11550, isolation B
> priced=false + 404 grille, période 2026‑13 → 400, rôles 403) → **80 tests API**.
> Contrat OpenAPI + RLS SQL (5 contrôles, `billing_plan` inclus) verts.

> ✅ **Facturation — écran portail** : route `/billing` (admin ou plateforme)
> avec sélecteur de période (12 derniers mois, navigation GET), relevé d'usage
> (quantités mesurées + lignes de facturation et total **formatés en devise
> depuis des centimes entiers**) et grille tarifaire en vigueur. État honnête
> « non tarifé » (note, **aucun montant inventé**) quand aucune grille ; un 403
> (rôle insuffisant) est signalé, jamais masqué. Helpers purs : `formatCents`,
> `currentPeriod`/`isValidPeriod`/`recentPeriods` (UTC, bornes d'année),
> composant `UsageStatementView`. Client API `getUsage`/`getBillingPlan`
> (lève sur non‑2xx ; 404 → null). **+10 tests portail** → **79 tests portail**.
> tsc strict + `next build` OK (`/billing` route dynamique). Phase 4 visible.

> ✅ **Ingestion durable — idempotence (phase 3)** : la livraison
> **au‑moins‑une‑fois** (retransmission d'agent, rejeu d'un bus) devient
> **exactement‑une‑fois en effet**. Registre `ingest_receipt` (clé
> `(tenant_id, idem_key)`, sous RLS) posé **dans la même transaction** que la
> création de la vulnérabilité/l'incident : une redélivrance retrouve le résultat
> et ne recrée rien. Clé = en‑tête `Idempotency-Key` (prioritaire, retransmission
> d'un même événement) ou, à défaut, **SHA‑256 du payload** (dédoublonnage par
> contenu). Sûr en concurrence : `INSERT … ON CONFLICT DO NOTHING` + lock de ligne
> font que la livraison concurrente bloque puis **rejoue** le résultat committé ;
> un rollback laisse la clé libre (aucune alerte perdue). Réponse enrichie du
> champ `replayed`. **3 e2e** (même clé → 1 insert + replayed, dédoublonnage par
> hachage, clé distincte → nouvel enregistrement) → **83 tests API**. Contrat
> OpenAPI (`/ingest/wazuh` + en‑tête) + RLS SQL (5 contrôles, `ingest_receipt`
> inclus) verts.

> ✅ **Décisions SOAR idempotentes (phase 3)** : approuver/rejeter une action
> devient **idempotent par l'état de la ressource**. Rejouer la **même** décision
> (retransmission, double‑clic) renvoie le résultat déjà posé — **sans ré‑écriture
> ni nouvel audit** (horodatage de décision inchangé). Une décision **opposée**
> sur une action déjà décidée reste un conflit (409) ; la garde déterministe
> (action `blocked` jamais approuvable, 4‑eyes rôle `responder`) est préservée.
> Aucune table ajoutée : l'état `approved`/`rejected` encode l'idempotence (REST
> correct). **Contrat OpenAPI complété** des endpoints SOAR, jusqu'ici absents
> (dette contracts‑first résorbée). e2e SOAR étendu (rejeu = même `decided_at`,
> opposé → 409) ; **83 tests API** verts, RLS 5 contrôles OK.

> ✅ **Rétention du registre d'idempotence (phase 3)** : les reçus
> `ingest_receipt` ne servent que la fenêtre de redélivrance ; au‑delà ils sont
> purgeables sans risque de doublon. Fonction SQL de maintenance
> `purge_ingest_receipts(interval)` (renvoie le nombre purgé), **réservée à un
> rôle BYPASSRLS** (`REVOKE … FROM PUBLIC`) — le rôle applicatif, soumis à la RLS,
> n'en verrait aucun. **CronJob Kustomize** durci (non‑root, RO rootfs, caps
> drop, secret de maintenance hors dépôt) purge au‑delà de 30 jours. **6ᵉ contrôle
> RLS** ajouté (ancien purgé, récent conservé, compte exact). RLS SQL **6
> contrôles** + 21 manifestes validés.

> ✅ **Transparence idempotence — portail SOAR** : l'écran de décision
> (`/playbooks/[id]`) affiche désormais l'**attribution 4‑eyes** de chaque action
> décidée (qui a décidé, quand — `decided_by`/`decided_at`), via le helper pur
> `decisionProvenance` (null tant que non décidée, aucune attribution inventée)
> et le composant `DecisionProvenance`. Messages clarifiés : une décision
> enregistrée rappelle l'idempotence ; un conflit explicite « décision contraire
> impossible ». **+3 tests portail** → **82 tests portail**, tsc strict + `next
> build` OK. Captures régénérées : `portal.png` (facturation) + nouveau
> `soar.png` (décision SOAR, 4‑eyes, garde déterministe), galerie au README.

> ✅ **Agent compagnon Go — socle d'expédition (phase 3)** : binaire léger
> (**stdlib uniquement**, aucun module externe) dans `vigie/agent/`. Il mappe un
> `Finding` vers la charge d'ingestion (`BuildAlert`), dérive une
> **`Idempotency-Key` stable par événement** (`IdempotencyKey`, hachage
> agent+empreinte) et l'expédie via `Client.Ship` avec **rejeu sûr** : erreurs
> transitoires (réseau/5xx/429) réessayées **avec la même clé** (backoff), 4xx non
> réessayé, abandon après `MaxAttempts`. Exploite directement l'ingestion
> exactement‑une‑fois livrée. **Tests Go (httptest)** : clé transmise, rejeu 5xx
> même clé, pas de réessai 4xx, abandon après N, clé déterministe/distincte,
> mapping vuln vs incident — `go vet` + `go test` + `gofmt` verts. **Job CI `agent`**
> ajouté (`ci-vigie.yml`). Schéma `agent-flow.png` + README agent.

> ✅ **Agent‑gateway mTLS (phase 2)** : ingress des agents en Go
> (`vigie/agent-gateway/`). **Terminaison mTLS** (`RequireAndVerifyClientCert`,
> TLS 1.2+), **identité autoritative** dérivée du certificat client (CN) :
> `agent.id` est **forcé** à l'identité du certificat et un corps revendiquant un
> autre `agent_id` est **rejeté (403)** — un agent ne peut pas se faire passer
> pour un autre. Relais vers `/v1/ingest/wazuh` avec jeton de rôle `ingest`, clé
> d'idempotence transmise telle quelle. **Tests Go** dont un **vrai handshake mTLS
> de bout en bout** (AC + certificats générés en test : seul un client signé par
> l'AC est accepté, identité relayée = son CN, client sans certificat refusé au
> handshake), + 401 sans cert, 403 usurpation, propagation du statut amont.
> `go vet`/`go test`/`gofmt` verts, **job CI `go-modules` en matrice** (agent +
> agent‑gateway). README gateway + schéma enrichi.

> ✅ **Découverte réseau en 3 passes (phase 3 — critère de sortie atteint)** :
> package `vigie/agent/discovery`. Un actif n'est **confirmé** que s'il est
> joignable sur **≥ 2 des 3 passes** (écarte un aléa réseau sans retenir un
> service instable). `Prober` injectable (`TCPProber` en prod, factice en test),
> `Discoverer.Run` **déterministe** (tri host/port, l'ordre des passes n'influe
> pas). Chaque actif confirmé devient un `Finding` à **empreinte stable**
> (`disc:host:port`) → la redécouverte est **dédoublonnée** par l'ingestion
> idempotente. Commande `cmd/vigie-discover` (découverte → expédition des
> confirmés). **Tests Go** : stable 3/3, majorité 2/3, instable 1/3 écarté,
> jamais‑vu absent, ordre déterministe, empreinte → clé idempotente, prober TCP
> sur ports ouvert/fermé réels. `go vet`/`go test`/`gofmt` verts (couvert par le
> job CI `go-modules`). Capture `discovery.png`.

> ✅ **DR rejouée — RPO/RTO (phase 3 — critère de sortie atteint)** : drill
> **réel et reproductible** `vigie/deploy/dr/dr-drill.sh`. Il monte un primaire +
> un **standby synchrone** (miroir prod CloudNativePG), insère des transactions
> **committées** (acquittées ⇒ déjà sur le standby), simule un **sinistre** (arrêt
> immédiat du primaire), **promeut** le standby, puis **vérifie qu'aucune
> transaction committée n'est perdue**. Dernier rejeu : **550 committées → 550
> récupérées, 0 perdue (RPO=0)**, **RTO≈0,23 s** ; le drill **échoue** si une seule
> ligne manque. **Job CI `dr-drill`** (installe PostgreSQL 16, exécute le drill,
> publie le rapport en artefact). README dr + capture `dr.png`. Rien n'est simulé
> en façade : sinistre, promotion et vérification sont réels.

> ✅ **Supply‑chain des binaires d'agent (phase 4/5)** : la chaîne d'attestation
> des images est étendue aux **binaires Go** (agent, discover, gateway).
> `vigie/scripts/build-binaries.sh` produit un **build reproductible**
> (`-trimpath`, `-buildvcs=false`, `-ldflags "-s -w -buildid="`, `CGO_ENABLED=0`) —
> **prouvé byte‑identique** sur deux builds (empreintes stables). Job CI
> `binaries-reproducible` (build deux fois + `diff` des `SHA256SUMS`). Job release
> `binaries` : **signature keyless** (cosign `sign-blob`, bundle Sigstore),
> **provenance SLSA** (`attest-build-provenance`) et **SBOM CycloneDX** par
> binaire, publiés en artefacts. Doc `SUPPLY-CHAIN.md` complétée (vérif
> `cosign verify-blob`), capture `supplychain.png`.

> ✅ **Dossier de conformité citable (phase 5)** : `docs/COMPLIANCE-MATRIX.md`
> relie chaque obligation (**CRA art. 14, NIS2 art. 21/23, RGPD art. 32/33,
> DORA art. 19**) à la **preuve concrète livrée et testée** (RLS, SOAR, regtimer,
> drill DR RPO=0, SBOM/signatures, audit append‑only, mTLS…), avec chemins et
> tests. Textes **cités depuis EUR‑Lex** (URLs ELI + horodatage de vérification),
> récupérés via l'expert réglementaire **Ansvar** — pas d'article inventé. Délais
> réels repris du texte (24 h / 72 h / 1 mois ; RGPD 72 h ; CRA 24 h/72 h/14 j).
> Cadre honnête : **matrice de traçabilité technique, ni certification ni avis
> juridique**, déclenchement selon le profil déclaré du tenant. Capture
> `compliance.png`.

> ✅ **Matrice de conformité in‑produit (phase 5)** : `GET /v1/compliance/matrix`
> (rôle admin ou plateforme) **dérive de façon déterministe**, depuis le profil
> déclaré du tenant, les régimes applicables (CRA 14, NIS2 23, DORA 19, RGPD 33)
> et leurs **échéances citées** (données `regimes.ts`, URLs EUR‑Lex ; le calcul
> par incident reste au service regtimer, non dupliqué). Un tenant **non déclaré**
> ne voit aucun régime de profil présumé applicable. Vue portail `/compliance`
> (régimes applicables mis en avant, échéances, liens EUR‑Lex). Table de dispatch
> au lieu d'un switch (hook). **+3 e2e API** → **86 tests API** ; **+2 portail** →
> **84 tests portail** ; OpenAPI + RLS verts ; `next build` OK. Capture actualisée.

> ✅ **Échéances réglementaires en cours (phase 5)** : `GET /v1/incidents/deadlines`
> agrège, pour les **incidents non clôturés** du tenant, les étapes de signalement
> **actives** (en retard / bientôt dues / à venir) calculées par **regtimer**
> (source unique, non dupliquée ; logique d'évaluation factorisée avec le dossier
> de notification), triées par urgence puis délai restant. Un regtimer injoignable
> remonte **503** — aucune échéance masquée (CLAUDE.md §4). Vue portail : volet
> « Échéances en cours » sous la matrice (/compliance), état coloré + reste en
> heures/jours ; dégradation honnête si regtimer down. Ferme la boucle
> **détection → obligation → échéance**. **+1 e2e API** → **87 tests API** ; **+2
> portail** → **86 tests portail** ; OpenAPI à jour, `next build` OK. Capture
> `deadlines.png`.

> ✅ **Compte à rebours vivant + pastille d'alerte (phase 5, portail)** : helpers
> **purs** `lib/countdown` (`hoursUntil`, `stateOf`, `remainingLabel`,
> `summarize`) ; **route BFF** `/api/deadlines` (le jeton de session reste côté
> serveur ; regtimer injoignable → `{unavailable:true}`) ; composant client
> `DeadlineBell` dans la navigation (pastille ⚠ colorée dès qu'une échéance est en
> retard ou bientôt due, sondage 60 s, silencieuse sinon) ; `LiveDeadlines`
> recalcule état et reste **depuis le timestamp d'échéance à la seconde** —
> l'opérateur voit l'urgence sans ouvrir ni recharger la page. Premier composant
> client du portail, introduit proprement (`DeadlinesPanel` statique retiré, code
> mort évité). **+4 tests portail** → **90 tests portail** ; `next build` OK
> (`/api/deadlines` + `/compliance`). Capture `deadlines.png` actualisée (pastille).

> ✅ **Admission durcie — attestations & épinglage (phase 5)** : la politique
> Kyverno `verify-images.yaml` exige désormais, au-delà de la signature keyless,
> les **attestations** `slsa.dev/provenance/v1` et `cyclonedx.org/bom` (mêmes
> identité/Rekor) ; nouvelle `require-digest-pinned.yaml` impose, dans
> `vigie-prod`, l'**épinglage par digest** (`@sha256:`) et le **registre de
> confiance** (bloque `:latest`, non épinglé, registres tiers). Pendant côté
> hôtes : `scripts/verify-binary.sh` (intégrité + `cosign verify-blob`) **refuse
> l'installation** d'un binaire d'agent non vérifié. Validateur
> `validate_policy.py` étendu (attestations + politique d'épinglage) et
> kubeconform sur les deux politiques — **verts en CI**. Capture `supplychain.png`
> actualisée (volet admission). Rien de non vérifié ne tourne, en cluster comme
> sur les hôtes.

> ✅ **Tableau de bord conformité multi-tenant (phase 5, plateforme)** :
> `GET /v1/platform/compliance` (rôle **plateforme**) agrège **par tenant** le
> profil déclaré, le nombre de **régimes applicables** (ComplianceService) et les
> **échéances en retard / bientôt dues** (IncidentsService), plus des totaux de
> parc. Réutilise les services existants (pas de duplication) ; itère les tenants
> par id (modèle de confiance du provisioning) ; la matrice est locale (fiable) et
> les échéances **dégradent par tenant** (`deadlines_available=false`) sans faire
> échouer la vue si regtimer est indisponible. Vue portail `/platform` (tuiles de
> totaux + table, retard/bientôt mis en avant). **+2 e2e API** → **89 tests API** ;
> **+2 portail** → **92 tests portail** ; OpenAPI à jour ; `next build` OK.
> Capture `parc.png`.

> ✅ **Runbook d'exploitation vérifié (phase 5)** : `docs/RUNBOOK.md` relie chaque
> procédure (reprise DR via `dr-drill.sh`/CloudNativePG, vérification
> supply‑chain `verify-binary.sh` + admission Kyverno, réponse SOAR 4‑eyes,
> échéances `/v1/incidents/deadlines` et `/v1/platform/compliance`, purge
> d'idempotence, migration Wazuh, validations avant déploiement) à un **script ou
> endpoint réel**. Principe no‑dishonest‑docs appliqué à l'ops : le validateur
> `docs/validate_runbook.py` **casse la CI** si un chemin ou un endpoint cité
> n'existe plus (anti‑rot), branché au job `deploy-manifests`. Capture
> `runbook.png`.

> ✅ **Export PDF du relevé de conformité (phase 5)** : `GET /v1/compliance/report.pdf`
> (rôle admin ou plateforme) renvoie un **vrai PDF** archivable/signable, dérivé
> de la matrice (profil, régimes applicables cités, échéances, avertissement).
> Générateur PDF **minimal mais valide écrit from scratch** (`compliance/pdf.ts`,
> **sans dépendance** : polices standard Helvetica, texte échappé, pagination,
> xref correct, flux non compressé) — renvoyé via `StreamableFile` (binaire, pas
> de sérialisation JSON). Bouton portail + route BFF `/api/compliance-report` (le
> jeton reste côté serveur). **Prouvé** : le PDF s'ouvre et se rend correctement
> (vérifié à l'œil), `file` le reconnaît comme PDF 1.4. **+3 tests API** (unités du
> générateur : en-tête, pages, échappement, pagination multi‑pages ; e2e endpoint
> binaire) → **92 tests API** ; OpenAPI à jour ; `next build` OK. Capture
> `pdf.png` = **rendu réel** du générateur (régénérable via `make_pdf_capture.sh`).

> ✅ **Test de fumée de bout en bout (phase 5)** : `test/smoke.e2e-spec.ts` exerce
> un **parcours unique** à travers l'API réelle (PostgreSQL + RLS + vrai service
> regtimer) en 7 étapes enchaînées : provisionner un tenant (`POST /v1/tenants`),
> ingérer une alerte et la prioriser (`POST /v1/ingest/wazuh` → incident), lire le
> dossier réglementaire (`/notification`), les échéances (`/deadlines`), la matrice
> (`/compliance/matrix`), la posture du parc (`/platform/compliance`) et le relevé
> PDF (`/compliance/report.pdf`). Garde‑fou d'intégration : si un maillon casse, le
> smoke rompt. **7 étapes vertes** → **99 tests API** ; aucune régression. Capture
> `smoke.png`.

> ✅ **Relevé de conformité scellé (phase 5)** : le PDF (`/v1/compliance/report.pdf`)
> porte désormais une **empreinte SHA‑256** d'une représentation **canonique sans
> horodatage** (recalculable) et un **sceau HMAC‑SHA256** avec une clé de service
> (`COMPLIANCE_SIGNING_KEY` via OpenBao / `vigie-api-secrets` — aucune clé au dépôt),
> dans le document **et** en en‑têtes `X-Content-Digest` / `X-Compliance-Seal`.
> Endpoint `GET /v1/compliance/seal` pour vérifier une archive sans la
> re‑télécharger. Sans clé → « non scellé » (signalé). Primitives **pures**
> (`seal.ts`) testées (empreinte déterministe et sensible au contenu, HMAC vérifié
> contre vecteur, non‑scellé sans clé). **+4 tests API** → **103 tests API** ;
> OpenAPI à jour ; doc de vérification (SUPPLY‑CHAIN). Capture `pdf.png` actualisée
> (section Scellement).

> ✅ **Export CSV de la posture du parc (phase 5, plateforme)** :
> `GET /v1/platform/compliance.csv` (rôle plateforme) sérialise la **même
> agrégation** que `/platform/compliance` en **CSV RFC 4180** (sérialiseur pur
> `csv.ts`, échappement virgule/guillemet/saut de ligne **sans regex**, nulls →
> champs vides). Bouton portail « Exporter en CSV » + route BFF
> `/api/platform-compliance.csv` (jeton côté serveur). Pour tableaux de bord
> externes / revues GRC. **+3 tests API** (sérialiseur pur : en‑tête, échappement,
> nulls ; e2e content‑type + contenu) → **106 tests API** ; **portail 92** ;
> OpenAPI à jour ; `next build` OK. Capture `parc.png` actualisée.

> ✅ **Horodatage RFC 3161 du relevé (phase 5)** : `GET /v1/compliance/report.tsq`
> renvoie une **requête d'horodatage standard** (TimeStampReq, DER) de l'empreinte
> du relevé — encodeur ASN.1/DER **minimal écrit from scratch** (`tsa.ts`, sans
> dépendance : SEQUENCE/INTEGER/OID/OCTET STRING/BOOLEAN, OID SHA‑256, nonce,
> certReq). **Pas de fausse TSA** : Vigie produit les octets exacts à poster ;
> l'échange avec l'Autorité d'Horodatage et la vérification du jeton `.tsr` sont
> opérationnels (SUPPLY‑CHAIN). **Validé par OpenSSL** : `openssl ts -query -text`
> affiche « Version 1 · sha256 · Nonce · Certificate required: yes » et
> `openssl asn1parse` confirme le DER. **+4 tests API** → **110 tests API** ;
> OpenAPI à jour. Capture `tsa.png`.

> ✅ **Soumission + archivage automatiques du jeton (phase 5)** :
> `GET /v1/compliance/report.tsr` **POSTe** la requête à la TSA configurée
> (`COMPLIANCE_TSA_URL` via OpenBao) et renvoie le **jeton RFC 3161**
> (TimeStampResp). Dégradation **honnête** : **503** si aucune TSA n'est
> configurée ou si elle est injoignable (jamais de jeton inventé), avec délai
> d'abandon (AbortController). Bouton portail « Jeton d'horodatage (.tsr) » + route
> BFF `/api/compliance-tsr`. **Testé contre une TSA simulée locale** : Vigie
> soumet bien une requête `application/timestamp-query` (DER) et relaie les octets
> du jeton ; **503 sans TSA**. **+2 tests API** → **112 tests API** ; portail 92 ;
> OpenAPI à jour ; `next build` OK. Capture `tsa.png` actualisée.

> ✅ **Registre d'émissions de relevés (phase 5)** : table **`report_issuance`**
> append-only (UPDATE/DELETE révoqués au rôle applicatif) et **tenant-scopée
> (RLS)**, miroir d'`audit_log`. `POST /v1/compliance/issue` calcule le sceau,
> tente l'horodatage, puis **inscrit** `{acteur (identité OIDC), empreinte,
> scellé, horodaté, date}` — preuve inaltérable qu'un relevé a été émis.
> `GET /v1/compliance/issuances` renvoie l'historique du tenant (jamais celui
> d'un autre). **7e contrôle RLS** (isolation + append-only du registre) validé
> sur PostgreSQL. **+3 tests API** → **115 tests API** (27 suites) ; RLS **7
> contrôles** ; OpenAPI (schéma `IssuanceReceipt`) à jour. Capture
> `issuance.png`.

> ✅ **Archivage WORM à l'émission (phase 5)** : client S3 **écrit from scratch**
> (`compliance/archive.ts`, signature **AWS SigV4**, zéro dépendance SDK). À
> chaque `POST /compliance/issue`, Vigie **pousse** le relevé PDF scellé, le
> jeton d'horodatage `.tsr` et un reçu JSON vers le coffre configuré
> (`COMPLIANCE_ARCHIVE_*` via OpenBao), sous
> `releves/{tenant}/{empreinte}/…`. L'archivage se fait **avant** l'insertion
> registre : `archived` est donc connu à l'INSERT (append-only préservé).
> Dégradation **honnête** (CLAUDE.md §4) : coffre non configuré → non tenté
> (`archived=false`) ; configuré mais PUT en échec → `archived=false` **et erreur
> journalisée** (jamais d'archivage feint). **Testé contre un faux coffre local**
> : SigV4 vérifiée, `x-amz-content-sha256 = SHA-256(corps)`, octets relayés
> intègres, `5xx → false`. **+4 tests API** → **119 tests API** (28 suites) ;
> colonne `report_issuance.archived` ; OpenAPI à jour. Capture `archive.png`.

> ✅ **Vérificateur d'archive autonome (phase 5)** : logique pure
> `compliance/verify.ts` + script auditeur `scripts/verify-archive.sh`
> (**openssl seul**, ni Node ni Vigie). À partir d'un `releve.pdf` + `receipt.json`
> (+ `releve.tsr`) archivés, il atteste **sans rejouer la génération** : cohérence
> empreinte reçu↔PDF, cohérence sceau reçu↔PDF, authenticité
> `HMAC-SHA256(empreinte, clé) == sceau` (si clé), et horodatage
> `openssl ts -verify` (si CA). Code ≠ 0 au moindre échec ; **altération détectée**
> (démontré). Portée **honnête** : atteste cohérence + scellement, pas la posture
> vivante du tenant. Le reçu embarque désormais le sceau complet. **+6 tests API**
> → **125 tests API** (29 suites) ; RUNBOOK §8 ; validateur anti-rot OK. Capture
> `verify.png`.

> ✅ **Posture d'archivage au niveau plateforme (phase 5)** :
> `GET /v1/platform/compliance` (+ `.csv`) agrège désormais, par tenant, l'état de
> la **dernière émission** (`last_issued_at`, `last_signed`, `last_timestamped`,
> `last_archived`) et deux totaux (`issued`, `archived`). Un opérateur repère d'un
> coup d'œil les tenants dont le dernier relevé n'est **pas mis à l'abri** («
> Non archivé », signalé en rouge dans la table du parc) ou **jamais émis**.
> Dégradation **honnête** conservée : `null` si jamais émis, échéances toujours
> dégradées par tenant si regtimer indisponible. **+1 test API** → **126 tests
> API** (29 suites) ; portail 92 ; OpenAPI + CSV (4 colonnes) à jour. Capture
> `parc.png` actualisée.

> ✅ **Module clustering & haute disponibilité actif/actif + actif/passif
> (enterprise, phase 3)** : couche de **clustering applicatif** par-dessus les
> fondations HA existantes (CNPG 3 nœuds, standby synchrone RPO=0, topologySpread,
> PDB). **Élection de leader** sans composant externe —
> `DbService.withLeadership(nom, fn)` via `pg_try_advisory_xact_lock` : un travail
> singleton ne s'exécute qu'une fois en actif/actif, verrou relâché au COMMIT
> (pas de verrou fantôme). **Conscience de rôle** — `GET /v1/cluster/status`
> (admin/plateforme) expose `instance`, `node_role` (primary/standby via
> `pg_is_in_recovery()`), `read_replicas`, `leadership_capable`. **Deux overlays
> Kustomize** : `active-active` (multi-zone, répartition stricte `DoNotSchedule`,
> 6 répliques, PDB `minAvailable: 2`) et `active-passive` (cluster PostgreSQL en
> **mode réplica** streaming inter-région, répliques tièdes, promotion à la
> bascule — RUNBOOK §9). Les 3 overlays sont **rendus et validés par schéma**
> (kubeconform strict + CRD CNPG) en CI ; invariants contrôlés par
> `validate_ha.py` (étendu). **Correctif CI** : gabarit kubeconform cassé
> (`{{.Kind}}` → `{{.ResourceKind}}`) réparé — la validation CRD fonctionne enfin.
> **+4 tests API** (élection de leader en contention réelle + endpoint de statut)
> → **130 tests API** (31 suites) ; RLS **7 contrôles** ; OpenAPI (`/cluster/status`)
> ; ARCHITECTURE-HA + RUNBOOK §9. Captures `ha.png`.

> ✅ **Émission groupée sous leadership (phase 5)** :
> `POST /v1/platform/compliance/issue-all` (rôle plateforme) balaye le parc et
> **ré-émet + archive** le relevé de chaque tenant dont la dernière émission
> n'est pas archivée (ou jamais émise). **Garde de cluster** : enveloppé dans
> `cluster.withLeadership()` — une seule réplique l'exécute en actif/actif
> (**409** si le leadership est détenu ailleurs, testé en contention réelle).
> **Idempotent** : un tenant déjà archivé est ignoré. **Dégradation honnête par
> tenant** : une erreur est consignée (`error`), le balayage continue ; totaux
> `candidates/issued/archived/failed`. Portail : bouton « Émettre + archiver les
> relevés manquants » (résumé, 409, erreur). **+3 tests API** (émission groupée,
> garde 409, 403) → **133 tests API** (31 suites) ; **+3 tests portail** → **95**
> ; OpenAPI (`/platform/compliance/issue-all`). Capture `issueall.png`. Ferme la
> boucle avec la posture d'archivage du parc.

> ✅ **Émission groupée planifiée — archivage continu (phase 5)** : CronJob
> `issue-all-cronjob.yaml` (toutes les 6 h) exécute un **runner Node sans
> dépendance** (`jobs/issue-all-runner.mjs`, monté via ConfigMap) qui obtient un
> jeton machine Keycloak (`client_credentials`, rôle platform) puis appelle
> `POST /v1/platform/compliance/issue-all`. **Exécution unique garantie DEUX
> fois** : `concurrencyPolicy: Forbid` (Jobs) **et** garde de leadership (API ;
> 409 → no-op). Dégradation **honnête** : code de sortie ≠ 0 si jeton/API échoue
> (Job visible en échec), jamais masqué. **Runner testé** (`spawn` contre une
> fausse Keycloak + fausse API : succès, no-op 409, échec jeton, variable
> manquante) → **+4 tests API** → **137 tests API** (32 suites) ; 3 overlays
> rendus + validés par schéma (24 ressources) ; RUNBOOK §10. Capture `cron.png`.
> L'archivage des relevés devient **continu et automatique**, sans opérateur.

> ✅ **Observabilité de l'automatisation — /metrics + alertes (phase 5)** :
> endpoint **Prometheus `/metrics`** (public, hors `/v1`, comme les sondes) qui
> expose la **posture d'archivage du parc** — `vigie_parc_reports_unarchived`
> (signal d'alerte), `_archived`, `_issued`, `_never_issued`, `vigie_parc_tenants`,
> `vigie_report_issuance_total`, `_last_timestamp_seconds`. Source **fiable et
> partagée entre répliques** : fonction SQL **`parc_archival_metrics()` SECURITY
> DEFINER** qui agrège **inter-tenant** sans jamais exposer de données (que des
> comptes), là où la RLS rendrait le rôle applicatif aveugle. **Règles d'alerte**
> (`PrometheusRule`) : `VigieRelevesNonArchives` (unarchived > 0 pendant 2 h) et
> `VigieArchivageFige` (aucune émission depuis > 24 h) ; annotations de scrape sur
> le Service. **8e contrôle RLS** (agrégation SECURITY DEFINER vérifiée).
> **+4 tests API** (rendu pur + e2e `/metrics`) → **141 tests API** (34 suites) ;
> RLS **8 contrôles** ; 3 overlays validés (25 ressources). Capture `metrics.png`.
> La supervision de la chaîne de conformité est **bouclée de bout en bout**.

> ✅ **Tableau de bord opérateur — santé d'archivage (phase 5)** : la vue
> plateforme du portail affiche d'un coup d'œil la **santé d'archivage** du parc
> — bannière d'état (ok / alerte / aucun relevé), jauge accessible
> **archivés/émis**, compteurs **non archivés** (mis en évidence) et **jamais
> émis**, **fraîcheur** de la dernière émission. Dérivé en **fonction pure**
> (`lib/archival.computeArchivalHealth`) de la vue parc déjà chargée — **aucun
> appel supplémentaire** — avec les **mêmes signaux que `/metrics`**. Le bouton
> d'émission groupée est à portée pour résorber les non-archivés. **+5 tests
> portail** (calcul pur + composant accessible) → **100 tests portail** ; `next
> build` OK. Capture `health.png`. Ferme la boucle côté expérience opérateur.

> ✅ **Export probant scellé de la posture du parc (phase 5)** :
> `GET /v1/platform/compliance/archival-snapshot` (rôle plateforme) produit un
> **instantané daté et scellé** de l'état d'archivage : métriques agrégées
> (`parc_archival_metrics`) + liste des tenants dont le dernier relevé n'est pas
> archivé, **canonicalisés** (clés ordonnées, tenants triés → empreinte
> reproductible) puis **scellés** (empreinte sha256 + HMAC, **mêmes primitives
> que le relevé**, clé OpenBao). Empreinte et sceau aussi en en-têtes
> (`X-Content-Digest`, `X-Compliance-Seal`). Dégradation honnête (sceau null sans
> clé). Donne à un auditeur une **preuve datée infalsifiable** de la posture
> d'archivage à un instant T. **+5 tests API** (canonicalisation déterministe,
> sceau vérifiable, altération détectée, e2e scellé) → **146 tests API** (35
> suites) ; OpenAPI à jour. Capture `snapshot.png`.

> ✅ **Horodatage + archivage de l'instantané probant (phase 5)** : l'export de
> posture (`archival-snapshot`) soumet désormais son empreinte à la **TSA
> (RFC 3161)** et pousse `snapshot.json` + `snapshot.tsr` au **coffre WORM**
> (`snapshots/<empreinte>/`). Primitive d'horodatage **factorisée** —
> `ComplianceService.timestampDigest(empreinte)` est générique (réutilisée par le
> relevé et l'instantané) — et client S3 réutilisé. Réponse enrichie de
> `timestamped` / `archived`. Dégradation **honnête** : TSA absente → `null` ;
> coffre absent/en échec → `archived=false` + erreur journalisée. **+1 test API**
> (horodatage contre une fausse TSA locale) → **147 tests API** (35 suites) ;
> OpenAPI à jour. Capture `snapshot.png` actualisée (4 étapes). La preuve de
> posture du parc est à son tour **datée par un tiers et conservée**.

> ✅ **Vérificateur étendu au type SNAPSHOT (phase 5)** : l'outil auditeur unique
> reconnaît désormais une archive de posture (`snapshot.json` + `snapshot.tsr`) en
> plus du relevé. `verify.ts` gagne **`verifySnapshot`** : il **recalcule
> l'empreinte depuis le JSON canonique** (`canonicalSnapshot` partagé) et la
> confronte à l'empreinte stockée (contenu intègre), puis vérifie le HMAC si la
> clé est fournie. `verify-archive.sh` **dispatche** relevé vs snapshot (openssl
> seul : empreinte/sceau + HMAC + `openssl ts -verify`, le recalcul de contenu
> renvoyant au vérificateur TS). Dégradation honnête conservée. Prouvé de bout en
> bout (snapshot conforme → exit 0 ; sceau falsifié → exit 1 ; relevé
> non-régressé) ; **smoke CI** étendu au snapshot. **+4 tests API** → **151 tests
> API** (35 suites) ; RLS **8 contrôles**. Capture `verify.png` actualisée. Un
> auditeur vérifie relevé ET preuve de posture avec le **même outil unique**.

> ✅ **Runner de vérification en lot (phase 5)** : `scripts/verify-archive-batch.sh`
> parcourt un **export du coffre WORM** (relevés et snapshots mêlés, repérés par
> `snapshot.json` / `receipt.json`), vérifie chaque archive avec
> `verify-archive.sh`, et produit un **rapport d'audit** (type, verdict,
> empreinte, date, dossier) + totaux, avec sortie **CSV** optionnelle. Sort en
> échec (code ≠ 0) si **au moins une** archive du lot est rejetée. Prouvé de bout
> en bout (lot mixte de 4 : 2 relevés + 2 snapshots dont 1 falsifié → lot rejeté,
> code 1 ; lot sain → code 0) ; **smoke CI** étendu au lot. RUNBOOK §8. Captures
> `batch.png`. Un auditeur valide un export entier **en une passe**.

> ✅ **Export du coffre en tar.gz (phase 5)** :
> `GET /v1/platform/compliance/archive-export` (rôle plateforme) empaquette les
> relevés scellés de chaque tenant (`reports/<slug>/releve.pdf` + `receipt.json`)
> et l'instantané de posture (`snapshots/<empreinte>/snapshot.json`) en une
> archive **tar.gz déterministe** (tenants triés). **Encodeur tar USTAR écrit
> from scratch** (`platform/tar.ts`, en-têtes 512 o + checksum, zéro dépendance,
> dans la lignée de pdf.ts/tsa.ts) + gzip (`node:zlib`). L'arborescence est
> exactement celle attendue par le **runner de vérification en lot**. **Prouvé de
> bout en bout** : un e2e télécharge l'export, l'**extrait** (tar système) et le
> passe à `verify-archive-batch.sh` → « LOT VÉRIFIÉ ». **+5 tests API** (encodeur
> tar : round-trip, alignement 512, checksum valide ; e2e export + 403) → **156
> tests API** (37 suites) ; OpenAPI à jour. Capture `export.png`. Un auditeur
> récupère et valide un export en **deux commandes**.

> ✅ **Manifeste d'export signé (défense en profondeur, phase 5)** : l'export
> porte désormais un **`MANIFEST.json`** (empreinte SHA-256 et taille de chaque
> fichier + **sceau HMAC** de l'ensemble, `platform/manifest.ts` pur) et un
> **`MANIFEST.sha256`** au format `sha256sum`. Un auditeur contrôle d'abord
> l'**intégrité du transport** (aucun fichier altéré ni manquant) via
> `sha256sum -c` AVANT la vérification cryptographique. Le runner en lot
> **intègre ce pré-contrôle** : il lance `sha256sum -c MANIFEST.sha256` à la
> racine et rejette le lot si le manifeste n'est pas concluant. Dégradation
> honnête (sceau null sans clé). **+4 tests API** (manifeste : empreintes,
> format sha256sum, sceau, déterminisme) + e2e étendu (`sha256sum -c` réel sur
> l'arbre extrait) → **160 tests API** (38 suites) ; smoke CI étendu (transport
> altéré rejeté) ; RUNBOOK §8. Capture `export.png` actualisée.

> ✅ **Index d'export signé (phase 5)** : l'archive porte désormais un
> **`INDEX.json`** scellé (catalogue : nombre de relevés, tenants inclus,
> présence du snapshot + son empreinte, `manifest_digest == sha256(MANIFEST.json)`,
> `index_digest` + sceau HMAC, `platform/export-index.ts` pur). Un endpoint
> **léger** `GET /v1/platform/compliance/archive-export/index` renvoie **ce seul
> index sans générer toute l'archive** (`manifest_digest` null en aperçu), pour
> cataloguer un export sans le produire. Chaîne d'intégrité :
> **INDEX → MANIFEST → fichiers**, chaque maillon scellé. Dégradation honnête
> (sceau null sans clé). **+5 tests API** (index pur + e2e : endpoint léger scellé,
> INDEX embarqué dont le sceau et `manifest_digest` sont vérifiés sur l'archive
> téléchargée, 403) → **165 tests API** (39 suites) ; OpenAPI à jour. Capture
> `index.png`.

> ✅ **Journal d'exports append-only (phase 5)** : chaque export du coffre
> (`archive-export`) est tracé dans une table **`export_log`** — **globale**
> (hors RLS, car l'export est une opération plateforme multi-tenant) et
> **append-only** (`REVOKE UPDATE, DELETE`). Elle enregistre `{acteur
> (identité OIDC), empreinte d'index, nombre de relevés, manifest_digest, date}`.
> `GET /v1/platform/compliance/archive-export/history` renvoie l'historique
> (piste d'audit : qui a extrait quoi et quand ; l'empreinte d'index relie à
> l'export exact). **9e contrôle RLS** (export_log append-only vérifié).
> `DbService.recordExport` / `exportHistory`. e2e étendu (après export, la trace
> porte l'acteur et l'empreinte d'index de l'archive ; 403 sinon). **165 tests
> API** (39 suites) ; RLS **9 contrôles** ; OpenAPI à jour. Capture `exportlog.png`.

> ✅ **Registre chaîné des exports (phase 5)** : le journal `export_log` est
> désormais un **registre à chaînage cryptographique** — chaque ligne porte
> `prev_hash` (empreinte de la précédente) et `entry_hash = sha256(prev_hash ||
> contenu canonique)`. L'ajout est **sérialisé** par un verrou consultatif
> (`pg_advisory_xact_lock`) pour ne pas forker la chaîne en concurrence.
> `GET /v1/platform/compliance/export-log/verify` **recalcule la chaîne** et
> détecte toute **altération** (empreinte de ligne invalide), **insertion** ou
> **omission** (chaînage rompu, `broken_at` = id fautif). La piste d'audit
> devient **vérifiable**, pas seulement append-only au niveau des droits. **+6
> tests API** (verifyChain pur : intègre, altéré, omission, insertion ; e2e :
> chaîne ok après export + **détection d'une ligne injectée en SQL direct**) →
> **171 tests API** (40 suites) ; RLS 9 contrôles ; OpenAPI à jour. Capture
> `chain.png`.

> ✅ **Tête de chaîne scellée et horodatée (phase 5)** :
> `GET /v1/platform/compliance/export-log/head` renvoie le dernier `entry_hash`
> du registre, **scellé (HMAC)** et **horodaté (RFC 3161)** — jeton en base64.
> Un auditeur l'ancre périodiquement auprès d'un tiers de confiance : même une
> **ré-écriture complète et cohérente** du journal devient détectable (la tête
> passée est attestée par la TSA). Réutilise `sealDigest` et
> `compliance.timestampDigest`. Dégradation honnête (seal/token null sans clé/TSA,
> head_hash null si chaîne vide). **+1 test API** (tête : sceau vérifiable,
> `count` == total de la chaîne, horodatage contre une fausse TSA → jeton DER
> base64) → **172 tests API** (40 suites) ; OpenAPI à jour. Capture `head.png`.
> La piste d'audit des exports est désormais **ancrable hors Vigie**.

> ✅ **Vérificateur d'ancre autonome (phase 5)** : `scripts/verify-anchor.sh`
> (**openssl seul**, ni Node ni Vigie) confirme une ancre PASSÉE de la tête de
> chaîne à partir de la sauvegarde de `/export-log/head` (`head.json`) : sceau
> HMAC de la tête (si `--key`) et horodatage RFC 3161 — jeton décodé du champ
> base64 `timestamp_token` ou passé via `--tsr` — contre la CA de la TSA (si
> `--ca`). Sort en échec si la tête est altérée. Prouvé de bout en bout (tête
> authentique → code 0 ; sceau falsifié → code 1 ; tête absente → rejet ;
> décodage base64 du jeton) ; **smoke CI**. RUNBOOK (section ancrage). Capture
> `anchor.png`. Complète `verify-archive.sh` : l'auditeur valide **archives ET
> ancres** du registre, openssl seul, sans Vigie.

> ✅ **Supervision de l'intégrité de la piste d'audit (portail)** : panneau
> `LogIntegrity` sur `/platform` qui appelle deux BFF (`/api/export-log-verify`,
> `/api/export-log-head`) et affiche d'un coup d'œil l'état de la chaîne
> append-only (intègre `checked/total`, ou **ROMPUE** en `role=alert` avec
> l'entrée fautive et la raison), la tête scellée + horodatée RFC 3161 (empreinte,
> nombre d'entrées, sceau HMAC, horodatage), et un bouton **Télécharger head.json
> à ancrer** (vérifiable ensuite par `scripts/verify-anchor.sh`, openssl seul).
> **Dégradation honnête** : un appel `verify` en échec affiche « indisponible »,
> jamais un faux « intègre ». Getters client typés + BFF (jeton de session,
> relais 502/403 sans masquage). Tests : **+9** (5 getters, 4 rendu dont la
> non-régression du faux « intègre ») → portail **109**. Capture `integrity.png`.
> Rend visible pour l'opérateur ce que `verify-anchor.sh` prouve côté auditeur.

> ✅ **Sonde d'intégrité automatique du registre (API + déploiement)** : route
> PUBLIQUE `GET /integrityz` (hors `/v1`, sans jeton, aux côtés de `healthz`/`readyz`)
> qui recalcule l'intégrité du registre chaîné des exports et renvoie `200` si
> intègre, `503` **fail-closed** si rompu OU invérifiable (divulgation minimale :
> le corps ne porte que l'état, détail aux logs + endpoint authentifié). CronJob
> horaire `vigie-integrity-check` (`curl --fail`) dans les trois topologies +
> `PrometheusRule` critique `VigieRegistreRompu` sur `kube_job_status_failed`.
> Supervision automatique : une piste d'audit rompue alerte seule, sans attendre
> un regard sur le portail. Tests : **+2** e2e (chaîne vide → 200 ; entrée altérée
> → 503) → API **174** ; overlays **26** ressources kubeconform-valides ; smoke CI
> (sonde + alerte présentes dans les 3 topologies) ; RUNBOOK §11 ; capture
> `probe.png`. Boucle la supervision : portail (opérateur) + sonde (automatique) +
> `verify-anchor.sh` (auditeur).

> ✅ **Ancrage à la demande de la tête (API + portail)** : `POST /v1/platform/
> compliance/export-log/anchor` (rôle plateforme, `@HttpCode(200)`) scelle +
> horodate la tête (comme `/export-log/head`) PUIS l'**archive dans le coffre WORM**
> sous `anchors/<head_hash>/head.json` + `head.tsr` (SigV4, client existant). Rend
> la garantie anti-réécriture **effective** : une tête passée archivée (immuable)
> reste opposable même après une ré-écriture cohérente du journal. **Dégradation
> honnête** : `archived:false, key:null` si le coffre n'est pas configuré ou si un
> PUT échoue (jamais un faux succès). Portail : BFF POST + bouton **« Ancrer
> maintenant »** dans le panneau d'intégrité, message honnête (coffre non
> configuré). OpenAPI à jour (contracts-first). Tests : **+2** API (anchored=false
> sans coffre, 403 hors rôle) → **176** ; **+2** portail (getter POST, flux bouton)
> → **111**. Capture `anchor-now.png`. Prochaine étape : CronJob d'ancrage planifié
> (réutilise le runner machine d'`issue-all`).

> ✅ **Ancrage planifié de la tête (déploiement)** : CronJob quotidien
> `vigie-anchor` (`deploy/kustomize/base/anchor-cronjob.yaml`) qui appelle
> `POST /export-log/anchor` via le runner `jobs/anchor-runner.mjs` (jeton machine
> Keycloak, rôle plateforme). Rend la garantie anti-réécriture **opérante sans
> intervention** : chaque jour une tête passée est figée dans le coffre WORM.
> Codes de sortie : `0` archivée, `2` NON archivée (coffre KO), `1` jeton/API —
> un `≠0` fait échouer le Job et lève `VigieAncrageEchoue` (PrometheusRule). Présent
> dans les **3 topologies** (prod + actif/actif + actif/passif), overlays **28**
> ressources kubeconform-valides ; smoke CI (CronJob + alerte dans les 3). RUNBOOK
> §12. Capture `anchor-cron.png`. **Supervision bouclée** : opérateur (bouton) +
> planifié (CronJob) + sonde `/integrityz` + auditeur (`verify-anchor.sh`).

> ✅ **Historique des ancrages (API + portail)** : table GLOBALE append-only
> `anchor_log` (`GRANT SELECT,INSERT` / `REVOKE UPDATE,DELETE`, **contrôle RLS 10**).
> `anchorHead` y trace chaque tentative (aboutie ou non : `head_hash`, `archived`,
> `object_key`, `signed`, `timestamped`, `at`). `GET /v1/platform/compliance/
> export-log/anchors` (rôle plateforme) + OpenAPI. Portail : getter + BFF +
> affichage **« Dernier ancrage »** dans le panneau d'intégrité (rafraîchi après
> « Ancrer maintenant »). L'opérateur constate d'un coup d'œil que l'ancrage
> (planifié + à la demande) fonctionne. Tests : RLS **10/10** ; API **176** (e2e :
> après ancrage, `/anchors` renvoie l'événement) ; portail **113** (getter +
> affichage). Capture `anchor-log.png`. Complète bouton + CronJob + sonde + verify-anchor.

> ✅ **Fraîcheur d'ancrage — métrique + alerte d'obsolescence (API + déploiement)** :
> un CronJob d'ancrage **arrêté silencieusement** (sans Job en échec) périmerait la
> garantie sans rien signaler. `/metrics` expose désormais
> `vigie_anchor_last_success_timestamp_seconds` (= `max(at) WHERE archived`, via
> `db.lastAnchorSuccess()`), et la `PrometheusRule` **`VigieAncrageObsolete`** alerte
> si aucun ancrage réussi depuis **> 48 h** (et qu'il y en a déjà eu un). Complète
> `VigieAncrageEchoue` (Job en échec) : l'échec **et** l'obsolescence silencieuse
> sont couverts. `renderParcMetrics` reste rétro-compatible (2ᵉ param optionnel).
> Tests : **+2** API (horodatage d'ancrage, 0 par défaut) → **178** ; overlays **28**
> ressources kubeconform-valides ; smoke CI (alerte dans les 3 topologies). Capture
> `anchor-freshness.png`.

> ✅ **Vérificateur de couverture d'ancrage côté auditeur** : `scripts/verify-anchor-
> coverage.sh` (**sans Vigie ni jq** : POSIX + `date`) prend l'export de
> `/export-log/anchors` et confirme la **couverture temporelle** — au moins un
> ancrage réussi, aucun **trou** entre deux ancrages > `--max-gap-hours` (48 par
> défaut), dernier ancrage **frais**, et (option `--strict`) chaque ancrage scellé
> ET horodaté. Parsing JSON sans jq (booléens testés par champ, pas de faux positif
> via un autre `true`). Complément « couverture dans le temps » de `verify-anchor.sh`
> (une ancre). Tests : `scripts/test-anchor-coverage.sh` **6/6** (OK, trou, obsolète,
> aucun réussi, strict on/off) horloge figée ; shellcheck propre ; smoke CI ; RUNBOOK
> §12. Capture `anchor-coverage.png`. **5ᵉ front** de la supervision d'intégrité.

> ✅ **Bundle d'audit auto-suffisant** : `archive-export` (`GET /platform/compliance/
> archive-export`) inclut désormais **`anchors.json`** (historique des ancrages) dans
> le tar.gz, aux côtés des relevés scellés, du snapshot de posture, du `MANIFEST`
> (+ `MANIFEST.sha256`) et de l'`INDEX` scellé. `anchors.json` est **couvert par le
> MANIFEST** (donc par `sha256sum -c`) : un auditeur reçoit **un seul tar** et
> vérifie hors ligne, sans Vigie, toute la chaîne — transport (`sha256sum -c`),
> relevés + snapshot (`verify-archive-batch.sh`), une ancre (`verify-anchor.sh`) ET
> la **couverture temporelle** (`verify-anchor-coverage.sh anchors.json`). Tests :
> e2e — `anchors.json` présent, intègre et JSON valide ; API **178**, RLS **10/10**.
> Capture `audit-bundle.png`.

> ✅ **Fiche d'instructions auditeur embarquée (`VERIFY.md`)** : `archive-export`
> ajoute `VERIFY.md` au bundle (couvert par le MANIFEST). La fiche décrit les **4
> étapes** de vérification hors ligne et ce que chacune prouve : `sha256sum -c`
> (transport), `verify-archive-batch.sh` (relevés + snapshot), `verify-anchor.sh`
> (une ancre), `verify-anchor-coverage.sh` (couverture). L'auditeur sait quoi lancer
> **sans consulter le dépôt**. Statique/déterministe. Tests : e2e — `VERIFY.md`
> présent, intègre et citant les scripts. API **178**. Capture `audit-bundle.png` MAJ.

> ✅ **Export du bundle d'audit au portail** : lien **« Exporter le bundle d'audit
> (tar.gz) »** dans le panneau d'intégrité. BFF `GET /api/archive-export` relaie le
> flux binaire depuis `GET /v1/platform/compliance/archive-export` (jeton de session,
> en-tête `Content-Disposition` amont conservé) ; getter `fetchArchiveExport`
> renvoie la Response pour un streaming sans tampon. L'opérateur produit l'export
> auditeur **sans CLI**. Dégradation honnête (502 si rôle/API indisponible). Brique
> portail pure (aucun changement API). Tests : **+1** portail (getter + présence du
> lien) → **114**. Capture `portal-export.png`.

> ✅ **Document de référence `COMPLIANCE-CHAIN.md`** : récapitule la chaîne probante
> de bout en bout (registre chaîné → sceau → horodatage RFC 3161 → archive WORM),
> les **cinq fronts** de supervision (opérateur, planifié, historique, fraîcheur,
> sonde), le **bundle auditeur** auto-suffisant et sa chaîne de vérification
> (4 étapes openssl/POSIX), les endpoints et les garanties de test (RLS 10, API 178,
> portail 114). Galerie de captures intégrée. **Garde anti-rot CI** : toute capture
> référencée doit exister. Lié depuis le README.

> ✅ **Versionnage de la clé de sceau (`key_id`) — rotation** : le sceau de la tête
> porte désormais `key_id = sha256(clé)[0:16]` (empreinte publique, n'expose pas la
> clé). Après rotation, le `key_id` change seul ; un auditeur fournit un **trousseau**
> (`verify-anchor.sh --keyring`, lignes `key_id:clé`) et la bonne clé est choisie
> **par empreinte** — une ancre ancienne reste vérifiable. `--key` force une clé et
> son empreinte est confrontée au `key_id` (rejet si incohérent). `keyFingerprint`
> pur ; `key_id` sur `/export-log/head` + `/anchor` (OpenAPI + types portail +
> VERIFY.md). Tests : seal.spec (empreinte stable/distincte/nulle) → API **179** ;
> e2e (`head.key_id` == empreinte) ; smoke CI (trousseau sélectionne par key_id).
> Capture `key-rotation.png`. Lève la dette de sécurité de la chaîne.

> ✅ **`key_id` propagé à TOUTE la chaîne (relevés + index + snapshot)** : le
> versionnage de clé ne concerne plus seulement la tête. `buildSeal` (reçus),
> `buildIndex` (INDEX.json) et le snapshot scellé portent désormais `key_id`.
> `verify-archive.sh` et `verify-archive-batch.sh` acceptent `--keyring` (sélection
> de la clé par empreinte via le `key_id` de l'artefact ; `--key` confronté au
> key_id). OpenAPI (`archive-export/index`) + VERIFY.md + COMPLIANCE-CHAIN à jour.
> Tests : e2e (reçu + index portent key_id == empreinte) → API **179** ; smoke CI
> (verify-archive `--keyring` en mode snapshot). Une rotation de clé n'invalide donc
> plus les relevés passés non plus. Capture `key-rotation.png` MAJ.

> ✅ **Rotation de clé outillée (`build-keyring.sh`)** : la rotation devient une
> opération documentée et exploitable, pas un risque. `scripts/build-keyring.sh`
> fabrique le trousseau d'audit (lignes `key_id:clé`, dédoublonnées) à partir de la
> clé courante et des anciennes (`--key`, `--keys-file`), empreinte identique à
> `keyFingerprint` côté Vigie. RUNBOOK **§13** (procédure : conserver l'ancienne clé
> dans le coffre, rebâtir le trousseau, distribuer aux auditeurs). Tests :
> `scripts/test-build-keyring.sh` **4/4** (empreinte, args+fichier, dédoublonnage,
> ancre ancienne vérifiée via trousseau construit) ; shellcheck propre ; smoke CI.
> Capture `rotation-procedure.png`.

> ✅ **Posture de conformité agrégée (`GET /compliance/posture`)** : les cinq fronts
> de supervision se condensent en **un verdict décisionnel** pour RSSI/auditeur —
> `ok` / `degraded` / `broken` — avec les écarts listés. Agrégation **pure et
> déterministe** (`platform/posture.ts` : intégrité + scellement/horodatage de la
> tête + fraîcheur d'ancrage, seuil 48 h aligné sur l'alerte), lecture seule et sans
> effet de bord. Contrat OpenAPI à jour, rôle `platform`. Portail : panneau
> *Intégrité* enrichi du verdict + constats + **export markdown** (`?download=1`,
> rendu pur `posture-report.ts`) à joindre à un dossier d'audit. Tests :
> `posture.spec.ts` **7** (verdicts, vide, fraîcheur, plancher d'âge) + e2e
> (degraded réel + 403) → API **188** ; `posture-report.test.ts` **3** +
> `LogIntegrity` (posture) → portail **118**. RLS **10/10**. COMPLIANCE-CHAIN §3/§5,
> RUNBOOK §14. Capture `compliance-posture.png`.

> ✅ **Gouvernance de fraîcheur du renseignement (CTI)** : le signal CTI
> (KEV/exploité/EPSS) pilote le score de priorité (§7) ; un signal **périmé**
> dégradait la décision sans que personne ne le voie. Désormais `GET /cti/{cve}`
> expose `as_of` / `age_seconds` / `stale` (+ `present` pour distinguer absence et
> péremption), seuil **7 j** (module pur `cti/cti-freshness.ts`). Le recalcul
> `POST /vulnerabilities/recompute` remonte `stale_cti` (nb de priorités reposant
> sur un renseignement périmé) — **sans modifier le score** (un KEV vrai le reste),
> l'écart est signalé (réponse, bandeau portail *Vulnérabilités*, journal d'audit),
> jamais appliqué en silence (CLAUDE.md §4/§5). Contrat OpenAPI à jour. Tests :
> `cti-freshness.spec` **6** (frais/périmé/borne/absent/plancher/illisible) + e2e
> (fraîcheur exposée, CVE inconnue, `stale_cti` sur signal antédaté) → API **197** ;
> portail **118** (recompute `staleCti` + bandeau). RLS **10/10**. RUNBOOK §15.
> Capture `cti-freshness.png`.

> ✅ **Posture de fraîcheur CTI du parc (métrique + alerte)** : la fraîcheur CTI,
> jusque-là lisible par CVE, devient un **front de supervision** du parc entier.
> `/metrics` expose `vigie_cti_signals_total` et `vigie_cti_signals_stale` (comptes
> agrégés via `count(*) FILTER` sur `cti_signal` global — aucune CVE, aucun tenant),
> seuil unique partagé avec l'API (`CTI_STALE_THRESHOLD_SECONDS`). Alerte Prometheus
> `VigieRenseignementPerime` (groupe `vigie-cti`, `expr: vigie_cti_signals_stale > 0`,
> `for: 6h`) — même patron que `VigieAncrageObsolete` : une garantie qui se périmait
> en silence devient supervisée. Tests : `metrics.spec` (gauges CTI + rétro-compat)
> + e2e (`/metrics` reflète 1 périmé sur 2) → API **200** ; overlays prod + HA
> rendus et validés `kubeconform` (28 ressources, alerte incluse). RLS **10/10**.
> RUNBOOK §15. Capture `cti-posture.png`.

> ✅ **Upsert CTI en lot (`POST /cti/bulk`)** : la pièce opérationnelle que les
> alertes de fraîcheur réclament (« rafraîchir le flux CTI »). Jusqu'ici l'écriture
> CTI était CVE par CVE ; un rafraîchissement de flux (KEV, abuse.ch) en apporte des
> centaines. Désormais un lot (≤ 1000) est upserté en **une seule instruction**
> (atomique) et **idempotent** (`ON CONFLICT (cve)`). Validation **pure et
> déterministe** (`cti/cti-bulk.ts`) en amont : `cve` manquante, `epss` hors [0, 1]
> ou CVE en double rejettent **tout** le lot en 400 — jamais d'application partielle
> silencieuse (CLAUDE.md §4/§5). Rôle `cti`. Contrat OpenAPI à jour. Tests :
> `cti-bulk.spec` **8** (valide, normalisation, vide, trop grand, cve manquante,
> epss hors borne, doublon, corps invalide) + e2e (lot écrit, 403, atomicité : rien
> écrit si un élément est invalide) → API **211** ; RLS **10/10**. RUNBOOK §15.
> Capture `cti-bulk.png`.

> ✅ **Gouvernance des SLA de remédiation (`GET /vulnerabilities/sla`)** : le cœur
> de la promesse SOC-as-a-Service — mesurer les dépassements — n'était pas outillé.
> Un résumé lecture seule (RLS, tenant-scopé) expose les vulnérabilités ouvertes, en
> dépassement, proches de l'échéance (fenêtre 72 h), ventilées par bande P1..P4.
> Classification **pure et déterministe** (`vulnerabilities/sla.ts` : `slaStatus` +
> `summarizeSla`, horodatage figé) ; seuls les états ouverts (`open`/`in_progress`)
> comptent, une échéance absente vaut `on_track`. Contrat OpenAPI à jour. Portail :
> bandeau SLA en tête de la page *Vulnérabilités* (rouge si dépassements, dégradation
> honnête si l'appel échoue). Tests : `sla.spec` **7** (statuts, bornes, états clos,
> ventilation, résumé vide) + e2e (dépassement après antédatage, **isolation tenant**)
> → API **220** ; `sla-api.test` **2** → portail **120**. RLS **10/10**. RUNBOOK §16.
> Capture `sla-summary.png`.

> ✅ **Posture SLA du parc (métrique + alerte, agrégation sûre)** : le résumé SLA,
> jusque-là tenant par tenant, devient un **front de supervision** du parc entier.
> Nouvelle fonction SQL `parc_sla_metrics(threshold)` **SECURITY DEFINER** (sur le
> patron de `parc_archival_metrics`) : agrège `vulnerability` (sous RLS) inter-tenant
> en ne renvoyant **que des comptes** (open/overdue/due_soon) — jamais de ligne
> tenant. `/metrics` expose `vigie_vulnerabilities_open|overdue|due_soon` (seuil de
> fenêtre partagé avec l'API) ; alerte `VigieSlaEnDepassement` (groupe `vigie-sla`,
> `overdue > 0`, `for: 1h`). Isolation **vérifiée** par un **contrôle RLS 11** (le
> rôle applicatif, aveugle aux autres tenants, voit l'agrégat mais aucune ligne).
> Tests : `metrics.spec` (gauges SLA + rétro-compat) + e2e (`/metrics` reflète 1
> dépassement sur 2 ouvertes, résolue exclue) → API **223** ; RLS **11/11** ; overlays
> prod + HA validés `kubeconform` (alerte incluse). RUNBOOK §16. Capture `sla-parc.png`.
>
> Les trois garanties de la promesse SOC-as-a-Service sont désormais mesurées **et**
> alertées sur un même patron : ancrage (`VigieAncrageObsolete`), renseignement
> (`VigieRenseignementPerime`), SLA (`VigieSlaEnDepassement`).

> ✅ **Santé opérationnelle de la plateforme (capstone, `GET /platform/health/posture`)** :
> les trois fronts de supervision — fraîcheur d'ancrage, péremption CTI, dépassements
> SLA du parc — agrégés en **un verdict unique** (`ok`/`degraded`) pour l'exploitant,
> avec les constats. Agrégation **pure et déterministe** (`platform/platform-health.ts`),
> réutilise les seuils partagés (ancrage 48 h, CTI 7 j, SLA 72 h) ; un parc jamais
> ancré n'est pas dégradé de ce seul fait ; comptes agrégés, aucune donnée tenant.
> **Distinct** de `/compliance/posture` (intégrité de la chaîne) et des sondes k8s
> publiques. Rôle `platform`. Contrat OpenAPI à jour. Tests : `platform-health.spec`
> **6** (ok, chaque front en défaut, jamais-ancré non dégradé, cumul) + e2e (forme
> agrégée + 403) → API **231** ; RLS **11/11**. RUNBOOK §17. Capture
> `platform-health.png`.

> ✅ **Acceptation de risque outillée (`POST /vulnerabilities/{id}/accept`)** :
> accepter une vulnérabilité est une décision à effet (§5) — elle exige désormais
> une **justification** et une **échéance bornée** (validation pure/déterministe
> `vulnerabilities/accept.ts` : reason ≥ 8 car., until futur ≤ 365 j), trace
> l'approbateur (`sub`) et l'horodatage. **La clé** : à l'expiration de l'échéance,
> la vulnérabilité **ré-entre automatiquement dans le SLA** — `sla.ts` et la fonction
> `parc_sla_metrics` traitent une acceptation expirée comme ouverte, donc elle
> réapparaît partout (endpoint tenant, métrique parc, alerte). Jamais d'exemption
> muette (§4/§5). Nouvelles colonnes `accepted_reason/until/by/at` ; RLS : vuln hors
> tenant invisible → 404. Contrat OpenAPI à jour. Tests : `accept.spec` **6**
> (justification/échéance, horizon, champs manquants) + `sla.spec` (acceptation en
> cours = hors SLA, expirée = ré-entrée) + e2e (accept 200, 400 invalide, 404 cross-
> tenant, ré-entrée après expiration) → API **243** ; RLS **11/11**. RUNBOOK §16.
> Capture `risk-accept.png`.

> ✅ **Acceptation de risque au portail (surface tenant)** : le geste d'acceptation,
> jusque-là API seule, est désormais offert au responder depuis la page
> *Vulnérabilités* — chaque ligne encore ouverte (`open`/`in_progress`) propose un
> formulaire « Accepter le risque » (justification + échéance). Client
> `acceptVulnerability` + server action `acceptAction` ; la **validation reste côté
> API** (le client ne la duplique pas), et le résultat est reflété en bandeau
> (succès, 400 invalide, 403, 404 hors tenant). `MutationReason` enrichi de
> `not_found`. Tests : `accept-api.test` **3** (post, 400, 404) + `VulnerabilitiesTable`
> **2** (colonne masquée sans droit ; formulaire sur état ouvert seulement) →
> portail **125**. Capture `accept-portal.png`.

> ✅ **Acceptation de risque : auditée + registre (`GET /vulnerabilities/accepted`)** :
> deux lacunes comblées. (1) L'acceptation est désormais **journalisée dans
> `audit_log`** (`action=risk_accept`, approbateur, `detail={id, until, reason}`)
> dans la **même transaction** que la mise à jour (`withTenant` = `BEGIN…COMMIT`) :
> pas d'acceptation sans trace, pas de trace sans acceptation. (2) Un **registre**
> lecture seule (RLS) liste les acceptations en cours — qui, pourquoi, jusqu'à quand
> — avec un statut pur `acceptanceStatus` : `active`, `expiring_soon` (< 72 h, fenêtre
> alignée sur le SLA), `expired` (ré-entrée), trié par échéance. Contrat OpenAPI à
> jour. Tests : `accept.spec` **+3** (statut actif/proche/expiré) + e2e (audit écrit
> et vérifié, registre liste la vuln + statut, isolation tenant) → API **248** ;
> RLS **11/11**. RUNBOOK §16. Capture `accept-register.png`.

> ✅ **Registre des acceptations au portail** : la vue API du registre est désormais
> rendue au portail (section « Acceptations de risque » sous la table des
> vulnérabilités). Getter `getAcceptedRegister`, composant `AcceptedRegisterTable`
> (table sémantique ; statut porté par le **texte** — WCAG — pas la couleur seule).
> Chargement **résilient** (try/catch → la page reste utilisable si l'appel échoue).
> Tests : `accepted-register-api.test` **2** (lecture, erreur non silencieuse) +
> `AcceptedRegisterTable` **3** (table, statut textuel, registre vide) → portail **130**.
> Capture `accept-register-portal.png`.

> ✅ **Lecture de la piste d'audit (`GET /audit`)** : on écrivait dans `audit_log`
> (recompute, SOAR, acceptation) mais rien ne permettait de la **lire** — une piste
> d'audit illisible n'a aucune valeur probante. Nouveau `AuditController` : un
> **admin** lit l'activité de son tenant (RLS), triée du plus récent au plus ancien,
> filtrable par action, pagination **bornée** (module pur `audit-query.ts` :
> `parseAuditLimit`, défaut 50, max 200, jamais d'erreur). Réservé au rôle admin
> (donnée sensible ; analyst → 403). Le journal reste append-only (UPDATE/DELETE
> révoqués). Contrat OpenAPI à jour. Tests : `audit-query.spec` **5** (défaut, non
> numérique, borne haute, 0/négatif → min) + e2e (lecture triée, filtre par action,
> 403 non-admin, **isolation tenant** : B ne voit pas l'activité de A) → API **257** ;
> RLS **11/11**. RUNBOOK §18. Capture `audit-trail.png`.

> ✅ **Piste d'audit au portail (vue admin)** : la lecture API de l'audit est rendue
> dans la page *Administration* (sous les agents enrôlés). Getter `getAuditTrail`
> (filtres limit/action transmis en query), composant `AuditTrailTable` (table
> sémantique ; détail JSON **borné** à 120 car. pour rester lisible, jamais
> d'exception). Chargée dans le même `Promise.all` admin : un non-admin (403) voit
> l'avertissement de rôle, jamais une section vide trompeuse. Tests : `audit-api.test`
> **3** (query limit+action, absence de query, 403) + `AuditTrailTable` **3** (table,
> détail vide→tiret / long→troncature, piste vide) → portail **136**. Capture
> `audit-portal.png`.

> ✅ **Export CSV de la piste d'audit (`GET /audit/export.csv`)** : un admin pouvait
> lire l'audit mais pas le remettre à un auditeur sous forme de fichier. Nouveau
> sérialiseur **pur** `audit-csv.ts` (RFC 4180, calqué sur l'exporter de parc) :
> en-tête `at,actor,action,target,detail`, échappement **sans regex** (virgule /
> guillemet / saut de ligne → champ entre guillemets, guillemets internes doublés),
> détail JSON dans une cellule unique échappée, lignes en CRLF. Même garde que
> `/audit` (admin, RLS, filtres). Au portail : lien « Exporter en CSV » (page
> *Administration*) via une route **BFF** `audit-export` (le jeton reste serveur).
> Tests : `audit-csv.spec` **5** (en-tête/CRLF, détail JSON échappé, guillemets/
> virgules/retours, cellules nulles, piste vide) + e2e (CSV `text/csv` + pièce
> jointe, 403) → API **264** ; `audit-csv-api.test` **2** → portail **138**.
> RLS **11/11**. RUNBOOK §18. Capture `audit-csv.png`.

> ✅ **SLA de prise en charge des incidents (`/incidents/sla`, `/incidents/{id}/ack`)** :
> la colonne `ack_due` (§10) existait mais n'était **ni posée ni mesurée**. Câblée de
> bout en bout : à la création, `ack_due = aware_at + délai/gravité` (module pur
> `incident-sla.ts` : S1 15 min, S2 1 h, S3 4 h, S4 24 h) ; un responder **acquitte**
> l'incident (`POST /incidents/{id}/ack`, **idempotent** — le 1er fait foi —, tracé
> et **audité** `incident_ack` dans la même transaction, 404 hors tenant) ; un résumé
> `GET /incidents/sla` compte attente / dépassements / proches / acquittés, ventilés
> par gravité, avec un statut pur `ackStatus`. Contrat OpenAPI à jour. Tests :
> `incident-sla.spec` **7** (délais, statuts, bornes, états clos, ventilation) + e2e
> (S1 frais en attente, acquittement audité, 403 non-responder, 404 cross-tenant)
> → API **275** ; RLS **11/11**. RUNBOOK §19. Capture `incident-sla.png`.

> ✅ **SLA incident + acquittement au portail** : la page *Incidents* expose le
> résumé SLA d'acquittement en bandeau (rouge si dépassements) et un bouton
> « Acquitter » par incident ouvert (rôle responder, colonne masquée sinon ;
> bouton absent sur un incident contenu/clos). Getters `getIncidentSlaSummary` +
> `acknowledgeIncident`, server action `ackIncidentAction` ; validation/audit **côté
> API**. Chargement du résumé **résilient** (try/catch). Tests : `incident-sla-api.test`
> **3** (résumé, ack + 404, 403) + `IncidentsTable` **2** (colonne masquée sans droit,
> bouton sur incident ouvert seulement) → portail **149**. Capture
> `incident-ack-portal.png`.

> ✅ **Posture SLA d'acquittement du parc (métrique + alerte)** : symétrie avec le
> SLA remédiation — le SLA de prise en charge des incidents devient un **front de
> supervision** du parc. Nouvelle fonction `parc_incident_sla_metrics(threshold)`
> **SECURITY DEFINER** (comptes `open/overdue/due_soon` sur `incident` sous RLS,
> jamais de ligne tenant ; en attente = ouvert ET non acquitté). `/metrics` expose
> `vigie_incidents_open|ack_overdue|ack_due_soon` (seuil partagé `ACK_DUE_SOON_SECONDS`) ;
> alerte `VigieIncidentNonAcquitte` (groupe `vigie-incidents`, `ack_overdue > 0`,
> `for: 10m`). Isolation **vérifiée** par le **contrôle RLS 12**. Tests : `metrics.spec`
> (gauges incident + rétro-compat) + e2e (`/metrics` reflète 1 dépassement, acquitté
> exclu) → API **278** ; RLS **12/12** ; overlays prod + HA validés `kubeconform`
> (alerte incluse). RUNBOOK §19. Capture `incident-parc.png`.
>
> Les **quatre fronts** de supervision sont désormais mesurés **et** alertés :
> ancrage, renseignement CTI, SLA remédiation, SLA acquittement incident.

> ✅ **Capstone étendu au front incidents** : `GET /platform/health/posture` agrège
> désormais les **quatre** fronts (et non trois) — ancrage, CTI, SLA remédiation **et
> SLA d'acquittement des incidents**. `buildPlatformHealth` prend un front `incidents`
> et émet un constat dès qu'un incident dépasse son délai d'acquittement ; le service
> lit `parcIncidentSlaMetrics`. Contrat OpenAPI à jour (fronts.incidents). Tests :
> `platform-health.spec` **+1** (incident en défaut) + cas « quatre fronts » + e2e
> (front incidents présent) → API **291** ; RLS **12/12**. Capture `platform-health.png`
> régénérée (4 fronts). La vue ops couvre maintenant toute la promesse SOC managé.

> ✅ **Posture tenant sur le tableau de bord** : le capstone `platform/health` est
> *orienté opérateur* (tous tenants) ; cette brique ajoute un verdict **par tenant**
> à `GET /dashboard/summary` (jusqu'ici sans posture et absent de l'OpenAPI).
> `buildTenantPosture(slaOverdue, incidentsOverdue)` rend `ok`/`degraded` + les deux
> compteurs + constats ; le service calcule les dépassements via `summarizeSla` /
> `summarizeIncidentSla` sur les lignes du tenant (ancrage et CTI restent globaux,
> donc hors vue tenant). OpenAPI : chemin `/dashboard/summary` ajouté avec le bloc
> `posture`. Portail : type `TenantPosture`, bandeau `role=status` (libellé + liste,
> jamais la couleur seule) sur l'accueil. Tests : `tenant-posture.spec` **+4** + e2e
> posture (verdict ok puis dégradé après antidatage) → API **291** ; portail **149** ;
> RLS **12/12**. Capture `tenant-posture.png`. RUNBOOK §20.

> ✅ **Worklist « à traiter » du tenant** : le verdict de posture dit *qu'il y a* du
> retard ; cette brique dit *lequel*. `GET /dashboard/worklist` rend les éléments
> **réellement** en dépassement (vulns hors délai SLA, incidents non acquittés),
> chacun avec son `overdue_seconds`, triés du plus urgent au moins urgent.
> `buildWorklist` (pur) réutilise `slaStatus` / `ackStatus` (source unique, pas de
> re-définition des règles) et ne garde que le statut `overdue`. OpenAPI : chemin
> `/dashboard/worklist`. Portail : type `Worklist`, composant `WorklistPanel` affiché
> sur l'accueil quand la posture dégrade (liens vers les vues, retard lisible, WCAG).
> Tests : `worklist.spec` **+6** + e2e (worklist non vide + tri, isolation tenant B
> vide) ; portail **+2** → API **291** ; portail **149** ; RLS **12/12**. Capture
> `worklist.png`. RUNBOOK §20.

> ✅ **Cycle de vie de l'incident (case management + MTTA/MTTR)** : adresse la
> dimension « Service » côté outillage. Là où l'acquittement mesure la prise en
> charge, cette brique couvre la suite : **assignation** d'un analyste
> (`POST /incidents/{id}/assign`, audité), **résolution** (`POST /incidents/{id}/resolve`,
> idempotent, statut→closed, audité) et **temps moyens** MTTA (aware→ack) / MTTR
> (aware→résolution) via `GET /incidents/metrics`. Module pur `incident-lifecycle.ts`
> (`resolutionMinutesFor` S1 4h/S2 8h/S3 24h/S4 72h, `resolutionStatus`,
> `summarizeLifecycle` — MTTA/MTTR **null** si aucun échantillon, pas de 0 trompeur).
> `resolution_due` posé à la création comme `ack_due`. Schéma incident +=
> `assigned_to`/`resolved_at`/`resolved_by`/`resolution_due`. Agrégat parc
> `parc_incident_lifecycle_metrics()` (SECURITY DEFINER, moyennes+comptes) exposé en
> Prometheus (`vigie_incidents_mtta_minutes`, `_mttr_minutes`, `_resolution_overdue`,
> `_unassigned_open`) + alerte `VigieIncidentResolutionEnDepassement`. Portail :
> ligne MTTA/MTTR sur la page incidents (dégradation honnête). Tests :
> `incident-lifecycle.spec` **+12** + e2e (assign audité, 400 vide, resolve + MTTR +
> isolation 404) ; RLS **contrôle 13** (agrégat lifecycle inter-tenant sans fuite) →
> API **306** ; portail **149** ; RLS **13/13**. Capture `incident-lifecycle.png`.
> RUNBOOK §21.

> ✅ **Cycle de remédiation des vulnérabilités (MTTR)** : symétrique du cycle de
> vie des incidents, complète les KPI d'un SOC managé (temps de réponse ET de
> remédiation). Là où le SLA mesure le respect des échéances, cette brique couvre
> la réalisation : **assignation** d'un responsable (`POST /vulnerabilities/{id}/assign`,
> audité), **correction** (`POST /vulnerabilities/{id}/remediate`, idempotent,
> état→resolved, audité) et **MTTR** (découverte→correction) via
> `GET /vulnerabilities/remediation-metrics`. Module pur `remediation.ts`
> (`summarizeRemediation` — MTTR **null** si aucun échantillon). Schéma vulnerability
> += `assigned_to`/`fixed_at`/`fixed_by` (réutilise `created_at` = première
> détection). Agrégat parc `parc_vuln_remediation_metrics()` (SECURITY DEFINER)
> exposé en Prometheus (`vigie_vuln_mttr_minutes`, `_remediated_total`, `_open`,
> `_unassigned_open`) + alerte `VigieVulnNonAssignees`. Portail : ligne MTTR sur la
> page vulnérabilités. Tests : `remediation.spec` **+6** + e2e (assign audité, 400
> vide, remediate + MTTR + isolation 404) ; RLS **contrôle 14** → API **314** ;
> portail **149** ; RLS **14/14**. Capture `remediation.png`. RUNBOOK §22.

> ✅ **Carte de score du tenant (capstone KPI)** : unifie tout le travail de
> métriques en une **note globale déterministe A→F**. `GET /dashboard/scorecard`
> compose réponse aux incidents (MTTA/MTTR, dépassements ack+résolution,
> non-assignés) et remédiation des vulnérabilités (MTTR, dépassements SLA,
> non-assignées). Module pur `scorecard.ts` : `buildScorecard` part de 100 et
> retranche des pénalités **pondérées et documentées** (dépassement SLA ×5/×4 >
> absence d'assignation ×2/×1) → score borné [0,100] → note A(≥90)/B/C/D/F(<60) ;
> constats listés seulement pour les dimensions en défaut. Service :
> `scorecard(tenant)` — une lecture RLS par table, réutilise les 4 résumés
> existants (lifecycle, incident-SLA, remédiation, vuln-SLA), zéro nouvelle
> fonction DB. Portail : composant `ScorecardBadge` en tête de l'accueil. Tests :
> `scorecard.spec` **+4** + e2e (note dégradée pour A, parfaite 100/A pour B) ;
> portail `ScorecardBadge.test` **+2** → API **319** ; portail **149** ; RLS
> **14/14**. Capture `scorecard.png`. RUNBOOK §23.

> ✅ **Rapport exécutif (livrable archivable)** : le document qu'un client SOCaaS
> conserve. `GET /dashboard/report` consolide carte de score, temps moyens
> (MTTA/MTTR), posture et détail SLA (par gravité / bande), avec une **synthèse
> narrative déterministe** (3-5 lignes : note, MTTA/MTTR, priorité P1, bilan des
> dépassements — « non mesuré », jamais 0, quand la moyenne manque). Module pur
> `report.ts` (`buildExecutiveReport`). Service : `report(tenant)` **réutilise** la
> lecture/les résumés du scorecard via un helper privé `scorecardInput` partagé
> (une lecture RLS par table, refactor sans duplication). Portail : page
> **imprimable** `/reports` (tableaux par gravité/bande, bouton → `window.print()`,
> CSS `@media print` masquant la navigation → export PDF sans dépendance serveur),
> liée depuis l'accueil. Tests : `report.spec` **+4** (titre/sections, posture
> nominale, priorité P1, « non mesuré ») + e2e (document consolidé pour A) → API
> **324** ; portail **149** ; RLS **14/14**. Capture `report.png`. RUNBOOK §24.

> ✅ **Outbox de notifications (« alerter »)** : dernier maillon de la boucle
> managée (mesurer → noter → livrer → **alerter**). Enregistre de façon
> **déterministe** les intentions d'alerte à partir de l'état du tenant (posture
> dégradée, dépassements ack/résolution/SLA, vulnérabilités non assignées) ; un
> dispatcher externe (webhook/email) les consomme et les marque livrées. Module pur
> `notifications.ts` (`deriveNotifications` — une intention par motif, sévérité
> élevée à *critical* si P1 hors délai). Table `notification` (tenant, RLS) +
> **index unique partiel** `(tenant, kind) WHERE non acquittée` → avec
> `ON CONFLICT DO NOTHING`, un re-scan ne crée **aucun doublon** (idempotence sans
> verrou). API : `GET /notifications[?open=1]`, `POST /notifications/scan`
> (responder, idempotent), `POST /notifications/{id}/ack` (audité `notification_ack`).
> Service réutilise `DashboardService.tenantState`. Portail : `NotificationsPanel`
> en tête de l'accueil (sévérité textuelle, WCAG). Tests : `notifications.spec`
> **+4** (dérivation, dédup, sévérité P1, déterminisme) + e2e (scan idempotent, ack
> décrémente, isolation B) ; portail `NotificationsPanel.test` **+2** ; RLS
> **contrôle 15** (table cloisonnée) → API **329** ; portail **149** ; RLS **15/15**.
> Capture `notifications.png`. RUNBOOK §25.

> ✅ **Scan de notifications planifié (automatisation)** : un SOC managé n'attend
> pas qu'on appelle le scan. `POST /notifications/scan-all` (rôle **platform**)
> évalue **tous les tenants actifs** et enregistre les alertes manquantes ;
> `NotificationsService.scanAll` énumère le registre global (hors RLS) puis scanne
> chaque tenant sous son propre contexte RLS. Un **CronJob horaire**
> (`notification-scan-cronjob.yaml` + runner `.mjs`, calqués sur issue-all :
> jeton machine Keycloak client_credentials rôle platform, secret OpenBao, pod
> durci non-root FS-read-only) le déclenche sans intervention. Idempotent (une
> ouverte par motif) → un chevauchement ou re-run ne crée aucun doublon ;
> `concurrencyPolicy: Forbid`. Rendu validé : overlays prod / active-active /
> active-passive (**33 ressources**, kubeconform 0 invalide). Test e2e : scan-all
> réservé au rôle platform (403 sinon), balaie ≥ 2 tenants → API **330** ; RLS
> **15/15**. Capture `scan-schedule.png`. RUNBOOK §25.

> ✅ **Dispatcher de webhooks sortants signés (HMAC)** : un vrai consommateur de
> l'outbox. Module pur `webhook.ts` : `buildWebhookBody` (corps JSON **canonique**,
> trié par id → mêmes octets → même signature) + `signWebhook` (**HMAC-SHA256**,
> en-tête `X-Vigie-Signature`). Config par tenant dans `tenant_profile`
> (`webhook_url`, `webhook_secret` — secret **jamais renvoyé** par l'API ni
> journalisé). `NotificationsService.dispatch` livre les notifications ouvertes
> **non encore livrées** (`delivered_at IS NULL`), POST signé, et ne pose
> `delivered_at` que sur **2xx** (pas de livraison fantôme ; échec → recompté).
> `dispatchAll` pour la plateforme ; le CronJob enchaîne scan-all **puis**
> dispatch-all. API : GET/PUT `/notifications/webhook` (URL https, http loopback
> seulement ; secret ≥ 16), POST `/notifications/dispatch` (responder), POST
> `/notifications/dispatch-all` (platform). Tests : `webhook.spec` **+5** (corps
> stable, signature, vérif/altération) + e2e **contre un serveur HTTP local**
> (livraison signée vérifiée, idempotence, secret non divulgué, isolation B) → API
> **336** ; RLS **15/15**. Capture `webhook.png`. RUNBOOK §25.

> ✅ **Journal de livraison webhook + backoff exponentiel** : la livraison devient
> *production-grade*. Module pur `backoff.ts` : `nextAttemptDelaySeconds`
> (exponentiel **60 s → 300 s → 1500 s → …**, plafonné à **6 h**), `nextAttemptAt`,
> `isDue` (fail-safe : échéance illisible → due). `notification` porte désormais
> `delivery_attempts` et `next_attempt_at` ; `dispatch` ne resélectionne que les
> notifications **dues** (`next_attempt_at` NULL ou échu), de sorte qu'un endpoint
> en panne n'est **pas martelé** à chaque cycle — un re-dispatch immédiat après un
> échec rend `delivered=0, failed=0` sans rappeler l'endpoint. Chaque tentative
> (succès **ou** échec) est tracée dans la table `webhook_delivery` (RLS) :
> statut HTTP, erreur, nombre, durée — **ni secret ni corps livré**. API : GET
> `/notifications/deliveries?limit=` (défaut 50, plafond 200). Tests : `backoff.spec`
> **+7** (unitaires) + e2e **échec 5xx → journal ok=false → pas de re-essai immédiat**
> → API **344** ; RLS **16/16** (contrôle 16 : `webhook_delivery` cloisonné).
> Capture `delivery_journal.png`. RUNBOOK §25.

> ✅ **Observabilité de la livraison webhook (Prometheus)** : l'opérateur supervise
> la distribution sur **tout le parc** sans franchir la RLS. Fonction SECURITY
> DEFINER `parc_webhook_delivery_metrics()` (comptes **uniquement**, jamais de donnée
> tenant ; GRANT EXECUTE vigie_app, REVOKE PUBLIC) → quatre gauges exposées par
> `/metrics` : `vigie_webhook_deliveries_total`, `vigie_webhook_delivery_failures_total`,
> `vigie_webhook_pending_backoff`, `vigie_webhook_configured_tenants`. `renderParcMetrics`
> étendu (paramètre optionnel **rétro-compatible**). Alerte Prometheus
> **`VigieWebhookLivraisonEnBackoff`** (`vigie_webhook_pending_backoff > 0` pendant
> 30 min → un webhook tenant échoue durablement). Tests : `metrics.spec` **+2**
> (gauges présents / omis) + e2e `/metrics` (tentatives, échecs, backoff, tenants
> configurés sur données semées) → API **347** ; RLS **16/16**. Capture
> `webhook_observability.png`. RUNBOOK §25.

> ✅ **Ré-essai manuel de livraison (ré-armement du backoff)** : usage opérateur
> après réparation d'un endpoint — on n'attend plus la fin du délai exponentiel.
> `POST /notifications/deliveries/retry` (rôle responder) **efface** `next_attempt_at`
> des notifications ouvertes, non livrées et en attente (sans toucher
> `delivery_attempts` — l'historique d'échecs reste lisible), puis **re-dispatche**
> immédiatement ; renvoie `{ rearmed, delivered, failed, skipped }`. **Audité**
> (`webhook_delivery_retry`), cloisonné par tenant (RLS). Test : e2e étendu
> **500 → backoff → endpoint réparé → retry → rearmed=1, delivered=1, hits=2**, audit
> vérifié en base → API **347** ; RLS **16/16**. OpenAPI + smoke CI, capture
> `delivery_retry.png`. RUNBOOK §25.

> ✅ **SENTINEL — 8ᵉ source d'ingestion : Cloudflare (bordure)** : au-delà de l'EDR,
> du cloud et de l'identité, Vigie corrèle désormais la **bordure**. Adaptateur
> `from_cloudflare` (`scale/sentinel_connectors.py`, pur/stdlib) couvrant deux
> familles d'événements : **Security Events** (WAF / firewall rules / rate limit /
> L7 DDoS / bot) → `T1190` (exploitation d'appli exposée), `T1498` (déni de service
> réseau), `T1595` (scan actif) ; et **Zero Trust Access** (ZTNA) → `T1133` (services
> distants externes) sur refus, informational sur autorisation. Techniques
> **restreintes au catalogue** (72 techniques, **0 lacune** maintenue). Auto-détection
> par signature (`RayID`/`Action`+`Source`/`AppDomain`+`Email`), même enveloppe
> OCSF-lite → même bus cloisonné → même détection → mêmes playbooks (smoke : WAF
> block → `pb-web-exploit`). Tests : `test_connectors.py` **+5** (détection, parité
> de schéma, WAF/DDoS/bot/ZTNA) → Scale **50 tests**. README + SCALE.md (8 sources),
> capture `connectors.png` régénérée.

> ✅ **SENTINEL — supply-chain : catalogue étendu + 9ᵉ source GitHub Enterprise** :
> la surface **chaîne d'approvisionnement logicielle** (classe SolarWinds/3CX) entre
> au catalogue. Deux techniques ajoutées : **T1195** (compromission de la chaîne
> d'approvisionnement, TA0001, critical) et **T1213** (données depuis dépôts
> d'information, TA0009, high), groupe de règle `supply_chain`, couvertes par un
> nouveau **playbook `pb-supply-chain`** (SLSA, provenance, révocation de secrets,
> reconstruction depuis source saine ; références NIST SP 800-161, CISA) — catalogue
> **74 techniques, 0 lacune** maintenue, `validate()` vert. Connecteur `from_github`
> (`scale/sentinel_connectors.py`) mappant le **journal d'audit GitHub Enterprise**
> (VCS/CI-CD) : désactivation de protection de branche → `T1562`, ajout de membre /
> PAT / OAuth → `T1098`, destruction de dépôt → `T1485`, export massif → `T1213`,
> création de secret / workflow de fork → `T1195`, échec de connexion → `T1110`.
> Même enveloppe OCSF-lite → même bus → même détection → même playbook (smoke :
> `actions_secret.create` → `pb-supply-chain`). Tests : `test_connectors.py` **+5**,
> content inchangé **68** (catalogue 74) → Scale **55 tests**. README + SCALE.md +
> CONTENT.md (9 sources, 74 techniques, 12 playbooks), captures `connectors.png` et
> `detections.png` régénérées.

> ✅ **SENTINEL — 10ᵉ source Proofpoint TAP + granularité SOUS-TECHNIQUE** : la
> sécurité email entre avec une **précision de sous-technique honnête par
> événement**. Chaque message Proofpoint porte son **vecteur** de menace, ce qui
> permet de distinguer de façon déterministe l'hameçonnage par **pièce jointe**
> (`T1566.001`) de l'hameçonnage par **lien** (`T1566.002`) — sans inférence
> cross-événement trompeuse (un texte seul type BEC reste `T1566` générique ; un
> spam reste *informational*). Connecteur `from_proofpoint` : menace prioritaire
> (malware > phish > impostor > spam, actif d'abord), famille `email`, sévérité
> *critical* sur malware. Sous-techniques **déjà au catalogue** (groupe `phishing`)
> → même bus → même détection → **pb-phishing** (smoke : pièce jointe/lien →
> `pb-phishing`, couvert). Tests : `test_connectors.py` **+5** (sous-technique
> pièce jointe/lien, BEC, spam, priorité de menace) → Scale **60 tests**. README +
> SCALE.md (10 sources), capture `connectors.png` régénérée.

> ✅ **SENTINEL — corrélateur multi-événements (sous-technique de force brute,
> honnête)** : la réponse directe à la limite signalée côté connecteurs — un
> événement seul ne distingue pas *pulvérisation* de *devinette*. Nouveau module
> `scale/sentinel_correlate.py` (pur, stdlib) : `CredentialAttackDetector` agrège les
> échecs d'authentification (`finding.mitre == T1110`) par **(tenant, IP source)** sur
> une **fenêtre glissante**, et ne dérive la sous-technique que si l'agrégat la
> **prouve** — `T1110.001` (un compte, ≥ 8 essais), `T1110.003` (≥ 5 comptes distincts,
> ≤ 3 essais chacun), `T1110.004` (≥ 15 comptes). Fail-safe : sans IP/horodatage,
> aucune affirmation ; fenêtre expirée → le motif retombe ; pas de doublon par salve.
> **Cloisonné par tenant** (une IP frappant A ne corrèle jamais avec B — prouvé par
> test). La détection dérivée est une **enveloppe OCSF-lite identique** → même bus,
> même enrichissement → **pb-brute-force** (smoke : 6 échecs CloudTrail → `T1110.003`
> → `pb-brute-force`, couvert). CLI `sentinel-scale connectors correlate`. Tests :
> `test_correlate.py` **+8** → Scale **68 tests**. README + SCALE.md, capture
> `correlation.png`.

> ✅ **Vigie — rétention du journal de livraison webhook (CronJob)** : la dernière
> pièce d'hygiène du sous-système de livraison. Fonction de maintenance
> `purge_webhook_deliveries(interval)` (SQL, hors RLS, mirror de
> `purge_ingest_receipts`) qui borne la croissance de `webhook_delivery` ; REVOKE
> PUBLIC. CronJob `webhook-journal-retention-cronjob.yaml` (quotidien 03h41, image
> pgclient, rôle de maintenance **BYPASSRLS** — jamais le rôle applicatif, pod non-root
> FS read-only, caps drop ALL), purge > **90 jours**. Enregistré dans `kustomization`.
> Test : contrôle de rétention ajouté à `run-rls-test.sh` (ancien purgé, récent
> conservé) → **16 contrôles + rétention**. RUNBOOK §25 (purge manuelle), capture
> capstone `webhook_lifecycle.png` (configurer → livrer → journaliser → backoff →
> superviser → rejouer → **retenir**).

> ✅ **SENTINEL — boucle du bus fermée (events → corréler → detections)** : le bus
> sémantique n'est plus qu'un tampon, il **porte la corrélation**. `correlate_bus`
> consomme chaque topic `events.<tenant>`, corrèle **par tenant** (détecteur dédié,
> jamais de mélange inter-tenant) et **publie les détections dérivées sur
> `detections.<tenant>`** ; offsets commités (reprise exacte, pas de retraitement) ;
> topics `.dlq` et de sortie ignorés. La détection publiée est une enveloppe OCSF-lite
> identique → re-consommable, enrichissable (`pb-brute-force`), rejouable. CLI
> `sentinel-scale connectors detect`. Honnêteté : la corrélation évalue le lot lu
> depuis l'offset commité (motif à cheval sur deux lots vu au suivant tant que la
> fenêtre le couvre). Tests : `test_correlate.py` **+4** (publication par tenant,
> isolation sur le bus, idempotence des offsets, DLQ/sortie ignorées) → Scale **72
> tests**. Smoke bout-en-bout : `ingest` CloudTrail → `detect` → `detections.corp`
> porte `T1110.003`. README + SCALE.md, capture `bus_loop.png`.

> ✅ **Pont SENTINEL → Vigie (la détection devient un incident)** : les deux produits
> s'unissent — une détection corrélée publiée sur `detections.<tenant>` remonte dans
> le **portail managé**. Endpoint machine-à-machine `POST /ingest/detection` (rôle
> `ingest`) : le tenant est résolu depuis le **slug** de l'enveloppe OCSF-lite, **validé**
> contre le registre des tenants (`resolveTenantBySlug`, jamais depuis le jeton — même
> modèle de confiance que `ingest/wazuh`). Adaptateur pur `detection.adapter.ts`
> (`severity_id` OCSF → `S1..S4`, clé d'idempotence SHA-256, ref `SENTINEL-<mitre>-<ip>`).
> Service idempotent (`ingest_receipt`, `withTenant` → RLS) qui crée un **incident**
> (SLA ack/résolution posés) et enrôle un **plan SOAR** (le motif ATT&CK mappe le
> playbook, ex. `pb-brute-force`). `DetectionIngestController/Service` enregistrés dans
> app.module ; `resolveTenantBySlug` ajouté à db.service. Tests : `detection.adapter.spec`
> **+4** + e2e **+5** (création, idempotence/rejeu → même incident, isolation A/B, 403
> sans rôle, 404 tenant inconnu) → **API 356**, RLS 16+rétention. OpenAPI `/ingest/detection`
> + smoke CI, RUNBOOK §4b, capture `detection_bridge.png`.

> ✅ **SENTINEL — pont d'exécution bus → Vigie (forwarder)** : la glue qui fait
> **vraiment tourner** la boucle inter-produits de bout en bout. Module
> `scale/sentinel_detection_forwarder.py` (stdlib, urllib) : `forward(bus, post, …)`
> consomme chaque topic `detections.<tenant>` et POST chaque détection sur
> `POST /v1/ingest/detection` (jeton machine `client_credentials`, rôle `ingest`).
> **Exactement-une-fois** : clé `Idempotency-Key = "<tenant>:<offset>"` déterministe
> par position de bus (rejeu → même incident, `replayed=true`) ; l'offset n'avance
> que sur `2xx` (accepté) ou `404` (tenant inconnu, terminal), un échec transitoire
> (`5xx`/réseau) **bloque et retente** (rien perdu). Le POST est **injecté** (testable
> sans réseau) ; `_main` câble le vrai jeton OIDC + un POST urllib. Déployé en unité
> **systemd one-shot + timer** (`scale/systemd/`, durcie : user dédié, FS read-only,
> caps vides, secret via OpenBao). Tests : `test_detection_forwarder.py` **+7**
> (idempotence par offset, blocage/retente sur 5xx, commit partiel après succès, saut
> 404, isolation inter-topics, DLQ ignorée) → Scale **79 tests**. README + SCALE.md,
> capture `forwarder.png`.

> ✅ **Vigie — la détection critique remonte jusqu'au webhook (boucle fermée)** :
> le dernier maillon inter-produits. `deriveNotifications` gagne l'intention
> **`incident_critique_ouvert`** — un incident **grave non acquitté** (S1/S2 en
> attente) alerte **immédiatement**, sans attendre un dépassement SLA : une attaque
> détectée (ex. pulvérisation corrélée par SENTINEL → incident S2 via le forwarder)
> remonte donc au client par l'outbox → webhook signé. Dérivé de l'état d'acquittement
> **déjà mesuré** (`incidentSla.by_severity[S1/S2].open`) — pur, déterministe, aucune
> nouvelle requête, aucun double comptage ; sévérité *critical* si S1 présent, sinon
> *high*. Tests : `notifications.spec` **+2** (S2 → high avant tout dépassement, S1 →
> critical) + e2e **+1** de **bout en bout** (détection ingérée S2 → scan →
> `incident_critique_ouvert` présent) → **API 359**. Schéma (commentaire kinds).
> Capture capstone `closed_loop.png` (8 étapes : échec d'auth → … → alerte webhook).

> ✅ **Vigie — vue analyste « détections SENTINEL » dans le portail** : le pendant
> lecture du pont. Module pur `dashboard/detections.ts` (`isDetectionRef`,
> `parseDetectionRef` — extrait technique ATT&CK + IP source de la référence
> `SENTINEL-<technique>-<ip>` **sans regex**, un marqueur `na` rend `null`, jamais
> d'invention ; `buildDetectionsView` réutilise `ackStatus`, source unique).
> `GET /dashboard/detections` (filtre SQL `ref LIKE 'SENTINEL-%'`, lecture RLS, tri du
> plus récent). Composant portail `DetectionsPanel` (sens porté par le texte, pas la
> couleur — WCAG) + type `DetectionsView`. Tests : `detections-view.spec` **+6** +
> portail `DetectionsPanel.test` **+2** → **API 365, portail 151**. OpenAPI
> `/dashboard/detections` + smoke CI, capture `detections_view.png`.

> ✅ **SENTINEL — 2ᵉ motif de corrélation : compromission probable (T1078)** : le
> corrélateur ne regarde plus que les échecs. En suivant aussi les **succès**
> (`T1078`, émis par les connecteurs sur connexion réussie), il détecte le motif
> **rafale d'échecs pour UN compte depuis une IP, PUIS un succès** pour ce même compte
> → **compromission probable** (`T1078`, TA0001, *critical*). Honnête : un succès
> anonyme ou pour un autre compte que la cible des échecs ne déclenche rien ; pas de
> doublon par compte/salve. `CredentialAttackDetector` refondu (fenêtre de
> `(ts, user, outcome)`, `_on_failure`/`_on_success`, dédup par signature). Smoke
> bout-en-bout : 3 échecs CloudTrail + 1 succès → `T1078` → `pb-phishing` (couvert).
> Tests : `test_correlate.py` **+5** (échecs→succès, succès sans rafale, autre compte,
> succès anonyme, pas de doublon) → Scale **84 tests**. README + SCALE.md, capture
> `correlation.png` régénérée (4 motifs).

> ✅ **SENTINEL — 3ᵉ corrélation : exfiltration après accès (`T1041`)** : un motif
> inter-tactique dans `scale/sentinel_correlate.py`. Un gros volume sortant n'est pas,
> **seul**, une exfiltration (une sauvegarde l'est aussi) ; `ExfiltrationDetector` ne
> dérive `T1041` (TA0010, *critical*) que lorsque la fenêtre glissante prouve, **sur le
> même hôte**, les **deux** : un marqueur d'**accès préalable** (compte valide `T1078`
> ou tactique d'accès initial `TA0001`) **et** un **volume sortant cumulé** ≥ seuil
> (5 Mo / 600 s par défaut). Lecture honnête du volume : champ d'octets sortants
> explicite (`bytes_out`/`bytes_sent`/…), `bytes` générique seulement si direction
> sortante, un booléen n'est jamais un volume. Cloisonné par `(tenant, hôte)` : accès
> côté A + egress côté B → rien ; hôte différent → rien ; hors fenêtre → rien. Intégré
> à la **boucle du bus** (`correlate_bus` exécute les deux détecteurs) et au CLI.
> Détection dérivée = enveloppe OCSF-lite identique, `T1041` au catalogue (`validate()`
> vert). Tests : `test_correlate.py` **+10** (9 unitaires + 1 boucle du bus) → **Scale
> 94 tests** ; content 68 inchangé. Capture `exfil.png`, `correlation.png` rafraîchie
> (compte de tests), README + galerie à jour.

> ✅ **Vigie — exfiltration ⇒ obligation RGPD art. 33 (jonction détection → réglementaire)** :
> correction honnête d'un faux silence. L'ingestion de détection écrivait `personal_data
> = false` **en dur** ; le playbook SOAR `pb-data-breach` (trigger `personalData`) ne se
> déclenchait donc **jamais** et l'horloge de notification RGPD restait éteinte, même pour
> une exfiltration confirmée. `personal_data` est désormais **dérivé** de la technique/
> tactique ATT&CK par un helper pur `impliesPersonalDataBreach(mitre, tactic)` : tactique
> d'exfiltration `TA0010` ou techniques `T1041`/`T1048`/`T1567`/`T1530` (sous-techniques
> héritées), fondé sur la définition de violation RGPD art. 4(12) — marqué « à évaluer sous
> art. 33 », **pas** une qualification juridique. L'incident porte alors `personal_data=true`
> → le SOAR enrôle `pb-data-breach` (notifier le DPO + **armer le minuteur réglementaire**).
> Déterministe et conservateur (pulvérisation/brute force → toujours `false`, pas de
> sur-déclenchement). Contrat inchangé (comportement interne). Tests : `detection.adapter.spec`
> **+2** (exfiltration marquée, dérivation tactique/techniques/sous-techniques) + e2e
> **+1** (exfiltration ingérée → `pb-data-breach` enrôlé) → **API 384**. Capture
> `exfil_rgpd.png`, README + galerie à jour.

> ✅ **Vigie — échéance réglementaire dans la liste des incidents** : rend visible, par
> incident et d'un coup d'œil, l'obligation de notification en cours (ex. RGPD art. 33 —
> 72 h) au lieu de la réserver à la page dossier. Module **pur** `lib/reg-deadline.ts` :
> `soonestDeadlineByRef` retient, par `incident_ref`, l'échéance la plus urgente (ordre
> dépassé > proche > à venir ; à état égal, le temps restant le plus court) ; `deadlineBadge`
> produit un libellé **accessible** (régime + référence d'article + état + heures restantes).
> `IncidentsTable` affiche une pastille `.reg-pill` (`data-tone` pour le style, **sens porté
> par le texte** : libellé visible + phrase lecteur d'écran via `.sr-only` — WCAG, jamais la
> couleur seule). Données réelles de `GET /incidents/deadlines` (`getOpenDeadlines`),
> récupération **non bloquante** (échec → liste utilisable, aucune échéance inventée). Aucun
> changement de contrat. Tests : `reg-deadline.test` **+5** (sélection par urgence, temps
> restant, série vide, libellé, heures restantes) + `IncidentsTable.test` **+1** (pastille
> art. 33, absente si pas d'échéance) → **portail 172**. Capture `reg_pill.png`, README +
> galerie à jour.

> ✅ **Vigie — bandeau d'alerte réglementaire en tête de la liste** : dès qu'au moins une
> notification réglementaire est **dépassée**, un bandeau d'alerte (`role="alert"`) apparaît
> en tête de la liste des incidents, au même niveau que le bandeau SLA — « Notification
> réglementaire : N en retard · M à échéance proche ». Une échéance seulement **proche**
> donne un simple avis (`role="status"`), aucun bruit si rien n'est en cours. Helper **pur**
> `regulatorySummary(pending)` → `{ overdue, dueSoon }` (ignore les états non actifs).
> Récupération non bloquante partagée avec les pastilles (une seule lecture de
> `/incidents/deadlines`). Déterministe, aucun changement de contrat. Tests :
> `reg-deadline.test` **+2** (comptage dépassé/proche, série vide) → **portail 174**.
> Capture `reg_pill.png` enrichie du bandeau, README à jour.

> ✅ **Vigie — violation RGPD : atteintes disponibilité/intégrité, pas que confidentialité** :
> le mapping ne couvrait que l'exfiltration (confidentialité). Or l'art. 4(12) définit la
> violation comme **destruction, perte, altération OU divulgation**. `impliesPersonalDataBreach`
> couvre désormais trois atteintes : **confidentialité** (exfiltration `T1041`/`T1048`/`T1567`/
> `T1530` + tactique `TA0010`), **disponibilité** (destruction `T1485`, rançongiciel `T1486`,
> effacement `T1561`) et **intégrité** (manipulation `T1565`). Nouveau helper pur
> `impliesHighRiskToRights` → `high_risk` (art. 34, communication aux personnes concernées)
> **seulement** pour la perte irréversible (destruction/rançongiciel/effacement) ; l'exfiltration
> et l'altération restent à l'appréciation de l'analyste (conservateur). Le service pose
> désormais `high_risk` à l'ingestion (plus seulement `personal_data`). Sous-techniques
> héritées, déterministe, aucun changement de contrat. Tests : `detection.adapter.spec` **+3**
> (atteintes dispo/intégrité, risque élevé = perte irréversible, rançongiciel normalisé) + e2e
> **+1** (rançongiciel `T1486` → incident `personal_data` **et** `high_risk`) → **API 388**.
> Capture `rgpd_breach.png`, README + galerie à jour.

> ✅ **SENTINEL — 4ᵉ corrélation : rançongiciel par chiffrement de masse (`T1486`)** :
> ferme la boucle de la brique RGPD précédente en alimentant réellement le chemin
> `high_risk`. `RansomwareDetector` (fenêtre glissante par `(tenant, hôte)`) ne dérive
> `T1486` (TA0040, *critical*) que lorsque le nombre de **fichiers distincts** modifiés/
> chiffrés dépasse le seuil (50 fichiers / 120 s par défaut) — la signature comportementale
> du chiffrement de masse. Honnête : un seul fichier touché 60 fois → rien (1 distinct) ;
> une action de **lecture** → rien (pas une modification) ; dispersion **hors fenêtre** → rien.
> Lecture de l'action dans `raw` (modified/encrypted/renamed/…) et du chemin via l'observable
> fichier. Cloisonné par tenant. Intégré à la **boucle du bus** (`correlate_bus` exécute
> désormais trois détecteurs) et au CLI ; détection dérivée = enveloppe OCSF-lite identique,
> `T1486` au catalogue. Bout-en-bout : SENTINEL émet `T1486` → `/ingest/detection` → adaptateur
> → incident `high_risk=true` → notification RGPD art. 34. Tests : `test_correlate.py` **+8**
> (7 unitaires + 1 boucle du bus) → **Scale 102** ; content 68 inchangé. Capture
> `ransomware.png`, README + SCALE.md + galerie à jour.

> ✅ **Vigie — tuile de posture d'accueil (note + tendance + sparkline en un bloc)** :
> consolide la vue « d'un coup d'œil » sur la page d'accueil. Nouveau composant `PostureTile`
> regroupant dans une seule `<section aria-label="Posture de sécurité">` la **note globale**
> (A→F + score/100), la **tendance** mensuelle (`TrendBadge`, masquée si direction `none`) et
> la **sparkline navigable** (`ScoreSparkline`, chaque point → rapport figé). Pour éviter de
> dupliquer l'en-tête, `ScorecardBadge` reçoit une prop rétro-compatible `showHeadline`
> (défaut `true`) : la page d'accueil l'affiche désormais **sans** en-tête (la tuile le porte)
> tout en gardant ses KPI détaillés (MTTA/MTTR, SLA). Instantanés récupérés de façon **non
> bloquante** (`getReportSnapshots`, échec → tuile sans courbe). Sens porté par le texte
> (WCAG). Aucun changement de contrat. Tests : `PostureTile.test` **+2** (composition note/
> tendance/sparkline, tendance omise si `none`) → **portail 176**, `tsc` propre. Capture
> `posture_tile.png`, README + galerie à jour.

> ✅ **Vigie — nature de l'atteinte persistée : le dossier guide la rédaction** : le dossier
> ne disait pas de QUELLE nature était la violation. Nouvelle colonne `incident.breach_nature`
> (`confidentiality`/`availability`/`integrity`, `NULL` si indéterminée, `CHECK` contraint),
> dérivée à l'ingestion par le helper pur `breachNatureOf(mitre, tactic)` (exfiltration →
> confidentialité, destruction/rançongiciel → disponibilité, altération → intégrité ;
> sous-techniques héritées). Le dossier (`NotificationDossier`) expose `breach_nature` **et**
> une `breach_guidance` adaptée (ex. disponibilité → « évaluer la perte irréversible et la
> restauration depuis une sauvegarde saine ») — guide l'analyste **sans** se substituer à
> l'appréciation juridique (disclaimer conservé). Contrat **mis à jour** dans le même
> changement (OpenAPI : deux champs ajoutés au dossier + schéma). Portail : `NotificationDossierView`
> affiche la nature (libellé lisible) et la consigne (`role="note"`). Tests : `detection.adapter`
> **+1** (dérivation de la nature), e2e `incidents` **+1** (dossier rançongiciel → nature
> `availability` + consigne), portail `NotificationDossierView.test` **+1** → **API 390,
> portail 177**. Capture `dossier_nature.png`, README + galerie à jour.

> ✅ **SENTINEL — 4ᵉ corrélation : inhibition de restauration (`T1490`)** : renforce le
> signal rançongiciel. Avant de chiffrer, l'attaquant supprime les clichés (Volume Shadow
> Copies) et sauvegardes pour empêcher le retour arrière. `RestorationInhibitionDetector`
> dérive `T1490` (TA0040, *critical*) par **correspondance de phrase** sur la ligne de
> commande (lue dans `raw`, y compris `process.command_line` imbriqué) : seules les phrases
> **destructrices** connues déclenchent (`delete shadows`, `resize shadowstorage`,
> `shadowcopy delete`, `wbadmin delete catalog`, `recoveryenabled no`, `diskshadow`…) — un
> inventaire légitime (`vssadmin list shadows`) ne matche jamais. Anti-flood par `(tenant,
> hôte)` (une seule détection par fenêtre courte), cloisonné par tenant. Publiée avec
> `rule_id="ransomware"` → côté Vigie le playbook SOAR `pb-ransomware` s'enrôle (isolement +
> 4-eyes), renforçant la réponse. Intégrée à la **boucle du bus** (`correlate_bus` exécute
> désormais quatre détecteurs) et au CLI ; `T1490` au catalogue. Tests : `test_correlate.py`
> **+8** (7 unitaires + 1 boucle du bus) → **Scale 110** ; content 68 inchangé. Capture
> `restore_inhibit.png`, README + SCALE.md + galerie à jour.

> ✅ **SENTINEL — 5ᵉ corrélation : chaîne persistance → escalade (compte créé puis élévation)** :
> nouvelle **chaîne d'attaque** inter-tactique. Un compte fraîchement créé qui obtient aussitôt
> des privilèges est un schéma classique de porte dérobée (« admin fantôme »). `PrivilegeChainDetector`
> (fenêtre glissante par `(tenant, compte)`) ne dérive la chaîne (TA0004, *critical*) que lorsque
> la fenêtre prouve, **sur le même compte**, une **création/manipulation** (`T1136`/`T1098`) **puis
> une élévation** (`T1068`/`T1548`, ou tactique `TA0004`). La technique dérivée **suit l'élévation
> observée** (défaut `T1068`). Honnête : élévation seule → silence, création seule → silence,
> compte différent / hors fenêtre (30 min) / autre tenant → jamais corrélé. Jointure par identité
> de compte (user/account/email/target). Intégrée à la **boucle du bus** (`correlate_bus` exécute
> désormais cinq détecteurs annexes) et au CLI ; `T1068`/`T1548` au catalogue. Tests :
> `test_correlate.py` **+10** (9 unitaires + 1 boucle du bus) → **Scale 120** ; content 68
> inchangé. Capture `priv_chain.png`, README + SCALE.md + galerie à jour.

> ✅ **SENTINEL — 6ᵉ corrélation : déplacement latéral (`T1021`)** : nouvelle chaîne
> d'attaque. Une connexion à distance isolée est normale ; un **même compte** qui ouvre des
> sessions distantes (RDP/SSH/SMB) vers de **nombreux hôtes distincts** en peu de temps est
> la signature d'un mouvement latéral. `LateralMovementDetector` (fenêtre glissante par
> `(tenant, compte)`) ne dérive `T1021` (TA0008, *high*) que lorsque le nombre d'**hôtes
> distincts** atteints dépasse le seuil (3 hôtes / 300 s par défaut). Reconnaît les
> sous-techniques (RDP `T1021.001`, SMB `.002`, SSH `.004`) via la technique parente ou la
> tactique TA0008. Honnête : un seul hôte ou le même hôte répété → silence ; comptes distincts
> n'additionnent pas ; hors fenêtre / autre tenant → jamais corrélé. Intégré à la **boucle du
> bus** (`correlate_bus` exécute désormais six détecteurs annexes) et au CLI ; `T1021` au
> catalogue. Tests : `test_correlate.py` **+9** (8 unitaires + 1 boucle du bus) → **Scale
> 129** ; content 68 inchangé. Capture `lateral.png`, README + SCALE.md + galerie à jour.
> ✅ **Vigie — nature de l'atteinte dans la liste des incidents** : la nature
> (`confidentialité`/`disponibilité`/`intégrité`), persistée à la brique précédente, est
> désormais exposée dans la **liste** (pas seulement la page dossier), pour trier d'un coup
> d'œil. `breach_nature` ajouté à la requête de liste `GET /incidents` (+ item OpenAPI, +
> type portail `Incident`). `IncidentsTable` affiche une étiquette `.nature-tag` à côté de
> « Données perso. » (sens porté par le texte, pas la couleur seule — WCAG), absente quand
> la nature est indéterminée. Contrat mis à jour dans le même changement. Tests :
> `IncidentsTable.test` (assertion nature) ; **API 390, portail 177** inchangés (champ
> additif). Capture `reg_pill.png` enrichie de l'étiquette de nature, README à jour.

> ✅ **Vigie — filtre par nature d'atteinte sur la liste des incidents** : revue ciblée.
> Nouveau composant **client** `IncidentsExplorer` : une barre de filtres (Toutes /
> Confidentialité / Disponibilité / Intégrité) avec **compteurs** au-dessus de la table.
> Helper **pur** `natureCounts(items)` (ignore les natures indéterminées). Filtre **côté
> client** les lignes déjà chargées — aucune requête supplémentaire — et n'offre que les
> natures **présentes** (pas de filtre mort). Boutons accessibles (`aria-pressed`, `role="group"`),
> sens porté par le libellé. Aucun changement de contrat ni d'API. Tests :
> `IncidentsExplorer.test` **+3** (comptage par nature, filtres présents seulement, filtrage
> des lignes) → **portail 180**, `tsc` propre. Capture `nature_filter.png`, README + galerie
> à jour.

> ✅ **Vigie — couverture ATT&CK (progression kill-chain)** : une vue « d'un coup d'œil » de
> l'étendue de l'attaque. Les détections corrélées du tenant sont projetées sur les **tactiques**
> ATT&CK (dans l'ordre kill-chain), les actives mises en avant avec le nombre de détections.
> **Source unique** : la carte technique→tactique est **générée** depuis le catalogue Python
> (`content/export_attack_map.py` → `attack-map.json`), avec une **garde CI anti-dérive**
> (régénère + `git diff --exit-code`). Module **pur** `lib/attack-coverage.ts` : `buildAttackCoverage`
> projette, dans l'ordre fourni par la carte ; les sous-techniques héritent de la technique
> parente ; une technique inconnue ou absente n'est comptée **nulle part** (aucune invention).
> Composant `AttackCoveragePanel` (`<ol>` de tactiques, actives via `is-active` + titre listant
> les techniques — sens porté par le texte, pas la couleur seule, WCAG ; rien tant qu'aucune
> tactique active). Monté sur l'accueil au-dessus de `DetectionsPanel`. Aucun changement de
> contrat. Tests : `attack-coverage.test` **+4** (projection + ordre kill-chain, agrégation +
> techniques distinctes, héritage sous-technique, techniques inconnues ignorées) → **portail
> 184**, `tsc` propre. Capture `attack_coverage.png`, README + galerie à jour.

> ✅ **SENTINEL — correctif : healthcheck du frontal TLS conscient du verrouillage (v4.38.11)** :
> remonté par un log d'installation réel (`btl2-lnx-victim`) où le healthcheck affichait
> `✘ console via frontal TLS` alors que **tout fonctionnait** — la plateforme était simplement
> **verrouillée** (autolock). Cause racine : verrouillée, nginx renvoie **volontairement 503**
> (page de verrouillage, `if (-f $LOCK_FLAG) return 503`) sur les routes applicatives, mais le
> contrôle exigeait 200/302 → **faux échec**, alarme injustifiée à l'installation. Correctif :
> sonde nommée `_console_tls_ok` (source unique) **consciente du verrouillage** — verrouillée,
> le 503 (page de verrouillage servie) est un **succès** et un 200 serait un **échec** (le
> verrouillage ne serait pas appliqué) ; déverrouillée, 200/302 restent exigés, un 503/timeout
> étant un échec honnête (console réellement injoignable). Test de non-régression
> `tests/test_healthcheck_lock.sh` (**7 cas**, `curl` simulé) câblé en CI. Version bumpée
> 4.38.10 → **4.38.11** (installateur + `VERSION` + badge README, cohérence CI). `bash -n` +
> ShellCheck verts. Capture `healthcheck_lock.png`, README à jour.

> ✅ **SENTINEL — correctif sécurité : couverture complète du verrou du frontal (v4.38.12)** :
> en vérifiant le verrouillage (exercé par l'utilisateur, capture de la page de verrouillage à
> l'appui), découverte d'un **contournement étroit mais réel**. Les trois proxys applicatifs
> (`/`, `/console/`, `/copilot/`) portaient la garde `if (-f $LOCK_FLAG) return 503`, mais la
> **named location `@osd`** — repli `try_files` des favicons (`/ui/favicons/`) vers le backend
> OSD (`127.0.0.1:5601`) — proxifiait **sans garde**. Plateforme verrouillée, une requête
> `/ui/favicons/<non-fichier>` atteignait donc le backend (exposition cosmétique, mais le verrou
> doit être hermétique). Correctif : même garde ajoutée à `@osd`. **Garde par invariant, pas
> par cas** : nouveau test `tests/test_lock_coverage.sh` qui extrait la vraie conf nginx de
> l'installateur et vérifie que **tout** bloc `location` proxifiant un backend porte la garde
> `LOCK_FLAG` (4 proxys = 4 gardes) — il attrape bien le bug d'origine (proxied=4 guarded=3).
> Câblé en CI. Version 4.38.11 → **4.38.12** (installateur + `VERSION` + badge, cohérence CI).
> `bash -n` + ShellCheck verts. Capture `lock_coverage.png`, README à jour.

> ✅ **SENTINEL — correctif : `lock-status` lisible et actionnable (v4.38.13)** : remonté par
> un usage réel où l'utilisateur a tenté de déverrouiller en éditant le drapeau
> `/var/lib/sentinel-soc/autolock/locked` avec `nano` (sans effet — le verrou est la **présence**
> du fichier, pas son contenu). Deux défauts corrigés dans `cmd_lock_status` : (1) **bug
> d'interpolation** — le seuil d'inactivité était dans un format `printf` en **guillemets
> simples**, donc le littéral `${AUTOLOCK_IDLE_MINUTES}` s'affichait au lieu de `30` ; passé en
> guillemets doubles avec argument `%s`. (2) **consigne manquante** — verrouillée, la sortie
> donne désormais la commande de déverrouillage actionnable (`sudo sentinel-soc unlock`, avec la
> mention « code super-administrateur requis » en verrou PoC), la bonne voie (elle supprime le
> drapeau **et** réinitialise l'inactivité) plutôt que l'édition/suppression manuelle qui
> re-verrouille. Test `tests/test_lock_status.sh` (**4 cas** : interpolation, pas de consigne si
> déverrouillée, unlock en autolock, unlock + code en PoC) câblé en CI. Rappel documenté :
> `sudo sentinel-soc unlock` est la commande de déverrouillage. Version 4.38.12 → **4.38.13**
> (cohérence CI). `bash -n` + ShellCheck verts. Capture `unlock_guide.png`, README à jour.

> ✅ **SENTINEL — combler les angles morts BAS : cycle de vie des comptes (v4.38.14)** :
> remonté par la console Pentest/BAS de l'utilisateur (capture : **7/10 sondes détectées**,
> 3 angles morts `T1098`/`T1136`/`T1531` avec les règles recommandées par la console elle-même).
> La validation BAS ne retient une sonde que si une alerte de **niveau ≥ 8** porte son marqueur ;
> faute de règle, les événements `useradd`/`groupadd`/`userdel` restaient muets. Correctif :
> trois règles SENTINEL (`100910`/`100911`/`100912`, **niveau 8**, `program_name` +
> `<match>` + tags ATT&CK `T1136`/`T1531`) dans un groupe `sentinel_account` du fichier de
> règles **déjà chargé** (`sentinel_ai_rules.xml`) — program_name fiable, prouvé par les sondes
> sshd/sudo déjà détectées. Passe la couverture à **10/10**. Test `tests/test_account_rules.sh`
> (**7 cas**) : XML bien formé, règles présentes à niveau ≥ 8 avec le bon program_name/motif,
> et **correspondance règle ↔ sonde** (le motif de la règle doit apparaître dans la ligne
> injectée par la sonde — invariant qui casse si l'un dérive). Câblé en CI. Version 4.38.13 →
> **4.38.14** (cohérence CI). `bash -n` + ShellCheck verts, XML validé. Capture
> `bas_coverage.png`, README à jour.

> ✅ **Vigie — `DetectionsPanel` assemblé dans la page tableau de bord** : la vue
> des détections SENTINEL cesse d'être un endpoint orphelin et apparaît dans le
> portail. `getDetections` ajouté au client API (`lib/api`, route
> `/v1/dashboard/detections`, erreur honnête sur non-2xx — pas d'échec silencieux) ;
> la page d'accueil (`app/page.tsx`) la charge en **mode indicatif** (try/catch : un
> appel qui échoue ne casse pas le tableau de bord) et **n'affiche le panneau que
> s'il y a des détections**. Tests : `dashboard-api.test` **+1** (bonne route, parsing)
> → portail **152**. Typecheck portail propre.

> ✅ **Vigie — rapport exécutif mensuel planifié (instantanés immuables)** : une
> piste signalée depuis le début. Table `report_snapshot` (RLS, UNIQUE
> `(tenant_id, period)`) qui **gèle** le rapport exécutif d'une période `YYYY-MM`.
> Helper pur `previousMonthPeriod` (bascule d'année en janvier, zéro-pad). Service :
> `snapshotReport` (idempotent, `ON CONFLICT DO NOTHING` → renvoie l'existant sans
> l'écraser — preuve stable), `listSnapshots`, `getSnapshot`, `snapshotAll` (tous les
> tenants actifs). Endpoints : `GET /dashboard/report/snapshots` (historique),
> `GET /dashboard/report/snapshots/{period}` (rapport figé, 404 si absent),
> `POST /dashboard/report/snapshot-all` (platform, période par défaut = mois précédent).
> **CronJob mensuel** `report-snapshot-cronjob.yaml` (1er du mois 04h33) + runner
> `report-snapshot-runner.mjs` (jeton machine platform), enregistrés dans kustomization.
> Donne un **historique immuable** de la note A→F et une **preuve de production à
> l'heure** (SLA managé). Tests : `report-period.spec` **+3** + e2e **+6** (génération,
> idempotence, lecture, isolation, 404, 403) + RLS **contrôle 17** → **API 374, RLS
> 17**. OpenAPI (3 routes) + smoke CI, RUNBOOK §24, capture `report_snapshots.png`.

> ✅ **Vigie — vue portail « Historique des rapports » (trajectoire A→F)** : le
> pendant UI des instantanés. Composant `ReportDocument` **factorisé** (rendu unique
> partagé par le rapport live et un rapport figé — un rapport archivé s'affiche
> exactement comme le courant) ; composant `ReportHistoryPanel` (table période / note
> / gelé le / lien). Nouvelle page `/reports/[period]` qui rend le rapport **figé**
> d'un mois (404 → message, pas de lien mort), et la page `/reports` liste désormais
> l'historique sous le rapport courant (chargement indicatif : un échec n'empêche pas
> le rapport live). Client API `getReportSnapshots` + `getReportSnapshot` (404 → null,
> pas d'échec silencieux). Tests : `ReportHistoryPanel.test` **+2** + `dashboard-api`
> **+2** (liste, 404→null) → portail **156**. Typecheck propre. Compteur README (RLS
> rectifié à **17**).

> ✅ **Vigie — scellement des instantanés (historique infalsifiable)** : chaque
> instantané mensuel porte désormais un **sceau SHA-256** du rapport **canonique**
> (clés triées récursivement — stable malgré l'ordre non garanti du jsonb). Module pur
> `dashboard/seal.ts` (`canonicalize` + `sealDigest`). `report_snapshot += digest`
> (NOT NULL), posé à l'émission dans `snapshotReport` ; exposé dans la liste et la vue
> d'historique du portail (forme courte, intégrale en `title`). Endpoint
> `GET /dashboard/report/snapshots/{period}/verify` qui **recalcule** le condensat du
> rapport stocké et le compare : `intact=false` signale une altération en base — comme
> le relevé de conformité, l'historique devient **cryptographiquement infalsifiable**.
> Tests : `seal.spec` **+4** (ordre des clés, récursion, sensibilité au contenu) + e2e
> **+2** (sceau présent + `verify` intact ; **falsification directe du jsonb → intact=false**)
> → **API 376, RLS 17** (contrôle 17 mis à jour avec digest). OpenAPI (digest + route
> verify) + smoke CI, RUNBOOK §24, capture `report_seal.png`, portail **156**.

> ✅ **Vigie — badge de tendance de la note (trajectoire sur le tableau de bord)** :
> exploite les instantanés pour montrer la **direction**. Module pur `dashboard/trend.ts`
> (`buildScoreTrend` → `up`/`down`/`flat`, et **`none`/`delta=null`** sans instantané de
> référence, jamais un 0 trompeur). `GET /dashboard/trend` compare le score courant
> (live) au score du **dernier instantané mensuel scellé** (une lecture RLS). Portail :
> composant `TrendBadge` (flèche ▲/▼/▬ **et** libellé texte, `aria-label` — sens jamais
> porté par la couleur seule), monté sur l'accueil et affiché seulement s'il y a une
> référence. Tests : `trend.spec` **+4** + e2e **+1** (hausse vs instantané forcé) +
> portail `TrendBadge.test` **+2** + `dashboard-api` **+1** → **API 381, portail 159**.
> OpenAPI `/dashboard/trend` + smoke CI, capture `trend_badge.png`.

> ✅ **Vigie — sparkline de la note (mini-courbe de l'historique)** : dans la page
> d'historique, une mini-courbe résume l'évolution mensuelle de la note. Service :
> `listSnapshots` expose désormais `score` (lu de `report->>'score'`, **`null`** si
> absent, jamais un 0 inventé). Module **pur** `lib/sparkline.ts` (`buildSparkline` :
> scores anciens→récents → points SVG ; série plate → ligne médiane, pas de division
> par zéro ; point unique centré). Composant `ScoreSparkline` (`<figure>`/`figcaption`,
> `<svg role="img">` + `aria-label` portant la **série en texte** — WCAG, sens jamais
> porté par la couleur ; **< 2 points mesurés → rien**, aucune courbe inventée). Tests :
> `sparkline.test` **+5** (vide, point unique, étalement G→D, ligne plate, points) +
> `ScoreSparkline.test` **+2** (alternative textuelle, garde < 2 points) → **portail 166**
> (API 381 inchangée). OpenAPI : `score` ajouté aux items de `/dashboard/report/snapshots`
> + smoke CI, capture `sparkline.png`.

> ✅ **Vigie — sparkline navigable (chaque point → rapport figé)** : la mini-courbe
> devient un moyen de navigation. Chaque point renvoie au rapport **figé et scellé** de
> sa période (`/reports/{period}`, même cible que la ligne du tableau). Accessibilité :
> la courbe SVG reste **décorative** (`aria-hidden`), et la navigation passe par une
> **liste de liens réels** (`<ul class="sparkline-points">`) — focusables au clavier,
> lus par le lecteur d'écran, chaque lien portant période **et** note en texte (le sens
> n'est jamais porté par la couleur ni la position seule). Points SVG cliquables à la
> souris (`tabIndex=-1`, cible de clic élargie). Style discret dans `globals.css`.
> `ScoreSparkline.test` réécrit **+2** (un lien par instantané mesuré, href correct
> ancien→récent, note en `aria-label` ; garde < 2 points). Portail **166** (API 381
> inchangée). Capture `sparkline.png` actualisée.

> **Dette connue** : avis transitifs `npm audit` (multer/body-parser/qs via
> `@nestjs/platform-express`) corrigeables seulement par montée majeure cassante,
> sur des fonctions multipart non utilisées par l'API ; suivi, non forcé ici.
| **2 — Cœur SOC** | Vulns (priorisation composite), SOC/SOAR (autonomie graduée), incidents + notification réglementaire, rapports, passerelle IA + **harnais d'éval** | 10 000 constats priorisés < 5 min ; 10 playbooks ; notification auto testée ; éval IA ≥ seuils |
| **3 — Échelle & découverte** | Agent compagnon Go (découverte réseau), durabilité (Temporal/NATS), multi‑cellules, DR testé | ✅ Découverte 3 passes ; ✅ RPO/RTO rejoués |
| **4 — Commercialisation** | Facturation (catalogue, usage, Stripe/**CinetPay**/mobile money, grand livre), self‑service tenant, portail client | Première facture émise ; onboarding client autonome |
| **5 — Certification** | ISO 27001 / SOC 2, pentest externe, HDS si requis | Audit externe passé |

## Rôles / organisation (hors code, mais bloquant)

- **Build** : plateforme (K8s/API), détection/contenu, IA, front.
- **Run** : SRE + analystes SOC N1‑N3 en astreinte 24/7.
- **Gouvernance** : RSSI, DPO, juridique (DPA/résidence).

## Automatisation du *build* lui‑même

Le kit `.claude/` (hooks + sous‑agents + skills) garde‑foue la construction IA :
tout changement passe `guard-write` (chemins protégés), `guard-bash` (commandes
interdites), `verify-stop` (tests/lint/contrats avant de clore). C'est le levier
« le plus automatisé » appliqué à la fabrique, pas seulement au produit.
