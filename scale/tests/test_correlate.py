import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import sentinel_correlate as corr  # noqa: E402
from sentinel_connectors import _envelope  # noqa: E402

BASE_MS = 1_700_000_000_000
SEC = 1000


def auth_fail(tenant, ip, user, ts_ms, mitre="T1110"):
    """Enveloppe d'echec d'authentification, schema identique aux connecteurs."""
    obs = [{"type": "ip", "value": ip}]
    if user is not None:
        obs.append({"type": "user", "value": user})
    env = _envelope(
        "authentication", severity_id=4, time=None, message="echec",
        feature="test", tenant=tenant, raw={}, mitre=mitre, tactic="TA0006",
        rule_id="authentication_failed",
        device={"hostname": None, "uid": None, "ip": ip}, observables=obs)
    env["time_ms"] = ts_ms
    return env


def spray_events(tenant, ip, n_users, t0=BASE_MS, step=SEC):
    return [auth_fail(tenant, ip, f"user{i}@corp.com", t0 + i * step) for i in range(n_users)]


class TestCredentialAttackCorrelation(unittest.TestCase):
    def test_spraying_many_users_few_attempts(self):
        out = corr.correlate(spray_events("corp", "203.0.113.5", 6))
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1110.003")  # pulverisation
        self.assertEqual(out[0]["tenant"], "corp")
        self.assertEqual(out[0]["metadata"]["product"]["feature"], "Correlation")
        self.assertIn({"type": "ip", "value": "203.0.113.5"}, out[0]["observables"])

    def test_guessing_single_user_many_attempts(self):
        evs = [auth_fail("corp", "203.0.113.6", "bob@corp.com", BASE_MS + i * SEC) for i in range(8)]
        out = corr.correlate(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1110.001")  # devinette

    def test_stuffing_very_broad(self):
        out = corr.correlate(spray_events("corp", "203.0.113.7", 15))
        self.assertTrue(any(d["finding"]["mitre"] == "T1110.004" for d in out))  # bourrage

    def test_below_threshold_is_silent(self):
        self.assertEqual(corr.correlate(spray_events("corp", "203.0.113.8", 3)), [])

    def test_tenant_isolation_no_cross_mixing(self):
        # 3 comptes cote A + 3 cote B depuis la MEME IP : aucun des deux n'atteint le
        # seuil de pulverisation (5). Sans cloisonnement, les 6 l'auraient atteint.
        evs = []
        for i in range(3):
            evs.append(auth_fail("tenant_a", "203.0.113.9", f"a{i}@a.com", BASE_MS + i * SEC))
            evs.append(auth_fail("tenant_b", "203.0.113.9", f"b{i}@b.com", BASE_MS + i * SEC))
        self.assertEqual(corr.correlate(evs), [])

    def test_window_expiry_prunes_old_attempts(self):
        # 6 comptes mais espaces de 2 min => au-dela de la fenetre de 60s, jamais 5
        # comptes simultanes.
        evs = spray_events("corp", "203.0.113.10", 6, step=120 * SEC)
        self.assertEqual(corr.correlate(evs, window_seconds=60), [])

    def test_no_duplicate_within_same_salvo(self):
        # 10 comptes : franchit le seuil une fois, pas une detection par evenement.
        out = corr.correlate(spray_events("corp", "203.0.113.11", 10))
        sprays = [d for d in out if d["finding"]["mitre"] == "T1110.003"]
        self.assertEqual(len(sprays), 1)

    def test_ignores_non_bruteforce_and_missing_source(self):
        det = corr.CredentialAttackDetector()
        # technique differente -> ignore
        self.assertEqual(det.observe(auth_fail("corp", "1.2.3.4", "x@corp.com", BASE_MS, mitre="T1190")), [])
        # pas d'IP -> non correlable (honnete : aucune affirmation)
        no_ip = auth_fail("corp", "1.2.3.4", "x@corp.com", BASE_MS)
        no_ip["observables"] = [o for o in no_ip["observables"] if o["type"] != "ip"]
        no_ip["device"]["ip"] = None
        self.assertEqual(det.observe(no_ip), [])


if __name__ == "__main__":
    unittest.main()
