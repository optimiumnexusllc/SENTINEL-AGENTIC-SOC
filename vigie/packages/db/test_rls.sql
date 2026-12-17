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

RESET ROLE;
\echo '================================'
\echo 'RLS ISOLATION TEST: OK (5 contrôles passés)'
\echo '================================'
