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
import shutil
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
MEASURES_JSON = os.path.join(HERE, "compliance-measures.json")
DOCX = os.path.join(HERE, "memo-anssi-vigie.docx")
PDF = os.path.join(HERE, "memo-anssi-vigie.pdf")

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


def pdf_footer_digest(pdf_path=PDF):
    """Extrait l'empreinte du pied de page du PDF via pdftotext (preuve autonome, sans
    l'archive Office). None si le PDF est absent, si pdftotext manque ou si aucune
    empreinte n'y figure."""
    if not os.path.exists(pdf_path):
        return None
    tool = shutil.which("pdftotext")
    if tool is None:
        return None
    out = subprocess.run([tool, "-layout", pdf_path, "-"], capture_output=True, text=True, check=True)
    m = _SHA256_RE.search(out.stdout)
    return m.group(1) if m else None


def verify():
    """Retourne (ok, expected, docx, pdf). ok=True si le .docx ET, quand il existe, le PDF
    scellent le contenu courant. Un PDF absent ou non lisible ne fait pas echouer (le .docx
    reste la source scellee) ; un PDF present mais divergent, oui."""
    expected = content_digest()
    docx = footer_digest()
    pdf = pdf_footer_digest()
    ok_docx = docx == expected
    ok_pdf = pdf is None or pdf == expected
    return (ok_docx and ok_pdf, expected, docx, pdf)


def main():
    ok, expected, docx, pdf = verify()
    if ok:
        scope = ".docx + PDF" if pdf is not None else ".docx (PDF non verifiable ici)"
        print(f"OK : memo scelle sur le contenu courant ({scope}, SHA-256 {expected}).")
        return 0
    print("DIVERGENCE : le memo n'est pas scelle sur le contenu de conformite courant.")
    print(f"  attendu (compliance-measures.json) : {expected}")
    print(f"  pied de page du .docx              : {docx}")
    print(f"  pied de page du PDF                : {pdf}")
    print("  -> regenerer : python3 docs/compliance/make_anssi_memo.py")
    return 1


if __name__ == "__main__":
    sys.exit(main())
