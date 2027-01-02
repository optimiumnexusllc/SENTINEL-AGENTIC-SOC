#!/usr/bin/env python3
"""Tests de la bibliotheque de detection ATT&CK — stdlib unittest, sans reseau.

Lancer : python3 -m unittest discover -s content/tests -v
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import sentinel_detections as det  # noqa: E402
import sentinel_playbooks as pb    # noqa: E402

CRITICAL = "critical"
MIN_TECHNIQUES = 40


class TestCatalogIntegrity(unittest.TestCase):
    def test_validate_ok(self):
        ok, errs = det.validate()
        self.assertTrue(ok, errs)

    def test_unique_and_sized(self):
        rs = det.rules()
        ids = [r["technique"] for r in rs]
        self.assertEqual(len(ids), len(set(ids)), "techniques dupliquees")
        self.assertGreaterEqual(len(ids), MIN_TECHNIQUES)

    def test_least_detectable_priority(self):
        cov = det.coverage()
        least = cov["least_detectable"]
        self.assertIsNotNone(least)
        non_blind = [s for s in cov["by_tactic"] if s["techniques"] > 0]
        self.assertEqual(least["techniques"], min(s["techniques"] for s in non_blind))
        # La priorite est rendue dans la sortie console.
        self.assertIn(least["tactic"], det.format_coverage(cov))
        self.assertIn("Priorite", det.format_coverage(cov))

    def test_format_coverage_human_readable(self):
        cov = det.coverage()
        text = det.format_coverage(cov)
        self.assertIn("Posture de detection-engineering", text)
        self.assertIn(str(cov["techniques_total"]), text)
        self.assertIn(f"{cov['tactics_covered']}/{cov['tactics_total']}", text)
        # Honnêteté : les tactiques aveugles et les lacunes sont montrées, pas masquées.
        for b in cov.get("blind_tactics") or []:
            self.assertIn(b, text)
        for g in cov.get("gaps") or []:
            self.assertIn(g["technique"], text)

    def test_attack_capability_export_matches_coverage(self):
        import export_attack_coverage as exp
        data = exp.build()
        cov = det.coverage()
        self.assertEqual(data["summary"]["techniques_total"], cov["techniques_total"])
        self.assertEqual(data["summary"]["detection_only"], cov["detection_only"])
        self.assertEqual(data["summary"]["blind_tactics"], cov["blind_tactics"])
        # Une entree par tactique, somme des techniques = total du catalogue.
        self.assertEqual(len(data["by_tactic"]), cov["tactics_total"])
        self.assertEqual(sum(s["techniques"] for s in data["by_tactic"]), cov["techniques_total"])

    def test_data_source_coverage_totals_and_spof(self):
        cov = det.data_source_coverage()
        # La somme des techniques par source = somme des sources par technique du catalogue.
        expected = sum(len(r["data_sources"]) for r in det.rules())
        self.assertEqual(sum(s["techniques"] for s in cov["by_source"]), expected)
        self.assertEqual(cov["techniques_total"], len(det.rules()))
        # sole_source <= techniques pour chaque source ; non negatif.
        for s in cov["by_source"]:
            self.assertLessEqual(s["sole_source"], s["techniques"])
            self.assertGreaterEqual(s["sole_source"], 0)
        # La source la plus critique est bien celle qui est seule source du plus grand nombre.
        top = cov["most_critical"]
        self.assertIsNotNone(top)
        self.assertEqual(top["sole_source"], max(s["sole_source"] for s in cov["by_source"]))
        # Les SPOF listes sont exactement les sources avec sole_source > 0.
        self.assertEqual(
            cov["spof_sources"],
            sorted(s["source"] for s in cov["by_source"] if s["sole_source"] > 0),
        )

    def test_format_data_sources_human_readable(self):
        cov = det.data_source_coverage()
        text = det.format_data_sources(cov)
        self.assertIn("Couverture par source de donnees", text)
        self.assertIn(cov["most_critical"]["source"], text)
        # Chaque source apparait dans la sortie (rien masque).
        for s in cov["by_source"]:
            self.assertIn(s["source"], text)

    def test_maturity_export_matches(self):
        import export_maturity as exp
        data = exp.build()
        m = det.maturity_index()
        self.assertEqual(data["score"], m["score"])
        self.assertEqual(data["grade"], m["grade"])
        self.assertEqual(data["axes"], m["axes"])
        self.assertEqual(data["weights"], m["weights"])

    def test_quality_export_matches(self):
        import export_quality as exp
        data = exp.build()
        q = det.detection_quality()
        self.assertEqual(data["techniques_total"], q["techniques_total"])
        self.assertEqual(data["complete"], q["complete"])
        self.assertEqual(data["detection_only"], q["detection_only"])
        self.assertEqual(data["sourceless"], q["sourceless"])
        self.assertEqual(data["completeness_ratio"], q["completeness_ratio"])

    def test_datasource_export_matches_coverage(self):
        import export_datasources as exp
        data = exp.build()
        cov = det.data_source_coverage()
        self.assertEqual(data["summary"]["sources_total"], cov["sources_total"])
        self.assertEqual(data["summary"]["techniques_total"], cov["techniques_total"])
        self.assertEqual(data["summary"]["spof_sources"], cov["spof_sources"])
        self.assertEqual(data["summary"]["most_critical"], cov["most_critical"])
        self.assertEqual(len(data["by_source"]), cov["sources_total"])

    def test_maturity_index_aggregates_axes(self):
        m = det.maturity_index()
        # Score borne, lettre coherente, trois axes dans [0,1].
        self.assertTrue(0 <= m["score"] <= 100)
        self.assertIn(m["grade"], {"A", "B", "C", "D", "F"})
        for name in ("breadth", "depth", "resilience"):
            self.assertTrue(0.0 <= m["axes"][name] <= 1.0)
        # Le score = somme ponderee des axes *100 (explicable, pas une boite noire).
        expected = round(sum(m["weights"][n] * m["axes"][n] for n in m["axes"]) * 100)
        self.assertEqual(m["score"], expected)
        # Les poids somment a 1 (moyenne ponderee honnete).
        self.assertAlmostEqual(sum(m["weights"].values()), 1.0, places=6)

    def test_format_maturity_human_readable(self):
        text = det.format_maturity(det.maturity_index())
        self.assertIn("Indice de maturite de detection", text)
        self.assertIn("note", text)

    def test_detection_quality_partitions_catalogue(self):
        q = det.detection_quality()
        # Les trois categories partitionnent le catalogue (rien d'oublie, rien de double).
        self.assertEqual(q["complete"] + q["detection_only"] + q["sourceless"], q["techniques_total"])
        self.assertEqual(q["techniques_total"], len(det.rules()))
        # Invariant du catalogue livre : 0 detection sans reponse, 0 sans source -> 100% complet.
        self.assertEqual(q["detection_only"], 0)
        self.assertEqual(q["sourceless"], 0)
        self.assertEqual(q["completeness_ratio"], 1.0)

    def test_format_quality_human_readable(self):
        text = det.format_quality(det.detection_quality())
        self.assertIn("Completude de detection", text)
        self.assertIn("(100%)", text)

    def test_every_tactic_known(self):
        for r in det.rules():
            self.assertIn(r["tactic"], det.TACTICS)
            self.assertIn(r["severity"], det.SEVERITIES)

    def test_playbook_triggers_are_catalogued(self):
        # Chaque technique declencheuse d'un playbook livre doit exister au catalogue.
        cat = {r["technique"] for r in det.rules()}
        for playbook in pb.load_all().values():
            for m in (playbook.get("trigger") or {}).get("mitre") or []:
                self.assertIn(m.upper(), cat, f"{m} absent (playbook {playbook['id']})")


class TestCoverage(unittest.TestCase):
    def test_broad_tactic_coverage(self):
        cov = det.coverage()
        # Large couverture : au moins 12 des 14 tactiques portent des techniques.
        self.assertGreaterEqual(cov["tactics_covered"], 12)
        self.assertEqual(cov["tactics_total"], len(det.TACTICS))

    def test_all_fourteen_tactics_listed(self):
        # Les angles morts restent VISIBLES : les 14 tactiques sont enumerees.
        cov = det.coverage()
        self.assertEqual(len(cov["by_tactic"]), len(det.TACTICS))

    def test_full_playbook_coverage(self):
        # Garde-fou : chaque technique du catalogue dispose d'un playbook de
        # reponse. Ajouter une technique sans playbook fera echouer ce test.
        cov = det.coverage()
        self.assertEqual(cov["detection_only"], 0)
        self.assertEqual(cov["gaps"], [])
        self.assertEqual(cov["techniques_with_playbook"], cov["techniques_total"])

    def test_counts_reconcile(self):
        cov = det.coverage()
        with_pb = sum(s["with_playbook"] for s in cov["by_tactic"])
        techs = sum(s["techniques"] for s in cov["by_tactic"])
        self.assertEqual(with_pb, cov["techniques_with_playbook"])
        self.assertEqual(techs, cov["techniques_total"])
        self.assertEqual(cov["detection_only"], techs - with_pb)
        self.assertEqual(len(cov["gaps"]), cov["detection_only"])


class TestEnrich(unittest.TestCase):
    def test_ransomware_maps_to_playbook(self):
        env = {"finding": {"mitre": ["T1486"]}}
        out = det.enrich(env)
        self.assertEqual(len(out["detections"]), 1)
        d = out["detections"][0]
        self.assertEqual(d["severity"], CRITICAL)
        self.assertEqual(d["tactic"], "TA0040")
        self.assertTrue(d["covered"])
        self.assertIn("pb-ransomware", [p["id"] for p in d["playbooks"]])

    def test_sorted_by_severity_then_id(self):
        env = {"finding": {"mitre": ["T1083", "T1486", "T1110"]}}
        out = det.enrich(env)
        order = [d["technique"] for d in out["detections"]]
        # critical (T1486) avant high (T1110) avant low (T1083).
        self.assertEqual(order, ["T1486", "T1110", "T1083"])

    def test_unknown_technique_is_reported_not_crashed(self):
        env = {"finding": {"mitre": ["T9999", "T1486"]}}
        out = det.enrich(env)
        self.assertIn("T9999", out["unknown"])
        self.assertEqual([d["technique"] for d in out["detections"]], ["T1486"])

    def test_string_or_absent_mitre(self):
        self.assertEqual(det.enrich({"finding": {"mitre": "T1566"}})["detections"][0]["technique"], "T1566")
        self.assertEqual(det.enrich({"finding": {}})["detections"], [])
        self.assertEqual(det.enrich({})["detections"], [])

    def test_critical_gaps_route_to_new_playbooks(self):
        expected = {
            "T1190": "pb-web-exploit", "T1505": "pb-web-exploit",
            "T1068": "pb-privilege-escalation", "T1558": "pb-credential-theft",
            "T1136": "pb-persistence", "T1046": "pb-recon-discovery",
            "T1114": "pb-email-compromise", "T1530": "pb-data-exfiltration",
            "T1098": "pb-persistence",
        }
        for tech, pbid in expected.items():
            d = det.enrich({"finding": {"mitre": [tech]}})["detections"][0]
            self.assertIn(pbid, [p["id"] for p in d["playbooks"]], f"{tech} -> {pbid}")

    def test_subtechniques_are_catalogued_and_covered(self):
        # Les sous-techniques (ID avec un point) heritent du playbook de leur
        # parente via le meme groupe de regle : catalogue valide + couverture.
        subs = [r for r in det.rules() if "." in r["technique"]]
        self.assertGreaterEqual(len(subs), 10)
        for r in subs:
            parent = r["technique"].split(".")[0]
            self.assertTrue(parent.startswith("T") and parent[1:].isdigit(), r["technique"])
            d = det.enrich({"finding": {"mitre": [r["technique"]]}})["detections"][0]
            self.assertTrue(d["covered"], r["technique"])

    def test_discovery_now_has_response_playbook(self):
        # Lacune comblee : la decouverte de services reseau route desormais vers
        # le playbook de reponse graduee recon/decouverte.
        env = {"finding": {"mitre": ["T1046"]}}
        d = det.enrich(env)["detections"][0]
        self.assertTrue(d["covered"])
        self.assertIn("pb-recon-discovery", [p["id"] for p in d["playbooks"]])

class TestDigest(unittest.TestCase):
    """Synthese de posture (sentinel-soc digest) : composition deterministe et honnete des
    postures deja calculees, sans divergence avec leurs sources."""

    def test_digest_composes_component_postures(self):
        d = det.digest()
        cov = det.coverage()
        q = det.detection_quality()
        ds = det.data_source_coverage()
        m = det.maturity_index()
        self.assertEqual(d["techniques_total"], cov["techniques_total"])
        self.assertEqual(d["tactics"]["covered"], cov["tactics_covered"])
        self.assertEqual(d["tactics"]["total"], cov["tactics_total"])
        self.assertEqual(d["tactics"]["blind"], cov["blind_tactics"])
        self.assertEqual(d["completeness_ratio"], q["completeness_ratio"])
        self.assertEqual(d["detection_only"], q["detection_only"])
        self.assertEqual(d["data_sources"]["total"], ds["sources_total"])
        self.assertEqual(d["maturity"]["grade"], m["grade"])
        self.assertEqual(d["maturity"]["score"], m["score"])

    def test_headline_risks_are_honest(self):
        # Chaque risque remonte doit correspondre a un fait reel des postures sources.
        d = det.digest()
        kinds = {r["kind"] for r in d["headline_risks"]}
        cov = det.coverage()
        ds = det.data_source_coverage()
        q = det.detection_quality()
        self.assertEqual("blind_tactic" in kinds, len(cov["blind_tactics"]) > 0)
        self.assertEqual("sole_source" in kinds,
                         bool(ds["most_critical"]) and ds["most_critical"]["sole_source"] > 0)
        self.assertEqual("detection_only" in kinds, q["detection_only"] > 0)
        self.assertEqual("spof_sources" in kinds, len(ds["spof_sources"]) > 0)
        # Chaque risque porte une severite connue et un texte non vide.
        for r in d["headline_risks"]:
            self.assertIn(r["severity"], {"high", "medium"})
            self.assertTrue(r["text"])

    def test_format_digest_human_readable(self):
        text = det.format_digest(det.digest())
        self.assertIn("Posture de detection — synthese", text)
        self.assertIn("Note globale", text)
        # La note globale affichee est celle de l'indice de maturite (meme source).
        self.assertIn(f"note {det.maturity_index()['grade']}", text)


class TestDigestValidation(unittest.TestCase):
    """Angle validation BAS du digest : degradation honnete si le depot Atomic est absent,
    chiffres reels sinon."""

    def setUp(self):
        self._prev = os.environ.get("ATOMIC_DIR")

    def tearDown(self):
        if self._prev is None:
            os.environ.pop("ATOMIC_DIR", None)
        else:
            os.environ["ATOMIC_DIR"] = self._prev

    def test_validation_degrades_honestly_when_absent(self):
        os.environ["ATOMIC_DIR"] = "/nonexistent-atomic-dir"
        d = det.digest()
        self.assertFalse(d["validation"]["available"])
        self.assertTrue(d["validation"]["reason"])
        # Aucun chiffre invente, aucun risque 'unvalidated' si on ne peut pas evaluer.
        self.assertNotIn("validated_count", d["validation"])
        self.assertNotIn("unvalidated", {r["kind"] for r in d["headline_risks"]})
        text = det.format_digest(d)
        self.assertIn("Validation BAS", text)
        self.assertIn("indisponible", text)

    def test_validation_available_with_repo(self):
        import tempfile
        tmp = tempfile.mkdtemp(prefix="atomic_")
        os.makedirs(os.path.join(tmp, "T1087"), exist_ok=True)
        with open(os.path.join(tmp, "T1087", "T1087.yaml"), "w", encoding="utf-8") as fh:
            fh.write("attack_technique: T1087\ndisplay_name: Account Discovery\n"
                     "atomic_tests:\n  - name: whoami\n    supported_platforms: [windows]\n")
        os.environ["ATOMIC_DIR"] = tmp
        try:
            d = det.digest()
            self.assertTrue(d["validation"]["available"])
            self.assertEqual(d["validation"]["detections_total"], len(det.rules()))
            self.assertGreaterEqual(d["validation"]["validated_count"], 1)
            self.assertTrue(0.0 <= d["validation"]["validation_ratio"] <= 1.0)
            # Des detections non prouvees -> un risque medium 'unvalidated' honnete.
            unproven = d["validation"]["detections_total"] - d["validation"]["validated_count"]
            has_unvalidated = "unvalidated" in {r["kind"] for r in d["headline_risks"]}
            self.assertEqual(has_unvalidated, unproven > 0)
            self.assertIn("prouvables", det.format_digest(d))
        finally:
            import shutil
            shutil.rmtree(tmp, ignore_errors=True)


class TestRemediationPlan(unittest.TestCase):
    """Plan de remediation : derive des lacunes reelles, priorise, chiffre honnetement."""

    def test_plan_items_map_to_real_gaps(self):
        r = det.remediation_plan()
        cov = det.coverage()
        q = det.detection_quality()
        ds = det.data_source_coverage()
        kinds = {it["kind"] for it in r["plan"]}
        self.assertEqual("cover_blind_tactic" in kinds, len(cov["blind_tactics"]) > 0)
        self.assertEqual("add_response" in kinds, q["detection_only"] > 0)
        self.assertEqual("diversify_critical_source" in kinds,
                         bool(ds["most_critical"]) and ds["most_critical"]["sole_source"] > 0)
        self.assertEqual("reduce_spof" in kinds, len(ds["spof_sources"]) > 0)

    def test_quantified_gain_only_breadth_depth(self):
        # Seuls largeur/profondeur portent un gain chiffre ; la resilience reste qualitative.
        r = det.remediation_plan()
        for it in r["plan"]:
            if it["axis"] in ("breadth", "depth"):
                self.assertIsNotNone(it["score_gain"])
                self.assertGreater(it["score_gain"], 0)
            else:
                self.assertIsNone(it["score_gain"])

    def test_potential_score_is_current_plus_quantified(self):
        r = det.remediation_plan()
        expected = min(100, round(r["current_score"] + r["quantified_gain"], 1))
        self.assertEqual(r["potential_score"], expected)
        self.assertGreaterEqual(r["potential_score"], r["current_score"])
        self.assertLessEqual(r["potential_score"], 100)

    def test_plan_sorted_high_before_medium(self):
        r = det.remediation_plan()
        ranks = [0 if it["priority"] == "high" else 1 if it["priority"] == "medium" else 2
                 for it in r["plan"]]
        self.assertEqual(ranks, sorted(ranks))

    def test_breadth_gain_matches_weight_formula(self):
        # Gain largeur = poids_breadth * (tactiques aveugles / total) * 100 (explicable).
        r = det.remediation_plan()
        cov = det.coverage()
        m = det.maturity_index()
        if cov["blind_tactics"]:
            item = next(it for it in r["plan"] if it["kind"] == "cover_blind_tactic")
            expected = round(m["weights"]["breadth"] * (len(cov["blind_tactics"]) / cov["tactics_total"]) * 100, 1)
            self.assertEqual(item["score_gain"], expected)

    def test_format_remediation_human_readable(self):
        text = det.format_remediation(det.remediation_plan())
        self.assertIn("Plan de remediation de posture", text)
        self.assertIn("Note courante", text)


class TestRemediationTarget(unittest.TestCase):
    """remediate --target : minimum d'actions chiffrables pour une note visee, honnete si
    la cible n'est pas atteignable par les seules actions chiffrables."""

    def test_already_met_target_needs_no_action(self):
        r = det.remediation_to_target(90)
        self.assertTrue(r["already_met"])
        self.assertTrue(r["reachable"])
        self.assertEqual(r["required"], [])
        # Toutes les actions basculent en appui.
        self.assertEqual(len(r["supporting"]), len(det.remediation_plan()["plan"]))

    def test_reachable_target_selects_minimal_quantified(self):
        r = det.remediation_to_target(95)
        self.assertTrue(r["reachable"])
        self.assertFalse(r["already_met"])
        # Le gain chiffrable cumule des actions requises atteint la cible.
        gain = sum(it["score_gain"] for it in r["required"])
        self.assertGreaterEqual(r["current_score"] + gain, 95)
        # Minimalite : retirer la derniere action requise ferait passer sous la cible.
        self.assertTrue(all(it["score_gain"] is not None for it in r["required"]))
        if r["required"]:
            without_last = sum(it["score_gain"] for it in r["required"][:-1])
            self.assertLess(r["current_score"] + without_last, 95)

    def test_unreachable_target_is_honest(self):
        r = det.remediation_to_target(96)
        self.assertFalse(r["reachable"])
        # On ne promet jamais la cible : la projection reste le max chiffrable.
        self.assertLess(r["projected_score"], 96)
        self.assertEqual(r["projected_score"], r["max_quantified_score"])

    def test_required_are_all_quantified(self):
        # Une action qualitative (resilience) ne compte jamais dans la cible.
        r = det.remediation_to_target(95)
        for it in r["required"]:
            self.assertIsNotNone(it["score_gain"])
            self.assertIn(it["axis"], ("breadth", "depth"))

    def test_invalid_target_rejected(self):
        for bad in (-1, 101, "x"):
            with self.assertRaises(SystemExit):
                det.remediation_to_target(bad)

    def test_format_target_honest_status(self):
        self.assertIn("NON ATTEIGNABLE", det.format_remediation_target(det.remediation_to_target(96)))
        self.assertIn("ATTEIGNABLE", det.format_remediation_target(det.remediation_to_target(95)))
        self.assertIn("ATTEINTE", det.format_remediation_target(det.remediation_to_target(90)))


class TestPostureHistory(unittest.TestCase):
    """Historisation et tendance de la posture : instantane horodate, journal append-only,
    tendance honnete (>= 2 points)."""

    def setUp(self):
        import tempfile
        self._dir = tempfile.mkdtemp(prefix="posture_")
        self._log = os.path.join(self._dir, "posture.jsonl")

    def tearDown(self):
        import shutil
        shutil.rmtree(self._dir, ignore_errors=True)

    def test_snapshot_is_deterministic_and_timestamped(self):
        s1 = det.posture_snapshot(now_ms=1000)
        s2 = det.posture_snapshot(now_ms=1000)
        self.assertEqual(s1, s2)  # memes chiffres pour le meme instant (pas de validation runtime)
        self.assertEqual(s1["ts_ms"], 1000)
        for key in ("score", "grade", "axes", "techniques_total", "risk_count"):
            self.assertIn(key, s1)

    def test_append_and_read_roundtrip(self):
        det.append_posture_log(self._log, det.posture_snapshot(now_ms=1))
        det.append_posture_log(self._log, det.posture_snapshot(now_ms=2))
        entries = det.read_posture_log(self._log)
        self.assertEqual(len(entries), 2)
        self.assertEqual([e["ts_ms"] for e in entries], [1, 2])

    def test_read_missing_log_is_empty(self):
        self.assertEqual(det.read_posture_log(os.path.join(self._dir, "nope.jsonl")), [])

    def test_read_skips_invalid_lines(self):
        import json
        with open(self._log, "w", encoding="utf-8") as fh:
            fh.write("not json\n\n")
            fh.write(json.dumps(det.posture_snapshot(now_ms=5)) + "\n")
        self.assertEqual(len(det.read_posture_log(self._log)), 1)

    def test_trend_needs_two_points(self):
        self.assertFalse(det.posture_trend([])["available"])
        self.assertFalse(det.posture_trend([det.posture_snapshot(now_ms=1)])["available"])

    def test_trend_direction_and_ordering(self):
        a = det.posture_snapshot(now_ms=200); a["score"] = 90; a["grade"] = "A"
        b = det.posture_snapshot(now_ms=100); b["score"] = 85; b["grade"] = "B"
        # Donne dans le desordre : le tri par horodatage doit remettre b (100) avant a (200).
        t = det.posture_trend([a, b])
        self.assertTrue(t["available"])
        self.assertEqual(t["first"]["score"], 85)
        self.assertEqual(t["last"]["score"], 90)
        self.assertEqual(t["score_delta"], 5)
        self.assertEqual(t["direction"], "hausse")
        self.assertTrue(t["grade_changed"])
        self.assertEqual(t["min_score"], 85)
        self.assertEqual(t["max_score"], 90)

    def test_trend_flat_and_down(self):
        def snap(ms, score):
            s = det.posture_snapshot(now_ms=ms); s["score"] = score; return s
        self.assertEqual(det.posture_trend([snap(1, 90), snap(2, 90)])["direction"], "stable")
        self.assertEqual(det.posture_trend([snap(1, 90), snap(2, 80)])["direction"], "baisse")

    def test_format_trend_honest_when_insufficient(self):
        self.assertIn("indisponible", det.format_posture_trend(det.posture_trend([])))


if __name__ == "__main__":
    unittest.main()
