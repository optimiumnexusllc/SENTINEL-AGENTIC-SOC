-- Vigie — schéma PostgreSQL 17, isolation multi-tenant par Row-Level Security.
-- Contrat (phase 0). L'API pose le tenant courant par transaction :
--     SET LOCAL app.tenant = '<uuid>';
-- et se connecte avec un rôle NON super-utilisateur et NON BYPASSRLS.
-- Toute table "tenant" porte tenant_id + une politique RLS. Les identifiants
-- sont des UUID (v7 recommandé, générés applicativement ou via extension).

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid() (fallback v4)
-- CREATE EXTENSION IF NOT EXISTS vector;  -- pgvector (recherche sémantique, phase 2)

-- Rôle applicatif soumis à la RLS (jamais le propriétaire des tables).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vigie_app') THEN
    CREATE ROLE vigie_app NOLOGIN;
  END IF;
END $$;

-- Helper : tenant courant (échoue si non positionné -> fail-closed).
CREATE OR REPLACE FUNCTION app_tenant() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.tenant', true), '')::uuid
$$;

-- ---------------------------------------------------------------- tenants
CREATE TABLE tenant (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL UNIQUE CHECK (slug ~ '^[a-z][a-z0-9-]{1,30}$'),
  name        text NOT NULL,
  cell_mode   text NOT NULL DEFAULT 'shared' CHECK (cell_mode IN ('shared','dedicated')),
  status      text NOT NULL DEFAULT 'active'  CHECK (status IN ('active','suspended','closed')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
-- tenant n'est pas soumis à la RLS tenant (table racine) ; accès réservé aux rôles admin.
-- Provisioning (création/liste) = opération PLATEFORME, gardée au niveau API par
-- le rôle 'platform' (la table n'a pas de RLS : l'autorisation est applicative).
GRANT SELECT, INSERT ON tenant TO vigie_app;

-- ------------------------------------------------- profil réglementaire tenant
-- Indicateurs de RÔLE réglementaire du tenant (fabricant, entité essentielle/
-- importante NIS2, entité financière DORA). Ce sont des ENTRÉES déclarées par
-- l'analyste/l'organisation, pas des faits déduits (cf. content/reg_timer.py :
-- « les indicateurs de rôle sont fournis par l'analyste »). Table tenant-scopée
-- (1 ligne par tenant) SOUS RLS : le profil se lit fail-closed, jamais depuis la
-- table racine `tenant`. Absence de ligne => aucun rôle déclaré (sous-déclaration
-- signalée par l'API, pas comblée par défaut).
CREATE TABLE tenant_profile (
  tenant_id           uuid PRIMARY KEY REFERENCES tenant(id) ON DELETE CASCADE,
  is_manufacturer     boolean NOT NULL DEFAULT false,   -- CRA art. 14
  is_essential_entity boolean NOT NULL DEFAULT false,   -- NIS2 art. 23
  is_financial_entity boolean NOT NULL DEFAULT false,   -- DORA art. 19
  -- Livraison des notifications par webhook sortant signé (HMAC-SHA256). Le secret
  -- n'est JAMAIS renvoyé par l'API ni journalisé (durcissement : coffre/KMS).
  webhook_url         text,
  webhook_secret      text,
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Macro : ajoute tenant_id + RLS "lecture/écriture limitées au tenant courant".
-- (répété explicitement par table pour rester lisible et auditable)

-- ---------------------------------------------------------------- users
CREATE TABLE app_user (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  subject     text NOT NULL,                 -- sub OIDC (Keycloak)
  email       text NOT NULL,
  roles       text[] NOT NULL DEFAULT '{}',  -- cf. packages/authz/MODEL.md
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, subject)
);

-- ---------------------------------------------------------------- assets
CREATE TABLE asset (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  hostname     text,
  ip           inet,
  -- métadonnées exigées par le score composite §7 (C et X) :
  criticality  text NOT NULL DEFAULT 'moyenne'
               CHECK (criticality IN ('faible','moyenne','haute','vitale')),
  exposure     text NOT NULL DEFAULT 'interne-etendu'
               CHECK (exposure IN ('internet','interne-etendu','segment-isole','local')),
  active       boolean NOT NULL DEFAULT true,
  first_seen   timestamptz NOT NULL DEFAULT now(),
  last_seen    timestamptz
);

-- ---------------------------------------------------------------- vulnerabilities
CREATE TABLE vulnerability (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  asset_id      uuid REFERENCES asset(id) ON DELETE SET NULL,
  cve           text,
  cvss          numeric(3,1),
  epss          numeric(4,3),
  kev           boolean NOT NULL DEFAULT false,
  fixed_version text,                         -- NULL => "correctif non confirmé" (§7)
  score         int,                          -- priority_score() -> 0..100
  band          text CHECK (band IN ('P1','P2','P3','P4')),
  sla_due       timestamptz,
  state         text NOT NULL DEFAULT 'open'
                CHECK (state IN ('open','in_progress','mitigated','resolved','accepted')),
  -- Acceptation de risque (§5) : TOUJOURS bornée dans le temps. À l'expiration de
  -- accepted_until, la vulnérabilité RÉ-ENTRE dans le SLA (pas d'exemption muette).
  accepted_reason text,                       -- justification (obligatoire à l'acceptation)
  accepted_until  timestamptz,                -- échéance de l'acceptation (obligatoire)
  accepted_by     text,                        -- identité (sub) de l'approbateur
  accepted_at     timestamptz,                 -- horodatage de l'acceptation
  -- Cycle de remédiation (case management) : responsable, correction effective.
  -- created_at = première détection ; fixed_at = correction -> MTTR de remédiation.
  assigned_to   text,                          -- responsable de la remédiation (sub)
  fixed_at      timestamptz,                   -- correction effective (clôture)
  fixed_by      text,                          -- identité (sub) de l'opérateur
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- incidents
CREATE TABLE incident (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  ref           text NOT NULL,
  severity      text NOT NULL CHECK (severity IN ('S1','S2','S3','S4')),
  status        text NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','triage','contained','eradicated','closed')),
  aware_at      timestamptz,
  ack_due       timestamptz,                  -- SLA prise en charge (§10) = aware_at + délai/gravité
  acknowledged_at timestamptz,                -- prise en charge effective (acquittement)
  acknowledged_by text,                        -- identité (sub) de l'analyste
  assigned_to   text,                          -- analyste responsable (sub), case management
  resolution_due timestamptz,                  -- SLA de résolution = aware_at + délai/gravité
  resolved_at   timestamptz,                   -- résolution effective (clôture opérationnelle)
  resolved_by   text,                          -- identité (sub) de l'analyste ayant résolu
  personal_data boolean NOT NULL DEFAULT false,
  high_risk     boolean NOT NULL DEFAULT false, -- RGPD art. 34 (risque élevé, déclaré analyste)
  -- Nature de l'atteinte RGPD art. 4(12), dérivée de la technique ATT&CK (NULL = non
  -- déterminée). Guide la rédaction de la notification (divulgation / indisponibilité /
  -- altération).
  breach_nature text CHECK (breach_nature IN ('confidentiality','availability','integrity')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, ref)
);

-- ---------------------------------------------------------------- audit log (append-only)
CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  actor       text NOT NULL,
  action      text NOT NULL,
  target      text,
  detail      jsonb NOT NULL DEFAULT '{}',
  at          timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------ registre d'émissions (append-only)
-- Trace chaque relevé de conformité émis : empreinte scellée, date, présence du
-- jeton d'horodatage. Append-only (UPDATE/DELETE révoqués au rôle applicatif) et
-- tenant-scopé (RLS) comme audit_log. Preuve qu'un relevé donné a bien été émis.
CREATE TABLE report_issuance (
  id          bigserial PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  actor       text NOT NULL,
  digest      text NOT NULL,         -- empreinte sha256 (hex) du contenu canonique
  signed      boolean NOT NULL,      -- relevé scellé (HMAC) au moment de l'émission
  timestamped boolean NOT NULL,      -- jeton RFC 3161 obtenu
  archived    boolean NOT NULL DEFAULT false, -- poussé au coffre WORM (S3) à l'émission
  at          timestamptz NOT NULL DEFAULT now()
);

-- INSTANTANÉ mensuel du rapport exécutif : gèle l'état opérationnel d'un tenant à la
-- clôture d'une période (YYYY-MM) pour l'historique et la preuve de production à
-- l'heure (SLA du service managé). Cloisonné par tenant (RLS). Au plus un instantané
-- par (tenant, période) : la génération mensuelle est idempotente.
CREATE TABLE report_snapshot (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  period       text NOT NULL,          -- 'YYYY-MM'
  generated_at timestamptz NOT NULL DEFAULT now(),
  report       jsonb NOT NULL,         -- rapport exécutif figé (buildExecutiveReport)
  digest       text NOT NULL,          -- sceau SHA-256 du rapport canonique (inviolabilité)
  UNIQUE (tenant_id, period)
);
CREATE INDEX report_snapshot_tenant_period ON report_snapshot (tenant_id, period DESC);

-- -------------------------------------------- journal des exports (append-only, global)
-- Piste d'audit des exports du coffre (opération PLATEFORME, multi-tenant) : qui a
-- extrait quoi et quand. Table GLOBALE (sans tenant_id, donc hors RLS) et
-- append-only (UPDATE/DELETE révoqués) — contrepartie « audit » de l'export.
CREATE TABLE export_log (
  id              bigserial PRIMARY KEY,
  actor           text NOT NULL,     -- identité OIDC qui a produit l'export
  index_digest    text NOT NULL,     -- empreinte de l'index de l'export (INDEX.json)
  reports         integer NOT NULL,  -- nombre de relevés inclus
  manifest_digest text,              -- sha256 de MANIFEST.json (null si aperçu/index seul)
  at              timestamptz NOT NULL DEFAULT now(),
  -- Chaînage cryptographique (registre chaîné) : chaque ligne inclut le hash de
  -- la précédente. Toute insertion/omission/altération rompt la chaîne, détectée
  -- par /export-log/verify. L'append-only (droits) empêche d'y toucher ; le
  -- chaînage rend la piste d'audit VÉRIFIABLE, pas seulement protégée.
  prev_hash       text,              -- entry_hash de la ligne précédente (null = genèse)
  entry_hash      text NOT NULL      -- sha256(prev_hash || contenu canonique de la ligne)
);

-- anchor_log : historique des ANCRAGES de la tête du registre (événements). Table
-- GLOBALE (hors RLS, niveau plateforme), APPEND-ONLY. Chaque tentative d'ancrage
-- (à la demande ou planifiée) y est tracée, qu'elle ait abouti (archived=true) ou
-- non (coffre absent). Permet à l'opérateur de voir que l'ancrage tourne bien.
CREATE TABLE anchor_log (
  id          bigserial PRIMARY KEY,
  head_hash   text NOT NULL,                 -- tête ancrée (dernier entry_hash)
  archived    boolean NOT NULL,              -- true si écrite dans le coffre WORM
  object_key  text,                          -- clé de l'objet archivé (null si non archivé)
  signed      boolean NOT NULL,              -- sceau HMAC présent
  timestamped boolean NOT NULL,              -- horodatage RFC 3161 présent
  at          timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- SOAR / playbooks
-- Exécution gouvernée des playbooks de réponse : « l'IA propose, le code
-- vérifie ». Un run est créé pour un constat ; chaque action porte une DÉCISION
-- déterministe (auto / needs_approval / blocked) et un état (proposed ->
-- approved|rejected). Rien ne s'exécute sans contrôle en amont ; les actions à
-- effet exigent une approbation humaine (4-eyes). Tables tenant-scopées (RLS).
CREATE TABLE playbook_run (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  playbook_id  text NOT NULL,
  title        text NOT NULL,
  finding_kind text NOT NULL CHECK (finding_kind IN ('incident','vulnerability')),
  finding_ref  text NOT NULL,
  incident_id  uuid REFERENCES incident(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE playbook_action (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  run_id        uuid NOT NULL REFERENCES playbook_run(id) ON DELETE CASCADE,
  action_kind   text NOT NULL,
  description   text NOT NULL,
  risk          text NOT NULL CHECK (risk IN ('low','high')),
  decision      text NOT NULL CHECK (decision IN ('auto','needs_approval','blocked')),
  guard_reason  text,
  state         text NOT NULL CHECK (state IN ('proposed','approved','rejected')),
  decided_by    text,
  decided_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- agents
-- Mapping agent -> tenant, renseigné à l'enrôlement. PAS de RLS : c'est la
-- table qui DÉTERMINE le tenant d'une alerte entrante (lookup plateforme fait
-- AVANT de connaître le tenant). Lecture accordée au rôle applicatif.
CREATE TABLE agent (
  agent_id    text PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  asset_id    uuid REFERENCES asset(id) ON DELETE SET NULL,
  enrolled_at timestamptz NOT NULL DEFAULT now()
);
-- Lecture (résolution de tenant) + écriture (enrôlement). Table HORS RLS :
-- l'isolation tenant à l'écriture est imposée PAR LE CODE (on n'enrôle jamais un
-- agent_id déjà détenu par un autre tenant -> 409), jamais par une politique.
GRANT SELECT, INSERT, UPDATE ON agent TO vigie_app;

-- ---------------------------------------------------------------- CTI (global)
-- Renseignement sur les menaces, PAR CVE et GLOBAL (indépendant du tenant) :
-- KEV (catalogue d'exploitation active), exploitation observée, score EPSS.
-- Consulté au scoring des vulnérabilités (facteur « exploit » du §7). Hors RLS
-- (donnée de référence partagée) ; l'écriture est gardée au niveau API par le
-- rôle 'cti'. La table ne contient aucune donnée tenant.
CREATE TABLE cti_signal (
  cve        text PRIMARY KEY,
  kev        boolean NOT NULL DEFAULT false,
  exploited  boolean NOT NULL DEFAULT false,
  epss       numeric(4,3),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON cti_signal TO vigie_app;

-- ---------------------------------------------------------------- facturation
-- Grille tarifaire par tenant (facturation à l'usage). Montants en CENTIMES
-- entiers — jamais de flottant monétaire. Posée par la plateforme (à
-- l'onboarding ou via l'API). Tenant-scopée : soumise à la RLS comme toute
-- table tenant (ajoutée à la boucle ci-dessous). Une ligne par tenant au plus.
-- ---------------------------------------------------------------- posture réseau
-- Posture réseau remontée par SENTINEL : état de la surface d'administration
-- (SSH 22 + API 55000). Singleton par tenant (upsert). 'open' = ADMIN_CIDR=any
-- (ouvert à tous), 'restricted' = limité à une plage, 'unknown' = non remontée.
-- admin_cidr est NULL quand ouvert ou inconnu. Tenant-scopé (RLS).
CREATE TABLE network_posture (
  tenant_id      uuid PRIMARY KEY REFERENCES tenant(id) ON DELETE CASCADE,
  admin_surface  text NOT NULL CHECK (admin_surface IN ('open','restricted','unknown')),
  admin_cidr     text,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- Journal des CHANGEMENTS de posture (append-only) : une ligne par evolution reelle
-- de la surface d'administration (pas a chaque heartbeat), pour la tracabilite d'audit.
CREATE TABLE network_posture_history (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id      uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  admin_surface  text NOT NULL CHECK (admin_surface IN ('open','restricted','unknown')),
  admin_cidr     text,
  recorded_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX network_posture_history_tenant_time
  ON network_posture_history (tenant_id, recorded_at DESC);

CREATE TABLE billing_plan (
  tenant_id            uuid PRIMARY KEY REFERENCES tenant(id) ON DELETE CASCADE,
  currency             text NOT NULL DEFAULT 'EUR' CHECK (currency ~ '^[A-Z]{3}$'),
  base_cents           integer NOT NULL DEFAULT 0 CHECK (base_cents >= 0),
  incident_rate_cents  integer NOT NULL DEFAULT 0 CHECK (incident_rate_cents >= 0),
  agent_rate_cents     integer NOT NULL DEFAULT 0 CHECK (agent_rate_cents >= 0),
  vuln_rate_cents      integer NOT NULL DEFAULT 0 CHECK (vuln_rate_cents >= 0),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- idempotence
-- Registre d'ingestion : rend l'ingestion EXACTEMENT-UNE-FOIS en effet malgré
-- une livraison AU-MOINS-UNE-FOIS (retransmission agent, rejeu d'un bus). La clé
-- (tenant_id, idem_key) est posée dans la MÊME transaction que la création de la
-- vulnérabilité/l'incident ; une redélivrance retrouve le résultat et ne
-- recrée rien. Tenant-scopé (ajouté à la boucle RLS). kind/result_id sont NULL
-- entre la pose de la clé et la fin du traitement (même transaction).
CREATE TABLE ingest_receipt (
  tenant_id   uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  idem_key    text NOT NULL,
  kind        text CHECK (kind IN ('vulnerability','incident')),
  result_id   uuid,
  band        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, idem_key)
);

-- Outbox de NOTIFICATIONS : registre déterministe des alertes à émettre vers le
-- tenant (posture dégradée, dépassements SLA…). « Déterministe avant effet » : on
-- enregistre l'intention ; un dispatcher (webhook/email) la consomme et la marque
-- livrée. Idempotence : une seule notification NON acquittée par (tenant, kind) à
-- la fois (index partiel), de sorte qu'un re-scan ne crée pas de doublon.
CREATE TABLE notification (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  kind            text NOT NULL,            -- incident_critique_ouvert, posture_degraded, incident_ack_overdue, …
  severity        text NOT NULL,            -- info | warning | high | critical
  subject         text NOT NULL,
  body            text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  acknowledged_by text,
  delivered_at    timestamptz,             -- posé par le dispatcher sur réponse 2xx
  delivered_channel text,
  -- Backoff de livraison : à chaque échec, delivery_attempts++ et next_attempt_at
  -- repoussé (exponentiel). Le dispatcher ne réessaie que les notifications dues.
  delivery_attempts integer NOT NULL DEFAULT 0,
  next_attempt_at   timestamptz
);
-- Au plus une notification ouverte (non acquittée) par (tenant, kind) : garantit
-- l'idempotence du scan sans verrou applicatif.
CREATE UNIQUE INDEX notification_open_uniq
  ON notification (tenant_id, kind) WHERE acknowledged_at IS NULL;

-- JOURNAL de livraison webhook : une ligne par tentative de POST (succès ou échec),
-- pour l'observabilité (statut HTTP, durée, erreur). Cloisonné par tenant (RLS).
CREATE TABLE webhook_delivery (
  id          bigserial PRIMARY KEY,
  tenant_id   uuid NOT NULL REFERENCES tenant(id) ON DELETE CASCADE,
  at          timestamptz NOT NULL DEFAULT now(),
  ok          boolean NOT NULL,
  http_status integer,                      -- NULL si l'appel n'a pas abouti (réseau/timeout)
  error       text,                         -- message d'erreur si échec, sinon NULL
  count       integer NOT NULL,             -- nombre de notifications dans le lot
  duration_ms integer NOT NULL
);
CREATE INDEX webhook_delivery_tenant_at ON webhook_delivery (tenant_id, at DESC);

-- ====================================================== RLS (fail-closed)
-- Chaque table tenant : RLS activée + FORCÉE (même le propriétaire la subit),
-- politique = égalité au tenant courant. app_tenant() renvoie NULL si non posé
-- => aucune ligne visible (fail-closed).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['app_user','asset','vulnerability','incident','audit_log','notification','webhook_delivery','tenant_profile','playbook_run','playbook_action','billing_plan','network_posture','network_posture_history','ingest_receipt','report_issuance','report_snapshot']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
                      USING (tenant_id = app_tenant())
                      WITH CHECK (tenant_id = app_tenant())$p$, t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO vigie_app', t);
  END LOOP;
END $$;

-- Rétention du registre d'idempotence : les reçus ne servent que la fenêtre de
-- redélivrance (minutes/heures) ; au-delà, ils sont purgeables sans risque de
-- doublon. Fonction de MAINTENANCE, invoquée par un rôle à même de voir tous les
-- tenants (connexion d'administration/BYPASSRLS ; cf. CronJob deploy/). Renvoie
-- le nombre de reçus purgés. N'EST PAS exposée au rôle applicatif (RLS => il n'en
-- verrait aucun et n'en purgerait aucun).
CREATE OR REPLACE FUNCTION purge_ingest_receipts(retention interval)
  RETURNS integer LANGUAGE sql AS $$
  WITH removed AS (
    DELETE FROM ingest_receipt WHERE created_at < now() - retention RETURNING 1
  )
  SELECT count(*)::int FROM removed;
$$;
REVOKE EXECUTE ON FUNCTION purge_ingest_receipts(interval) FROM PUBLIC;

-- Rétention du JOURNAL de livraison webhook : purge les tentatives plus anciennes
-- que `retention`. Borne la croissance de webhook_delivery. Fonction de maintenance
-- (exécutée par le rôle BYPASSRLS du CronJob, hors RLS) ; renvoie le nombre de lignes
-- supprimées. Sans effet de bord métier (le journal est de l'observabilité).
CREATE OR REPLACE FUNCTION purge_webhook_deliveries(retention interval)
  RETURNS integer LANGUAGE sql AS $$
  WITH removed AS (
    DELETE FROM webhook_delivery WHERE at < now() - retention RETURNING 1
  )
  SELECT count(*)::int FROM removed;
$$;
REVOKE EXECUTE ON FUNCTION purge_webhook_deliveries(interval) FROM PUBLIC;

-- Métriques d'archivage du parc (observabilité). SECURITY DEFINER : agrège
-- TOUS les tenants pour exposer des COMPTES uniquement (jamais de données
-- tenant) — le rôle applicatif, soumis à la RLS, ne verrait sinon rien. Nourrit
-- l'endpoint Prometheus /metrics ; une alerte se déclenche si unarchived > 0.
CREATE OR REPLACE FUNCTION parc_archival_metrics()
  RETURNS TABLE (
    tenants bigint, issued bigint, archived bigint, unarchived bigint,
    never_issued bigint, issuances bigint, last_at timestamptz
  )
  LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH last AS (
    SELECT DISTINCT ON (tenant_id) tenant_id, archived
    FROM report_issuance ORDER BY tenant_id, at DESC
  )
  SELECT
    (SELECT count(*) FROM tenant),
    (SELECT count(*) FROM last),
    (SELECT count(*) FROM last WHERE archived),
    (SELECT count(*) FROM last WHERE NOT archived),
    (SELECT count(*) FROM tenant) - (SELECT count(*) FROM last),
    (SELECT count(*) FROM report_issuance),
    (SELECT max(at) FROM report_issuance);
$$;
-- Exposée au seul rôle applicatif (ne divulgue que des comptes agrégés).
REVOKE EXECUTE ON FUNCTION parc_archival_metrics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION parc_archival_metrics() TO vigie_app;

-- Métriques SLA du parc (observabilité). SECURITY DEFINER : agrège TOUS les
-- tenants pour exposer des COMPTES uniquement (open/overdue/due_soon) — jamais de
-- données tenant. Seuls les états ouverts comptent. threshold_seconds = fenêtre
-- « échéance proche ». Nourrit /metrics ; une alerte se déclenche si overdue > 0.
CREATE OR REPLACE FUNCTION parc_sla_metrics(threshold_seconds integer)
  RETURNS TABLE (open bigint, overdue bigint, due_soon bigint)
  LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH o AS (
    -- États ouverts, PLUS les acceptations de risque expirées (ré-entrée au SLA).
    SELECT sla_due FROM vulnerability
     WHERE state IN ('open', 'in_progress')
        OR (state = 'accepted' AND accepted_until IS NOT NULL AND accepted_until < now())
  )
  SELECT
    (SELECT count(*) FROM o),
    (SELECT count(*) FROM o WHERE sla_due IS NOT NULL AND sla_due < now()),
    (SELECT count(*) FROM o WHERE sla_due IS NOT NULL AND sla_due >= now()
       AND sla_due <= now() + make_interval(secs => threshold_seconds));
$$;
-- Exposée au seul rôle applicatif (ne divulgue que des comptes agrégés).
REVOKE EXECUTE ON FUNCTION parc_sla_metrics(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION parc_sla_metrics(integer) TO vigie_app;

-- Métriques SLA d'ACQUITTEMENT des incidents, agrégées sur tout le parc.
-- SECURITY DEFINER : comptes uniquement (open/overdue/due_soon), jamais de ligne
-- tenant. Un incident « en attente » = ouvert (open/triage) ET non acquitté.
CREATE OR REPLACE FUNCTION parc_incident_sla_metrics(threshold_seconds integer)
  RETURNS TABLE (open bigint, overdue bigint, due_soon bigint)
  LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH o AS (
    SELECT ack_due FROM incident
     WHERE status IN ('open', 'triage') AND acknowledged_at IS NULL
  )
  SELECT
    (SELECT count(*) FROM o),
    (SELECT count(*) FROM o WHERE ack_due IS NOT NULL AND ack_due < now()),
    (SELECT count(*) FROM o WHERE ack_due IS NOT NULL AND ack_due >= now()
       AND ack_due <= now() + make_interval(secs => threshold_seconds));
$$;
-- Exposée au seul rôle applicatif (ne divulgue que des comptes agrégés).
REVOKE EXECUTE ON FUNCTION parc_incident_sla_metrics(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION parc_incident_sla_metrics(integer) TO vigie_app;

-- Métriques de CYCLE DE VIE des incidents, agrégées sur tout le parc : temps
-- moyen d'acquittement (MTTA) et de résolution (MTTR) en minutes, résolutions en
-- dépassement, et incidents non assignés. SECURITY DEFINER : moyennes et comptes
-- uniquement (aucune ligne tenant). MTTA/MTTR calculés sur les incidents dotés
-- des horodatages correspondants ; NULL si l'échantillon est vide (pas de 0 qui
-- mentirait sur l'absence de mesure).
CREATE OR REPLACE FUNCTION parc_incident_lifecycle_metrics()
  RETURNS TABLE (mtta_minutes numeric, mttr_minutes numeric, resolved bigint,
                 resolution_overdue bigint, unassigned_open bigint)
  LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT round(avg(extract(epoch FROM acknowledged_at - aware_at) / 60)::numeric, 1)
       FROM incident WHERE acknowledged_at IS NOT NULL AND aware_at IS NOT NULL),
    (SELECT round(avg(extract(epoch FROM resolved_at - aware_at) / 60)::numeric, 1)
       FROM incident WHERE resolved_at IS NOT NULL AND aware_at IS NOT NULL),
    (SELECT count(*) FROM incident WHERE resolved_at IS NOT NULL),
    (SELECT count(*) FROM incident
       WHERE resolved_at IS NULL AND resolution_due IS NOT NULL AND resolution_due < now()),
    (SELECT count(*) FROM incident
       WHERE status <> 'closed' AND resolved_at IS NULL AND assigned_to IS NULL);
$$;
REVOKE EXECUTE ON FUNCTION parc_incident_lifecycle_metrics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION parc_incident_lifecycle_metrics() TO vigie_app;

-- Métriques de REMÉDIATION des vulnérabilités, agrégées sur tout le parc : temps
-- moyen de remédiation (MTTR = découverte -> correction) en minutes, nombre de
-- vulnérabilités remédiées, ouvertes, et ouvertes sans responsable. SECURITY
-- DEFINER : moyennes et comptes uniquement (aucune ligne tenant). MTTR NULL si
-- l'échantillon est vide (pas de 0 qui mentirait sur l'absence de mesure).
CREATE OR REPLACE FUNCTION parc_vuln_remediation_metrics()
  RETURNS TABLE (mttr_minutes numeric, remediated bigint, open bigint, unassigned_open bigint)
  LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT round(avg(extract(epoch FROM fixed_at - created_at) / 60)::numeric, 1)
       FROM vulnerability WHERE fixed_at IS NOT NULL AND created_at IS NOT NULL),
    (SELECT count(*) FROM vulnerability WHERE fixed_at IS NOT NULL),
    (SELECT count(*) FROM vulnerability
       WHERE fixed_at IS NULL AND state IN ('open', 'in_progress', 'mitigated')),
    (SELECT count(*) FROM vulnerability
       WHERE fixed_at IS NULL AND state IN ('open', 'in_progress', 'mitigated') AND assigned_to IS NULL);
$$;
REVOKE EXECUTE ON FUNCTION parc_vuln_remediation_metrics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION parc_vuln_remediation_metrics() TO vigie_app;

-- Santé de LIVRAISON webhook AGRÉGÉE sur tout le parc (comptes uniquement, jamais
-- de donnée tenant) : tentatives, échecs, notifications en attente de ré-essai
-- (backoff en cours) et webhooks configurés. Alimente /metrics (Prometheus) pour
-- que l'opérateur supervise la distribution sans franchir le cloisonnement RLS.
CREATE OR REPLACE FUNCTION parc_webhook_delivery_metrics()
  RETURNS TABLE (attempts bigint, failures bigint, pending_backoff bigint, webhooks_configured bigint)
  LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT count(*) FROM webhook_delivery),
    (SELECT count(*) FROM webhook_delivery WHERE ok = false),
    (SELECT count(*) FROM notification
       WHERE delivered_at IS NULL AND acknowledged_at IS NULL AND next_attempt_at > now()),
    (SELECT count(*) FROM tenant_profile WHERE webhook_url IS NOT NULL AND webhook_secret IS NOT NULL);
$$;
REVOKE EXECUTE ON FUNCTION parc_webhook_delivery_metrics() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION parc_webhook_delivery_metrics() TO vigie_app;

-- audit_log : interdit UPDATE/DELETE (append-only) même au rôle applicatif.
REVOKE UPDATE, DELETE ON audit_log FROM vigie_app;
-- report_issuance : append-only également (trace probante d'émission).
REVOKE UPDATE, DELETE ON report_issuance FROM vigie_app;
-- export_log : table globale (hors RLS), append-only (piste d'audit des exports).
GRANT SELECT, INSERT ON export_log TO vigie_app;
REVOKE UPDATE, DELETE ON export_log FROM vigie_app;
GRANT USAGE ON SEQUENCE export_log_id_seq TO vigie_app;
-- anchor_log : table globale (hors RLS), append-only (historique des ancrages).
GRANT SELECT, INSERT ON anchor_log TO vigie_app;
REVOKE UPDATE, DELETE ON anchor_log FROM vigie_app;
GRANT USAGE ON SEQUENCE anchor_log_id_seq TO vigie_app;
-- audit_log.id est un bigserial : le rôle applicatif doit pouvoir avancer la séquence.
GRANT USAGE ON SEQUENCE audit_log_id_seq TO vigie_app;

-- Index tenant-first (chaque requête filtre par tenant).
CREATE INDEX ON asset (tenant_id, active);
CREATE INDEX ON vulnerability (tenant_id, band, state);
CREATE INDEX ON incident (tenant_id, status);
CREATE INDEX ON audit_log (tenant_id, at DESC);

COMMIT;

-- Test d'isolation (à exécuter en CI, phase 1) :
--   SET LOCAL app.tenant = '<A>';  INSERT ... ;  -- OK
--   SET LOCAL app.tenant = '<B>';  SELECT * FROM asset;  -- 0 ligne de A
