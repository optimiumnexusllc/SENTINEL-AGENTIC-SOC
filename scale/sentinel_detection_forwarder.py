#!/usr/bin/env python3
"""sentinel_detection_forwarder.py — pont bus -> Vigie (glue d'execution).

Ferme reellement la boucle inter-produits : consomme les detections correlees du
topic `detections.<tenant>` du bus et les POST sur l'API Vigie
`POST /v1/ingest/detection` (role machine `ingest`). Chaque detection devient un
incident + plan SOAR dans le portail manage.

Garanties :
  - Idempotence : cle `Idempotency-Key = "<tenant>:<offset>"` deterministe par
    position de bus -> un rejeu (commit manque, redemarrage) renvoie le meme
    incident cote Vigie (livraison au-moins-une-fois rendue exactement-une-fois).
  - Reprise exacte : l'offset n'avance que sur un POST accepte (2xx) ou terminal
    (404 tenant inconnu : on journalise et on saute). Un echec transitoire (5xx,
    403, reseau) BLOQUE l'avancee du topic -> retente au prochain passage, rien
    n'est perdu.
  - Cloisonnement : un consommateur par topic detections.<tenant> ; le tenant du
    POST vient du topic, jamais melange.

La fonction `forward(bus, post, ...)` prend le POST en injection (testable sans
reseau) ; `_main()` cable le vrai jeton OIDC (client_credentials) et un POST urllib.
stdlib only. Les secrets ne sont jamais journalises.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, "/opt/sentinel-soc/scale")
import sentinel_bus  # noqa: E402
from sentinel_correlate import DETECTIONS_TOPIC  # noqa: E402

HTTP_OK_MIN = 200
HTTP_OK_MAX = 300
HTTP_NOT_FOUND = 404
EXIT_OK = 0
EXIT_FAIL = 1
_TOKEN_TIMEOUT_S = 10
_POST_TIMEOUT_S = 10


def forward(bus, post, group="forwarder", source=DETECTIONS_TOPIC, max_records=5000, commit=True):
    """Consomme chaque topic `source.<tenant>` et POST chaque detection via `post`.

    `post(detection, idem_key) -> code HTTP` (0 = erreur reseau). Renvoie
    {tenant: {"forwarded": n, "skipped": n, "failed": n}}.
    """
    prefix = source + "."
    out = {}
    for topic in bus.topics():
        if not topic.startswith(prefix) or topic.endswith(bus.DLQ_SUFFIX):
            continue
        tenant = topic[len(prefix):]
        cons = bus.consumer(group, topic)
        records = cons.poll(max_records=max_records)
        if not records:
            continue
        forwarded = skipped = failed = 0
        last_off = cons.committed()
        for off, rec in records:
            idem = f"{tenant}:{off}"
            status = post(rec.get("v"), idem)
            if HTTP_OK_MIN <= status < HTTP_OK_MAX:
                forwarded += 1
                last_off = off + 1
            elif status == HTTP_NOT_FOUND:
                # Tenant inconnu cote Vigie : terminal, on saute sans bloquer la file.
                skipped += 1
                last_off = off + 1
            else:
                # Transitoire (5xx / 403 / reseau) : on BLOQUE pour retenter plus tard.
                failed += 1
                break
        if commit and last_off > cons.committed():
            cons.commit(last_off)
        out[tenant] = {"forwarded": forwarded, "skipped": skipped, "failed": failed}
    return out


# --------------------------------------------------------------------- reseau
def _oidc_token(token_url, client_id, client_secret, audience):
    """Jeton machine (client_credentials). Le client doit porter le role `ingest`."""
    body = urllib.parse.urlencode({
        "grant_type": "client_credentials",
        "client_id": client_id,
        "client_secret": client_secret,
        "audience": audience,
    }).encode("utf-8")
    req = urllib.request.Request(
        token_url, data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded"}, method="POST")
    with urllib.request.urlopen(req, timeout=_TOKEN_TIMEOUT_S) as resp:
        return json.loads(resp.read().decode("utf-8")).get("access_token")


def _make_poster(api_url, token):
    """Construit un POST urllib vers /v1/ingest/detection. Renvoie le code HTTP
    (0 sur erreur reseau). Ne journalise jamais le jeton."""
    url = api_url.rstrip("/") + "/v1/ingest/detection"

    def post(detection, idem_key):
        data = json.dumps(detection).encode("utf-8")
        req = urllib.request.Request(url, data=data, method="POST", headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
            "Idempotency-Key": idem_key,
        })
        try:
            with urllib.request.urlopen(req, timeout=_POST_TIMEOUT_S) as resp:
                return resp.status
        except urllib.error.HTTPError as e:
            return e.code
        except (urllib.error.URLError, OSError):
            return 0

    return post


def _env(name, fallback=None):
    v = os.environ.get(name, fallback)
    if v in (None, ""):
        sys.stderr.write(f"[forward] variable d'environnement requise manquante: {name}\n")
        sys.exit(EXIT_FAIL)
    return v


def _cfg():
    return {
        "BUS_DIR": os.environ.get("BUS_DIR", "/var/lib/sentinel-soc/scale/bus"),
        "BUS_BACKEND": os.environ.get("BUS_BACKEND", "file"),
        "BUS_FSYNC": os.environ.get("BUS_FSYNC", "false"),
    }


def _main(argv=None):
    issuer = _env("OIDC_ISSUER")
    token_url = os.environ.get("OIDC_TOKEN_URL") or f"{issuer}/protocol/openid-connect/token"
    api_url = os.environ.get("VIGIE_API_URL", "http://vigie-api")
    client_id = _env("FORWARD_CLIENT_ID")
    client_secret = _env("FORWARD_CLIENT_SECRET")
    audience = os.environ.get("OIDC_AUDIENCE", "vigie-api")
    try:
        token = _oidc_token(token_url, client_id, client_secret, audience)
    except (urllib.error.URLError, OSError) as e:
        sys.stderr.write(f"[forward] obtention du jeton echouee: {e.__class__.__name__}\n")
        return EXIT_FAIL
    if not token:
        sys.stderr.write("[forward] reponse de jeton sans access_token\n")
        return EXIT_FAIL
    bus = sentinel_bus.Bus(cfg=_cfg())
    result = forward(bus, _make_poster(api_url, token))
    total = {k: sum(v[k] for v in result.values()) for k in ("forwarded", "skipped", "failed")}
    sys.stdout.write(json.dumps({"tenants": result, "total": total}, ensure_ascii=False) + "\n")
    return EXIT_FAIL if total["failed"] and not total["forwarded"] else EXIT_OK


if __name__ == "__main__":
    raise SystemExit(_main())
