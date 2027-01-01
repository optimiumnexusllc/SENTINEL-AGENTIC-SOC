#!/usr/bin/env python3
"""Verifie que le memo ANSSI est scelle sur le contenu de conformite courant.

Cote auditeur : recalcule l'empreinte SHA-256 du contenu de conformite
(compliance-measures.json, source unique gardee en CI) et confirme qu'elle
correspond a celle estampillee en pied de page du .docx. Toute alteration d'un
catalogue change le JSON, donc l'empreinte : une divergence revele un memo perime
ou un contenu modifie apres scellement.

Usage : python3 docs/compliance/verify_anssi_memo.py
Sortie : code 0 si concordant, 1 sinon (avec le detail).
"""
import hashlib
import os
import re
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
MEASURES_JSON = os.path.join(HERE, "compliance-measures.json")
DOCX = os.path.join(HERE, "memo-anssi-vigie.docx")

# Une empreinte SHA-256 en hexadecimal : 64 caracteres [0-9a-f].
# Accepte "a3f...".  Rejette "xyz" (non hexa) ou une chaine trop courte.
_SHA256_RE = re.compile(r"\b([0-9a-f]{64})\b")


def content_digest(path=MEASURES_JSON):
    """SHA-256 du contenu de conformite exporte (meme calcul que le generateur)."""
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def footer_digest(docx_path=DOCX):
    """Extrait l'empreinte du pied de page du .docx (footer*.xml dans l'archive).
    None si aucune empreinte hexadecimale de 64 caracteres n'y figure."""
    with zipfile.ZipFile(docx_path) as z:
        names = [n for n in z.namelist() if n.startswith("word/footer") and n.endswith(".xml")]
        for name in names:
            text = z.read(name).decode("utf-8", "replace")
            # Retire les balises XML pour lire le texte brut du pied de page.
            plain = re.sub(r"<[^>]+>", "", text)
            m = _SHA256_RE.search(plain)
            if m:
                return m.group(1)
    return None


def verify():
    """Retourne (ok, expected, found). ok=True si le pied de page scelle le contenu courant."""
    expected = content_digest()
    found = footer_digest()
    return (found == expected, expected, found)


def main():
    ok, expected, found = verify()
    if ok:
        print(f"OK : memo scelle sur le contenu courant (SHA-256 {expected}).")
        return 0
    print("DIVERGENCE : le memo n'est pas scelle sur le contenu de conformite courant.")
    print(f"  attendu (compliance-measures.json) : {expected}")
    print(f"  pied de page du .docx              : {found}")
    print("  -> regenerer : python3 docs/compliance/make_anssi_memo.py")
    return 1


if __name__ == "__main__":
    sys.exit(main())
