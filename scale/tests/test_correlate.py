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


def auth_success(tenant, ip, user, ts_ms):
    return auth_fail(tenant, ip, user, ts_ms, mitre="T1078")


class TestAccountCompromise(unittest.TestCase):
    def test_fail_burst_then_success_is_compromise(self):
        det = corr.CredentialAttackDetector()
        out = []
        for i in range(3):  # 3 echecs pour bob...
            out += det.observe(auth_fail("corp", "203.0.113.5", "bob@corp.com", BASE_MS + i * SEC))
        out += det.observe(auth_success("corp", "203.0.113.5", "bob@corp.com", BASE_MS + 4 * SEC))  # ...puis succes
        comp = [d for d in out if d["finding"]["mitre"] == "T1078"]
        self.assertEqual(len(comp), 1)
        self.assertEqual(comp[0]["finding"]["tactic"], "TA0001")
        self.assertIn("compromission probable", comp[0]["message"])

    def test_success_without_fail_burst_is_silent(self):
        det = corr.CredentialAttackDetector()
        det.observe(auth_fail("corp", "203.0.113.5", "bob@corp.com", BASE_MS))  # 1 seul echec
        out = det.observe(auth_success("corp", "203.0.113.5", "bob@corp.com", BASE_MS + SEC))
        self.assertEqual(out, [])

    def test_success_for_other_user_is_not_compromise(self):
        det = corr.CredentialAttackDetector()
        for i in range(3):
            det.observe(auth_fail("corp", "203.0.113.5", "bob@corp.com", BASE_MS + i * SEC))
        # succes pour alice (pas la cible des echecs) -> rien
        out = det.observe(auth_success("corp", "203.0.113.5", "alice@corp.com", BASE_MS + 4 * SEC))
        self.assertEqual(out, [])

    def test_anonymous_success_is_silent(self):
        det = corr.CredentialAttackDetector()
        for i in range(3):
            det.observe(auth_fail("corp", "203.0.113.5", "bob@corp.com", BASE_MS + i * SEC))
        out = det.observe(auth_success("corp", "203.0.113.5", None, BASE_MS + 4 * SEC))
        self.assertEqual(out, [])

    def test_no_duplicate_compromise_for_same_account(self):
        det = corr.CredentialAttackDetector()
        for i in range(3):
            det.observe(auth_fail("corp", "203.0.113.5", "bob@corp.com", BASE_MS + i * SEC))
        first = det.observe(auth_success("corp", "203.0.113.5", "bob@corp.com", BASE_MS + 4 * SEC))
        again = det.observe(auth_success("corp", "203.0.113.5", "bob@corp.com", BASE_MS + 5 * SEC))
        self.assertEqual(len(first), 1)
        self.assertEqual(again, [])


def access_success(tenant, host, ts_ms, ip="10.0.0.9"):
    """Marqueur d'acces : succes d'auth (T1078) sur un hote donne."""
    env = _envelope(
        "authentication", severity_id=6, time=None, message="succes",
        feature="test", tenant=tenant, raw={}, mitre="T1078", tactic="TA0001",
        rule_id="authentication_success",
        device={"hostname": host, "uid": None, "ip": ip},
        observables=[{"type": "host", "value": host}, {"type": "ip", "value": ip}])
    env["time_ms"] = ts_ms
    return env


def egress(tenant, host, bytes_out, ts_ms, field="bytes_out"):
    """Evenement reseau portant un volume sortant (champ configurable)."""
    env = _envelope(
        "network", severity_id=4, time=None, message="flux", feature="test",
        tenant=tenant, raw={field: bytes_out}, mitre="T1048", tactic="TA0010",
        rule_id="network", device={"hostname": host, "uid": None, "ip": None},
        observables=[{"type": "host", "value": host}])
    env["time_ms"] = ts_ms
    return env


class TestExfiltrationCorrelation(unittest.TestCase):
    MB = 1_000_000

    def test_access_then_large_egress_is_exfiltration(self):
        evs = [
            access_success("corp", "web01", BASE_MS),
            egress("corp", "web01", 3 * self.MB, BASE_MS + 2 * SEC),
            egress("corp", "web01", 4 * self.MB, BASE_MS + 4 * SEC),  # cumul 7 Mo > 5
        ]
        out = corr.correlate_exfil(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1041")
        self.assertEqual(out[0]["finding"]["tactic"], "TA0010")
        self.assertEqual(out[0]["metadata"]["product"]["feature"], "Correlation")
        self.assertIn({"type": "host", "value": "web01"}, out[0]["observables"])

    def test_large_egress_without_prior_access_is_silent(self):
        # Gros volume sortant mais aucun acces prealable : sauvegarde legitime possible.
        evs = [egress("corp", "web01", 50 * self.MB, BASE_MS)]
        self.assertEqual(corr.correlate_exfil(evs), [])

    def test_access_with_small_egress_is_silent(self):
        evs = [access_success("corp", "web01", BASE_MS),
               egress("corp", "web01", 100_000, BASE_MS + SEC)]  # 0.1 Mo < seuil
        self.assertEqual(corr.correlate_exfil(evs), [])

    def test_egress_outside_window_does_not_correlate(self):
        evs = [access_success("corp", "web01", BASE_MS),
               egress("corp", "web01", 9 * self.MB, BASE_MS + 10_000 * SEC)]  # bien apres
        self.assertEqual(corr.correlate_exfil(evs, window_seconds=600), [])

    def test_tenant_isolation_access_and_egress_must_share_tenant(self):
        # Acces cote A, egress cote B : aucun des deux n'a les DEUX signaux.
        evs = [access_success("tenant_a", "web01", BASE_MS),
               egress("tenant_b", "web01", 9 * self.MB, BASE_MS + SEC)]
        self.assertEqual(corr.correlate_exfil(evs), [])

    def test_different_host_does_not_correlate(self):
        evs = [access_success("corp", "web01", BASE_MS),
               egress("corp", "db99", 9 * self.MB, BASE_MS + SEC)]
        self.assertEqual(corr.correlate_exfil(evs), [])

    def test_no_duplicate_within_same_salvo(self):
        evs = [access_success("corp", "web01", BASE_MS)]
        evs += [egress("corp", "web01", 2 * self.MB, BASE_MS + i * SEC) for i in range(1, 6)]
        out = corr.correlate_exfil(evs)
        self.assertEqual(len([d for d in out if d["finding"]["mitre"] == "T1041"]), 1)

    def test_boolean_bytes_field_is_not_a_volume(self):
        # `True` ne doit jamais etre compte comme des octets (bool sous-type d'int).
        evs = [access_success("corp", "web01", BASE_MS),
               egress("corp", "web01", True, BASE_MS + SEC, field="bytes_out")]
        self.assertEqual(corr.correlate_exfil(evs), [])

    def test_outbound_direction_bytes_counted(self):
        env_acc = access_success("corp", "web01", BASE_MS)
        env_eg = _envelope(
            "network", severity_id=4, time=None, message="flux", feature="test",
            tenant="corp", raw={"direction": "outbound", "bytes": 8_000_000},
            mitre="T1048", tactic="TA0010", rule_id="network",
            device={"hostname": "web01", "uid": None, "ip": None},
            observables=[{"type": "host", "value": "web01"}])
        env_eg["time_ms"] = BASE_MS + SEC
        out = corr.correlate_exfil([env_acc, env_eg])
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1041")


def file_change(tenant, host, path, ts_ms, action="modified"):
    """Evenement fichier denotant une modification (action configurable)."""
    env = _envelope(
        "file", severity_id=4, time=None, message="fim", feature="test",
        tenant=tenant, raw={"action": action}, mitre=None, tactic=None, rule_id="syscheck",
        device={"hostname": host, "uid": None, "ip": None},
        observables=[{"type": "file", "value": path}])
    env["time_ms"] = ts_ms
    return env


class TestRansomwareCorrelation(unittest.TestCase):
    THRESHOLD = 50

    def _mass(self, tenant, host, n, base=BASE_MS):
        return [file_change(tenant, host, f"/srv/share/doc_{i}.xlsx", base + i) for i in range(n)]

    def test_mass_file_modification_is_ransomware(self):
        out = corr.correlate_ransomware(self._mass("corp", "fs01", self.THRESHOLD))
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1486")
        self.assertEqual(out[0]["finding"]["tactic"], "TA0040")
        self.assertEqual(out[0]["metadata"]["product"]["feature"], "Correlation")
        self.assertIn({"type": "host", "value": "fs01"}, out[0]["observables"])

    def test_below_threshold_is_silent(self):
        out = corr.correlate_ransomware(self._mass("corp", "fs01", self.THRESHOLD - 1))
        self.assertEqual(out, [])

    def test_same_file_touched_repeatedly_is_not_mass(self):
        # 60 evenements mais UN seul fichier distinct : pas un chiffrement de masse.
        evs = [file_change("corp", "fs01", "/srv/share/doc.xlsx", BASE_MS + i) for i in range(60)]
        self.assertEqual(corr.correlate_ransomware(evs), [])

    def test_non_change_action_ignored(self):
        # Lectures (pas de modification) -> jamais un rancongiciel.
        evs = [file_change("corp", "fs01", f"/f/{i}", BASE_MS + i, action="read") for i in range(self.THRESHOLD)]
        self.assertEqual(corr.correlate_ransomware(evs), [])

    def test_tenant_isolation(self):
        # Fichiers repartis sur deux tenants : aucun n'atteint le seuil.
        evs = self._mass("tenant_a", "fs01", self.THRESHOLD) + self._mass("tenant_b", "fs01", self.THRESHOLD - 1)
        out = corr.correlate_ransomware(evs)
        self.assertEqual(len(out), 1)  # seul tenant_a atteint le seuil

    def test_spread_outside_window_does_not_trigger(self):
        evs = [file_change("corp", "fs01", f"/f/{i}", BASE_MS + i * 10_000) for i in range(self.THRESHOLD)]
        self.assertEqual(corr.correlate_ransomware(evs, window_seconds=120), [])

    def test_no_duplicate_within_same_salvo(self):
        evs = self._mass("corp", "fs01", self.THRESHOLD + 20)
        out = corr.correlate_ransomware(evs)
        self.assertEqual(len([d for d in out if d["finding"]["mitre"] == "T1486"]), 1)


def process_cmd(tenant, host, command, ts_ms):
    """Evenement process portant une ligne de commande."""
    env = _envelope(
        "process", severity_id=4, time=None, message="proc", feature="test",
        tenant=tenant, raw={"command": command}, mitre=None, tactic=None, rule_id="exec",
        device={"hostname": host, "uid": None, "ip": None},
        observables=[{"type": "host", "value": host}])
    env["time_ms"] = ts_ms
    return env


class TestRestorationInhibitionCorrelation(unittest.TestCase):
    def test_vssadmin_delete_shadows_is_t1490(self):
        evs = [process_cmd("corp", "fs01", "vssadmin.exe Delete Shadows /All /Quiet", BASE_MS)]
        out = corr.correlate_restoration_inhibition(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1490")
        self.assertEqual(out[0]["finding"]["tactic"], "TA0040")
        self.assertIn({"type": "host", "value": "fs01"}, out[0]["observables"])

    def test_wbadmin_and_bcdedit_also_match(self):
        self.assertEqual(len(corr.correlate_restoration_inhibition(
            [process_cmd("corp", "h", "wbadmin delete catalog -quiet", BASE_MS)])), 1)
        self.assertEqual(len(corr.correlate_restoration_inhibition(
            [process_cmd("corp", "h", "bcdedit /set {default} recoveryenabled No", BASE_MS)])), 1)

    def test_benign_list_command_is_silent(self):
        # Inventaire legitime, pas une suppression -> aucune detection.
        evs = [process_cmd("corp", "fs01", "vssadmin list shadows", BASE_MS)]
        self.assertEqual(corr.correlate_restoration_inhibition(evs), [])

    def test_no_command_is_silent(self):
        env = _envelope("process", severity_id=4, time=None, message="p", feature="test",
                        tenant="corp", raw={}, mitre=None, tactic=None, rule_id="exec",
                        device={"hostname": "fs01", "uid": None, "ip": None},
                        observables=[{"type": "host", "value": "fs01"}])
        env["time_ms"] = BASE_MS
        self.assertEqual(corr.correlate_restoration_inhibition([env]), [])

    def test_antiflood_one_per_window_per_host(self):
        evs = [process_cmd("corp", "fs01", "vssadmin delete shadows", BASE_MS + i * 1000) for i in range(5)]
        out = corr.correlate_restoration_inhibition(evs)
        self.assertEqual(len(out), 1)  # une seule dans la fenetre anti-flood

    def test_tenant_and_host_isolation(self):
        evs = [process_cmd("tenant_a", "h1", "vssadmin delete shadows", BASE_MS),
               process_cmd("tenant_b", "h2", "vssadmin delete shadows", BASE_MS)]
        out = corr.correlate_restoration_inhibition(evs)
        self.assertEqual(len(out), 2)  # cles distinctes -> deux detections

    def test_nested_process_command_line(self):
        env = _envelope("process", severity_id=4, time=None, message="p", feature="test",
                        tenant="corp", raw={"process": {"command_line": "wmic shadowcopy delete"}},
                        mitre=None, tactic=None, rule_id="exec",
                        device={"hostname": "fs01", "uid": None, "ip": None},
                        observables=[{"type": "host", "value": "fs01"}])
        env["time_ms"] = BASE_MS
        self.assertEqual(len(corr.correlate_restoration_inhibition([env])), 1)


def account_create(tenant, account, ts_ms, mitre="T1136"):
    """Evenement de creation/manipulation de compte."""
    env = _envelope(
        "authentication", severity_id=4, time=None, message="create", feature="test",
        tenant=tenant, raw={}, mitre=mitre, tactic="TA0003", rule_id="authentication",
        device={"hostname": None, "uid": None, "ip": None},
        observables=[{"type": "user", "value": account}])
    env["time_ms"] = ts_ms
    return env


def escalation(tenant, account, ts_ms, mitre="T1068"):
    """Evenement d'elevation de privileges."""
    env = _envelope(
        "process", severity_id=5, time=None, message="escalate", feature="test",
        tenant=tenant, raw={}, mitre=mitre, tactic="TA0004", rule_id="exploit",
        device={"hostname": "h1", "uid": None, "ip": None},
        observables=[{"type": "user", "value": account}])
    env["time_ms"] = ts_ms
    return env


class TestPrivilegeChainCorrelation(unittest.TestCase):
    def test_create_then_escalate_same_account_is_chain(self):
        evs = [account_create("corp", "svc_backup", BASE_MS),
               escalation("corp", "svc_backup", BASE_MS + 60 * SEC)]
        out = corr.correlate_privilege_chain(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1068")
        self.assertEqual(out[0]["finding"]["tactic"], "TA0004")
        self.assertIn({"type": "user", "value": "svc_backup"}, out[0]["observables"])

    def test_derived_technique_follows_the_escalation(self):
        evs = [account_create("corp", "u1", BASE_MS),
               escalation("corp", "u1", BASE_MS + SEC, mitre="T1548")]
        out = corr.correlate_privilege_chain(evs)
        self.assertEqual(out[0]["finding"]["mitre"], "T1548")

    def test_escalation_without_creation_is_silent(self):
        self.assertEqual(corr.correlate_privilege_chain([escalation("corp", "u1", BASE_MS)]), [])

    def test_creation_without_escalation_is_silent(self):
        self.assertEqual(corr.correlate_privilege_chain([account_create("corp", "u1", BASE_MS)]), [])

    def test_different_account_does_not_chain(self):
        evs = [account_create("corp", "u1", BASE_MS), escalation("corp", "u2", BASE_MS + SEC)]
        self.assertEqual(corr.correlate_privilege_chain(evs), [])

    def test_tenant_isolation(self):
        evs = [account_create("tenant_a", "u1", BASE_MS), escalation("tenant_b", "u1", BASE_MS + SEC)]
        self.assertEqual(corr.correlate_privilege_chain(evs), [])

    def test_escalation_outside_window_does_not_chain(self):
        evs = [account_create("corp", "u1", BASE_MS),
               escalation("corp", "u1", BASE_MS + 10_000 * SEC)]
        self.assertEqual(corr.correlate_privilege_chain(evs, window_seconds=1800), [])

    def test_no_duplicate_within_same_salvo(self):
        evs = [account_create("corp", "u1", BASE_MS)]
        evs += [escalation("corp", "u1", BASE_MS + i * SEC) for i in range(1, 5)]
        out = corr.correlate_privilege_chain(evs)
        self.assertEqual(len([d for d in out if d["finding"]["mitre"] == "T1068"]), 1)

    def test_escalation_by_tactic_also_matches(self):
        # Une elevation identifiee par la tactique TA0004 (technique hors liste) compte.
        evs = [account_create("corp", "u1", BASE_MS, mitre="T1098"),
               escalation("corp", "u1", BASE_MS + SEC, mitre="T1134")]
        out = corr.correlate_privilege_chain(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1068")  # defaut quand hors liste


def remote_login(tenant, account, host, ts_ms, mitre="T1021"):
    """Connexion a distance (service distant) d'un compte vers un hote cible."""
    env = _envelope(
        "authentication", severity_id=4, time=None, message="login", feature="test",
        tenant=tenant, raw={}, mitre=mitre, tactic="TA0008", rule_id="authentication_success",
        device={"hostname": host, "uid": None, "ip": None},
        observables=[{"type": "user", "value": account}])
    env["time_ms"] = ts_ms
    return env


class TestLateralMovementCorrelation(unittest.TestCase):
    MIN = 3

    def test_fanout_to_distinct_hosts_is_lateral(self):
        evs = [remote_login("corp", "jdoe", f"srv{i}", BASE_MS + i * SEC) for i in range(self.MIN)]
        out = corr.correlate_lateral(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1021")
        self.assertEqual(out[0]["finding"]["tactic"], "TA0008")
        self.assertIn({"type": "user", "value": "jdoe"}, out[0]["observables"])

    def test_below_threshold_is_silent(self):
        evs = [remote_login("corp", "jdoe", f"srv{i}", BASE_MS + i * SEC) for i in range(self.MIN - 1)]
        self.assertEqual(corr.correlate_lateral(evs), [])

    def test_same_host_repeated_is_not_lateral(self):
        evs = [remote_login("corp", "jdoe", "srv1", BASE_MS + i * SEC) for i in range(6)]
        self.assertEqual(corr.correlate_lateral(evs), [])

    def test_subtechnique_rdp_counts(self):
        evs = [remote_login("corp", "jdoe", f"srv{i}", BASE_MS + i * SEC, mitre="T1021.001")
               for i in range(self.MIN)]
        self.assertEqual(len(corr.correlate_lateral(evs)), 1)

    def test_distinct_accounts_do_not_merge(self):
        # Chaque compte atteint moins d'hotes que le seuil : rien.
        evs = [remote_login("corp", "a", "s1", BASE_MS), remote_login("corp", "b", "s2", BASE_MS + SEC),
               remote_login("corp", "c", "s3", BASE_MS + 2 * SEC)]
        self.assertEqual(corr.correlate_lateral(evs), [])

    def test_tenant_isolation(self):
        evs = [remote_login("tenant_a", "jdoe", "s1", BASE_MS),
               remote_login("tenant_b", "jdoe", "s2", BASE_MS + SEC),
               remote_login("tenant_a", "jdoe", "s3", BASE_MS + 2 * SEC)]
        self.assertEqual(corr.correlate_lateral(evs), [])  # A atteint 2 hotes, B 1

    def test_spread_outside_window_does_not_trigger(self):
        evs = [remote_login("corp", "jdoe", f"srv{i}", BASE_MS + i * 1000 * SEC) for i in range(self.MIN)]
        self.assertEqual(corr.correlate_lateral(evs, window_seconds=300), [])

    def test_no_duplicate_within_same_salvo(self):
        evs = [remote_login("corp", "jdoe", f"srv{i}", BASE_MS + i * SEC) for i in range(self.MIN + 3)]
        out = corr.correlate_lateral(evs)
        self.assertEqual(len([d for d in out if d["finding"]["mitre"] == "T1021"]), 1)


class TestDefenseEvasionCorrelation(unittest.TestCase):
    def test_two_distinct_actions_is_t1562(self):
        # Pare-feu coupe PUIS audit arrete sur le meme hote -> aveuglement du SOC.
        evs = [process_cmd("corp", "web01", "ufw disable", BASE_MS),
               process_cmd("corp", "web01", "systemctl stop auditd", BASE_MS + SEC)]
        out = corr.correlate_defense_evasion(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1562")
        self.assertEqual(out[0]["finding"]["tactic"], "TA0005")
        self.assertIn({"type": "host", "value": "web01"}, out[0]["observables"])

    def test_single_action_is_silent(self):
        # Une coupure isolee peut relever d'une operation legitime.
        evs = [process_cmd("corp", "web01", "ufw disable", BASE_MS)]
        self.assertEqual(corr.correlate_defense_evasion(evs), [])

    def test_same_action_repeated_is_not_enough(self):
        # Deux variantes de la MEME action (audit) ne comptent qu'une.
        evs = [process_cmd("corp", "web01", "systemctl stop auditd", BASE_MS),
               process_cmd("corp", "web01", "service auditd stop", BASE_MS + SEC)]
        self.assertEqual(corr.correlate_defense_evasion(evs), [])

    def test_benign_command_is_silent(self):
        evs = [process_cmd("corp", "web01", "ufw status verbose", BASE_MS),
               process_cmd("corp", "web01", "systemctl status auditd", BASE_MS + SEC)]
        self.assertEqual(corr.correlate_defense_evasion(evs), [])

    def test_distinct_hosts_do_not_merge(self):
        # Une action distincte par hote : aucun hote n'atteint le seuil.
        evs = [process_cmd("corp", "h1", "ufw disable", BASE_MS),
               process_cmd("corp", "h2", "setenforce 0", BASE_MS + SEC)]
        self.assertEqual(corr.correlate_defense_evasion(evs), [])

    def test_tenant_isolation(self):
        evs = [process_cmd("tenant_a", "h", "ufw disable", BASE_MS),
               process_cmd("tenant_b", "h", "setenforce 0", BASE_MS + SEC)]
        self.assertEqual(corr.correlate_defense_evasion(evs), [])

    def test_spread_outside_window_does_not_trigger(self):
        evs = [process_cmd("corp", "web01", "ufw disable", BASE_MS),
               process_cmd("corp", "web01", "setenforce 0", BASE_MS + 1000 * SEC)]
        self.assertEqual(corr.correlate_defense_evasion(evs, window_seconds=300), [])

    def test_no_duplicate_within_same_salvo(self):
        evs = [process_cmd("corp", "web01", "ufw disable", BASE_MS),
               process_cmd("corp", "web01", "setenforce 0", BASE_MS + SEC),
               process_cmd("corp", "web01", "wevtutil cl Security", BASE_MS + 2 * SEC)]
        out = corr.correlate_defense_evasion(evs)
        self.assertEqual(len([d for d in out if d["finding"]["mitre"] == "T1562"]), 1)

    def test_log_wipe_and_edr_stop_counts(self):
        evs = [process_cmd("corp", "ep5", "rm -rf /var/log/audit", BASE_MS),
               process_cmd("corp", "ep5", "systemctl stop falcon-sensor", BASE_MS + SEC)]
        out = corr.correlate_defense_evasion(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1562")


def exec_event(tenant, host, ts_ms, mitre="T1059", command=None):
    """Evenement d'execution (interpreteur / execution de code)."""
    env = _envelope(
        "process", severity_id=4, time=None, message="exec", feature="test",
        tenant=tenant, raw={"command": command} if command else {}, mitre=mitre,
        tactic="TA0002", rule_id="execution",
        device={"hostname": host, "uid": None, "ip": None},
        observables=[{"type": "host", "value": host}])
    env["time_ms"] = ts_ms
    return env


def persist_event(tenant, host, ts_ms, mitre="T1053", command=None):
    """Evenement de persistance (tache planifiee / service / cle Run / cron)."""
    env = _envelope(
        "process", severity_id=4, time=None, message="persist", feature="test",
        tenant=tenant, raw={"command": command} if command else {}, mitre=mitre,
        tactic="TA0003", rule_id="persistence",
        device={"hostname": host, "uid": None, "ip": None},
        observables=[{"type": "host", "value": host}])
    env["time_ms"] = ts_ms
    return env


class TestFootholdCorrelation(unittest.TestCase):
    def test_execution_then_persistence_is_foothold(self):
        evs = [exec_event("corp", "web01", BASE_MS),
               persist_event("corp", "web01", BASE_MS + SEC)]
        out = corr.correlate_foothold(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["tactic"], "TA0003")
        self.assertEqual(out[0]["finding"]["mitre"], "T1053")
        self.assertIn({"type": "host", "value": "web01"}, out[0]["observables"])

    def test_persistence_without_prior_execution_is_silent(self):
        evs = [persist_event("corp", "web01", BASE_MS)]
        self.assertEqual(corr.correlate_foothold(evs), [])

    def test_execution_without_persistence_is_silent(self):
        evs = [exec_event("corp", "web01", BASE_MS), exec_event("corp", "web01", BASE_MS + SEC)]
        self.assertEqual(corr.correlate_foothold(evs), [])

    def test_recognised_by_command_when_no_mitre(self):
        # Interpreteur puis tache planifiee, reconnus par la commande seule.
        evs = [exec_event("corp", "ep5", BASE_MS, mitre=None, command="powershell -enc ZQBj"),
               persist_event("corp", "ep5", BASE_MS + SEC, mitre=None, command="schtasks /create /tn x /tr c:/m.exe")]
        self.assertEqual(len(corr.correlate_foothold(evs)), 1)

    def test_distinct_hosts_do_not_chain(self):
        evs = [exec_event("corp", "h1", BASE_MS), persist_event("corp", "h2", BASE_MS + SEC)]
        self.assertEqual(corr.correlate_foothold(evs), [])

    def test_tenant_isolation(self):
        evs = [exec_event("tenant_a", "h", BASE_MS), persist_event("tenant_b", "h", BASE_MS + SEC)]
        self.assertEqual(corr.correlate_foothold(evs), [])

    def test_persistence_outside_window_does_not_chain(self):
        evs = [exec_event("corp", "web01", BASE_MS),
               persist_event("corp", "web01", BASE_MS + 100000 * SEC)]
        self.assertEqual(corr.correlate_foothold(evs, window_seconds=1800), [])

    def test_no_duplicate_within_same_salvo(self):
        evs = [exec_event("corp", "web01", BASE_MS),
               persist_event("corp", "web01", BASE_MS + SEC),
               persist_event("corp", "web01", BASE_MS + 2 * SEC)]
        out = corr.correlate_foothold(evs)
        self.assertEqual(len(out), 1)


class TestCorrelateBus(unittest.TestCase):
    """Boucle du bus : events.<tenant> -> correle -> detections.<tenant>."""

    def setUp(self):
        import tempfile
        import sentinel_bus
        self._tmp = tempfile.mkdtemp(prefix="vigie-bus-")
        self.bus = sentinel_bus.Bus(cfg={"BUS_DIR": self._tmp, "BUS_BACKEND": "file"})

    def tearDown(self):
        import shutil
        shutil.rmtree(self._tmp, ignore_errors=True)

    def _publish_spray(self, tenant, ip, n_users):
        for ev in spray_events(tenant, ip, n_users):
            self.bus.publish(corr.EVENTS_TOPIC, ev, tenant=tenant)

    def test_publishes_derived_detections_per_tenant(self):
        self._publish_spray("corp", "203.0.113.5", 6)
        published = corr.correlate_bus(self.bus)
        self.assertEqual(published, {"corp": 1})
        # La detection est bien sur detections.corp, avec la sous-technique.
        recs = self.bus.backend.read("detections.corp")
        self.assertEqual(len(recs), 1)
        self.assertEqual(recs[0][1]["v"]["finding"]["mitre"], "T1110.003")

    def test_tenant_isolation_on_the_bus(self):
        self._publish_spray("tenant_a", "203.0.113.9", 6)
        self._publish_spray("tenant_b", "203.0.113.9", 2)  # sous le seuil
        published = corr.correlate_bus(self.bus)
        self.assertEqual(published, {"tenant_a": 1})
        self.assertNotIn("detections.tenant_b", self.bus.topics())

    def test_idempotent_offsets_no_reprocess(self):
        self._publish_spray("corp", "203.0.113.5", 6)
        self.assertEqual(corr.correlate_bus(self.bus), {"corp": 1})
        # Deuxieme passage : offset commite -> rien de neuf a traiter.
        self.assertEqual(corr.correlate_bus(self.bus), {})

    def test_ignores_dlq_and_non_events_topics(self):
        self.bus.publish("detections", {"x": 1}, tenant="corp")      # topic de sortie
        self.bus.dead_letter("events.corp", {"bad": 1}, "parse")      # DLQ
        self.assertEqual(corr.correlate_bus(self.bus), {})

    def test_exfiltration_detected_on_the_bus(self):
        # Acces puis gros egress sur le meme hote -> T1041 publie sur detections.corp.
        self.bus.publish(corr.EVENTS_TOPIC, access_success("corp", "web01", BASE_MS), tenant="corp")
        self.bus.publish(corr.EVENTS_TOPIC, egress("corp", "web01", 9_000_000, BASE_MS + SEC), tenant="corp")
        published = corr.correlate_bus(self.bus)
        self.assertEqual(published, {"corp": 1})
        recs = self.bus.backend.read("detections.corp")
        self.assertEqual(recs[0][1]["v"]["finding"]["mitre"], "T1041")

    def test_ransomware_detected_on_the_bus(self):
        # 50 fichiers distincts modifies sur le meme hote -> T1486 publie.
        for i in range(50):
            self.bus.publish(corr.EVENTS_TOPIC, file_change("corp", "fs01", f"/s/{i}", BASE_MS + i), tenant="corp")
        published = corr.correlate_bus(self.bus)
        self.assertEqual(published, {"corp": 1})
        recs = self.bus.backend.read("detections.corp")
        self.assertEqual(recs[0][1]["v"]["finding"]["mitre"], "T1486")

    def test_restoration_inhibition_detected_on_the_bus(self):
        # Suppression de cliches -> T1490 publie sur detections.corp.
        self.bus.publish(corr.EVENTS_TOPIC, process_cmd("corp", "fs01", "vssadmin delete shadows /all", BASE_MS), tenant="corp")
        published = corr.correlate_bus(self.bus)
        self.assertEqual(published, {"corp": 1})
        recs = self.bus.backend.read("detections.corp")
        self.assertEqual(recs[0][1]["v"]["finding"]["mitre"], "T1490")

    def test_privilege_chain_detected_on_the_bus(self):
        # Compte cree puis eleve sur le meme compte -> T1068 publie.
        self.bus.publish(corr.EVENTS_TOPIC, account_create("corp", "svc_x", BASE_MS), tenant="corp")
        self.bus.publish(corr.EVENTS_TOPIC, escalation("corp", "svc_x", BASE_MS + SEC), tenant="corp")
        published = corr.correlate_bus(self.bus)
        self.assertEqual(published, {"corp": 1})
        recs = self.bus.backend.read("detections.corp")
        self.assertEqual(recs[0][1]["v"]["finding"]["mitre"], "T1068")

    def test_lateral_movement_detected_on_the_bus(self):
        # Un compte -> 3 hotes distincts -> T1021 publie.
        for i in range(3):
            self.bus.publish(corr.EVENTS_TOPIC, remote_login("corp", "jdoe", f"srv{i}", BASE_MS + i * SEC), tenant="corp")
        published = corr.correlate_bus(self.bus)
        self.assertEqual(published, {"corp": 1})
        recs = self.bus.backend.read("detections.corp")
        self.assertEqual(recs[0][1]["v"]["finding"]["mitre"], "T1021")

    def test_defense_evasion_detected_on_the_bus(self):
        # Deux actions distinctes d'alteration des defenses sur le meme hote -> T1562 publie.
        self.bus.publish(corr.EVENTS_TOPIC, process_cmd("corp", "web01", "ufw disable", BASE_MS), tenant="corp")
        self.bus.publish(corr.EVENTS_TOPIC, process_cmd("corp", "web01", "systemctl stop auditd", BASE_MS + SEC), tenant="corp")
        published = corr.correlate_bus(self.bus)
        self.assertEqual(published, {"corp": 1})
        recs = self.bus.backend.read("detections.corp")
        self.assertEqual(recs[0][1]["v"]["finding"]["mitre"], "T1562")

    def test_foothold_detected_on_the_bus(self):
        # Execution puis persistance sur le meme hote -> chaine TA0003 publiee.
        self.bus.publish(corr.EVENTS_TOPIC, process_cmd("corp", "web01", "powershell -enc AAAA", BASE_MS), tenant="corp")
        self.bus.publish(corr.EVENTS_TOPIC, process_cmd("corp", "web01", "schtasks /create /tn x /tr c:/m.exe", BASE_MS + SEC), tenant="corp")
        published = corr.correlate_bus(self.bus)
        self.assertEqual(published, {"corp": 1})
        recs = self.bus.backend.read("detections.corp")
        self.assertEqual(recs[0][1]["v"]["finding"]["tactic"], "TA0003")


class TestTemporalBoundsAndPersistence(unittest.TestCase):
    """Chaque enveloppe de correlation porte des bornes HONNETES (first_seen/last_seen/
    span_seconds), et `chain_persistence` les agrege en un indicateur de persistance."""

    def test_envelope_carries_window_bounds(self):
        # 6 echecs : la pulverisation se declenche au 5e compte (seuil 5), tous en fenetre.
        # first_seen = 1er signal (BASE), last_seen = signal declencheur (BASE + 4s).
        out = corr.correlate(spray_events("corp", "203.0.113.20", 6))
        self.assertEqual(len(out), 1)
        raw = out[0]["raw"]
        self.assertEqual(raw["first_seen"], BASE_MS)
        self.assertEqual(raw["last_seen"], BASE_MS + 4 * SEC)
        self.assertEqual(raw["span_seconds"], 4)

    def test_bounds_never_negative_and_single_event_span_zero(self):
        # Inhibition de restauration : signature mono-evenement -> first == last, span 0.
        env = process_cmd("corp", "srv1", "vssadmin delete shadows /all", BASE_MS)
        out = corr.correlate_restoration_inhibition([env])
        self.assertEqual(len(out), 1)
        raw = out[0]["raw"]
        self.assertEqual(raw["first_seen"], raw["last_seen"])
        self.assertEqual(raw["span_seconds"], 0)

    def test_chain_persistence_aggregates_across_bursts(self):
        # Deux salves de pulverisation espacees d'une heure (deux IP distinctes -> deux
        # enveloppes), meme (tenant, motif) : la persistance couvre l'intervalle complet.
        hour = 3_600_000
        burst1 = spray_events("corp", "203.0.113.21", 6, t0=BASE_MS)
        burst2 = spray_events("corp", "203.0.113.22", 6, t0=BASE_MS + hour)
        out = corr.correlate(burst1 + burst2)
        self.assertEqual(len(out), 2)
        summary = corr.chain_persistence(out)
        self.assertEqual(len(summary), 1)
        row = summary[0]
        self.assertEqual(row["tenant"], "corp")
        self.assertEqual(row["count"], 2)
        self.assertEqual(row["first_seen"], BASE_MS)
        self.assertEqual(row["last_seen"], BASE_MS + hour + 4 * SEC)
        self.assertEqual(row["active_seconds"], (hour + 4 * SEC) // SEC)

    def test_chain_persistence_ignores_envelopes_without_bounds(self):
        # Une enveloppe brute (non correlee) sans first_seen/last_seen est ignoree.
        plain = _envelope(
            "authentication", severity_id=4, time=None, message="brut", feature="test",
            tenant="corp", raw={"pattern": "autre"}, mitre="T1110", tactic="TA0006",
            rule_id="authentication_failed", device={"hostname": None, "uid": None, "ip": None})
        plain["time_ms"] = BASE_MS
        self.assertEqual(corr.chain_persistence([plain]), [])

    def test_chain_persistence_separates_tenants(self):
        a = corr.correlate(spray_events("corpa", "203.0.113.22", 6))
        b = corr.correlate(spray_events("corpb", "203.0.113.22", 6))
        summary = corr.chain_persistence(a + b)
        self.assertEqual({r["tenant"] for r in summary}, {"corpa", "corpb"})


def _detection(tenant, host, tactic, mitre, first_ms, last_ms):
    """Enveloppe de detection minimale pour kill_chain_progression (tactique + hote + bornes)."""
    env = _envelope(
        "alert", severity_id=8, time=None, message=f"{tactic} sur {host}", feature="test",
        tenant=tenant, raw={"host": host, "first_seen": first_ms, "last_seen": last_ms},
        mitre=mitre, tactic=tactic, rule_id="test",
        device={"hostname": host, "uid": None, "ip": None})
    return env


class TestKillChainProgression(unittest.TestCase):
    """kill_chain_progression mesure la LARGEUR (tactiques distinctes par hote), complement
    de chain_persistence (duree). Trois tactiques distinctes sur un meme hote = campagne
    multi-etapes."""

    def test_multi_stage_host_flagged(self):
        evs = [
            _detection("corp", "srv1", "TA0001", "T1078", BASE_MS, BASE_MS),
            _detection("corp", "srv1", "TA0004", "T1068", BASE_MS + SEC, BASE_MS + SEC),
            _detection("corp", "srv1", "TA0008", "T1021", BASE_MS + 2 * SEC, BASE_MS + 2 * SEC),
        ]
        rows = corr.kill_chain_progression(evs)
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row["stage_count"], 3)
        self.assertTrue(row["multi_stage"])
        self.assertEqual(row["tactics"], ["TA0001", "TA0004", "TA0008"])
        self.assertEqual(row["techniques"], ["T1021", "T1068", "T1078"])
        self.assertEqual(row["span_seconds"], 2)

    def test_two_tactics_below_threshold(self):
        evs = [
            _detection("corp", "srv2", "TA0001", "T1078", BASE_MS, BASE_MS),
            _detection("corp", "srv2", "TA0004", "T1068", BASE_MS + SEC, BASE_MS + SEC),
        ]
        rows = corr.kill_chain_progression(evs)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["stage_count"], 2)
        self.assertFalse(rows[0]["multi_stage"])

    def test_repeated_same_tactic_counts_once(self):
        # Deux declenchements de la MEME tactique sur l'hote ne comptent qu'une etape.
        evs = [
            _detection("corp", "srv3", "TA0006", "T1110", BASE_MS, BASE_MS),
            _detection("corp", "srv3", "TA0006", "T1003", BASE_MS + SEC, BASE_MS + SEC),
        ]
        rows = corr.kill_chain_progression(evs)
        self.assertEqual(rows[0]["stage_count"], 1)
        self.assertEqual(rows[0]["count"], 2)
        self.assertEqual(rows[0]["techniques"], ["T1003", "T1110"])

    def test_separates_tenants_same_host_name(self):
        evs = [
            _detection("ta", "host", "TA0001", "T1078", BASE_MS, BASE_MS),
            _detection("ta", "host", "TA0004", "T1068", BASE_MS, BASE_MS),
            _detection("ta", "host", "TA0008", "T1021", BASE_MS, BASE_MS),
            _detection("tb", "host", "TA0001", "T1078", BASE_MS, BASE_MS),
        ]
        rows = corr.kill_chain_progression(evs)
        by = {(r["tenant"], r["host"]): r for r in rows}
        self.assertEqual(by[("ta", "host")]["stage_count"], 3)
        self.assertEqual(by[("tb", "host")]["stage_count"], 1)

    def test_ignores_envelopes_without_tactic_or_host(self):
        no_tactic = _envelope("alert", severity_id=4, time=None, message="x", feature="test",
                              tenant="corp", raw={"host": "srvx"}, mitre=None, tactic=None,
                              rule_id="test", device={"hostname": "srvx", "uid": None, "ip": None})
        no_host = _envelope("alert", severity_id=4, time=None, message="x", feature="test",
                            tenant="corp", raw={}, mitre="T1078", tactic="TA0001",
                            rule_id="test", device={"hostname": None, "uid": None, "ip": None})
        self.assertEqual(corr.kill_chain_progression([no_tactic, no_host]), [])


if __name__ == "__main__":
    unittest.main()


def _disc_cmd(tenant, host, command, ts):
    """Enveloppe process/commande pour le detecteur de reconnaissance sur hote."""
    env = _envelope(
        "process", severity_id=3, time=None, message=command, feature="test",
        tenant=tenant, raw={"command": command, "host": host},
        mitre=None, tactic=None, rule_id="exec",
        device={"hostname": host, "uid": None, "ip": None})
    env["time_ms"] = ts
    return env


class TestDiscoveryBurst(unittest.TestCase):
    """DiscoveryBurstDetector : >= 3 CATEGORIES distinctes de decouverte sur un meme hote dans
    la fenetre -> detection T1087/TA0007. Categorie repetee ou hote different ne cumulent pas."""

    def test_three_distinct_categories_trigger(self):
        evs = [_disc_cmd("corp", "srv1", c, BASE_MS + i * SEC)
               for i, c in enumerate(["whoami", "systeminfo", "ipconfig /all"])]
        out = corr.correlate_discovery(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["finding"]["mitre"], "T1087")
        self.assertEqual(out[0]["finding"]["tactic"], "TA0007")
        self.assertEqual(out[0]["raw"]["categories"], ["comptes", "reseau", "systeme"])

    def test_same_category_repeated_is_silent(self):
        # Trois commandes de la MEME categorie (comptes) -> une seule categorie -> silencieux.
        evs = [_disc_cmd("corp", "srv2", c, BASE_MS + i * SEC)
               for i, c in enumerate(["whoami", "net user bob", "net localgroup admins"])]
        self.assertEqual(corr.correlate_discovery(evs), [])

    def test_two_categories_below_threshold(self):
        evs = [_disc_cmd("corp", "srv3", c, BASE_MS + i * SEC)
               for i, c in enumerate(["whoami", "ipconfig"])]
        self.assertEqual(corr.correlate_discovery(evs), [])

    def test_tenants_isolated_same_host_name(self):
        evs = []
        for i, c in enumerate(["whoami", "systeminfo", "netstat -an"]):
            evs.append(_disc_cmd("ta", "host", c, BASE_MS + i * SEC))
        evs.append(_disc_cmd("tb", "host", "whoami", BASE_MS))
        out = corr.correlate_discovery(evs)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]["tenant"], "ta")

    def test_window_expiry_prunes_old_categories(self):
        # Categories etalees au-dela de la fenetre : jamais 3 en meme temps -> silencieux.
        win = corr.DISCOVERY_WINDOW_SECONDS
        evs = [
            _disc_cmd("corp", "srv4", "whoami", BASE_MS),
            _disc_cmd("corp", "srv4", "systeminfo", BASE_MS + (win + 10) * SEC),
            _disc_cmd("corp", "srv4", "ipconfig", BASE_MS + 2 * (win + 10) * SEC),
        ]
        self.assertEqual(corr.correlate_discovery(evs), [])
