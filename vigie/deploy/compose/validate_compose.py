#!/usr/bin/env python3
"""Contrôle structurel de la stack docker-compose Vigie, sans Docker.

Vérifie que les services attendus existent et sont câblés correctement entre eux
(API -> Keycloak/regtimer/Postgres, portail -> API), que les images sont bâties
depuis le dépôt et que le schéma est monté à l'initialisation de la base.

Lancer : python3 -I deploy/compose/validate_compose.py
"""
import os
import sys

import yaml

COMPOSE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "docker-compose.yml")
EXPECTED = {"postgres", "keycloak", "regtimer", "api", "portal"}
problems: list[str] = []


def err(msg: str) -> None:
    problems.append(msg)


def main() -> int:
    with open(COMPOSE, encoding="utf-8") as fh:
        doc = yaml.safe_load(fh)
    services = doc.get("services", {})

    missing = EXPECTED - set(services)
    if missing:
        err(f"services manquants : {sorted(missing)}")

    api = services.get("api", {})
    api_env = api.get("environment", {})
    if "keycloak" not in str(api_env.get("OIDC_ISSUER", "")):
        err("api.OIDC_ISSUER ne pointe pas vers keycloak")
    if "regtimer" not in str(api_env.get("REGTIMER_URL", "")):
        err("api.REGTIMER_URL ne pointe pas vers regtimer")
    if str(api_env.get("PGUSER")) != "vigie_app":
        err("api doit se connecter en vigie_app (RLS)")
    api_deps = api.get("depends_on", {})
    for dep in ("postgres", "regtimer", "keycloak"):
        if dep not in api_deps:
            err(f"api devrait dépendre de {dep}")

    portal_env = services.get("portal", {}).get("environment", {})
    if "api" not in str(portal_env.get("VIGIE_API_URL", "")):
        err("portal.VIGIE_API_URL ne pointe pas vers l'api")

    for svc in ("regtimer", "api", "portal"):
        if "build" not in services.get(svc, {}):
            err(f"{svc} devrait être bâti depuis le dépôt (build)")

    pg_vols = " ".join(services.get("postgres", {}).get("volumes", []))
    if "schema.sql" not in pg_vols:
        err("postgres ne monte pas le schéma (schema.sql) à l'init")

    for svc in ("postgres", "regtimer", "api"):
        if "healthcheck" not in services.get(svc, {}):
            err(f"{svc} devrait exposer un healthcheck")

    if problems:
        print(f"ÉCHEC : {len(problems)} problème(s) :")
        for p in problems:
            print(f"  - {p}")
        return 1
    print(f"OK : {len(services)} services, câblage API/portail/DB cohérent, schéma monté.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
