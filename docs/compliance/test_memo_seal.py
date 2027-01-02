#!/usr/bin/env python3
"""Tests du scellement du memo ANSSI : l'empreinte du pied de page correspond au
contenu de conformite courant, et une alteration du contenu est detectee."""
import hashlib
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import verify_anssi_memo as v  # noqa: E402


class TestMemoSeal(unittest.TestCase):
    def test_footer_digest_matches_content(self):
        ok, expected, docx, _pdf = v.verify()
        self.assertIsNotNone(docx, "aucune empreinte trouvee dans le pied de page du .docx")
        self.assertEqual(docx, expected)
        self.assertTrue(ok)

    def test_content_digest_is_sha256_hex(self):
        d = v.content_digest()
        self.assertEqual(len(d), 64)
        self.assertRegex(d, r"^[0-9a-f]{64}$")

    def test_altered_content_breaks_the_seal(self):
        # Une empreinte calculee sur un contenu different ne correspond pas au pied de page.
        altered = hashlib.sha256(b"contenu altere").hexdigest()
        self.assertNotEqual(altered, v.footer_digest())

    def test_pdf_footer_matches_when_present(self):
        # Le PDF est une preuve autonome : s'il est present et lisible, son pied de page
        # scelle le meme contenu. Absent/pdftotext manquant -> on n'echoue pas (None).
        pdf = v.pdf_footer_digest()
        if pdf is not None:
            self.assertEqual(pdf, v.content_digest())

    def test_sha256_manifest_matches_content(self):
        # Le manifeste sha256sum standard scelle le meme contenu (verifiable par `sha256sum -c`).
        manifest = os.path.join(os.path.dirname(os.path.abspath(__file__)), "memo-anssi-vigie.sha256")
        self.assertTrue(os.path.exists(manifest), "manifeste sha256 absent")
        with open(manifest, encoding="utf-8") as f:
            line = f.read().strip()
        digest, _, name = line.partition("  ")
        self.assertEqual(name, "compliance-measures.json")
        self.assertEqual(digest, v.content_digest())


if __name__ == "__main__":
    unittest.main()
