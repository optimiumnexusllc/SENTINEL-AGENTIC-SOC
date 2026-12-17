#!/usr/bin/env python3
"""Vigie — service « minuteur réglementaire » (reg_timer).

Expose en HTTP le métier de calcul des échéances de notification UE
(CRA / NIS2 / DORA / RGPD). Le métier est la SOURCE UNIQUE citée EUR-Lex de
``packages/content/reg_timer.py`` — ce service ne fait que l'exposer, afin que
l'API NestJS n'en duplique pas la logique réglementaire (une seule vérité).

Service INTERNE : pas d'authentification propre ; il est appelé par l'API, sur
le réseau interne du cluster (jamais exposé publiquement). Stdlib uniquement,
sans dépendance. À lancer en isolation d'imports : ``python3 -I server.py``.

Routes :
  GET  /healthz              -> 200 {"status":"ok"}
  POST /v1/regtimer/assess   -> 200 {assessment, skeleton, markdown}
       corps : {"incident": {...}, "now"?: "<iso>"}

Variables d'environnement : REGTIMER_HOST (défaut 127.0.0.1),
REGTIMER_PORT (défaut 8099).
"""
import json
import logging
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# Charge le métier depuis packages/content SANS le dupliquer. Chemin calculé
# relativement à ce fichier ; insertion explicite car -I neutralise sys.path[0].
_CONTENT_DIR = os.path.normpath(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "packages", "content")
)
if _CONTENT_DIR not in sys.path:
    sys.path.insert(0, _CONTENT_DIR)

import reg_timer  # noqa: E402  (import après ajustement de sys.path)

LOG = logging.getLogger("regtimer")

HTTP_OK = 200
HTTP_BAD_REQUEST = 400
HTTP_NOT_FOUND = 404
HTTP_PAYLOAD_TOO_LARGE = 413
HTTP_SERVER_ERROR = 500

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8099
MAX_BODY_BYTES = 256 * 1024  # garde-fou : un incident reste petit

ASSESS_PATH = "/v1/regtimer/assess"
HEALTH_PATH = "/healthz"


def _assess_payload(body):
    """Construit la réponse à partir d'un corps déjà décodé (dict).

    Lève ValueError / KeyError si l'entrée est invalide — capturé en 400 par
    l'appelant. Aucun échec silencieux : une entrée mauvaise échoue franchement.
    """
    if not isinstance(body, dict):
        raise ValueError("corps JSON attendu : objet")
    incident = body.get("incident")
    if not isinstance(incident, dict):
        raise ValueError("champ 'incident' (objet) requis")
    if not incident.get("aware_at"):
        raise ValueError("incident.aware_at requis (instant de connaissance)")
    now = body.get("now")  # optionnel : fige l'instant d'évaluation (tests)
    assessment = reg_timer.assess(incident, now=now)
    return {
        "assessment": assessment,
        "skeleton": reg_timer.prefill(incident, assessment),
        "markdown": reg_timer.render_notification_md(incident, assessment),
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "VigieRegTimer/1.0"

    def _send(self, status, obj, content_type="application/json"):
        payload = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _problem(self, status, detail):
        # RFC 9457 (application/problem+json), cohérent avec l'API.
        self._send(status, {"title": "regtimer error", "status": status, "detail": detail},
                   content_type="application/problem+json")

    def do_GET(self):  # noqa: N802 (nom imposé par BaseHTTPRequestHandler)
        if self.path == HEALTH_PATH:
            self._send(HTTP_OK, {"status": "ok"})
            return
        self._problem(HTTP_NOT_FOUND, f"route inconnue : {self.path}")

    def do_POST(self):  # noqa: N802
        if self.path != ASSESS_PATH:
            self._problem(HTTP_NOT_FOUND, f"route inconnue : {self.path}")
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            self._problem(HTTP_BAD_REQUEST, "Content-Length invalide")
            return
        if length > MAX_BODY_BYTES:
            self._problem(HTTP_PAYLOAD_TOO_LARGE, "corps trop volumineux")
            return
        raw = self.rfile.read(length) if length > 0 else b""
        try:
            body = json.loads(raw.decode("utf-8")) if raw else None
        except (ValueError, UnicodeDecodeError) as exc:
            self._problem(HTTP_BAD_REQUEST, f"JSON invalide : {exc}")
            return
        try:
            result = _assess_payload(body)
        except (ValueError, KeyError) as exc:
            self._problem(HTTP_BAD_REQUEST, str(exc))
            return
        except Exception as exc:  # pragma: no cover - défense en profondeur
            LOG.error("échec assess : %s", exc)
            self._problem(HTTP_SERVER_ERROR, "erreur interne")
            return
        self._send(HTTP_OK, result)

    def log_message(self, fmt, *args):
        LOG.info("%s - %s", self.address_string(), fmt % args)


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s regtimer %(levelname)s %(message)s")
    host = os.environ.get("REGTIMER_HOST", DEFAULT_HOST)
    port = int(os.environ.get("REGTIMER_PORT", str(DEFAULT_PORT)))
    httpd = ThreadingHTTPServer((host, port), Handler)
    LOG.info("regtimer à l'écoute sur %s:%d (métier : %s)", host, port, _CONTENT_DIR)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:  # pragma: no cover
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
