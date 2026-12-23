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

\echo '================================'
\echo 'RLS ISOLATION TEST: OK (7 contrôles passés)'
\echo '================================'
