"""Contrat de parite console <-> portail. La couverture observee a DEUX implementations
(coverage() en Python pour la console, buildChainCoverage() en TS pour le portail). Une
golden fixture partagee (tests/fixtures/coverage-parity.json) fige des detections + un
now_ms et les compteurs attendus ; ce test verifie que l'implementation Python les
reproduit exactement. Le test TS jumeau (vigie/apps/portal/test/coverage-parity.test.ts)
lit LA MEME fixture : toute divergence future d'un des deux cotes casse un test."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import export_correlation_chains as exp  # noqa: E402

_FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        "fixtures", "coverage-parity.json")


def _to_scale(det):
    """Detection neutre (mitre + ts_ms) -> forme native Scale (finding.mitre + time)."""
    env = {"finding": {"mitre": det["mitre"]}, "tenant": "corp"}
    if det["ts_ms"] is not None:
        env["time"] = det["ts_ms"]
    return env


class TestCoverageParity(unittest.TestCase):
    def setUp(self):
        with open(_FIXTURE, encoding="utf-8") as fh:
            self.fx = json.load(fh)

    def test_python_reproduces_golden_counts(self):
        dets = [_to_scale(d) for d in self.fx["detections"]]
        data = exp.coverage(dets, now_ms=self.fx["now_ms"])
        got = {
            c["id"]: {"count": c["count"], "count7d": c["count7d"],
                      "count30d": c["count30d"], "active": c["active"]}
            for c in data["chains"]
        }
        self.assertEqual(got, self.fx["expected"])

    def test_fixture_covers_every_chain(self):
        # La fixture doit enumerer exactement les chaines du moteur (aucune oubliee).
        ids = {c["id"] for c in exp.build()["chains"]}
        self.assertEqual(set(self.fx["expected"].keys()), ids)

    def test_fixture_exercises_key_branches(self):
        # Garde-fou : la fixture doit rester discriminante (sous-technique, fenetres, futur...).
        expected = self.fx["expected"]
        # au moins une chaine active avec total > fenetre30 (detection hors fenetre ou sans date)
        self.assertTrue(any(v["active"] and v["count"] > v["count30d"] for v in expected.values()))
        # au moins une chaine avec un ecart 7j < 30j (detection a cheval entre les fenetres)
        self.assertTrue(any(v["count7d"] < v["count30d"] for v in expected.values()))


if __name__ == "__main__":
    unittest.main()
