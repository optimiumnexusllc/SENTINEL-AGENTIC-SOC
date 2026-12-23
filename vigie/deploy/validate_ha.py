#!/usr/bin/env python3
"""Contrôle des invariants de haute disponibilité, sans cluster.

Vérifie que : chaque Deployment répartit ses répliques (topologySpread +
anti-affinité) ; chaque HPA garde >= 2 répliques minimum ; le cluster PostgreSQL
a >= 3 instances avec au moins un standby synchrone (bascule sans perte).

Lancer : python3 -I deploy/validate_ha.py
"""
import os
import sys

import yaml

BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kustomize", "base")
MIN_HPA_REPLICAS = 2
MIN_PG_INSTANCES = 3
problems: list[str] = []


def err(msg: str) -> None:
    problems.append(msg)


def load_all() -> list[dict]:
    docs: list[dict] = []
    for f in sorted(os.listdir(BASE)):
        if f.endswith(".yaml") and f != "kustomization.yaml":
            with open(os.path.join(BASE, f), encoding="utf-8") as fh:
                docs.extend(d for d in yaml.safe_load_all(fh) if isinstance(d, dict))
    return docs


def check_deployment_spread(doc: dict) -> None:
    name = doc.get("metadata", {}).get("name")
    pod = doc.get("spec", {}).get("template", {}).get("spec", {})
    if not pod.get("topologySpreadConstraints"):
        err(f"Deployment/{name} : topologySpreadConstraints manquant (HA)")
    if not pod.get("affinity", {}).get("podAntiAffinity"):
        err(f"Deployment/{name} : podAntiAffinity manquant (HA)")


def check_hpa(doc: dict) -> None:
    name = doc.get("metadata", {}).get("name")
    mn = doc.get("spec", {}).get("minReplicas")
    if not isinstance(mn, int) or mn < MIN_HPA_REPLICAS:
        err(f"HPA/{name} : minReplicas doit être >= {MIN_HPA_REPLICAS}")


def check_cluster(doc: dict) -> None:
    name = doc.get("metadata", {}).get("name")
    spec = doc.get("spec", {})
    if spec.get("instances", 0) < MIN_PG_INSTANCES:
        err(f"Cluster/{name} : instances doit être >= {MIN_PG_INSTANCES}")
    if spec.get("minSyncReplicas", 0) < 1:
        err(f"Cluster/{name} : minSyncReplicas >= 1 (bascule synchrone sans perte)")
    if not spec.get("affinity", {}).get("enablePodAntiAffinity"):
        err(f"Cluster/{name} : enablePodAntiAffinity requis")


OVERLAYS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kustomize", "overlays")


def load_yaml(path: str) -> list[dict]:
    with open(path, encoding="utf-8") as fh:
        return [d for d in yaml.safe_load_all(fh) if isinstance(d, dict)]


def check_active_active() -> None:
    # L'overlay actif/actif impose une répartition STRICTE par zone (DoNotSchedule).
    path = os.path.join(OVERLAYS, "active-active", "active-active-patches.yaml")
    if not os.path.exists(path):
        err("overlay active-active : patch manquant")
        return
    txt = open(path, encoding="utf-8").read()
    if "topology.kubernetes.io/zone" not in txt or "DoNotSchedule" not in txt:
        err("active-active : répartition stricte par zone (DoNotSchedule) attendue")


def check_active_passive() -> None:
    # L'overlay actif/passif met le cluster PostgreSQL en mode RÉPLICA (streaming).
    path = os.path.join(OVERLAYS, "active-passive", "kustomization.yaml")
    if not os.path.exists(path):
        err("overlay active-passive : kustomization manquante")
        return
    txt = open(path, encoding="utf-8").read()
    if "replica" not in txt or "pg_basebackup" not in txt or "externalClusters" not in txt:
        err("active-passive : cluster PostgreSQL en mode réplica (streaming) attendu")


def main() -> int:
    docs = load_all()
    deployments = [d for d in docs if d.get("kind") == "Deployment"]
    hpas = [d for d in docs if d.get("kind") == "HorizontalPodAutoscaler"]
    clusters = [d for d in docs if d.get("kind") == "Cluster"]

    for d in deployments:
        check_deployment_spread(d)
    for h in hpas:
        check_hpa(h)
    for c in clusters:
        check_cluster(c)

    if not clusters:
        err("aucun Cluster PostgreSQL (CloudNativePG) trouvé")
    if len(hpas) < len(deployments):
        err("chaque Deployment stateless devrait avoir un HPA")

    # Topologies HA (actif/actif multi-zone, actif/passif inter-région).
    check_active_active()
    check_active_passive()

    if problems:
        print(f"ÉCHEC : {len(problems)} problème(s) :")
        for p in problems:
            print(f"  - {p}")
        return 1
    print(f"OK : {len(deployments)} Deployments répartis, {len(hpas)} HPA (min>=2), cluster PG HA ({len(clusters)}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
