-- Test d'isolation multi-tenant par RLS (critère de sortie phase 1).
-- À exécuter sur une base où schema.sql est appliqué. Le test s'exécute en tant
-- que rôle NON privilégié (vigie_app) : un superutilisateur contournerait la RLS.
-- ON_ERROR_STOP=1 + RAISE EXCEPTION => sortie non nulle au moindre échec.
\set ON_ERROR_STOP on

-- Idempotence : nettoie les données de test précédentes (base de test).
TRUNCATE tenant RESTART IDENTITY CASCADE;

-- Setup (rôle courant = propriétaire/superuser) : deux tenants à UUID fixes.
INSERT INTO tenant(id, slug, name) VALUES
  ('11111111-1111-1111-1111-111111111111','tenant-a','Tenant A'),
  ('22222222-2222-2222-2222-222222222222','tenant-b','Tenant B');
GRANT USAGE ON SCHEMA public TO vigie_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vigie_app;

-- Bascule vers le rôle applicatif : désormais la RLS s'applique.
SET ROLE vigie_app;

-- 1) Fail-closed : sans tenant positionné, aucune ligne visible.
SELECT set_config('app.tenant', '', false);
DO $$ BEGIN
  IF (SELECT count(*) FROM asset) <> 0 THEN
    RAISE EXCEPTION 'FAIL fail-closed: des lignes visibles sans tenant';
  END IF;
END $$;

-- Tenant A insère un actif.
SELECT set_config('app.tenant', '11111111-1111-1111-1111-111111111111', false);
INSERT INTO asset(tenant_id, hostname) VALUES ('11111111-1111-1111-1111-111111111111','a1');

-- 2) Isolation en lecture : Tenant B ne voit pas l'actif de A.
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false);
DO $$ BEGIN
  IF (SELECT count(*) FROM asset) <> 0 THEN
    RAISE EXCEPTION 'FAIL isolation: B voit les actifs de A';
  END IF;
END $$;
INSERT INTO asset(tenant_id, hostname) VALUES ('22222222-2222-2222-2222-222222222222','b1');
DO $$ BEGIN
  IF (SELECT count(*) FROM asset) <> 1 THEN
    RAISE EXCEPTION 'FAIL: B devrait voir exactement son propre actif';
  END IF;
END $$;

-- 3) Isolation en écriture (WITH CHECK) : B ne peut pas écrire pour A.
DO $$ BEGIN
  BEGIN
    INSERT INTO asset(tenant_id, hostname) VALUES ('11111111-1111-1111-1111-111111111111','evil');
    RAISE EXCEPTION 'FAIL WITH CHECK: insertion cross-tenant acceptée';
  EXCEPTION WHEN insufficient_privilege THEN NULL;  -- refus RLS attendu
  END;
END $$;

-- 4) Tenant A revoit exactement son propre actif.
SELECT set_config('app.tenant', '11111111-1111-1111-1111-111111111111', false);
DO $$ BEGIN
  IF (SELECT count(*) FROM asset) <> 1 THEN
    RAISE EXCEPTION 'FAIL: A ne voit pas son propre actif';
  END IF;
END $$;

-- 5) Journal append-only : INSERT autorisé, UPDATE/DELETE refusés.
INSERT INTO audit_log(tenant_id, actor, action) VALUES
  ('11111111-1111-1111-1111-111111111111','test','probe');
DO $$ BEGIN
  BEGIN
    UPDATE audit_log SET action='tamper';
    RAISE EXCEPTION 'FAIL append-only: UPDATE du journal accepté';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM audit_log;
    RAISE EXCEPTION 'FAIL append-only: DELETE du journal accepté';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

-- 6) Registre d'émissions de relevés : tenant-scopé (RLS) ET append-only.
-- Tenant courant = A. A inscrit une émission ; B ne doit pas la voir ni la
-- modifier ; UPDATE/DELETE sont refusés à tous (trace probante inaltérable).
INSERT INTO report_issuance(tenant_id, actor, digest, signed, timestamped) VALUES
  ('11111111-1111-1111-1111-111111111111','u-a','deadbeef', true, false);
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false);
DO $$ BEGIN
  IF (SELECT count(*) FROM report_issuance) <> 0 THEN
    RAISE EXCEPTION 'FAIL isolation: B voit les émissions de A';
  END IF;
  BEGIN
    INSERT INTO report_issuance(tenant_id, actor, digest, signed, timestamped)
      VALUES ('11111111-1111-1111-1111-111111111111','evil','00', false, false);
    RAISE EXCEPTION 'FAIL WITH CHECK: émission cross-tenant acceptée';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
SELECT set_config('app.tenant', '11111111-1111-1111-1111-111111111111', false);
DO $$ BEGIN
  IF (SELECT count(*) FROM report_issuance) <> 1 THEN
    RAISE EXCEPTION 'FAIL: A ne voit pas sa propre émission';
  END IF;
  BEGIN
    UPDATE report_issuance SET digest='tamper';
    RAISE EXCEPTION 'FAIL append-only: UPDATE du registre accepté';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM report_issuance;
    RAISE EXCEPTION 'FAIL append-only: DELETE du registre accepté';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;

-- 7) Rétention du registre d'idempotence (fonction de maintenance, hors RLS :
-- exécutée ici en tant que propriétaire/superutilisateur comme le ferait le
-- CronJob). Un reçu ancien est purgé, un reçu récent est conservé.
INSERT INTO ingest_receipt(tenant_id, idem_key, created_at) VALUES
  ('11111111-1111-1111-1111-111111111111','vieux', now() - interval '40 days'),
  ('11111111-1111-1111-1111-111111111111','recent', now() - interval '1 day');
DO $$
DECLARE purged int;
BEGIN
  purged := purge_ingest_receipts(interval '30 days');
  IF purged <> 1 THEN
    RAISE EXCEPTION 'FAIL rétention: % reçus purgés, attendu 1', purged;
  END IF;
  IF (SELECT count(*) FROM ingest_receipt WHERE idem_key = 'recent') <> 1 THEN
    RAISE EXCEPTION 'FAIL rétention: le reçu récent a été purgé à tort';
  END IF;
  IF (SELECT count(*) FROM ingest_receipt WHERE idem_key = 'vieux') <> 0 THEN
    RAISE EXCEPTION 'FAIL rétention: le reçu ancien subsiste';
  END IF;
END $$;

-- 8) Métriques d'archivage du parc (SECURITY DEFINER) : le rôle applicatif,
-- normalement aveugle aux autres tenants par la RLS, obtient des COMPTES
-- agrégés inter-tenant (jamais de données). État : 1 émission (tenant A, non
-- archivée) subsiste des contrôles précédents.
SET ROLE vigie_app;
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$
DECLARE m record;
BEGIN
  SELECT * INTO m FROM parc_archival_metrics();
  IF m.tenants <> 2 THEN
    RAISE EXCEPTION 'FAIL métriques: tenants=% attendu 2', m.tenants;
  END IF;
  IF m.issuances < 1 OR m.issued < 1 THEN
    RAISE EXCEPTION 'FAIL métriques: agrégat inter-tenant invisible (issuances=%, issued=%)', m.issuances, m.issued;
  END IF;
  IF m.unarchived < 1 THEN
    RAISE EXCEPTION 'FAIL métriques: unarchived=% attendu >=1 (émission non archivée)', m.unarchived;
  END IF;
  IF m.last_at IS NULL THEN
    RAISE EXCEPTION 'FAIL métriques: last_at nul malgré une émission';
  END IF;
END $$;
RESET ROLE;

-- 9) Journal des exports : table GLOBALE (hors RLS) mais APPEND-ONLY. Le rôle
-- applicatif peut insérer et lire, mais ni modifier ni supprimer (piste d'audit).
SET ROLE vigie_app;
INSERT INTO export_log(actor, index_digest, reports, manifest_digest, prev_hash, entry_hash)
  VALUES ('u-op', 'abc123', 2, 'def456', NULL, 'genesis-hash');
DO $$ BEGIN
  IF (SELECT count(*) FROM export_log) < 1 THEN
    RAISE EXCEPTION 'FAIL: export_log non lisible par le rôle applicatif';
  END IF;
  BEGIN
    UPDATE export_log SET reports = 99;
    RAISE EXCEPTION 'FAIL append-only: UPDATE du journal d''exports accepté';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM export_log;
    RAISE EXCEPTION 'FAIL append-only: DELETE du journal d''exports accepté';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

-- 10) Historique des ancrages : table GLOBALE (hors RLS) mais APPEND-ONLY. Le rôle
-- applicatif peut insérer et lire, mais ni modifier ni supprimer (trace d'ancrage).
SET ROLE vigie_app;
INSERT INTO anchor_log(head_hash, archived, object_key, signed, timestamped)
  VALUES ('genesis-hash', false, NULL, true, false);
DO $$ BEGIN
  IF (SELECT count(*) FROM anchor_log) < 1 THEN
    RAISE EXCEPTION 'FAIL: anchor_log non lisible par le rôle applicatif';
  END IF;
  BEGIN
    UPDATE anchor_log SET archived = true;
    RAISE EXCEPTION 'FAIL append-only: UPDATE de l''historique d''ancrage accepté';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM anchor_log;
    RAISE EXCEPTION 'FAIL append-only: DELETE de l''historique d''ancrage accepté';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

-- 11) Métriques SLA du parc (SECURITY DEFINER) : le rôle applicatif, aveugle aux
-- autres tenants par la RLS, obtient des COMPTES agrégés inter-tenant (jamais de
-- données). On sème deux vulnérabilités ouvertes (une par tenant, l'une en
-- dépassement) via le propriétaire, puis on vérifie l'agrégat sous le rôle B.
INSERT INTO vulnerability(tenant_id, state, band, sla_due)
  VALUES ('11111111-1111-1111-1111-111111111111', 'open', 'P1', now() - interval '2 days');
INSERT INTO vulnerability(tenant_id, state, band, sla_due)
  VALUES ('22222222-2222-2222-2222-222222222222', 'open', 'P3', now() + interval '30 days');
SET ROLE vigie_app;
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$
DECLARE m record;
BEGIN
  SELECT * INTO m FROM parc_sla_metrics(259200); -- fenêtre 72 h
  IF m.open < 2 THEN
    RAISE EXCEPTION 'FAIL SLA parc: open=% attendu >=2 (agrégat inter-tenant invisible)', m.open;
  END IF;
  IF m.overdue < 1 THEN
    RAISE EXCEPTION 'FAIL SLA parc: overdue=% attendu >=1 (dépassement tenant A non vu)', m.overdue;
  END IF;
END $$;
RESET ROLE;

-- 12) Métriques SLA d'acquittement des incidents (SECURITY DEFINER) : même
-- garantie — agrégat inter-tenant en comptes, jamais de ligne. Deux incidents
-- non acquittés (un par tenant, l'un en dépassement d'acquittement).
INSERT INTO incident(tenant_id, ref, severity, status, ack_due)
  VALUES ('11111111-1111-1111-1111-111111111111', 'INC-A', 'S1', 'open', now() - interval '1 hour');
INSERT INTO incident(tenant_id, ref, severity, status, ack_due)
  VALUES ('22222222-2222-2222-2222-222222222222', 'INC-B', 'S3', 'open', now() + interval '2 hours');
SET ROLE vigie_app;
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$
DECLARE m record;
BEGIN
  SELECT * INTO m FROM parc_incident_sla_metrics(900); -- fenêtre 15 min
  IF m.open < 2 THEN
    RAISE EXCEPTION 'FAIL incident SLA parc: open=% attendu >=2 (agrégat inter-tenant invisible)', m.open;
  END IF;
  IF m.overdue < 1 THEN
    RAISE EXCEPTION 'FAIL incident SLA parc: overdue=% attendu >=1 (acquittement A en retard non vu)', m.overdue;
  END IF;
END $$;
RESET ROLE;

-- Contrôle 13 : parc_incident_lifecycle_metrics agrège tout le parc (MTTA/MTTR,
-- résolutions, dépassements, non-assignés) sans divulguer de ligne tenant.
INSERT INTO incident(tenant_id, ref, severity, status, aware_at, acknowledged_at, resolution_due, resolved_at)
  VALUES ('11111111-1111-1111-1111-111111111111', 'INC-LC-A', 'S1', 'closed',
          now() - interval '3 hours', now() - interval '2 hours',
          now() - interval '1 hour', now() - interval '30 minutes');
INSERT INTO incident(tenant_id, ref, severity, status, aware_at, resolution_due)
  VALUES ('22222222-2222-2222-2222-222222222222', 'INC-LC-B', 'S2', 'open',
          now() - interval '5 hours', now() - interval '1 hour'); -- résolution dépassée
SET ROLE vigie_app;
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$
DECLARE m record;
BEGIN
  SELECT * INTO m FROM parc_incident_lifecycle_metrics();
  IF m.resolved < 1 THEN
    RAISE EXCEPTION 'FAIL lifecycle parc: resolved=% attendu >=1 (résolution A inter-tenant non vue)', m.resolved;
  END IF;
  IF m.mttr_minutes IS NULL THEN
    RAISE EXCEPTION 'FAIL lifecycle parc: MTTR null alors qu''une résolution existe';
  END IF;
  IF m.resolution_overdue < 1 THEN
    RAISE EXCEPTION 'FAIL lifecycle parc: resolution_overdue=% attendu >=1 (B en dépassement)', m.resolution_overdue;
  END IF;
END $$;
RESET ROLE;

-- Contrôle 14 : parc_vuln_remediation_metrics agrège tout le parc (MTTR,
-- remédiées, ouvertes, non-assignées) sans divulguer de ligne tenant.
INSERT INTO vulnerability(tenant_id, cve, band, state, created_at, fixed_at)
  VALUES ('11111111-1111-1111-1111-111111111111', 'CVE-2026-RM-A', 'P1', 'resolved',
          now() - interval '10 days', now() - interval '2 days'); -- remédiée (A)
INSERT INTO vulnerability(tenant_id, cve, band, state, created_at)
  VALUES ('22222222-2222-2222-2222-222222222222', 'CVE-2026-RM-B', 'P2', 'open',
          now() - interval '3 days'); -- ouverte non assignée (B)
SET ROLE vigie_app;
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$
DECLARE m record;
BEGIN
  SELECT * INTO m FROM parc_vuln_remediation_metrics();
  IF m.remediated < 1 THEN
    RAISE EXCEPTION 'FAIL remediation parc: remediated=% attendu >=1 (remédiation A inter-tenant non vue)', m.remediated;
  END IF;
  IF m.mttr_minutes IS NULL THEN
    RAISE EXCEPTION 'FAIL remediation parc: MTTR null alors qu''une remédiation existe';
  END IF;
  IF m.unassigned_open < 1 THEN
    RAISE EXCEPTION 'FAIL remediation parc: unassigned_open=% attendu >=1 (B ouverte non assignée)', m.unassigned_open;
  END IF;
END $$;
RESET ROLE;

-- Contrôle 15 : la table notification est cloisonnée par tenant (RLS). Le tenant
-- B ne voit pas la notification de A ; l'index unique partiel empêche les doublons.
INSERT INTO notification(tenant_id, kind, severity, subject)
  VALUES ('11111111-1111-1111-1111-111111111111', 'posture_degraded', 'warning', 'Posture A');
INSERT INTO notification(tenant_id, kind, severity, subject)
  VALUES ('22222222-2222-2222-2222-222222222222', 'vuln_sla_overdue', 'high', 'SLA B');
SET ROLE vigie_app;
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$
DECLARE n integer; k text;
BEGIN
  SELECT count(*) INTO n FROM notification;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FAIL notification RLS: B voit % lignes, attendu 1 (fuite inter-tenant)', n;
  END IF;
  SELECT kind INTO k FROM notification LIMIT 1;
  IF k <> 'vuln_sla_overdue' THEN
    RAISE EXCEPTION 'FAIL notification RLS: B voit la notification de A (kind=%)', k;
  END IF;
END $$;
RESET ROLE;

-- Contrôle 16 : le journal webhook_delivery est cloisonné par tenant (RLS). Le
-- tenant B ne voit que ses propres tentatives de livraison, jamais celles de A.
INSERT INTO webhook_delivery(tenant_id, ok, http_status, count, duration_ms)
  VALUES ('11111111-1111-1111-1111-111111111111', true, 204, 2, 12);
INSERT INTO webhook_delivery(tenant_id, ok, http_status, error, count, duration_ms)
  VALUES ('22222222-2222-2222-2222-222222222222', false, 500, 'HTTP 500', 1, 34);
SET ROLE vigie_app;
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$
DECLARE n integer; st integer;
BEGIN
  SELECT count(*) INTO n FROM webhook_delivery;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FAIL webhook_delivery RLS: B voit % lignes, attendu 1 (fuite inter-tenant)', n;
  END IF;
  SELECT http_status INTO st FROM webhook_delivery LIMIT 1;
  IF st <> 500 THEN
    RAISE EXCEPTION 'FAIL webhook_delivery RLS: B voit la livraison de A (http_status=%)', st;
  END IF;
END $$;
RESET ROLE;

-- Rétention du journal de livraison webhook (fonction de maintenance, hors RLS,
-- comme le CronJob). Une tentative ancienne est purgée, une récente conservée.
INSERT INTO webhook_delivery(tenant_id, at, ok, http_status, count, duration_ms) VALUES
  ('11111111-1111-1111-1111-111111111111', now() - interval '100 days', true, 204, 1, 10),
  ('11111111-1111-1111-1111-111111111111', now() - interval '1 day', false, 500, 1, 20);
DO $$
DECLARE purged int;
BEGIN
  purged := purge_webhook_deliveries(interval '90 days');
  IF purged <> 1 THEN
    RAISE EXCEPTION 'FAIL rétention webhook: % lignes purgées, attendu 1', purged;
  END IF;
  IF (SELECT count(*) FROM webhook_delivery WHERE at > now() - interval '7 days') < 1 THEN
    RAISE EXCEPTION 'FAIL rétention webhook: la tentative récente a été purgée à tort';
  END IF;
  IF (SELECT count(*) FROM webhook_delivery WHERE at < now() - interval '90 days') <> 0 THEN
    RAISE EXCEPTION 'FAIL rétention webhook: la tentative ancienne subsiste';
  END IF;
END $$;

-- Contrôle 17 : les instantanés mensuels du rapport sont cloisonnés (RLS). Le tenant
-- B ne voit que ses propres instantanés, jamais ceux de A.
INSERT INTO report_snapshot(tenant_id, period, report, digest) VALUES
  ('11111111-1111-1111-1111-111111111111', '2026-11', '{"grade":"A"}'::jsonb, 'sha256:a'),
  ('22222222-2222-2222-2222-222222222222', '2026-11', '{"grade":"C"}'::jsonb, 'sha256:c');
SET ROLE vigie_app;
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$
DECLARE n integer; g text;
BEGIN
  SELECT count(*) INTO n FROM report_snapshot;
  IF n <> 1 THEN
    RAISE EXCEPTION 'FAIL report_snapshot RLS: B voit % lignes, attendu 1 (fuite inter-tenant)', n;
  END IF;
  SELECT report->>'grade' INTO g FROM report_snapshot LIMIT 1;
  IF g <> 'C' THEN
    RAISE EXCEPTION 'FAIL report_snapshot RLS: B voit l''instantané de A (grade=%)', g;
  END IF;
END $$;
RESET ROLE;

-- Contrôle 18 : la posture réseau (singleton par tenant) est cloisonnée (RLS) et
-- l'upsert cross-tenant est refusé (WITH CHECK). A remonte sa posture ; B ne la voit
-- pas et ne peut pas écrire pour A.
SET ROLE vigie_app;
SELECT set_config('app.tenant', '11111111-1111-1111-1111-111111111111', false); -- tenant A
INSERT INTO network_posture(tenant_id, admin_surface, admin_cidr)
  VALUES (app_tenant(), 'restricted', '203.0.113.0/24');
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$ BEGIN
  IF (SELECT count(*) FROM network_posture) <> 0 THEN
    RAISE EXCEPTION 'FAIL network_posture RLS: B voit la posture de A';
  END IF;
  BEGIN
    INSERT INTO network_posture(tenant_id, admin_surface, admin_cidr)
      VALUES ('11111111-1111-1111-1111-111111111111', 'open', NULL);
    RAISE EXCEPTION 'FAIL WITH CHECK: posture cross-tenant acceptée';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
SELECT set_config('app.tenant', '11111111-1111-1111-1111-111111111111', false); -- tenant A
DO $$ BEGIN
  IF (SELECT count(*) FROM network_posture) <> 1 THEN
    RAISE EXCEPTION 'FAIL: A ne voit pas sa propre posture réseau';
  END IF;
END $$;
RESET ROLE;

-- Contrôle 19 : le journal d'historique de posture (append-only) est cloisonné (RLS).
-- A enregistre une entrée ; B ne la voit pas et ne peut pas en écrire pour A.
SET ROLE vigie_app;
SELECT set_config('app.tenant', '11111111-1111-1111-1111-111111111111', false); -- tenant A
INSERT INTO network_posture_history(tenant_id, admin_surface, admin_cidr)
  VALUES (app_tenant(), 'open', NULL);
SELECT set_config('app.tenant', '22222222-2222-2222-2222-222222222222', false); -- tenant B
DO $$ BEGIN
  IF (SELECT count(*) FROM network_posture_history) <> 0 THEN
    RAISE EXCEPTION 'FAIL network_posture_history RLS: B voit l''historique de A';
  END IF;
  BEGIN
    INSERT INTO network_posture_history(tenant_id, admin_surface, admin_cidr)
      VALUES ('11111111-1111-1111-1111-111111111111', 'open', NULL);
    RAISE EXCEPTION 'FAIL WITH CHECK: historique cross-tenant accepté';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;

\echo '================================'
\echo 'RLS ISOLATION TEST: OK (19 contrôles + rétention webhook)'
\echo '================================'
