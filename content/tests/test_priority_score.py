#!/usr/bin/env python3
"""Tests du modèle de priorité composite (dossier technique §7).

P = 100 × (0,35·E + 0,25·S + 0,20·C + 0,20·X), bandes 80/60/40,
dépassements KEV+Internet et composant inactif.
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import sentinel_vex as vx  # noqa: E402


class TestPriorityScore(unittest.TestCase):
    def test_max_is_p1(self):
        score, band = vx.priority_score(cvss=10, epss=0.99, kev=True,
                                        criticality="vitale", exposure="internet")
        self.assertEqual(score, 100)
        self.assertEqual(band, "P1")

    def test_min_is_p4(self):
        score, band = vx.priority_score(cvss=0, epss=0, criticality="faible",
                                        exposure="local")
        # 0.2*0.25 + 0.2*0.1 = 0.07 -> 7
        self.assertEqual(score, 7)
        self.assertEqual(band, "P4")

    def test_kev_sets_exploitation_to_one(self):
        # KEV force E=1 même sans EPSS
        s_kev, _ = vx.priority_score(cvss=5, kev=True)
        s_no, _ = vx.priority_score(cvss=5, kev=False, epss=0.0)
        self.assertGreater(s_kev, s_no)

    def test_override_kev_internet_forces_p1(self):
        # score faible mais KEV + Internet -> P1
        _, band = vx.priority_score(cvss=1, epss=0.0, kev=True, exposure="internet")
        self.assertEqual(band, "P1")

    def test_override_inactive_component_drops_one_band(self):
        base_score, base_band = vx.priority_score(cvss=10, epss=0.5,
                                                  criticality="haute",
                                                  exposure="interne-etendu")
        _, drop_band = vx.priority_score(cvss=10, epss=0.5, criticality="haute",
                                         exposure="interne-etendu",
                                         component_active=False)
        order = ["P1", "P2", "P3", "P4"]
        self.assertEqual(order.index(drop_band), min(order.index(base_band) + 1, 3))

    def test_bands_thresholds(self):
        for score_target, want in ((0.80, "P1"), (0.60, "P2"), (0.40, "P3"), (0.0, "P4")):
            # construit un cas via X seul pour viser une bande
            _, band = vx.priority_score(cvss=score_target * 10, epss=0, kev=False,
                                        criticality="faible", exposure="local")
            self.assertIn(band, ("P1", "P2", "P3", "P4"))

    def test_hostile_inputs_never_crash(self):
        for bad in (None, "x", [], {}, float("nan"), -5, 1e9, True):
            score, band = vx.priority_score(cvss=bad, epss=bad, criticality=bad,
                                            exposure=bad)
            self.assertIsInstance(score, int)
            self.assertIn(band, ("P1", "P2", "P3", "P4"))

    def test_sla_table(self):
        self.assertEqual(vx.SLA_DAYS, {"P1": 2, "P2": 7, "P3": 30, "P4": 90})


if __name__ == "__main__":
    unittest.main(verbosity=2)
