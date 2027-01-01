#!/usr/bin/env python3
"""Tests du pack de contenu enterprise — stdlib unittest, aucun reseau requis.

Lancer : python3 -m unittest discover -s content/tests -v
"""
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import sentinel_cti_feeds as cti        # noqa: E402
import sentinel_atomic as atomic        # noqa: E402
import sentinel_playbooks as pb         # noqa: E402
import sentinel_vex as vexgen           # noqa: E402
import sentinel_reg_timer as rt          # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))


class TestCTIParsers(unittest.TestCase):
    def test_threatfox(self):
        payload = {"query_status": "ok", "data": [
            {"ioc": "1.2.3.4:443", "ioc_type": "ip:port", "threat_type_desc": "C2",
             "malware_printable": "Cobalt Strike", "confidence_level": 80,
             "first_seen": "2026-12-01 10:00:00", "tags": ["cobalt"]},
            {"ioc": "evil.example", "ioc_type": "domain", "confidence_level": 60}]}
        iocs = cti.parse_threatfox(payload)
        self.assertEqual(iocs[0]["type"], "ip-dst")
        self.assertEqual(iocs[0]["value"], "1.2.3.4")  # port strippe
        self.assertEqual(iocs[0]["malware"], "Cobalt Strike")
        self.assertEqual(iocs[1]["type"], "domain")

    def test_urlhaus(self):
        payload = {"1": [{"url": "http://bad.example/x.exe", "threat": "malware_download",
                          "url_status": "online", "dateadded": "2026-12-01 09:00:00",
                          "tags": ["exe"]}]}
        iocs = cti.parse_urlhaus(payload)
        self.assertEqual(iocs[0]["type"], "url")
        self.assertEqual(iocs[0]["confidence"], 75)

    def test_feodo(self):
        iocs = cti.parse_feodo([{"ip_address": "9.9.9.9", "malware": "Emotet",
                                 "first_seen": "2026-11-30 00:00:00"}])
        self.assertEqual(iocs[0]["type"], "ip-dst")
        self.assertEqual(iocs[0]["threat"], "botnet_cc")
        self.assertIn("c2", iocs[0]["tags"])


class TestIOCStore(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.cfg = {"CTI_DIR": self.d}

    def test_merge_dedupe_and_confidence(self):
        s = cti.IOCStore(self.cfg)
        a, u = s.merge([{"type": "ip-dst", "value": "1.1.1.1", "source": "feodo",
                         "confidence": 50}])
        self.assertEqual((a, u), (1, 0))
        # meme IOC, confiance superieure -> update, pas d'ajout
        a, u = s.merge([{"type": "ip-dst", "value": "1.1.1.1", "source": "feodo",
                         "confidence": 90}])
        self.assertEqual((a, u), (0, 1))
        self.assertEqual(s.stats()["total"], 1)
        self.assertEqual(s.load()[("ip-dst", "1.1.1.1")]["confidence"], 90)

    def test_export_csv(self):
        s = cti.IOCStore(self.cfg)
        s.merge([{"type": "url", "value": "http://x", "source": "urlhaus", "confidence": 70}])
        out = os.path.join(self.d, "out.csv")
        s.export_csv(out)
        self.assertIn("http://x", open(out, encoding="utf-8").read())

    def test_pull_handles_unknown_feed(self):
        rep = cti.pull(self.cfg, feeds=["does-not-exist"])
        self.assertEqual(rep["does-not-exist"]["status"], "unknown")

    def test_http_opener_refuses_redirects(self):
        # garde anti-fuite de la cle Auth-Key : aucune redirection suivie
        import http.server, threading, urllib.error

        class _Redir(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(302)
                self.send_header("Location", "http://127.0.0.1:1/stolen")
                self.end_headers()

            def log_message(self, *a):
                pass
        srv = http.server.HTTPServer(("127.0.0.1", 0), _Redir)
        t = threading.Thread(target=srv.handle_request, daemon=True)
        t.start()
        port = srv.server_address[1]
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            cti._http(f"http://127.0.0.1:{port}/feed", headers={"Auth-Key": "secret"})
        self.assertEqual(ctx.exception.code, 302)   # refusee, non suivie
        srv.server_close()


class TestAtomic(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        tdir = os.path.join(self.d, "T1110")
        os.makedirs(tdir)
        # fixture atomic minimal
        with open(os.path.join(tdir, "T1110.yaml"), "w", encoding="utf-8") as f:
            f.write(
                "attack_technique: T1110\n"
                "display_name: Brute Force\n"
                "atomic_tests:\n"
                "- name: SSH brute force\n"
                "  auto_generated_guid: abc-123\n"
                "  supported_platforms:\n"
                "  - linux\n"
                "  executor:\n"
                "    name: bash\n"
                "    elevation_required: false\n")

    def test_load_catalog(self):
        cat = atomic.load_catalog(self.d)
        self.assertIn("T1110", cat)
        self.assertEqual(cat["T1110"]["name"], "Brute Force")
        self.assertGreaterEqual(cat["T1110"]["count"], 1)
        self.assertEqual(cat["T1110"]["tests"][0]["name"], "SSH brute force")

    def test_coverage(self):
        cat = atomic.load_catalog(self.d)
        cov = atomic.coverage(cat, ["T1110", "T1041"])
        self.assertIn("T1110", cov["emulable_et_observe"])
        self.assertIn("T1041", cov["observe_sans_atomic"])

    def test_empty_dir(self):
        self.assertEqual(atomic.load_catalog("/nonexistent"), {})


class TestPlaybooks(unittest.TestCase):
    def test_all_shipped_playbooks_valid(self):
        pbs = pb.load_all()
        self.assertGreaterEqual(len(pbs), 5)
        for p in pbs.values():
            ok, errs = pb.validate(p)
            self.assertTrue(ok, f"{p.get('id')}: {errs}")

    def test_match_by_group_and_mitre(self):
        res = pb.match(alert_groups=["ransomware"], mitre_ids=["T1486"])
        self.assertTrue(res)
        self.assertEqual(res[0]["id"], "pb-ransomware")

    def test_match_ssh_bruteforce(self):
        res = pb.match(alert_groups=["sshd", "authentication_failed"])
        self.assertEqual(res[0]["id"], "pb-brute-force")

    def test_markdown_render(self):
        pbs = pb.load_all()
        md = pb.to_markdown(pbs["pb-phishing"])
        self.assertIn("# Réponse phishing", md)
        self.assertIn("## Confinement", md)

    def test_validate_rejects_bad(self):
        ok, errs = pb.validate({"id": "x"})
        self.assertFalse(ok)


class TestVEX(unittest.TestCase):
    SAMPLE = [
        {"cve": "CVE-2024-3094", "severity": "Critical", "cvss": 10.0, "epss": 0.94,
         "kev": True, "package": "xz-utils", "ecosystem": "deb", "agents": 4},
        {"cve": "CVE-2023-4863", "severity": "High", "cvss": 8.8, "epss": 0.71,
         "package": "libwebp", "agents": 3},
        {"cve": "CVE-2021-0001", "severity": "Medium", "cvss": 5.3, "epss": 0.02,
         "package": "demo", "state": "not_affected", "justification": "code_not_reachable"},
    ]

    def test_build_valid_cyclonedx(self):
        doc = vexgen.build_vex(self.SAMPLE, subject_name="Tenant X", tool_version="4.28.0")
        ok, errs = vexgen.validate(doc)
        self.assertTrue(ok, errs)
        self.assertEqual(doc["bomFormat"], "CycloneDX")
        self.assertEqual(doc["specVersion"], "1.5")
        self.assertTrue(doc["serialNumber"].startswith("urn:uuid:"))
        self.assertEqual(len(doc["vulnerabilities"]), 3)

    def test_priority_bands(self):
        self.assertEqual(vexgen.priority(10.0, 0.94, True), "P1")   # KEV
        self.assertEqual(vexgen.priority(8.8, 0.71, False), "P1")   # EPSS>=0.7
        self.assertEqual(vexgen.priority(9.1, 0.1, False), "P2")    # CVSS>=9
        self.assertEqual(vexgen.priority(7.5, 0.1, False), "P3")
        self.assertEqual(vexgen.priority(5.0, 0.01, False), "P4")

    def test_state_alias_and_response(self):
        doc = vexgen.build_vex([{"cve": "CVE-1", "status": "open", "cvss": 7}])
        v = doc["vulnerabilities"][0]
        self.assertEqual(v["analysis"]["state"], "exploitable")
        self.assertIn("update", v["analysis"]["response"])

    def test_not_affected_requires_justification(self):
        # justification invalide -> remplacee par un defaut valide
        doc = vexgen.build_vex([{"cve": "CVE-2", "state": "not_affected",
                                 "justification": "bogus"}])
        self.assertIn(doc["vulnerabilities"][0]["analysis"]["justification"],
                      vexgen.JUSTIFICATION_ENUM)

    def test_properties_carry_signals(self):
        doc = vexgen.build_vex(self.SAMPLE)
        props = {p["name"]: p["value"] for p in doc["vulnerabilities"][0]["properties"]}
        self.assertEqual(props["sentinel:priority"], "P1")
        self.assertEqual(props["sentinel:kev"], "true")
        self.assertEqual(props["sentinel:exposed_agents"], "4")

    def test_from_technical_detail_with_enrich(self):
        detail = {"vulnerabilities": [{"cve": "CVE-2024-3094", "severity": "Critical",
                                       "package": "xz-utils", "agents": 4}]}
        doc = vexgen.from_technical_detail(
            detail, tenant="defense",
            enrich=lambda cve: {"cvss": 10.0, "epss": 0.94, "kev": True})
        v = doc["vulnerabilities"][0]
        props = {p["name"]: p["value"] for p in v["properties"]}
        self.assertEqual(props["sentinel:priority"], "P1")
        self.assertEqual(props["sentinel:tenant"], "defense")

    def test_enrich_failure_is_non_fatal(self):
        detail = {"vulnerabilities": [{"cve": "CVE-X", "package": "p", "agents": 1}]}
        def boom(cve):
            raise RuntimeError("enrich down")
        doc = vexgen.from_technical_detail(detail, enrich=boom)
        self.assertEqual(len(doc["vulnerabilities"]), 1)  # genere malgre l'echec

    def test_validate_catches_bad_state(self):
        bad = {"bomFormat": "CycloneDX", "specVersion": "1.5",
               "vulnerabilities": [{"id": "CVE-9", "analysis": {"state": "wrong"}}]}
        ok, errs = vexgen.validate(bad)
        self.assertFalse(ok)


class TestRegTimer(unittest.TestCase):
    INC = {"aware_at": "2026-12-13T03:40:00Z", "severity": "critical", "flags": {
        "manufacturer": True, "severe_incident": True,
        "essential_or_important_entity": True, "significant_incident": True,
        "personal_data_breach": True, "risk_to_rights": True}}

    def test_applicable_regimes(self):
        a = rt.assess(self.INC, now="2026-12-13T06:00:00Z")
        ids = {r["id"] for r in a["regimes"]}
        self.assertEqual(ids, {"CRA_art14_incident", "NIS2_art23", "GDPR_art33"})

    def test_deadlines_computed(self):
        a = rt.assess(self.INC, now="2026-12-13T06:00:00Z")
        nis2 = next(r for r in a["regimes"] if r["id"] == "NIS2_art23")
        early = next(s for s in nis2["steps"] if s["step"] == "early_warning")
        notif = next(s for s in nis2["steps"] if s["step"] == "notification")
        self.assertEqual(early["deadline"], "2026-12-14T03:40:00Z")   # +24h
        self.assertEqual(notif["deadline"], "2026-12-16T03:40:00Z")   # +72h

    def test_overdue_detection(self):
        a = rt.assess(self.INC, now="2026-12-17T06:00:00Z")   # 4 jours après
        nis2 = next(r for r in a["regimes"] if r["id"] == "NIS2_art23")
        states = {s["step"]: s["status"]["state"] for s in nis2["steps"]}
        self.assertEqual(states["early_warning"], "overdue")
        self.assertEqual(states["notification"], "overdue")
        self.assertEqual(states["final_report"], "upcoming")

    def test_summary_next_is_soonest_upcoming(self):
        # 2 h apres : l'alerte precoce (+24 h) est la prochaine echeance la plus proche.
        a = rt.assess(self.INC, now="2026-12-13T05:40:00Z")
        sm = rt.summary(a)
        self.assertIsNotNone(sm["next"])
        self.assertEqual(sm["next"]["step"], "early_warning")
        self.assertEqual(sm["next"]["remaining_h"], 22.0)
        self.assertEqual(sm["overdue"], 0)

    def test_summary_counts_overdue(self):
        # 4 jours apres : alerte precoce et notification depassees sur plusieurs regimes.
        a = rt.assess(self.INC, now="2026-12-17T06:00:00Z")
        sm = rt.summary(a)
        self.assertGreater(sm["overdue"], 0)
        self.assertEqual(sm["counts"]["overdue"] + sm["counts"]["due_soon"]
                         + sm["counts"]["upcoming"] + sm["counts"]["conditional"],
                         sum(len(r["steps"]) for r in a["regimes"]))

    def test_summary_no_regime_has_no_next(self):
        a = rt.assess({"aware_at": "2026-12-13T03:40:00Z", "flags": {}}, now="2026-12-13T06:00:00Z")
        sm = rt.summary(a)
        self.assertIsNone(sm["next"])
        self.assertEqual(sm["overdue"], 0)

    def test_render_text_has_summary_header(self):
        text = rt.render_text(rt.assess(self.INC, now="2026-12-13T05:40:00Z"))
        self.assertIn("Prochaine échéance", text)

    def test_no_regime_when_flags_absent(self):
        a = rt.assess({"aware_at": "2026-12-13T03:40:00Z", "flags": {}},
                      now="2026-12-13T06:00:00Z")
        self.assertEqual(a["applicable_count"], 0)

    def test_gdpr_only_when_personal_data(self):
        inc = {"aware_at": "2026-12-13T03:40:00Z", "flags": {"personal_data_breach": True}}
        a = rt.assess(inc, now="2026-12-13T06:00:00Z")
        self.assertEqual([r["id"] for r in a["regimes"]], ["GDPR_art33"])

    def test_cra_vuln_vs_incident_branch(self):
        inc = {"aware_at": "2026-12-13T03:40:00Z",
               "flags": {"manufacturer": True, "actively_exploited_vuln": True}}
        a = rt.assess(inc, now="2026-12-13T06:00:00Z")
        self.assertEqual([r["id"] for r in a["regimes"]], ["CRA_art14_vuln"])
        final = next(s for s in a["regimes"][0]["steps"] if s["step"] == "final_report")
        self.assertIsNone(final["deadline"])  # relatif à la dispo du correctif
        self.assertEqual(final["status"]["state"], "conditional")

    def test_offset_timezone_parsing(self):
        a = rt.assess({"aware_at": "2026-12-13T04:40:00+0100",  # == 03:40Z
                       "flags": {"personal_data_breach": True}}, now="2026-12-13T06:00:00Z")
        self.assertEqual(a["aware_at"], "2026-12-13T03:40:00Z")

    def test_prefill_has_regime_refs(self):
        sk = rt.prefill({**self.INC, "id": "INC-1",
                         "evidence": {"iocs": ["1.2.3.4"], "nature": "exfil"}})
        self.assertEqual(sk["incident_ref"], "INC-1")
        self.assertIn("1.2.3.4", sk["indicators_of_compromise"])
        self.assertTrue(all(r.get("ref", "").startswith("https://eur-lex")
                            for r in sk["regimes"]))

    def test_render_text_runs(self):
        self.assertIn("Minuteur réglementaire",
                      rt.render_text(rt.assess(self.INC, now="2026-12-13T06:00:00Z")))

    def test_gdpr34_high_risk(self):
        inc = {"aware_at": "2026-12-13T03:40:00Z",
               "flags": {"personal_data_breach": True, "high_risk": True}}
        a = rt.assess(inc, now="2026-12-13T06:00:00Z")
        ids = {r["id"] for r in a["regimes"]}
        self.assertEqual(ids, {"GDPR_art33", "GDPR_art34"})
        g34 = next(r for r in a["regimes"] if r["id"] == "GDPR_art34")
        self.assertEqual(g34["steps"][0]["status"]["state"], "conditional")

    def test_dora_financial_entity(self):
        inc = {"aware_at": "2026-12-13T03:40:00Z",
               "flags": {"financial_entity": True, "major_ict_incident": True}}
        a = rt.assess(inc, now="2026-12-13T06:00:00Z")
        self.assertEqual([r["id"] for r in a["regimes"]], ["DORA_art19"])
        # DORA : délais au RTS -> toutes les étapes conditionnelles, aucune heure inventée
        self.assertTrue(all(s["deadline"] is None for s in a["regimes"][0]["steps"]))

    def test_dora_not_triggered_without_financial_flag(self):
        a = rt.assess({"aware_at": "2026-12-13T03:40:00Z",
                       "flags": {"major_ict_incident": True}}, now="2026-12-13T06:00:00Z")
        self.assertNotIn("DORA_art19", {r["id"] for r in a["regimes"]})

    def test_notification_md_fills_evidence(self):
        inc = {**self.INC, "id": "INC-9",
               "evidence": {"nature": "exfiltration", "iocs": ["203.0.113.9"],
                            "mitigations": ["isolation"]}}
        md = rt.render_notification_md(inc)
        self.assertIn("# Dossier de notification — INC-9", md)
        self.assertIn("203.0.113.9", md)
        self.assertIn("isolation", md)
        self.assertIn("- [ ] ", md)                       # checklist du contenu requis
        self.assertIn("eur-lex.europa.eu", md)            # références citées
        self.assertIn("non un avis juridique", md)

    def test_notification_md_placeholders_when_empty(self):
        md = rt.render_notification_md({**self.INC, "evidence": {}})
        self.assertIn("— à compléter", md)

    def test_notification_md_no_regime(self):
        md = rt.render_notification_md({"aware_at": "2026-12-13T03:40:00Z", "flags": {}})
        self.assertIn("Aucun régime", md)


if __name__ == "__main__":
    unittest.main(verbosity=2)
