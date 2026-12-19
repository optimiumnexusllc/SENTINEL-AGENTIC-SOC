-- Rôle applicatif NON superutilisateur (la RLS serait sinon contournée).
-- Créé avant le schéma, dont les GRANT/POLICY le référencent.
CREATE ROLE vigie_app LOGIN PASSWORD 'vigie';
