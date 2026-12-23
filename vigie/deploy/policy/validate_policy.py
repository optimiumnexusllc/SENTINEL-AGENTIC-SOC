#!/usr/bin/env python3
"""Contrôle structurel de la politique d'admission Kyverno, sans réseau.

Vérifie les garanties clés : mode Enforce, cible des images Vigie, attestor
keyless (bon issuer + identité du workflow de release), Rekor, réécriture en
digest et exigence de signature. Complémentaire à `kubeconform` (schéma CRD).

Lancer : python3 -I deploy/policy/validate_policy.py
"""
import os
import sys

import yaml

KYVERNO_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kyverno")
POLICY = os.path.join(KYVERNO_DIR, "verify-images.yaml")
PIN_POLICY = os.path.join(KYVERNO_DIR, "require-digest-pinned.yaml")
EXPECTED_ISSUER = "https://token.actions.githubusercontent.com"
WORKFLOW_MARKER = "release-vigie.yml"
IMAGE_PREFIX = "ghcr.io/optimiumnexusllc/vigie-"
REQUIRED_ATTESTATIONS = ("https://slsa.dev/provenance/v1", "https://cyclonedx.org/bom")
problems: list[str] = []


def err(msg: str) -> None:
    problems.append(msg)


def main() -> int:
    with open(POLICY, encoding="utf-8") as fh:
        doc = yaml.safe_load(fh)

    if doc.get("kind") != "ClusterPolicy" or not str(doc.get("apiVersion", "")).startswith("kyverno.io"):
        err("kind/apiVersion : ClusterPolicy kyverno.io attendu")
    spec = doc.get("spec", {})
    if spec.get("validationFailureAction") != "Enforce":
        err("validationFailureAction doit être Enforce")

    rules = spec.get("rules", [])
    verify_rules = [r for r in rules if "verifyImages" in r]
    if not verify_rules:
        err("aucune règle verifyImages")

    for r in verify_rules:
        for vi in r.get("verifyImages", []):
            refs = vi.get("imageReferences", [])
            if not any(IMAGE_PREFIX in ref for ref in refs):
                err(f"imageReferences ne cible pas {IMAGE_PREFIX}* ({refs})")
            if vi.get("mutateDigest") is not True:
                err("mutateDigest doit être true (épinglage par digest)")
            if vi.get("required") is not True:
                err("required doit être true (signature obligatoire)")
            keyless_found = False
            for att in vi.get("attestors", []):
                for entry in att.get("entries", []):
                    k = entry.get("keyless")
                    if not k:
                        continue
                    keyless_found = True
                    if k.get("issuer") != EXPECTED_ISSUER:
                        err(f"keyless.issuer inattendu : {k.get('issuer')}")
                    if WORKFLOW_MARKER not in str(k.get("subject", "")):
                        err("keyless.subject ne vise pas le workflow de release")
                    if not k.get("rekor", {}).get("url"):
                        err("rekor.url manquant (transparence)")
            if not keyless_found:
                err("aucun attestor keyless")
            # Attestations exigées en admission (provenance SLSA + SBOM).
            types = [a.get("type") for a in vi.get("attestations", [])]
            for required in REQUIRED_ATTESTATIONS:
                if required not in types:
                    err(f"attestation requise manquante : {required}")

    validate_pin_policy()

    if problems:
        print(f"ÉCHEC : {len(problems)} problème(s) :")
        for p in problems:
            print(f"  - {p}")
        return 1
    print("OK : signature keyless + Rekor, provenance SLSA + SBOM exigées, épinglage par digest imposé.")
    return 0


def validate_pin_policy() -> None:
    # Politique d'épinglage par digest / registre de confiance.
    if not os.path.exists(PIN_POLICY):
        err("politique require-digest-pinned.yaml absente")
        return
    with open(PIN_POLICY, encoding="utf-8") as fh:
        doc = yaml.safe_load(fh)
    if doc.get("kind") != "ClusterPolicy":
        err("require-digest-pinned : ClusterPolicy attendu")
    if doc.get("spec", {}).get("validationFailureAction") != "Enforce":
        err("require-digest-pinned : validationFailureAction doit être Enforce")
    blob = yaml.safe_dump(doc)
    if "@sha256:" not in blob:
        err("require-digest-pinned : l'exigence @sha256: (épinglage) est absente")
    if "ghcr.io/optimiumnexusllc" not in blob:
        err("require-digest-pinned : le registre de confiance n'est pas imposé")


if __name__ == "__main__":
    sys.exit(main())
