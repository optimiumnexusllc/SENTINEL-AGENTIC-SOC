// Runner d'ancrage planifié (CronJob). AUCUNE dépendance : obtient un jeton
// machine auprès de Keycloak (client_credentials, rôle platform), puis appelle
// POST /v1/platform/compliance/export-log/anchor. L'endpoint scelle + horodate la
// tête du registre et l'archive dans le coffre WORM (immuable), ce qui rend la
// garantie anti-réécriture effective sans intervention humaine.
//
// Codes de sortie : 0 = tête archivée ; 2 = coffre non configuré / PUT en échec
// (archived=false, rien n'a été archivé -> à signaler) ; 1 = échec (jeton/API/réseau).
// Secrets (client_secret) via Secret monté (OpenBao), jamais journalisés.

const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const EXIT_OK = 0;
const EXIT_FAIL = 1;
const EXIT_NOT_ARCHIVED = 2;

function env(name, fallback = undefined) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    console.error(`[anchor] variable d'environnement requise manquante: ${name}`);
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
    console.error(`[anchor] obtention du jeton échouée (HTTP ${tokenRes.status})`);
    process.exit(EXIT_FAIL);
  }
  const token = (await tokenRes.json()).access_token;
  if (!token) {
    console.error('[anchor] réponse de jeton sans access_token');
    process.exit(EXIT_FAIL);
  }

  // 2) Ancrage de la tête (scelle + horodate + archive WORM).
  const res = await fetch(`${apiUrl}/v1/platform/compliance/export-log/anchor`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  if (res.status < HTTP_OK_MIN || res.status >= HTTP_OK_MAX) {
    console.error(`[anchor] ancrage échoué (HTTP ${res.status})`);
    process.exit(EXIT_FAIL);
  }
  const r = await res.json();
  if (r.head_hash === null) {
    console.log('[anchor] registre vide — rien à ancrer (no-op)');
    process.exit(EXIT_OK);
  }
  if (!r.archived) {
    // La tête est scellée/horodatée mais AUCUN objet n'a été écrit dans le coffre :
    // le but du job (archivage immuable) n'est pas atteint -> on le signale.
    console.error('[anchor] tête NON archivée (coffre WORM non configuré ou PUT en échec) — rien n’est opposable');
    process.exit(EXIT_NOT_ARCHIVED);
  }
  console.log(`[anchor] OK tête=${r.head_hash} archivée=${r.key} signée=${r.signed} horodatée=${r.timestamped}`);
  process.exit(EXIT_OK);
}

main().catch((e) => {
  console.error(`[anchor] erreur: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(EXIT_FAIL);
});
