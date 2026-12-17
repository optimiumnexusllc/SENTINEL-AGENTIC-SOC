#!/usr/bin/env python3
"""Tests du service regtimer : démarre un vrai serveur sur un port éphémère et
l'interroge par HTTP (stdlib). Prouve que le service expose fidèlement le métier
reg_timer et échoue franchement sur entrée invalide (pas d'échec silencieux).

Lancer : python3 -I -m unittest discover -s tests
"""
import json
import os
import sys
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import server  # noqa: E402

AWARE = "2026-12-13T03:40:00Z"
NOW = "2026-12-13T12:00:00Z"  # +8 h 20 : notification 72 h "upcoming"
HTTP_OK = 200
HTTP_BAD_REQUEST = 400
HTTP_NOT_FOUND = 404
EXPECTED_MIN_REGIMES = 3


def _severe_incident():
    return {
        "incident": {
            "id": "INC-TEST-1",
            "aware_at": AWARE,
            "severity": "S1",
            "flags": {
                "manufacturer": True,
                "severe_incident": True,
                "essential_or_important_entity": True,
                "significant_incident": True,
                "personal_data_breach": True,
                "risk_to_rights": True,
            },
            "evidence": {"nature": "exfiltration", "agents": "db-prod"},
        },
        "now": NOW,
    }


class RegTimerServiceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        cls.port = cls.httpd.server_address[1]
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()

    def _url(self, path):
        return f"http://127.0.0.1:{self.port}{path}"

    def _post(self, path, obj):
        data = json.dumps(obj).encode("utf-8")
        req = urllib.request.Request(self._url(path), data=data,
                                     headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req) as resp:  # noqa: S310 (localhost de test)
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            return exc.code, json.loads(exc.read().decode("utf-8"))

    def test_healthz(self):
        with urllib.request.urlopen(self._url("/healthz")) as resp:  # noqa: S310
            self.assertEqual(resp.status, HTTP_OK)
            self.assertEqual(json.loads(resp.read())["status"], "ok")

    def test_assess_severe_incident_triggers_regimes(self):
        status, body = self._post("/v1/regtimer/assess", _severe_incident())
        self.assertEqual(status, HTTP_OK)
        a = body["assessment"]
        ids = [r["id"] for r in a["regimes"]]
        self.assertIn("CRA_art14_incident", ids)
        self.assertIn("NIS2_art23", ids)
        self.assertIn("GDPR_art33", ids)
        self.assertGreaterEqual(a["applicable_count"], EXPECTED_MIN_REGIMES)
        # Échéance 72 h calculée depuis aware_at (2026-12-13T03:40Z + 72 h).
        nis2 = next(r for r in a["regimes"] if r["id"] == "NIS2_art23")
        notif = next(s for s in nis2["steps"] if s["step"] == "notification")
        self.assertEqual(notif["deadline"], "2026-12-16T03:40:00Z")
        self.assertEqual(notif["status"]["state"], "upcoming")
        # Le dossier markdown et le squelette accompagnent l'évaluation.
        self.assertIn("Dossier de notification", body["markdown"])
        self.assertEqual(body["skeleton"]["incident_ref"], "INC-TEST-1")

    def test_assess_overdue_when_now_past_deadline(self):
        payload = _severe_incident()
        payload["now"] = "2026-12-20T00:00:00Z"  # bien après 72 h
        _, body = self._post("/v1/regtimer/assess", payload)
        nis2 = next(r for r in body["assessment"]["regimes"] if r["id"] == "NIS2_art23")
        notif = next(s for s in nis2["steps"] if s["step"] == "notification")
        self.assertEqual(notif["status"]["state"], "overdue")

    def test_missing_aware_at_is_400(self):
        status, body = self._post("/v1/regtimer/assess", {"incident": {"severity": "S1"}})
        self.assertEqual(status, HTTP_BAD_REQUEST)
        self.assertEqual(body["status"], HTTP_BAD_REQUEST)

    def test_invalid_json_is_400(self):
        req = urllib.request.Request(self._url("/v1/regtimer/assess"), data=b"{pas du json",
                                     headers={"Content-Type": "application/json"}, method="POST")
        try:
            urllib.request.urlopen(req)  # noqa: S310
            self.fail("devrait lever HTTPError 400")
        except urllib.error.HTTPError as exc:
            self.assertEqual(exc.code, HTTP_BAD_REQUEST)

    def test_unknown_route_is_404(self):
        try:
            urllib.request.urlopen(self._url("/nope"))  # noqa: S310
            self.fail("devrait lever HTTPError 404")
        except urllib.error.HTTPError as exc:
            self.assertEqual(exc.code, HTTP_NOT_FOUND)


if __name__ == "__main__":
    unittest.main()
