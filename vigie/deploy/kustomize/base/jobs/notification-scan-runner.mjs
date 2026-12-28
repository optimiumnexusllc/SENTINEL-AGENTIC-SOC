// Runner du scan de notifications planifié (CronJob). Aucune dépendance : obtient
// un jeton machine auprès de Keycloak (client_credentials), puis appelle
// POST /v1/notifications/scan-all. L'opération est tenant-par-tenant et
// IDEMPOTENTE côté API (une notification ouverte par motif) : un re-scan ne crée
// aucun doublon, donc une exécution concurrente n'est pas dangereuse.
//
// Codes de sortie : 0 = exécuté ; 1 = échec (jeton/API/réseau).
// Secret (client_secret) via Secret monté (OpenBao), jamais journalisé.

const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const EXIT_OK = 0;
const EXIT_FAIL = 1;

function env(name, fallback = undefined) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    console.error(`[notif-scan] variable d'environnement requise manquante: ${name}`);
    process.exit(EXIT_FAIL);
  }
  return v;
}

async function main() {
  const issuer = env('OIDC_ISSUER');
  const tokenUrl = process.env.OIDC_TOKEN_URL || `${issuer}/protocol/openid-connect/token`;
  const apiUrl = process.env.VIGIE_API_URL || 'http://vigie-api';
  const clientId = env('NOTIFSCAN_CLIENT_ID');
  const clientSecret = env('NOTIFSCAN_CLIENT_SECRET');
  const audience = process.env.OIDC_AUDIENCE || 'vigie-api';

  // 1) Jeton machine (client_credentials). Le client doit porter le rôle platform.
  const form = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
    audience,
  });
  const tokenRes = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  if (tokenRes.status < HTTP_OK_MIN || tokenRes.status >= HTTP_OK_MAX) {
    console.error(`[notif-scan] obtention du jeton échouée (HTTP ${tokenRes.status})`);
    process.exit(EXIT_FAIL);
  }
  const token = (await tokenRes.json()).access_token;
  if (!token) {
    console.error('[notif-scan] réponse de jeton sans access_token');
    process.exit(EXIT_FAIL);
  }

  // 2) Scan de tous les tenants actifs.
  const auth = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  const res = await fetch(`${apiUrl}/v1/notifications/scan-all`, { method: 'POST', headers: auth });
  if (res.status < HTTP_OK_MIN || res.status >= HTTP_OK_MAX) {
    console.error(`[notif-scan] scan échoué (HTTP ${res.status})`);
    process.exit(EXIT_FAIL);
  }
  const report = await res.json();

  // 3) Livraison par webhook pour les tenants qui en ont configuré un.
  const disp = await fetch(`${apiUrl}/v1/notifications/dispatch-all`, { method: 'POST', headers: auth });
  if (disp.status < HTTP_OK_MIN || disp.status >= HTTP_OK_MAX) {
    console.error(`[notif-scan] dispatch échoué (HTTP ${disp.status})`);
    process.exit(EXIT_FAIL);
  }
  const d = await disp.json();
  console.log(`[notif-scan] OK tenants=${report.tenants} created=${report.created} delivered=${d.delivered}`);
  process.exit(EXIT_OK);
}

main().catch((e) => {
  console.error(`[notif-scan] erreur: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(EXIT_FAIL);
});
