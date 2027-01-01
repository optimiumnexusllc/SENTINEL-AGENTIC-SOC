#!/usr/bin/env python3
"""Tests de la boucle detection<->validation BAS (sentinel_atomic) — stdlib, sans reseau.

Lancer : python3 -m unittest discover -s content/tests -v
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import sentinel_atomic as atomic  # noqa: E402
import sentinel_detections as det  # noqa: E402


def _cat(*techniques):
    """Catalogue atomic minimal : {technique: {name, tests:[...]}}."""
    return {t: {"name": t, "tests": [{"name": "t", "executor": "sh"}]} for t in techniques}


class TestDetectionValidation(unittest.TestCase):
    def test_validated_when_atomic_exists_for_technique_or_parent(self):
        # T1110 a un atomic direct ; T1003.001 est valide par le parent T1003.
        cat = _cat("T1110", "T1003")
        res = atomic.detection_validation(["T1110", "T1003.001"], cat)
        self.assertEqual(res["validated"], ["T1003.001", "T1110"])
        self.assertEqual(res["unvalidated_detections"], [])
        self.assertEqual(res["validated_count"], 2)

    def test_unvalidated_detection_without_atomic(self):
        # Detection T1486 sans aucun atomic -> non prouvee.
        res = atomic.detection_validation(["T1486"], _cat("T1110"))
        self.assertEqual(res["unvalidated_detections"], ["T1486"])
        self.assertNotIn("T1486", res["validated"])

    def test_untested_emulation_surfaces_blind_spot(self):
        # Un atomic pour T1555 qu'on ne detecte pas -> angle mort revele par le BAS.
        res = atomic.detection_validation(["T1110"], _cat("T1110", "T1555"))
        self.assertIn("T1555", res["untested_emulations"])
        self.assertNotIn("T1110", res["untested_emulations"])

    def test_subtechnique_detection_not_flagged_when_parent_atomic_present(self):
        # atomic parent T1059 couvre une detection sous-technique T1059.001.
        res = atomic.detection_validation(["T1059.001"], _cat("T1059"))
        self.assertEqual(res["validated"], ["T1059.001"])
        self.assertEqual(res["untested_emulations"], [])

    def test_ratio_is_honest_fraction(self):
        res = atomic.detection_validation(["T1110", "T1486"], _cat("T1110"))
        self.assertEqual(res["validated_count"], 1)
        self.assertEqual(res["detections_total"], 2)
        self.assertEqual(res["validation_ratio"], 0.5)

    def test_empty_detections_is_zero_not_crash(self):
        res = atomic.detection_validation([], _cat("T1110"))
        self.assertEqual(res["validation_ratio"], 0.0)
        self.assertEqual(res["validated"], [])

    def test_against_real_detection_catalogue(self):
        # Avec un atomic pour chaque technique detectee, tout est valide (coherence).
        techs = [r["technique"] for r in det.rules()]
        res = atomic.detection_validation(techs, _cat(*techs))
        self.assertEqual(res["unvalidated_detections"], [])
        self.assertEqual(res["validation_ratio"], 1.0)


class TestFormatValidation(unittest.TestCase):
    def test_human_output_reports_ratio_and_gaps(self):
        val = atomic.detection_validation(["T1110.003", "T1078", "T1021"], _cat("T1110"))
        text = atomic.format_validation(val)
        self.assertIn("Posture de validation", text)
        self.assertIn("(33%)", text)  # 1 prouvable sur 3
        # Les detections non prouvees sont nommees, pas masquees.
        self.assertIn("T1078", text)
        self.assertIn("T1021", text)

    def test_human_output_full_coverage_has_no_priority_line(self):
        val = atomic.detection_validation(["T1110"], _cat("T1110"))
        text = atomic.format_validation(val)
        self.assertIn("(100%)", text)
        self.assertNotIn("A outiller en priorite", text)


if __name__ == "__main__":
    unittest.main()
