-- Jeu de démonstration (stack locale). Un tenant « demo » avec profil déclaré,
-- un actif et un agent, de quoi ingérer une alerte Wazuh et voir le parcours.
INSERT INTO tenant (id, slug, name)
VALUES ('11111111-1111-1111-1111-111111111111', 'demo', 'Demo')
ON CONFLICT DO NOTHING;

INSERT INTO tenant_profile (tenant_id, is_manufacturer, is_essential_entity, is_financial_entity)
VALUES ('11111111-1111-1111-1111-111111111111', true, true, false)
ON CONFLICT DO NOTHING;

INSERT INTO asset (id, tenant_id, hostname)
VALUES ('aaaaaaaa-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'demo-host')
ON CONFLICT DO NOTHING;

INSERT INTO agent (agent_id, tenant_id, asset_id)
VALUES ('demo-agent', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-1111-1111-1111-111111111111')
ON CONFLICT DO NOTHING;
