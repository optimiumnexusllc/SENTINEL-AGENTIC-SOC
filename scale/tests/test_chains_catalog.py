"""Non-regression : l'inventaire public CORRELATION_CHAINS reste synchrone avec les
constantes des detecteurs ET avec le cablage de correlate_bus (source de verite unique).
Si une chaine est ajoutee/retiree sans mettre a jour le catalogue, un test casse."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import sentinel_correlate as sc  # noqa: E402


class TestChainsCatalog(unittest.TestCase):
    def test_nine_chains_unique_ids(self):
        ids = [c["id"] for c in sc.CORRELATION_CHAINS]
        self.assertEqual(len(ids), 9)
        self.assertEqual(len(set(ids)), 9)

    def test_each_entry_well_formed(self):
        for c in sc.CORRELATION_CHAINS:
            for field in ("id", "technique", "techniques", "rule_id", "tactic", "severity", "label"):
                self.assertIn(field, c)
            self.assertTrue(c["technique"].startswith("T1"))
            self.assertTrue(c["tactic"].startswith("TA00") or c["tactic"] == "TA0040")
            self.assertIn(c["severity"], ("medium", "high", "critical"))
            self.assertTrue(len(c["techniques"]) >= 1)
            self.assertIn(c["technique"], c["techniques"])  # la representative appartient a l'ensemble

    def test_technique_sets_are_disjoint(self):
        # Comptage non ambigu : aucune technique n'appartient a deux chaines.
        seen = {}
        for c in sc.CORRELATION_CHAINS:
            for tech in c["techniques"]:
                self.assertNotIn(tech, seen,
                                 f"technique {tech} partagee par {seen.get(tech)} et {c['id']}")
                seen[tech] = c["id"]

    def test_technique_sets_match_detector_constants(self):
        by_id = {c["id"]: c for c in sc.CORRELATION_CHAINS}
        self.assertEqual(tuple(by_id["foothold"]["techniques"]), tuple(sc.PERSISTENCE_TECHNIQUES))
        self.assertEqual(tuple(by_id["privilege_chain"]["techniques"]), tuple(sc.ESCALATION_TECHNIQUES))
        self.assertEqual(tuple(by_id["credential"]["techniques"]), (sc.PARENT_TECHNIQUE, sc._COMPROMISE[0]))

    def test_catalog_matches_constants(self):
        # Les entrees issues d'une constante 4-uple doivent en refleter exactement les valeurs.
        by_id = {c["id"]: c for c in sc.CORRELATION_CHAINS}
        for cid, const in (
            ("exfiltration", sc._EXFIL), ("ransomware", sc._RANSOMWARE),
            ("restoration_inhibition", sc._RESTORE_INHIBIT),
            ("lateral_movement", sc._LATERAL), ("defense_evasion", sc._DEFENSE_EVASION),
            ("discovery", sc._DISCOVERY),
        ):
            entry = by_id[cid]
            self.assertEqual(entry["technique"], const[0])
            self.assertEqual(entry["tactic"], const[1])
            self.assertEqual(entry["severity"], const[2])
            self.assertEqual(entry["label"], const[3])
        # Chaines a technique dynamique : on verifie tactic/severite/label contre la constante 3-uple.
        self.assertEqual(by_id["foothold"]["tactic"], sc._FOOTHOLD[0])
        self.assertEqual(by_id["foothold"]["label"], sc._FOOTHOLD[2])
        self.assertEqual(by_id["privilege_chain"]["tactic"], sc._PRIV_CHAIN[0])
        self.assertEqual(by_id["privilege_chain"]["label"], sc._PRIV_CHAIN[2])
        self.assertEqual(by_id["credential"]["technique"], sc.PARENT_TECHNIQUE)

    def test_catalog_covers_bus_wiring(self):
        # Le bus execute CredentialAttackDetector + 8 detecteurs supplementaires = 9 chaines.
        # On verifie que chaque detecteur du bus a bien une entree de catalogue.
        import inspect
        src = inspect.getsource(sc.correlate_bus)
        for cls in ("ExfiltrationDetector", "RansomwareDetector", "RestorationInhibitionDetector",
                    "PrivilegeChainDetector", "LateralMovementDetector", "DefenseEvasionDetector",
                    "FootholdDetector", "DiscoveryBurstDetector"):
            self.assertIn(cls, src)
        self.assertIn("CredentialAttackDetector", src)

    def test_json_export_is_in_sync(self):
        # Le JSON versionne doit correspondre a l'export courant (detection de derive).
        import json
        import importlib
        exp = importlib.import_module("export_correlation_chains")
        current = exp.build()
        here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        path = os.path.normpath(os.path.join(
            here, "..", "vigie", "apps", "portal", "src", "lib", "correlation-chains.json"))
        with open(path, encoding="utf-8") as fh:
            on_disk = json.load(fh)
        self.assertEqual(on_disk, current,
                         "correlation-chains.json n'est pas a jour : relancer "
                         "python3 scale/export_correlation_chains.py")


if __name__ == "__main__":
    unittest.main()
