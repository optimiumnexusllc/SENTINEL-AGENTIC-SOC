#!/usr/bin/env python3
"""Contrôle structurel des manifestes Kustomize de Vigie, sans dépendance réseau.

Complémentaire (pas un substitut) à `kustomize build | kubeconform` : il vérifie
des COHÉRENCES CROISÉES qu'un validateur de schéma ne voit pas — sélecteurs liés
aux labels de pods, ports de sonde liés aux ports de conteneur, targetPort des
services, durcissement des conteneurs, et absence de secret en clair.

Sortie : liste des problèmes ; code de sortie non nul s'il y en a.
Lancer : python3 -I deploy/validate_manifests.py
"""
import os
import sys

import yaml

BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kustomize", "base")
SECRET_KEYS = {"PGPASSWORD", "PASSWORD", "SECRET", "TOKEN", "PRIVATE_KEY"}
problems: list[str] = []


def err(where: str, msg: str) -> None:
    problems.append(f"{where}: {msg}")


def load_docs(path: str) -> list[dict]:
    with open(path, encoding="utf-8") as fh:
        return [d for d in yaml.safe_load_all(fh) if isinstance(d, dict)]


def container_port_names(pod_spec: dict) -> set[str]:
    names = set()
    for c in pod_spec.get("containers", []):
        for p in c.get("ports", []):
            if "name" in p:
                names.add(p["name"])
    return names


def check_container_hardening(where: str, c: dict) -> None:
    sc = c.get("securityContext", {})
    if sc.get("allowPrivilegeEscalation") is not False:
        err(where, "allowPrivilegeEscalation doit être false")
    if sc.get("readOnlyRootFilesystem") is not True:
        err(where, "readOnlyRootFilesystem doit être true")
    if sc.get("capabilities", {}).get("drop") != ["ALL"]:
        err(where, "capabilities.drop doit être [ALL]")
    res = c.get("resources", {})
    if "requests" not in res or "limits" not in res:
        err(where, "resources.requests et resources.limits requis")


def check_deployment(name: str, doc: dict, selectors: dict) -> None:
    where = f"Deployment/{name}"
    spec = doc.get("spec", {})
    sel = spec.get("selector", {}).get("matchLabels", {})
    tmpl_labels = spec.get("template", {}).get("metadata", {}).get("labels", {})
    if not sel:
        err(where, "selector.matchLabels manquant")
    # Le sélecteur doit être un sous-ensemble des labels du template.
    for k, v in sel.items():
        if tmpl_labels.get(k) != v:
            err(where, f"selector {k}={v} absent des labels du template")
    selectors[name] = sel
    pod_spec = spec.get("template", {}).get("spec", {})
    pod_sc = pod_spec.get("securityContext", {})
    if pod_sc.get("runAsNonRoot") is not True:
        err(where, "pod securityContext.runAsNonRoot doit être true")
    port_names = container_port_names(pod_spec)
    for c in pod_spec.get("containers", []):
        cwhere = f"{where}/{c.get('name')}"
        check_container_hardening(cwhere, c)
        # Les sondes httpGet doivent viser un port de conteneur nommé existant.
        for probe in ("livenessProbe", "readinessProbe", "startupProbe"):
            hg = c.get(probe, {}).get("httpGet") if probe in c else None
            if hg and isinstance(hg.get("port"), str) and hg["port"] not in port_names:
                err(cwhere, f"{probe} vise le port '{hg['port']}' non déclaré")


def check_service(name: str, doc: dict, selectors: dict, pod_port_names: dict) -> None:
    where = f"Service/{name}"
    spec = doc.get("spec", {})
    sel = spec.get("selector", {})
    # Le sélecteur de service doit correspondre à un déploiement connu.
    match = [d for d, s in selectors.items() if s and all(sel.get(k) == v for k, v in s.items())]
    if not match:
        err(where, "selector ne correspond à aucun Deployment")
    for p in spec.get("ports", []):
        tp = p.get("targetPort")
        if isinstance(tp, str) and match and tp not in pod_port_names.get(match[0], set()):
            err(where, f"targetPort '{tp}' non déclaré par {match[0]}")


def check_no_cleartext_secrets(name: str, doc: dict) -> None:
    if doc.get("kind") == "ConfigMap":
        for k in doc.get("data", {}):
            if k.upper() in SECRET_KEYS:
                err(f"ConfigMap/{name}", f"clé secrète '{k}' interdite dans un ConfigMap")
    if doc.get("kind") == "Secret":
        err(f"Secret/{name}", "aucun Secret ne doit figurer dans le dépôt (OpenBao)")


def main() -> int:
    files = sorted(f for f in os.listdir(BASE) if f.endswith(".yaml") and f != "kustomization.yaml")
    docs = []
    for f in files:
        for d in load_docs(os.path.join(BASE, f)):
            docs.append(d)

    for d in docs:
        if not d.get("apiVersion") or not d.get("kind") or not d.get("metadata", {}).get("name"):
            err("manifeste", f"apiVersion/kind/metadata.name requis ({d.get('kind')})")

    selectors: dict = {}
    pod_port_names: dict = {}
    for d in docs:
        if d.get("kind") == "Deployment":
            name = d["metadata"]["name"]
            check_deployment(name, d, selectors)
            pod_port_names[name] = container_port_names(d["spec"]["template"]["spec"])
    for d in docs:
        if d.get("kind") == "Service":
            check_service(d["metadata"]["name"], d, selectors, pod_port_names)
        check_no_cleartext_secrets(d.get("metadata", {}).get("name", "?"), d)

    # La kustomization de base doit référencer chaque fichier de ressource.
    kpath = os.path.join(BASE, "kustomization.yaml")
    listed = set(load_docs(kpath)[0].get("resources", []))
    missing = set(files) - listed
    if missing:
        err("kustomization base", f"ressources non référencées : {sorted(missing)}")

    if problems:
        print(f"ÉCHEC : {len(problems)} problème(s) :")
        for p in problems:
            print(f"  - {p}")
        return 1
    n_dep = sum(1 for d in docs if d.get("kind") == "Deployment")
    n_svc = sum(1 for d in docs if d.get("kind") == "Service")
    print(f"OK : {len(docs)} manifestes, {n_dep} Deployment, {n_svc} Service, cohérences croisées vérifiées.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
