#!/usr/bin/env python3
"""Tests de l'edition Scale (Couche 0) — stdlib unittest, aucun service requis.

Lancer : python3 -m unittest discover -s scale/tests -v
"""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import capabilities  # noqa: E402
import sentinel_bus as B  # noqa: E402
import sentinel_ocsf as O  # noqa: E402


class TestBus(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.bus = B.Bus(root=self.d)

    def test_publish_and_offsets_monotonic(self):
        offs = [self.bus.publish("events", {"n": i}, tenant="t1") for i in range(10)]
        self.assertEqual(offs, list(range(10)))
        self.assertEqual(self.bus.backend.head("events.t1"), 10)

    def test_consumer_commit_resume(self):
        for i in range(5):
            self.bus.publish("events", {"n": i}, tenant="t1")
        c = self.bus.consumer("g", "events", tenant="t1")
        got = c.poll(max_records=3)
        self.assertEqual([r[1]["v"]["n"] for r in got], [0, 1, 2])
        c.commit(got[-1][0] + 1)
        # un nouveau consumer du meme groupe reprend a l'offset commite
        c2 = self.bus.consumer("g", "events", tenant="t1")
        self.assertEqual(c2.committed(), 3)
        self.assertEqual([r[1]["v"]["n"] for r in c2.poll()], [3, 4])

    def test_tenant_isolation(self):
        self.bus.publish("events", {"x": 1}, tenant="alpha")
        self.bus.publish("events", {"x": 2}, tenant="beta")
        self.assertIn("events.alpha", self.bus.topics())
        self.assertIn("events.beta", self.bus.topics())
        a = self.bus.consumer("g", "events", tenant="alpha").poll()
        self.assertEqual([r[1]["v"]["x"] for r in a], [1])

    def test_dlq_and_replay(self):
        topic = B.topic_for("events", "t1")
        self.bus.publish("events", {"ok": 1}, tenant="t1")
        self.bus.dead_letter(topic, {"bad": True}, "parse error")
        self.assertEqual(self.bus.backend.head(topic + ".dlq"), 1)
        n = self.bus.replay(topic + ".dlq", dest_topic="events.t1.retry")
        self.assertEqual(n, 1)
        retry = self.bus.consumer("g", "events.t1.retry").poll()
        # le replay DLQ republie le payload 'original'
        self.assertEqual(retry[0][1]["v"], {"bad": True})

    def test_replay_time_window(self):
        self.bus.backend.publish("evt", {"n": 1}, ts_ms=1000)
        self.bus.backend.publish("evt", {"n": 2}, ts_ms=5000)
        self.bus.backend.publish("evt", {"n": 3}, ts_ms=9000)
        seen = []
        self.bus.replay("evt", since_ms=4000, until_ms=8000,
                        callback=lambda rec, v: seen.append(v["n"]))
        self.assertEqual(seen, [2])

    def test_segment_rotation(self):
        bus = B.Bus(root=tempfile.mkdtemp())
        bus.backend.segment_bytes = 200  # force la rotation
        for i in range(50):
            bus.publish("evt", {"payload": "x" * 20}, tenant="t")
        segs = bus.backend._segments("evt.t")
        self.assertGreater(len(segs), 1, "la rotation de segment doit creer plusieurs fichiers")
        self.assertEqual(bus.backend.head("evt.t"), 50)
        # lecture complete malgre les multiples segments
        allrecs = bus.backend.read("evt.t", from_offset=0, max_records=1000)
        self.assertEqual(len(allrecs), 50)

    def test_resilient_read_skips_corrupt_line(self):
        topic = "evt.t"
        self.bus.backend.publish(topic, {"n": 1})
        # injecte une ligne corrompue dans le segment
        seg = self.bus.backend._segments(topic)[0]
        with open(seg, "a", encoding="utf-8") as fh:
            fh.write("ligne-corrompue-non-json\n")
        self.bus.backend.publish(topic, {"n": 2})
        recs = self.bus.backend.read(topic, 0, 100)
        self.assertEqual([r[1]["v"]["n"] for r in recs], [1, 2])

    def test_kafka_backend_fails_clean(self):
        with self.assertRaises(B.BusError):
            B.Bus(cfg={"BUS_BACKEND": "kafka"})

    def test_topic_for_sanitizes_hostile_tenant(self):
        # une valeur de tenant hostile (points, slash) doit produire un topic
        # TOUJOURS valide (pas de '..', pas de '/') -> pas de traversee, routage OK
        for hostile in ["../../root", "AB/CD..", "a.b.c", "..", "/etc/passwd"]:
            t = B.topic_for("events", hostile)
            self.assertTrue(B.valid_topic(t), f"{hostile!r} -> {t!r} invalide")
            self.assertNotIn("..", t)
            self.assertNotIn("/", t)
            # publie reellement sans lever
            self.bus.backend.publish(t, {"ok": 1})


class TestOCSF(unittest.TestCase):
    def test_severity_mapping(self):
        self.assertEqual(O.severity_id(15), 6)
        self.assertEqual(O.severity_id(12), 5)
        self.assertEqual(O.severity_id(8), 4)
        self.assertEqual(O.severity_id(0), 1)

    def test_normalize_auth(self):
        alert = {"timestamp": "2026-12-12T03:14:00.000+0100",
                 "rule": {"id": "5710", "level": 12, "description": "SSH",
                          "groups": ["authentication_failed"]},
                 "agent": {"name": "h1"}, "data": {"srcip": "1.2.3.4",
                                                   "sentinel_tenant": "defense"}}
        env = O.normalize(alert)
        self.assertEqual(env["family"], "authentication")
        self.assertEqual(env["tenant"], "defense")
        self.assertEqual(env["severity_id"], 5)
        self.assertIn({"type": "ip", "value": "1.2.3.4"}, env["observables"])
        self.assertIsNotNone(env["time_ms"])

    def test_normalize_vulnerability(self):
        alert = {"rule": {"level": 7, "groups": ["vulnerability-detector"]},
                 "data": {"vulnerability": {"cve": "CVE-2024-3094", "severity": "Critical",
                                            "package": {"name": "xz"}}}}
        env = O.normalize(alert)
        self.assertEqual(env["family"], "vulnerability")
        self.assertEqual(env["vulnerability"]["cve"], "CVE-2024-3094")

    def test_normalize_rejects_non_dict(self):
        with self.assertRaises(ValueError):
            O.normalize("not a dict")


class TestCapabilities(unittest.TestCase):
    def test_master_off_disables_all(self):
        rows = capabilities.resolve(env={"SCALE_ENABLED": "false",
                                         "SCALE_BUS_ENABLED": "true"})
        self.assertTrue(all(not r["enabled"] for r in rows))

    def test_flag_enables_capability(self):
        rows = capabilities.resolve(env={"SCALE_ENABLED": "true",
                                         "SCALE_BUS_ENABLED": "true"})
        bus = next(r for r in rows if r["key"] == "bus")
        self.assertTrue(bus["enabled"])
        self.assertEqual(bus["active_backend"], "file")

    def test_all_capabilities_serializable(self):
        json.dumps(capabilities.summary_rows(), default=str)


if __name__ == "__main__":
    unittest.main(verbosity=2)
