# ADR 0001 — Installateur mono-artefact (Bash + modules embarqués)

- **Statut** : accepté
- **Date** : 2026-12-13
- **Décideurs** : Optimium Nexus LLC

## Contexte

SENTINEL-AGENTIC-SOC est distribué comme **un seul script Bash** (`sentinel-agentic-soc-install.sh`, ~1 Mo, ~16k lignes) qui embarque, via heredocs, l'ensemble des modules Python (stdlib) et des pages HTML/JS de la console et du copilot, plus un agent-kit en base64. L'installation est idempotente et sans Docker.

Ce choix sert la cible : un **MSSP white-label** qui déploie sur une VM unique, veut **un seul artefact à auditer et à transférer**, sans chaîne de build côté client, sans registre de paquets, sans dépendances exotiques.

## Décision

Conserver la **distribution mono-artefact** comme forme livrée, et traiter la maintenabilité par l'outillage plutôt qu'en fragmentant la livraison.

## Conséquences

### Positives
- **Auditabilité** : un fichier, un hash, une revue.
- **Portabilité** : `curl | bash` ou copie unique ; aucune résolution de dépendances chez le client.
- **Idempotence** : relançable, phases ciblables (`--only`).
- **Souveraineté** : rien à tirer d'un registre au déploiement.

### Négatives (dette assumée)
- **Testabilité des modules** : le code Python/JS vit dans des heredocs, non importable directement → risque de régression silencieuse.
- **Fragilité des heredocs** : un déséquilibre casse l'installation sans erreur de syntaxe Bash.
- **Revue** : un diff touche un très gros fichier.
- **Couplage** : logique applicative et logique d'installation cohabitent.

## Mitigations en place

- **CI** : `bash -n`, `shellcheck -S error`, **équilibre des heredocs** (15/15 + agent-kit 1/1), **compilation des modules Python embarqués** (extraction + `py_compile`), **parse du JS embarqué** (`node --check` console + copilot), cohérence `VERSION`.
- **Tests de non-régression** hors installateur : `tests/test_copilot_pipeline.py` (pipeline copilot + isolation tenant), `scale/tests` (16), `content/tests` (38).
- **Skill `sentinel-build-guard`** : séquence de vérification obligatoire avant tout commit.
- **Copie de travail synchronisée** (`hds/` ↔ `install/`), diff identique vérifié.

## Chemin de migration (si la dette devient coûteuse)

Sans renoncer au mono-artefact livré :
1. **Source éclatée + build** : déplacer les modules embarqués vers une arborescence source (`src/python/`, `src/web/`), testés/lintés indépendamment, et **générer** l'installateur par un `build.sh` qui réassemble les heredocs. La livraison reste un fichier ; le développement devient modulaire.
2. **Tests de modules** : une fois importables, couvrir les modules critiques (console, copilot, soar) par des tests unitaires comme déjà fait pour `scale/` et `content/`.
3. **Édition Scale** : pour les déploiements multi-nœuds, l'architecture en couches (`docs/SCALE.md`) sort déjà la logique lourde du mono-VM vers des services dédiés.

> Décision révisable : rouvrir cet ADR si le volume de changements applicatifs dans l'installateur dépasse régulièrement ce que la revue d'un gros diff permet de maîtriser.
