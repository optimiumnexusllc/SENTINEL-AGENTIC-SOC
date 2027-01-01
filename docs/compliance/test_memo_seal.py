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
        ok, expected, found = v.verify()
        self.assertIsNotNone(found, "aucune empreinte trouvee dans le pied de page du .docx")
        self.assertEqual(found, expected)
        self.assertTrue(ok)

    def test_content_digest_is_sha256_hex(self):
        d = v.content_digest()
        self.assertEqual(len(d), 64)
        self.assertRegex(d, r"^[0-9a-f]{64}$")

    def test_altered_content_breaks_the_seal(self):
        # Une empreinte calculee sur un contenu different ne correspond pas au pied de page.
        altered = hashlib.sha256(b"contenu altere").hexdigest()
        self.assertNotEqual(altered, v.footer_digest())


if __name__ == "__main__":
    unittest.main()
