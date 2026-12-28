#!/usr/bin/env python3
"""Tests du banc d'essai de debit — stdlib unittest, N petit (rapide en CI).

Lancer : python3 -m unittest discover -s scale/tests -v
"""
import os
import sys
import tempfile
import shutil
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import sentinel_bench as bench  # noqa: E402
import sentinel_connectors as conn  # noqa: E402

N = 500


class TestGeneratorsFeedRealPipeline(unittest.TestCase):
    def test_synthetic_events_normalize_cleanly(self):
        # Le banc doit mesurer le VRAI pipeline : les evenements synthetiques
        # doivent se normaliser sans aucune erreur (sinon la mesure est factice).
        for src in bench._GENERATORS:
            raw = bench._make_raw(N, [src])
            envs, errs = conn.ingest(raw)
            self.assertEqual(len(errs), 0, src)
            self.assertEqual(len(envs), N, src)
            self.assertTrue(all("finding" in e for e in envs), src)


class TestStages(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def test_normalize_stage(self):
        r = bench.bench_normalize(N, list(bench._GENERATORS))
        self.assertEqual(r["events"], N)
        self.assertEqual(r["errors"], 0)
        self.assertGreater(r["eps"], 0)

    def test_bus_stage_no_loss_and_latency(self):
        r = bench.bench_bus(N, self.root)
        self.assertEqual(r["consume"]["loss"], 0)
        self.assertEqual(r["consume"]["events"], N)
        self.assertGreater(r["publish"]["eps"], 0)
        # Latences coherentes : p50 <= p99.
        self.assertLessEqual(r["publish"]["p50_ms"], r["publish"]["p99_ms"])

    def test_end_to_end_no_drop(self):
        r = bench.bench_end_to_end(N, self.root, list(bench._GENERATORS))
        self.assertEqual(r["dropped"], 0)
        self.assertEqual(r["events"], N)
        self.assertGreater(r["eps"], 0)


class TestReport(unittest.TestCase):
    def test_run_report_shape(self):
        rep = bench.run(n=N)
        self.assertEqual(set(rep["stages"]), {"normalize", "publish", "consume", "end_to_end"})
        self.assertIn("cpu_count", rep["host"])
        self.assertEqual(rep["events"], N)
        self.assertEqual(rep["stages"]["consume"]["loss"], 0)

    def test_run_cleans_temp_dir(self):
        before = set(os.listdir(tempfile.gettempdir()))
        bench.run(n=N)
        after = set(os.listdir(tempfile.gettempdir()))
        leaked = {d for d in (after - before) if d.startswith("sentinel-bench-")}
        self.assertEqual(leaked, set())


class TestPercentile(unittest.TestCase):
    def test_edges(self):
        self.assertEqual(bench._percentile([], 0.5), 0.0)
        vals = [1.0, 2.0, 3.0, 4.0]
        self.assertEqual(bench._percentile(vals, 0.0), 1.0)
        self.assertEqual(bench._percentile(vals, 1.0), 4.0)

    def test_eps_zero_seconds(self):
        self.assertEqual(bench._eps(100, 0), 0.0)


if __name__ == "__main__":
    unittest.main()
