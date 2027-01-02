"""Non-regression : la commande `sentinel-scale chains` expose l'inventaire des chaines
de correlation depuis la MEME source que le portail (export_correlation_chains.build) et
reste coherente avec le moteur. JSON = build() exact ; --human = rendu greppable."""
import io
import os
import sys
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import export_correlation_chains as exp  # noqa: E402
import sentinel_correlate as sc  # noqa: E402
import sentinel_scale as cli  # noqa: E402


class _Args:
    def __init__(self, json=False):
        self.json = json


def _run(json_mode):
    buf = io.StringIO()
    with redirect_stdout(buf):
        cli.cmd_chains(_Args(json=json_mode))
    return buf.getvalue()


class TestScaleChainsCli(unittest.TestCase):
    def test_json_is_exactly_the_export(self):
        import json
        out = json.loads(_run(json_mode=True))
        self.assertEqual(out, exp.build())

    def test_json_count_matches_engine(self):
        import json
        out = json.loads(_run(json_mode=True))
        self.assertEqual(out["count"], len(sc.CORRELATION_CHAINS))

    def test_human_has_stable_header(self):
        text = _run(json_mode=False)
        # Cible du controle de contrat CLI en CI.
        self.assertIn("Chaines de correlation XDR", text)

    def test_human_lists_every_chain_label(self):
        text = _run(json_mode=False)
        for chain in exp.build()["chains"]:
            self.assertIn(chain["label"], text)

    def test_human_surfaces_discovery_with_readable_tactic(self):
        text = _run(json_mode=False)
        self.assertIn("reconnaissance sur hote", text)
        self.assertIn("Decouverte", text)  # TA0007 a un libelle lisible, pas le code brut
        self.assertNotIn("TA0007 TA0007", text)

    def test_human_shows_medium_severity_label(self):
        # La reconnaissance est de severite moyenne : le rendu ne doit pas la presenter
        # comme elevee ou critique.
        text = _run(json_mode=False)
        self.assertIn("moyenne", text)


if __name__ == "__main__":
    unittest.main()
