// Runner de l'instantané mensuel du rapport exécutif (CronJob). Aucune dépendance :
// obtient un jeton machine (client_credentials, rôle platform) puis appelle
// POST /v1/dashboard/report/snapshot-all. L'opération gèle, pour chaque tenant actif,
// le rapport exécutif du MOIS PRÉCÉDENT et est IDEMPOTENTE (au plus un instantané par
// (tenant, période)) : une ré-exécution ne crée aucun doublon.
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
    console.error(`[report-snapshot] variable d'environnement requise manquante: ${name}`);
    process.exit(EXIT_FAIL);
  }
  return v;
}

async function main() {
  const issuer = env('OIDC_ISSUER');
  const tokenUrl = process.env.OIDC_TOKEN_URL || `${issuer}/protocol/openid-connect/token`;
  const apiUrl = process.env.VIGIE_API_URL || 'http://vigie-api';
  const clientId = env('REPORT_SNAPSHOT_CLIENT_ID');
  const clientSecret = env('REPORT_SNAPSHOT_CLIENT_SECRET');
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
    console.error(`[report-snapshot] obtention du jeton échouée (HTTP ${tokenRes.status})`);
    process.exit(EXIT_FAIL);
  }
  const token = (await tokenRes.json()).access_token;
  if (!token) {
    console.error('[report-snapshot] réponse de jeton sans access_token');
    process.exit(EXIT_FAIL);
  }

  // 2) Instantané du mois précédent pour tous les tenants actifs (période par défaut
  //    côté API). Idempotent.
  const auth = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
  const res = await fetch(`${apiUrl}/v1/dashboard/report/snapshot-all`, { method: 'POST', headers: auth });
  if (res.status < HTTP_OK_MIN || res.status >= HTTP_OK_MAX) {
    console.error(`[report-snapshot] instantané échoué (HTTP ${res.status})`);
    process.exit(EXIT_FAIL);
  }
  const r = await res.json();
  console.log(`[report-snapshot] OK période=${r.period} créés=${r.created} ignorés=${r.skipped}`);
  process.exit(EXIT_OK);
}

main().catch((e) => {
  console.error(`[report-snapshot] erreur: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(EXIT_FAIL);
});
