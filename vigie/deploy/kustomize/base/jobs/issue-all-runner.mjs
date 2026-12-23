// Runner de l'émission groupée planifiée (CronJob). N'a AUCUNE dépendance : il
// obtient un jeton machine auprès de Keycloak (client_credentials), puis appelle
// POST /v1/platform/compliance/issue-all. La garde de leadership côté API assure
// l'exécution unique même avec plusieurs répliques ; un 409 (leadership détenu
// ailleurs) est un no-op légitime, pas une erreur.
//
// Codes de sortie : 0 = exécuté ou no-op (409) ; 1 = échec (jeton/API/réseau).
// Secrets (client_secret) via Secret monté (OpenBao), jamais journalisés.

const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const HTTP_CONFLICT = 409;
const EXIT_OK = 0;
const EXIT_FAIL = 1;

function env(name, fallback = undefined) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    console.error(`[issue-all] variable d'environnement requise manquante: ${name}`);
    process.exit(EXIT_FAIL);
  }
  return v;
}

async function main() {
  const issuer = env('OIDC_ISSUER');
  const tokenUrl = process.env.OIDC_TOKEN_URL || `${issuer}/protocol/openid-connect/token`;
  const apiUrl = process.env.VIGIE_API_URL || 'http://vigie-api';
  const clientId = env('ISSUEALL_CLIENT_ID');
  const clientSecret = env('ISSUEALL_CLIENT_SECRET');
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
    console.error(`[issue-all] obtention du jeton échouée (HTTP ${tokenRes.status})`);
    process.exit(EXIT_FAIL);
  }
  const token = (await tokenRes.json()).access_token;
  if (!token) {
    console.error('[issue-all] réponse de jeton sans access_token');
    process.exit(EXIT_FAIL);
  }

  // 2) Déclenchement de l'émission groupée.
  const res = await fetch(`${apiUrl}/v1/platform/compliance/issue-all`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  if (res.status === HTTP_CONFLICT) {
    console.log('[issue-all] déjà en cours sur une autre réplique (leadership détenu) — no-op');
    process.exit(EXIT_OK);
  }
  if (res.status < HTTP_OK_MIN || res.status >= HTTP_OK_MAX) {
    console.error(`[issue-all] émission groupée échouée (HTTP ${res.status})`);
    process.exit(EXIT_FAIL);
  }
  const report = await res.json();
  const t = report.totals;
  console.log(
    `[issue-all] OK leader=${report.leader} candidates=${t.candidates} issued=${t.issued} archived=${t.archived} failed=${t.failed}`,
  );
  process.exit(EXIT_OK);
}

main().catch((e) => {
  console.error(`[issue-all] erreur: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(EXIT_FAIL);
});
