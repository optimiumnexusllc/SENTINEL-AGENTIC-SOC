#!/usr/bin/env python3
"""Tests des connecteurs d'ingestion multi-source — stdlib unittest, sans service.

Lancer : python3 -m unittest discover -s scale/tests -v
"""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import sentinel_connectors as conn  # noqa: E402
import sentinel_bus as B            # noqa: E402

CLOUDTRAIL = {
    "eventSource": "iam.amazonaws.com", "eventName": "CreateUser",
    "eventTime": "2026-12-27T09:00:00Z", "sourceIPAddress": "203.0.113.5",
    "userIdentity": {"arn": "arn:aws:iam::111:user/adm"},
    "recipientAccountId": "acct-alpha", "awsRegion": "eu-west-1",
}
ENTRA = {
    "userPrincipalName": "bob@corp.com", "status": {"errorCode": 50126},
    "ipAddress": "198.51.100.9", "createdDateTime": "2026-12-27T09:01:00Z",
    "appDisplayName": "Office365", "resourceTenantId": "CORP",
}
CROWDSTRIKE = {
    "metadata": {"eventType": "DetectionSummaryEvent", "eventCreationTime": "2026-12-27T09:02:00Z"},
    "event": {"DetectName": "Ransomware", "TechniqueId": "T1486", "Tactic": "Impact",
              "ComputerName": "WS-42", "LocalIP": "10.0.0.9", "SHA256HashData": "ab12",
              "SeverityName": "Critical", "cid": "cust-7"},
}
WAZUH = {
    "rule": {"id": "100901", "level": 12, "groups": ["authentication_failed", "sshd"],
             "mitre": {"id": ["T1110"]}, "description": "SSH brute"},
    "agent": {"id": "3", "name": "srv", "ip": "10.0.0.7"},
    "data": {"srcip": "203.0.113.9", "sentinel_tenant": "defense"},
    "timestamp": "2026-12-27T09:03:00+0000",
}

OKTA = {
    "eventType": "user.session.start", "published": "2026-12-28T03:00:00Z",
    "outcome": {"result": "FAILURE", "reason": "INVALID_CREDENTIALS"},
    "actor": {"alternateId": "bob@corp.com", "displayName": "Bob"},
    "client": {"ipAddress": "1.2.3.4"}, "orgId": "corp",
}
GWS = {
    "kind": "admin#reports#activity",
    "id": {"time": "2026-12-28T03:02:00Z", "applicationName": "login", "customerId": "C01"},
    "actor": {"email": "bob@corp.com"}, "ipAddress": "5.6.7.8",
    "events": [{"type": "login", "name": "login_failure"}],
}

M365 = {
    "CreationTime": "2026-12-28T06:00:00Z", "Operation": "New-InboxRule",
    "Workload": "Exchange", "UserId": "bob@corp.com", "ClientIP": "1.2.3.4",
    "ResultStatus": "Succeeded", "OrganizationId": "corp",
}

CF_WAF = {
    "Datetime": "2026-12-28T07:00:00Z", "Action": "block", "Source": "waf",
    "RuleId": "100015", "ClientIP": "203.0.113.77", "ClientRequestHost": "api.corp.com",
    "ClientRequestPath": "/login", "ClientRequestUserAgent": "sqlmap/1.7",
    "RayName": "8ab", "AccountID": "corp",
}
CF_ACCESS = {
    "CreatedAt": "2026-12-28T07:05:00Z", "Email": "bob@corp.com", "AppDomain": "wiki.corp.com",
    "IPAddress": "198.51.100.3", "Allowed": False, "AccountID": "corp",
}

GITHUB = {
    "action": "protected_branch.destroy", "actor": "mallory", "actor_ip": "203.0.113.9",
    "org": "corp", "repo": "corp/payments", "@timestamp": 1767000000000,
}

PP_ATTACH = {
    "messageTime": "2026-12-28T08:00:00Z", "sender": "attacker@evil.com",
    "recipient": ["bob@corp.com"], "subject": "Facture", "senderIP": "203.0.113.50",
    "orgId": "corp",
    "threatsInfoMap": [{"threatType": "attachment", "classification": "malware", "threatStatus": "active"}],
}
PP_URL = {
    "messageTime": "2026-12-28T08:01:00Z", "sender": "attacker@evil.com",
    "recipient": ["bob@corp.com"], "subject": "Connectez-vous", "senderIP": "203.0.113.51",
    "orgId": "corp",
    "threatsInfoMap": [{"threatType": "url", "classification": "phish", "threatStatus": "active"}],
}

ENVELOPE_KEYS = {"class_uid", "class_name", "family", "severity_id", "time",
                 "time_ms", "message", "finding", "device", "observables",
                 "metadata", "tenant", "raw"}
SEV_HIGH = 5
SEV_CRITICAL = 6


class TestDetectSource(unittest.TestCase):
    def test_signatures(self):
        self.assertEqual(conn.detect_source(CLOUDTRAIL), "cloudtrail")
        self.assertEqual(conn.detect_source(ENTRA), "entra_id")
        self.assertEqual(conn.detect_source(CROWDSTRIKE), "crowdstrike")
        self.assertEqual(conn.detect_source(WAZUH), "wazuh")
        self.assertEqual(conn.detect_source(OKTA), "okta")
        self.assertEqual(conn.detect_source(GWS), "google_workspace")
        self.assertEqual(conn.detect_source(M365), "microsoft365")
        self.assertEqual(conn.detect_source(CF_WAF), "cloudflare")
        self.assertEqual(conn.detect_source(CF_ACCESS), "cloudflare")
        self.assertEqual(conn.detect_source(GITHUB), "github")
        self.assertEqual(conn.detect_source(PP_ATTACH), "proofpoint")
        self.assertIsNone(conn.detect_source({"nope": 1}))
        self.assertIsNone(conn.detect_source("not-a-dict"))


class TestSchemaParity(unittest.TestCase):
    def test_all_sources_same_envelope_schema(self):
        for ev in (CLOUDTRAIL, ENTRA, CROWDSTRIKE, WAZUH, OKTA, GWS, M365, CF_WAF, CF_ACCESS, GITHUB, PP_ATTACH, PP_URL):
            env = conn.normalize(ev)
            self.assertEqual(set(env), ENVELOPE_KEYS, conn.detect_source(ev))
            self.assertEqual(set(env["finding"]), {"rule_id", "level", "mitre", "tactic"})
            self.assertEqual(env["raw"], ev)


class TestCloudTrail(unittest.TestCase):
    def test_create_user_maps_to_persistence(self):
        env = conn.normalize(CLOUDTRAIL)
        self.assertEqual(env["family"], "authentication")
        self.assertEqual(env["finding"]["mitre"], "T1136")
        self.assertEqual(env["tenant"], "acct-alpha")
        self.assertEqual(env["metadata"]["product"]["feature"], "AWS CloudTrail")
        self.assertIn({"type": "ip", "value": "203.0.113.5"}, env["observables"])

    def test_console_login_failure_is_brute_force(self):
        ev = {"eventSource": "signin", "eventName": "ConsoleLogin",
              "eventTime": "2026-12-27T09:00:00Z", "errorCode": "Failed authentication",
              "recipientAccountId": "a"}
        env = conn.normalize(ev)
        self.assertEqual(env["finding"]["mitre"], "T1110")
        self.assertEqual(env["severity_id"], SEV_HIGH)


class TestEntraId(unittest.TestCase):
    def test_failed_signin_is_brute_force(self):
        env = conn.normalize(ENTRA)
        self.assertEqual(env["finding"]["mitre"], "T1110")
        self.assertEqual(env["tenant"], "corp")
        self.assertEqual(env["severity_id"], SEV_HIGH)

    def test_risky_success_is_valid_accounts(self):
        ev = {**ENTRA, "status": {"errorCode": 0}, "riskState": "atRisk"}
        env = conn.normalize(ev)
        self.assertEqual(env["finding"]["mitre"], "T1078")


class TestCrowdStrike(unittest.TestCase):
    def test_technique_passthrough_and_severity(self):
        env = conn.normalize(CROWDSTRIKE)
        self.assertEqual(env["family"], "detection")
        self.assertEqual(env["finding"]["mitre"], "T1486")
        self.assertEqual(env["severity_id"], SEV_CRITICAL)
        self.assertEqual(env["tenant"], "cust-7")
        self.assertIn({"type": "hash", "value": "ab12"}, env["observables"])


class TestOkta(unittest.TestCase):
    def test_failed_session_is_brute_force(self):
        env = conn.normalize(OKTA)
        self.assertEqual(env["finding"]["mitre"], "T1110")
        self.assertEqual(env["tenant"], "corp")
        self.assertEqual(env["metadata"]["product"]["feature"], "Okta")
        self.assertEqual(env["severity_id"], SEV_HIGH)

    def test_mfa_deactivation_is_impair_defenses(self):
        ev = {**OKTA, "eventType": "user.mfa.factor.deactivate", "outcome": {"result": "SUCCESS"}}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1562")

    def test_successful_session_is_valid_accounts(self):
        ev = {**OKTA, "outcome": {"result": "SUCCESS"}}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1078")


class TestGoogleWorkspace(unittest.TestCase):
    def test_login_failure_is_brute_force(self):
        env = conn.normalize(GWS)
        self.assertEqual(env["finding"]["mitre"], "T1110")
        self.assertEqual(env["tenant"], "c01")
        self.assertEqual(env["metadata"]["product"]["feature"], "Google Workspace")

    def test_create_user_is_persistence(self):
        ev = {**GWS, "events": [{"type": "USER_SETTINGS", "name": "CREATE_USER"}]}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1136")


class TestMicrosoft365(unittest.TestCase):
    def test_inbox_rule_is_email_collection(self):
        env = conn.normalize(M365)
        self.assertEqual(env["finding"]["mitre"], "T1114")
        self.assertEqual(env["family"], "email")
        self.assertEqual(env["metadata"]["product"]["feature"], "Microsoft 365")
        self.assertEqual(env["tenant"], "corp")

    def test_mass_download_is_cloud_storage(self):
        ev = {**M365, "Operation": "FileSyncDownloadedFull", "Workload": "SharePoint"}
        env = conn.normalize(ev)
        self.assertEqual(env["finding"]["mitre"], "T1530")
        self.assertEqual(env["family"], "cloud")

    def test_oauth_consent_is_account_manipulation(self):
        ev = {**M365, "Operation": "Consent to application.", "Workload": "AzureActiveDirectory"}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1098")


class TestCloudflare(unittest.TestCase):
    def test_waf_block_is_exploit_attempt(self):
        env = conn.normalize(CF_WAF)
        self.assertEqual(env["family"], "network")
        self.assertEqual(env["finding"]["mitre"], "T1190")
        self.assertEqual(env["finding"]["tactic"], "TA0001")
        self.assertEqual(env["severity_id"], SEV_HIGH)
        self.assertEqual(env["tenant"], "corp")
        self.assertEqual(env["metadata"]["product"]["feature"], "Cloudflare WAF")
        self.assertIn({"type": "ip", "value": "203.0.113.77"}, env["observables"])
        self.assertIn("(contre)", env["message"])  # l'attaque a ete bloquee

    def test_l7ddos_is_network_dos(self):
        ev = {**CF_WAF, "Source": "l7ddos", "Action": "drop"}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1498")

    def test_bot_scan_is_recon(self):
        ev = {**CF_WAF, "Source": "bic", "Action": "managed_challenge"}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1595")

    def test_access_deny_is_external_remote_services(self):
        env = conn.normalize(CF_ACCESS)
        self.assertEqual(env["family"], "authentication")
        self.assertEqual(env["finding"]["mitre"], "T1133")
        self.assertEqual(env["metadata"]["product"]["feature"], "Cloudflare Zero Trust")
        self.assertIn("refuse", env["message"])

    def test_access_allow_is_informational(self):
        env = conn.normalize({**CF_ACCESS, "Allowed": True})
        self.assertIsNone(env["finding"]["mitre"])
        self.assertIn("autorise", env["message"])


class TestGitHub(unittest.TestCase):
    def test_branch_protection_destroy_is_impair_defenses(self):
        env = conn.normalize(GITHUB)
        self.assertEqual(env["family"], "detection")
        self.assertEqual(env["finding"]["mitre"], "T1562")
        self.assertEqual(env["tenant"], "corp")
        self.assertEqual(env["metadata"]["product"]["feature"], "GitHub Enterprise")
        self.assertIn({"type": "repo", "value": "corp/payments"}, env["observables"])

    def test_secret_creation_is_supply_chain(self):
        ev = {**GITHUB, "action": "actions_secret.create"}
        env = conn.normalize(ev)
        self.assertEqual(env["finding"]["mitre"], "T1195")
        self.assertEqual(env["finding"]["tactic"], "TA0001")

    def test_repo_destroy_is_data_destruction(self):
        ev = {**GITHUB, "action": "repo.destroy"}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1485")

    def test_repo_export_is_data_from_repositories(self):
        ev = {**GITHUB, "action": "repo.export"}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1213")

    def test_member_add_is_account_manipulation(self):
        ev = {**GITHUB, "action": "org.add_member"}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1098")


class TestProofpoint(unittest.TestCase):
    def test_attachment_threat_is_phishing_attachment_subtechnique(self):
        env = conn.normalize(PP_ATTACH)
        self.assertEqual(env["family"], "email")
        self.assertEqual(env["finding"]["mitre"], "T1566.001")  # sous-technique piece jointe
        self.assertEqual(env["severity_id"], SEV_CRITICAL)       # malware -> critical
        self.assertEqual(env["metadata"]["product"]["feature"], "Proofpoint TAP")
        self.assertIn({"type": "email", "value": "attacker@evil.com"}, env["observables"])

    def test_url_threat_is_phishing_link_subtechnique(self):
        env = conn.normalize(PP_URL)
        self.assertEqual(env["finding"]["mitre"], "T1566.002")  # sous-technique lien
        self.assertEqual(env["severity_id"], SEV_HIGH)          # phish -> high

    def test_impostor_text_is_generic_phishing(self):
        ev = {**PP_ATTACH, "threatsInfoMap": [{"threatType": "messageText", "classification": "impostor"}]}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1566")

    def test_spam_is_informational(self):
        ev = {**PP_ATTACH, "threatsInfoMap": [{"threatType": "url", "classification": "spam"}]}
        self.assertIsNone(conn.normalize(ev)["finding"]["mitre"])

    def test_primary_threat_prefers_malware_over_spam(self):
        ev = {**PP_ATTACH, "threatsInfoMap": [
            {"threatType": "url", "classification": "spam", "threatStatus": "active"},
            {"threatType": "attachment", "classification": "malware", "threatStatus": "active"}]}
        self.assertEqual(conn.normalize(ev)["finding"]["mitre"], "T1566.001")


class TestDispatchAndRobustness(unittest.TestCase):
    def test_wazuh_passthrough(self):
        env = conn.normalize(WAZUH)
        self.assertEqual(env["tenant"], "defense")
        self.assertEqual(env["finding"]["mitre"], ["T1110"])

    def test_unknown_source_raises(self):
        with self.assertRaises(ValueError):
            conn.normalize({"totally": "unknown"})

    def test_forced_source_validates_shape(self):
        with self.assertRaises(ValueError):
            conn.normalize({"no": "fields"}, source="cloudtrail")

    def test_ingest_collects_errors_without_raising(self):
        envs, errs = conn.ingest([CLOUDTRAIL, {"junk": 1}, ENTRA])
        self.assertEqual(len(envs), 2)
        self.assertEqual(len(errs), 1)
        self.assertEqual(errs[0]["index"], 1)

    def test_tenant_override_key(self):
        env = conn.normalize({**CLOUDTRAIL, "sentinel_tenant": "Override"})
        self.assertEqual(env["tenant"], "override")


class TestBusIntegration(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.bus = B.Bus(root=self.d)

    def test_multisource_converges_to_isolated_tenant_topics(self):
        # CrowdStrike rattache au meme tenant que l'Entra pour prouver que DEUX
        # sources differentes convergent dans le meme topic cloisonne.
        cs_corp = {"event": {**CROWDSTRIKE["event"], "cid": "corp"}}
        envs, errs = conn.ingest([CLOUDTRAIL, ENTRA, cs_corp, WAZUH])
        self.assertEqual(errs, [])
        for env in envs:
            self.bus.publish("events", env, tenant=env["tenant"])
        topics = self.bus.topics()
        # Quatre sources -> trois tenants distincts, chacun cloisonne.
        for tenant in ("acct-alpha", "corp", "defense"):
            self.assertIn(f"events.{tenant}", topics)
        # Isolation : le tenant corp ne voit que ses 2 evenements (Entra + CrowdStrike).
        corp = self.bus.consumer("g", "events", tenant="corp").poll()
        self.assertEqual(len(corp), 2)
        features = {r[1]["v"]["metadata"]["product"]["feature"] for r in corp}
        self.assertEqual(features, {"Microsoft Entra ID", "CrowdStrike Falcon"})


if __name__ == "__main__":
    unittest.main()
