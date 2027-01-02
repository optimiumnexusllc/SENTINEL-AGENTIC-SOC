"""Non-regression : la commande `sentinel-scale chains` expose l'inventaire des chaines
de correlation depuis la MEME source que le portail (export_correlation_chains.build) et
reste coherente avec le moteur. JSON = build() exact ; --human = rendu greppable."""
import io
import os
import sys
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import export_correlation_chains as exp  # noqa: E402
import sentinel_correlate as sc  # noqa: E402
import sentinel_scale as cli  # noqa: E402


class _Args:
    def __init__(self, json=False):
        self.json = json
        self.detections = None
        self.tenant = None


def _run(json_mode):
    buf = io.StringIO()
    with redirect_stdout(buf):
        cli.cmd_chains(_Args(json=json_mode))
    return buf.getvalue()


class TestScaleChainsCli(unittest.TestCase):
    def test_json_is_exactly_the_export(self):
        import json
        out = json.loads(_run(json_mode=True))
        self.assertEqual(out, exp.build())

    def test_json_count_matches_engine(self):
        import json
        out = json.loads(_run(json_mode=True))
        self.assertEqual(out["count"], len(sc.CORRELATION_CHAINS))

    def test_human_has_stable_header(self):
        text = _run(json_mode=False)
        # Cible du controle de contrat CLI en CI.
        self.assertIn("Chaines de correlation XDR", text)

    def test_human_lists_every_chain_label(self):
        text = _run(json_mode=False)
        for chain in exp.build()["chains"]:
            self.assertIn(chain["label"], text)

    def test_human_surfaces_discovery_with_readable_tactic(self):
        text = _run(json_mode=False)
        self.assertIn("reconnaissance sur hote", text)
        self.assertIn("Decouverte", text)  # TA0007 a un libelle lisible, pas le code brut
        self.assertNotIn("TA0007 TA0007", text)

    def test_human_shows_medium_severity_label(self):
        # La reconnaissance est de severite moyenne : le rendu ne doit pas la presenter
        # comme elevee ou critique.
        text = _run(json_mode=False)
        self.assertIn("moyenne", text)


if __name__ == "__main__":
    unittest.main()


_DAY_MS = 86_400_000


def _det(mitre, tenant="corp", time_ms=None):
    """Enveloppe de detection minimale (forme Scale : finding.mitre + time + tenant)."""
    d = {"finding": {"mitre": mitre}, "tenant": tenant}
    if time_ms is not None:
        d["time"] = time_ms
    return d


class TestChainCoverage(unittest.TestCase):
    """Fonction pure coverage() : memes semantiques que buildChainCoverage du portail."""

    def _row(self, data, chain_id):
        return next(c for c in data["chains"] if c["id"] == chain_id)

    def test_structure_mirrors_build_plus_counts(self):
        data = exp.coverage([], now_ms=1_000_000)
        self.assertTrue(data["observed"])
        self.assertEqual(data["count"], exp.build()["count"])
        self.assertEqual(data["active_count"], 0)
        for c in data["chains"]:
            self.assertEqual(c["count"], 0)
            self.assertFalse(c["active"])

    def test_subtechnique_folds_onto_parent(self):
        # T1110.001 doit compter pour la chaine credential (qui couvre T1110).
        data = exp.coverage([_det("T1110.001"), _det("T1110.003"), _det("T1078")], now_ms=1_000_000)
        self.assertEqual(self._row(data, "credential")["count"], 3)
        self.assertTrue(self._row(data, "credential")["active"])

    def test_windows_by_timestamp(self):
        now = 1_000 * _DAY_MS
        dets = [
            _det("T1087", time_ms=now - 1 * _DAY_MS),    # 1 j : dans 7 et 30
            _det("T1087", time_ms=now - 20 * _DAY_MS),   # 20 j : dans 30 seulement
            _det("T1087", time_ms=now - 60 * _DAY_MS),   # 60 j : ni l'un ni l'autre
        ]
        row = self._row(exp.coverage(dets, now_ms=now), "discovery")
        self.assertEqual(row["count"], 3)
        self.assertEqual(row["count7d"], 1)
        self.assertEqual(row["count30d"], 2)

    def test_no_timestamp_counts_total_only(self):
        row = self._row(exp.coverage([_det("T1087")], now_ms=1_000_000), "discovery")
        self.assertEqual(row["count"], 1)
        self.assertEqual(row["count7d"], 0)
        self.assertEqual(row["count30d"], 0)

    def test_future_detection_inflates_no_window(self):
        now = 1_000 * _DAY_MS
        row = self._row(exp.coverage([_det("T1087", time_ms=now + _DAY_MS)], now_ms=now), "discovery")
        self.assertEqual(row["count"], 1)
        self.assertEqual(row["count7d"], 0)
        self.assertEqual(row["count30d"], 0)

    def test_tenant_filter(self):
        dets = [_det("T1087", tenant="corp"), _det("T1087", tenant="other")]
        data = exp.coverage(dets, tenant="corp", now_ms=1_000_000)
        self.assertEqual(self._row(data, "discovery")["count"], 1)
        self.assertEqual(data["tenant"], "corp")

    def test_detection_without_mitre_ignored(self):
        data = exp.coverage([{"finding": {"mitre": None}, "tenant": "corp"}, {"tenant": "corp"}], now_ms=1_000_000)
        self.assertEqual(data["active_count"], 0)

    def test_counts_are_disjoint(self):
        data = exp.coverage([_det("T1562"), _det("T1041")], now_ms=1_000_000)
        self.assertEqual(self._row(data, "defense_evasion")["count"], 1)
        self.assertEqual(self._row(data, "exfiltration")["count"], 1)
        self.assertEqual(data["active_count"], 2)


class TestScaleChainsCliCoverage(unittest.TestCase):
    def _run_detections(self, dets, tenant=None, json_mode=False):
        import json
        import tempfile
        with tempfile.NamedTemporaryFile("w", suffix=".jsonl", delete=False, encoding="utf-8") as fh:
            for d in dets:
                fh.write(json.dumps(d) + "\n")
            path = fh.name
        args = _Args(json=json_mode)
        args.detections = path
        args.tenant = tenant
        buf = io.StringIO()
        with redirect_stdout(buf):
            cli.cmd_chains(args)
        os.unlink(path)
        return buf.getvalue()

    def test_human_coverage_header_and_marker(self):
        text = self._run_detections([_det("T1087")], tenant="corp")
        self.assertIn("Couverture detection XDR", text)
        self.assertIn("tenant corp", text)
        self.assertIn("●", text)  # au moins une chaine active

    def test_json_coverage_has_counts(self):
        import json
        out = json.loads(self._run_detections([_det("T1087")], json_mode=True))
        self.assertTrue(out["observed"])
        disc = next(c for c in out["chains"] if c["id"] == "discovery")
        self.assertEqual(disc["count"], 1)


class TestScaleChainsFromBus(unittest.TestCase):
    """`chains --from-bus --tenant` lit les detections publiees sur le bus (detections.<tenant>).
    Cloisonne par tenant ; degradation honnete si le topic est vide."""

    def setUp(self):
        import tempfile
        import sentinel_bus
        self._dir = tempfile.mkdtemp(prefix="sc_bus_")
        self._prev = os.environ.get("BUS_DIR")
        os.environ["BUS_DIR"] = self._dir
        self._bus = sentinel_bus.Bus(cfg={"BUS_DIR": self._dir, "BUS_BACKEND": "file"})

    def tearDown(self):
        import shutil
        if self._prev is None:
            os.environ.pop("BUS_DIR", None)
        else:
            os.environ["BUS_DIR"] = self._prev
        shutil.rmtree(self._dir, ignore_errors=True)

    def _publish(self, tenant, mitre, time_ms):
        self._bus.publish("detections", {"finding": {"mitre": mitre}, "tenant": tenant, "time": time_ms},
                          tenant=tenant)

    def _run(self, tenant, json_mode=False):
        args = _Args(json=json_mode)
        args.from_bus = True
        args.tenant = tenant
        buf = io.StringIO()
        with redirect_stdout(buf):
            cli.cmd_chains(args)
        return buf.getvalue()

    def test_reads_published_detections(self):
        import json
        self._publish("corp", "T1087", 1_700_000_000_000)
        self._publish("corp", "T1562", 1_700_000_000_000)
        out = json.loads(self._run("corp", json_mode=True))
        self.assertTrue(out["from_bus"])
        self.assertEqual(out["bus_records"], 2)
        active = {c["id"] for c in out["chains"] if c["active"]}
        self.assertEqual(active, {"discovery", "defense_evasion"})

    def test_empty_topic_degrades_honestly(self):
        import json
        out = json.loads(self._run("ghost", json_mode=True))
        self.assertTrue(out["from_bus"])
        self.assertEqual(out["bus_records"], 0)
        self.assertEqual(out["active_count"], 0)

    def test_tenant_isolation_on_bus(self):
        import json
        self._publish("corp", "T1087", 1_700_000_000_000)
        self._publish("other", "T1041", 1_700_000_000_000)
        out = json.loads(self._run("corp", json_mode=True))
        active = {c["id"] for c in out["chains"] if c["active"]}
        self.assertEqual(active, {"discovery"})  # l'exfiltration d'other n'apparait pas

    def test_missing_tenant_is_rejected(self):
        args = _Args()
        args.from_bus = True
        args.tenant = None
        with self.assertRaises(SystemExit):
            with redirect_stdout(io.StringIO()):
                cli.cmd_chains(args)


class TestScaleChainsAllTenants(unittest.TestCase):
    """`chains --from-bus --all-tenants` agrege la couverture sur tous les topics detections.*."""

    def setUp(self):
        import tempfile
        import sentinel_bus
        self._dir = tempfile.mkdtemp(prefix="sc_bus_mt_")
        self._prev = os.environ.get("BUS_DIR")
        os.environ["BUS_DIR"] = self._dir
        self._bus = sentinel_bus.Bus(cfg={"BUS_DIR": self._dir, "BUS_BACKEND": "file"})

    def tearDown(self):
        import shutil
        if self._prev is None:
            os.environ.pop("BUS_DIR", None)
        else:
            os.environ["BUS_DIR"] = self._prev
        shutil.rmtree(self._dir, ignore_errors=True)

    def _publish(self, tenant, mitre, time_ms=1_700_000_000_000):
        self._bus.publish("detections", {"finding": {"mitre": mitre}, "tenant": tenant, "time": time_ms},
                          tenant=tenant)

    def _run(self, json_mode=True):
        args = _Args(json=json_mode)
        args.from_bus = True
        args.all_tenants = True
        args.tenant = None
        buf = io.StringIO()
        with redirect_stdout(buf):
            cli.cmd_chains(args)
        return buf.getvalue()

    def test_aggregates_across_tenants(self):
        import json
        self._publish("corp", "T1087")
        self._publish("acme", "T1041")
        out = json.loads(self._run())
        self.assertTrue(out["all_tenants"])
        self.assertEqual(out["bus_records"], 2)
        self.assertEqual(out["tenants"], ["acme", "corp"])
        active = {c["id"] for c in out["chains"] if c["active"]}
        self.assertEqual(active, {"discovery", "exfiltration"})

    def test_sums_same_chain_across_tenants(self):
        import json
        self._publish("corp", "T1087")
        self._publish("acme", "T1087")
        out = json.loads(self._run())
        disc = next(c for c in out["chains"] if c["id"] == "discovery")
        self.assertEqual(disc["count"], 2)

    def test_ignores_dlq_topics(self):
        import json
        self._publish("corp", "T1087")
        # un message en DLQ ne doit pas etre compte comme une detection
        self._bus.dead_letter(__import__("sentinel_bus").topic_for("detections", "corp"),
                              {"finding": {"mitre": "T1041"}, "tenant": "corp"}, "boom")
        out = json.loads(self._run())
        self.assertEqual(out["bus_records"], 1)
        active = {c["id"] for c in out["chains"] if c["active"]}
        self.assertEqual(active, {"discovery"})

    def test_empty_bus_degrades_honestly(self):
        import json
        out = json.loads(self._run())
        self.assertTrue(out["all_tenants"])
        self.assertEqual(out["bus_records"], 0)
        self.assertEqual(out["tenants"], [])
        self.assertEqual(out["active_count"], 0)

    def test_all_tenants_requires_from_bus(self):
        args = _Args()
        args.all_tenants = True
        args.from_bus = False
        args.tenant = None
        with self.assertRaises(SystemExit):
            with redirect_stdout(io.StringIO()):
                cli.cmd_chains(args)

    def test_all_tenants_excludes_tenant(self):
        args = _Args()
        args.all_tenants = True
        args.from_bus = True
        args.tenant = "corp"
        with self.assertRaises(SystemExit):
            with redirect_stdout(io.StringIO()):
                cli.cmd_chains(args)
