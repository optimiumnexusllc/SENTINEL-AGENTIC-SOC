#!/usr/bin/env python3
"""Genere l'annexe technique (memo ANSSI) de Vigie en .docx, de facon reproductible.

Document d'accompagnement d'un releve de conformite : il explique a un auditeur
(p. ex. ANSSI) COMMENT la plateforme rattache ses controles deterministes aux
obligations NIS2 / DORA / CRA, comment la preuve est scellee et horodatee, et
comment la gouvernance (4-eyes), la piste d'audit, la posture de detection et les
echeances reglementaires sont outillees. C'est une cartographie technique, pas un
avis juridique.

Usage : python3 docs/compliance/make_anssi_memo.py
Sortie : docs/compliance/memo-anssi-vigie.docx
"""
import hashlib
import json
import os
import shutil
import subprocess
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH

NAVY = RGBColor(0x0B, 0x1F, 0x3A)
CYAN = RGBColor(0x0E, 0x6B, 0x7C)
GREY = RGBColor(0x55, 0x5F, 0x6C)

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(HERE, "memo-anssi-vigie.docx")
MEASURES_JSON = os.path.join(HERE, "compliance-measures.json")
MANIFEST = os.path.join(HERE, "memo-anssi-vigie.sha256")
VERSION_FILE = os.path.join(REPO, "VERSION")


def _platform_version():
    """Millesime de plateforme (fichier VERSION). Affiche en pied de page pour tracer le
    millesime exact du memo, SANS entrer dans l'empreinte (qui reste le contenu de conformite)."""
    try:
        with open(VERSION_FILE, encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return "?"

STATUS_FR = {"covered": "Couvert", "partial": "Partiel", "out_of_scope": "Hors périmètre"}

CELEX = {
    "NIS2": "Directive (UE) 2022/2555 (NIS2) — CELEX 32022L2555, art. 21",
    "DORA": "Reglement (UE) 2022/2554 (DORA) — CELEX 32022R2554, chap. II",
    "CRA": "Reglement (UE) 2024/2847 (CRA) — CELEX 32024R2847, annexe I",
}


def _style(doc):
    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(10.5)
    for lvl, size in (("Title", 22), ("Heading 1", 15), ("Heading 2", 12)):
        st = doc.styles[lvl]
        st.font.name = "Calibri"
        st.font.size = Pt(size)
        st.font.bold = True
        st.font.color.rgb = NAVY if lvl != "Heading 2" else CYAN


def _h1(doc, text):
    doc.add_heading(text, level=1)


def _h2(doc, text):
    doc.add_heading(text, level=2)


def _p(doc, text, italic=False):
    p = doc.add_paragraph()
    r = p.add_run(text)
    r.italic = italic
    return p


def _bullet(doc, text):
    doc.add_paragraph(text, style="List Bullet")


def _framework_table(doc, rows):
    table = doc.add_table(rows=1, cols=4)
    table.style = "Light Grid Accent 1"
    hdr = table.rows[0].cells
    for i, h in enumerate(["Cadre", "Couvert", "Partiel", "Hors perimetre"]):
        hdr[i].text = h
        hdr[i].paragraphs[0].runs[0].font.bold = True
    for name, cov, part, oos in rows:
        c = table.add_row().cells
        c[0].text, c[1].text, c[2].text, c[3].text = name, str(cov), str(part), str(oos)


def _load_measures():
    """Charge l'export SSOT des mesures (genere depuis les catalogues TS, garde CI).
    Retourne None si absent : le memo reste valable sans le detail par mesure."""
    try:
        with open(MEASURES_JSON, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def _measure_table(doc, fw):
    """Tableau mesure-par-mesure d'un cadre : reference, statut, controles de plateforme."""
    table = doc.add_table(rows=1, cols=3)
    table.style = "Light Grid Accent 1"
    hdr = table.rows[0].cells
    for i, h in enumerate(["Mesure", "Statut", "Contrôles de plateforme / reste à faire"]):
        hdr[i].text = h
        hdr[i].paragraphs[0].runs[0].font.bold = True
    for m in fw["measures"]:
        c = table.add_row().cells
        c[0].text = f"{m['ref']} — {m['title']}"
        c[1].text = STATUS_FR.get(m["status"], m["status"])
        detail = " ; ".join(m["controls"]) if m["controls"] else "—"
        if m.get("path"):
            detail += f"  [à faire : {m['path']}]"
        elif m.get("note"):
            detail += f"  ({m['note']})"
        c[2].text = detail


def _content_digest():
    """Empreinte SHA-256 du contenu de conformite (le JSON exporte, source unique et
    garde CI). Deterministe et reproductible : elle scelle ce que le memo cartographie.
    None si le JSON est absent."""
    try:
        with open(MEASURES_JSON, "rb") as f:
            return hashlib.sha256(f.read()).hexdigest()
    except OSError:
        return None


def _seal_footer(doc, digest):
    """Pose l'empreinte + le millesime en pied de page (toutes les pages) : preuve opposable
    autonome. Le millesime (VERSION) trace le document ; l'empreinte scelle le contenu."""
    footer = doc.sections[0].footer
    p = footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    mark = "compliance-measures.json absent" if digest is None else f"SHA-256 {digest}"
    run = p.add_run(
        f"OPTIMIUM NEXUS LLC — Vigie v{_platform_version()} — "
        f"Empreinte du contenu de conformite : {mark}")
    run.font.size = Pt(7.5)
    run.font.color.rgb = GREY


def _write_manifest(digest):
    """Ecrit un manifeste sha256sum standard : l'auditeur verifie le contenu de conformite
    par `sha256sum -c memo-anssi-vigie.sha256` dans docs/compliance/. None si pas de digest."""
    if digest is None:
        return None
    with open(MANIFEST, "w", encoding="utf-8") as f:
        f.write(f"{digest}  compliance-measures.json\n")
    return MANIFEST


def build():
    doc = Document()
    _style(doc)
    for section in doc.sections:
        section.top_margin = Cm(2)
        section.bottom_margin = Cm(2)
        section.left_margin = Cm(2.2)
        section.right_margin = Cm(2.2)

    title = doc.add_heading("Vigie — Annexe technique de conformite", level=0)
    title.alignment = WD_ALIGN_PARAGRAPH.LEFT
    sub = _p(doc, "Cartographie des controles deterministes vers NIS2, DORA et CRA — "
                  "document d'accompagnement du releve de conformite scelle.")
    sub.runs[0].font.color.rgb = GREY
    _p(doc, "OPTIMIUM NEXUS LLC — document technique, non un avis juridique.", italic=True)

    _h1(doc, "1. Objet et portee")
    _p(doc, "Ce memo explique a un auditeur comment la plateforme Vigie rattache chaque "
            "mesure exigee par les textes europeens a un CONTROLE DETERMINISTE verifiable, "
            "et comment la preuve correspondante est produite, scellee et horodatee. Les "
            "intitules et references d'articles proviennent du texte officiel (EUR-Lex) ; "
            "les statuts de couverture sont ceux declares par la plateforme, honnetes sur "
            "le partiel et le hors-perimetre.")
    _p(doc, "Principe directeur : « l'IA propose, le code verifie ». Aucune action a effet "
            "(isolation, escalade, notification) n'est executee sans un controle deterministe "
            "en amont ; l'isolation tenant est non negociable (tenant_id issu de l'identite, "
            "RLS forcee, hors tenant -> 404).")

    _h1(doc, "2. Couverture multi-cadres")
    _p(doc, "La matrice de couverture relie les memes controles de plateforme a trois cadres. "
            "Chaque mesure porte un statut honnete (couvert / partiel / hors perimetre) et un "
            "renvoi au texte officiel.")
    _framework_table(doc, [
        ("NIS2 art. 21.2 (10 mesures a-j)", 4, 5, 1),
        ("DORA chap. II (art. 8-24, 8 mesures)", 5, 3, 0),
        ("CRA annexe I (11 mesures)", 6, 4, 1),
    ])
    for k in ("NIS2", "DORA", "CRA"):
        _bullet(doc, CELEX[k])
    _p(doc, "La synthese multi-cadres (endpoint frameworks-summary) agrege ces trois matrices "
            "et degage une feuille de route : chaque mesure partielle porte le chemin (path) "
            "de ce qui reste a faire.")

    measures = _load_measures()
    if measures:
        _p(doc, "Detail mesure-par-mesure ci-dessous, genere depuis les catalogues de la "
                "plateforme (source unique, garde anti-derive en CI) : reference, statut et "
                "controles concrets. Les mesures partielles portent le reste a faire.", italic=True)
        for fw in measures["frameworks"]:
            s = fw["summary"]
            _h2(doc, f"{fw['framework']} {fw['article']} — "
                     f"{s['covered']} couvert(s), {s['partial']} partiel(s), "
                     f"{s['out_of_scope']} hors perimetre")
            _measure_table(doc, fw)

    _h1(doc, "3. Preuve scellee et horodatee")
    _p(doc, "Le releve de conformite est une preuve opposable : son contenu canonique (profil, "
            "regimes, couverture NIS2/DORA/CRA) est condense puis scelle.")
    _bullet(doc, "Empreinte : SHA-256 d'une representation canonique du contenu.")
    _bullet(doc, "Sceau : HMAC-SHA256 de l'empreinte avec une cle de service (OpenBao en production).")
    _bullet(doc, "Horodatage : jeton RFC 3161 (date certaine).")
    _p(doc, "Un auditeur verifie hors-ligne, a une date certaine, ce que la plateforme "
            "declarait couvrir. Toute alteration de la couverture casse l'empreinte : le sceau "
            "et l'horodatage ne verifient plus.")

    _h1(doc, "4. Gouvernance des actions a effet (4-eyes)")
    _p(doc, "Toute action a effet classee needs_approval par la garde deterministe attend une "
            "decision humaine (role responder).")
    _bullet(doc, "File d'approbation transverse, triee par risque puis anciennete, avec SLA "
                 "(plus ancienne, depassements du seuil 24 h).")
    _bullet(doc, "Decision idempotente par etat : rejouer est sans effet, decider l'inverse est "
                 "un conflit — jamais de bascule silencieuse.")
    _bullet(doc, "L'arriere d'approbation pese sur la note de securite (penalite deterministe) et "
                 "remonte en synthese direction (ligne Gouvernance).")

    _h1(doc, "5. Piste d'audit")
    _p(doc, "Chaque decision et action a effet est journalisee dans une table append-only "
            "(UPDATE/DELETE revoques au role applicatif), cloisonnee par tenant (RLS).")
    _bullet(doc, "Lecture reservee au role admin ; export CSV (RFC 4180) a remettre a l'auditeur.")
    _bullet(doc, "Codes machine rendus lisibles (categorie + libelle), code brut conserve.")

    _h1(doc, "6. Posture de detection et validation (NIS2 21(2)(f), DORA art. 24)")
    _p(doc, "La plateforme mesure et montre honnetement sa capacite de detection :")
    _bullet(doc, "Couverture ATT&CK (tactiques/techniques, detections sans reponse, tactiques aveugles).")
    _bullet(doc, "Sources de collecte et points de defaillance uniques.")
    _bullet(doc, "Validation BAS : part des detections PROUVABLES par un test d'emulation Atomic Red Team.")
    _bullet(doc, "Menace lue sous deux faces : persistance (duree) et largeur (campagnes multi-techniques).")

    _h1(doc, "7. Echeances de notification")
    _p(doc, "A partir de l'instant de connaissance d'un incident, la plateforme calcule les "
            "echeances applicables (alerte precoce 24 h, notification 72 h, rapport final) et "
            "en donne une synthese transverse : la prochaine echeance actionnable et l'arriere.")
    _bullet(doc, "NIS2 art. 23, CRA art. 14, DORA art. 19, RGPD art. 33 — ancrees dans le texte cite.")
    _bullet(doc, "Si le service de calcul est indisponible, l'etat est degrade honnetement "
                 "(aucune echeance masquee).")

    _h1(doc, "8. Limites")
    _p(doc, "Ce document est une cartographie technique destinee a faciliter l'audit. Il ne "
            "constitue pas un avis juridique ; l'appreciation de l'applicabilite et de la "
            "conformite releve de l'entite et de son conseil. Les statuts partiels signalent "
            "explicitement ce qui reste a outiller.", italic=True)

    _seal_footer(doc, _content_digest())
    doc.save(OUT)
    return OUT


def _to_pdf(docx_path):
    """Produit la version PDF scellee (meme pied de page = empreinte) via LibreOffice.
    Retourne le chemin du PDF, ou None si soffice est absent."""
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if soffice is None:
        return None
    subprocess.run([soffice, "--headless", "--convert-to", "pdf", "--outdir", HERE, docx_path],
                   check=True, capture_output=True)
    pdf = os.path.join(HERE, "memo-anssi-vigie.pdf")
    return pdf if os.path.exists(pdf) else None


if __name__ == "__main__":
    path = build()
    print("wrote", path)
    print("content digest", _content_digest())
    manifest = _write_manifest(_content_digest())
    print("wrote", manifest if manifest else "(manifeste non genere)")
    pdf = _to_pdf(path)
    print("wrote", pdf if pdf else "(PDF non genere : soffice absent)")
