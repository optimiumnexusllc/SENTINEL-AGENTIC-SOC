#!/usr/bin/env python3
"""Tests de robustesse (fuzz) des parseurs d'entrées NON FIABLES du pack Content.

Objectif : aucune entrée malformée (réponse réseau hostile, JSON tordu, types
inattendus) ne doit provoquer une exception non gérée. Les parseurs doivent
soit ignorer proprement, soit lever une exception documentée (ValueError).

Lancer : python3 -m unittest content/tests/test_fuzz.py -v
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import sentinel_cti_feeds as cti        # noqa: E402
import sentinel_vex as vexgen           # noqa: E402
import sentinel_reg_timer as rt         # noqa: E402
import sentinel_playbooks as pb         # noqa: E402

# Batterie de valeurs hostiles réutilisée partout.
HOSTILE = [
    None, 0, 1, -1, 1.5, True, False, "", "x", "\x00\x01", "é" * 100,
    [], [None], [1, 2], [{}], [{"a": 1}], {}, {"k": "v"},
    {"data": None}, {"data": {}}, {"data": "nope"}, {"data": [None, 1, "s", {}]},
    {"data": [{"ioc": None}]}, {"data": [{"ioc_type": {}, "ioc": []}]},
    {"1": None}, {"1": [None]}, {"1": [{"url": None}]}, {"1": "x"},
    [None, 1, "s", {"ip_address": None}], [{"ip_address": 123}],
    [1, 2, 3], {"weird": object()}, float("nan"), float("inf"),
    # IOC entier (non-str truthy) -> exerce le bras de coercition str(value)
    {"data": [{"ioc_type": "domain", "ioc": 12345}]},
    {"data": [{"ioc_type": "ip:port", "ioc": 99999}]},
]


class TestCTIFuzz(unittest.TestCase):
    def test_parsers_never_crash(self):
        for v in HOSTILE:
            for fn in (cti.parse_threatfox, cti.parse_urlhaus, cti.parse_feodo):
                try:
                    out = fn(v)
                except (ValueError, TypeError) as exc:
                    self.fail(f"{fn.__name__}({v!r}) a levé {type(exc).__name__}: {exc}")
                self.assertIsInstance(out, list, f"{fn.__name__} doit renvoyer une liste")
                for rec in out:
                    self.assertIsInstance(rec, dict)
                    self.assertIn("type", rec)
                    self.assertIn("value", rec)


class TestVEXFuzz(unittest.TestCase):
    def test_build_vex_never_crashes(self):
        for v in HOSTILE:
            vulns = v if isinstance(v, list) else [v]
            try:
                doc = vexgen.build_vex(vulns)
            except (ValueError, TypeError) as exc:
                self.fail(f"build_vex({v!r}) a levé {type(exc).__name__}: {exc}")
            ok, errs = vexgen.validate(doc)
            self.assertTrue(ok, f"VEX invalide pour {v!r}: {errs}")

    def test_priority_robust(self):
        for a in (None, "x", [], {}, float("nan"), -5, 1e9):
            for b in (None, "y", 2, float("inf")):
                rt_p = vexgen.priority(a, b, bool(a))
                self.assertIn(rt_p, ("P1", "P2", "P3", "P4"))


class TestRegTimerFuzz(unittest.TestCase):
    def test_assess_hostile_timestamps(self):
        bad_times = [None, "", "not-a-date", "2026-13-45T99:99:99", "0000",
                     "2026-12-13", 12345, [], {}, "2026-12-13T03:40:00+9999"]
        for ts in bad_times:
            inc = {"aware_at": ts, "flags": {"personal_data_breach": True}}
            try:
                rt.assess(inc, now="2026-12-13T06:00:00Z")
            except (ValueError, TypeError):
                pass   # exception documentée acceptable sur horodatage illisible
            except Exception as exc:  # noqa: BLE001
                self.fail(f"assess(aware_at={ts!r}) a levé {type(exc).__name__}: {exc}")

    def test_notification_md_hostile_evidence(self):
        for ev in (None, "x", 123, [], {"iocs": "notalist"}, {"mitigations": 5},
                   {"personal_data": "x"}):
            inc = {"aware_at": "2026-12-13T03:40:00Z",
                   "flags": {"personal_data_breach": True, "high_risk": True},
                   "evidence": ev}
            try:
                md = rt.render_notification_md(inc)
            except Exception as exc:  # noqa: BLE001
                self.fail(f"render_notification_md(evidence={ev!r}) a levé {exc}")
            self.assertIn("Dossier de notification", md)


class TestPlaybooksFuzz(unittest.TestCase):
    def test_validate_never_crashes(self):
        # inclut des playbooks à liste `phases` malformée (branches de validation ciblées)
        extra = [
            {"id": "x", "name": "n", "severity": "s", "trigger": {}, "phases": [None]},
            {"id": "x", "name": "n", "severity": "s", "trigger": {}, "phases": [{"phase": "X"}]},
            {"id": "x", "name": "n", "severity": "s", "trigger": {}, "phases": [{"phase": "X", "steps": []}]},
        ]
        for v in HOSTILE + extra:
            try:
                ok, errs = pb.validate(v)
            except Exception as exc:  # noqa: BLE001
                self.fail(f"validate({v!r}) a levé {exc}")
            self.assertIsInstance(ok, bool)

    def test_match_hostile(self):
        for g in (None, "x", [1, 2], [None], {}):
            for m in (None, "T", [object()]):
                try:
                    res = pb.match(alert_groups=g if isinstance(g, list) else None,
                                   mitre_ids=m if isinstance(m, list) else None)
                except Exception as exc:  # noqa: BLE001
                    self.fail(f"match({g!r},{m!r}) a levé {exc}")
                self.assertIsInstance(res, list)


if __name__ == "__main__":
    unittest.main(verbosity=2)
