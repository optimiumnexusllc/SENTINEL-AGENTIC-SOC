import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import sentinel_bus  # noqa: E402
import sentinel_detection_forwarder as fwd  # noqa: E402

HTTP_CREATED = 201
HTTP_NOT_FOUND = 404
HTTP_SERVER_ERROR = 500


def detection(tenant, ip):
    return {"tenant": tenant, "severity_id": 4, "finding": {"mitre": "T1110.003"},
            "observables": [{"type": "ip", "value": ip}]}


class FakePoster:
    """POST factice : enregistre les appels et renvoie un statut programmable."""

    def __init__(self, status=HTTP_CREATED):
        self.status = status
        self.calls = []

    def __call__(self, det, idem):
        self.calls.append((det, idem))
        return self.status(idem) if callable(self.status) else self.status


class TestDetectionForwarder(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.mkdtemp(prefix="vigie-fwd-")
        self.bus = sentinel_bus.Bus(cfg={"BUS_DIR": self._tmp, "BUS_BACKEND": "file"})

    def tearDown(self):
        shutil.rmtree(self._tmp, ignore_errors=True)

    def _seed(self, tenant, n):
        for i in range(n):
            self.bus.publish(fwd.DETECTIONS_TOPIC, detection(tenant, f"10.0.0.{i}"), tenant=tenant)

    def test_forwards_and_posts_each_detection(self):
        self._seed("corp", 3)
        poster = FakePoster(HTTP_CREATED)
        out = fwd.forward(self.bus, poster)
        self.assertEqual(out["corp"], {"forwarded": 3, "skipped": 0, "failed": 0})
        self.assertEqual(len(poster.calls), 3)
        # Cle d'idempotence deterministe par offset.
        self.assertEqual([idem for _, idem in poster.calls], ["corp:0", "corp:1", "corp:2"])

    def test_idempotent_offsets_no_reforward(self):
        self._seed("corp", 2)
        self.assertEqual(fwd.forward(self.bus, FakePoster())["corp"]["forwarded"], 2)
        # Offset commite -> deuxieme passage ne renvoie rien.
        self.assertEqual(fwd.forward(self.bus, FakePoster()), {})

    def test_transient_failure_blocks_and_does_not_commit(self):
        self._seed("corp", 3)
        out = fwd.forward(self.bus, FakePoster(HTTP_SERVER_ERROR))
        self.assertEqual(out["corp"], {"forwarded": 0, "skipped": 0, "failed": 1})
        # Rien de commite -> un nouveau passage (endpoint retabli) livre les 3.
        out2 = fwd.forward(self.bus, FakePoster(HTTP_CREATED))
        self.assertEqual(out2["corp"]["forwarded"], 3)

    def test_unknown_tenant_404_is_skipped_not_blocking(self):
        self._seed("ghost", 2)
        out = fwd.forward(self.bus, FakePoster(HTTP_NOT_FOUND))
        self.assertEqual(out["ghost"], {"forwarded": 0, "skipped": 2, "failed": 0})
        # Terminal : l'offset a avance, pas de retraitement.
        self.assertEqual(fwd.forward(self.bus, FakePoster()), {})

    def test_failure_after_some_success_commits_only_the_delivered(self):
        self._seed("corp", 4)
        # 2 OK puis 500 au 3e : l'offset ne doit avancer que de 2.
        def status(idem):
            return HTTP_SERVER_ERROR if idem == "corp:2" else HTTP_CREATED
        out = fwd.forward(self.bus, FakePoster(status))
        self.assertEqual(out["corp"], {"forwarded": 2, "skipped": 0, "failed": 1})
        # Nouveau passage tout OK : les 2 restants (offsets 2,3) partent.
        out2 = fwd.forward(self.bus, FakePoster(HTTP_CREATED))
        self.assertEqual(out2["corp"]["forwarded"], 2)

    def test_tenant_isolation_across_topics(self):
        self._seed("tenant_a", 2)
        self._seed("tenant_b", 1)
        posted = []
        out = fwd.forward(self.bus, lambda det, idem: posted.append(det["tenant"]) or HTTP_CREATED)
        self.assertEqual(out["tenant_a"]["forwarded"], 2)
        self.assertEqual(out["tenant_b"]["forwarded"], 1)
        self.assertEqual(sorted(set(posted)), ["tenant_a", "tenant_b"])

    def test_ignores_dlq_topics(self):
        self.bus.dead_letter("detections.corp", {"bad": 1}, "parse")
        self.assertEqual(fwd.forward(self.bus, FakePoster()), {})


if __name__ == "__main__":
    unittest.main()
