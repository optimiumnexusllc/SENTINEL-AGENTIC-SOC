# SENTINEL-AGENTIC-SOC — Stratégie de test

> Ce que la plateforme vérifie aujourd'hui, par quels moyens, les angles morts et le plan pour les combler. Objectif : une couverture **vérifiable** (pas seulement « ça marche chez moi »), cohérente avec la distribution mono-artefact (voir `docs/adr/0001-single-artifact-installer.md`).

## Pyramide de test actuelle

| Niveau | Portée | Moyens | Exécuté par |
|---|---|---|---|
| **Statique** | installateur, bootstrap, installeurs Scale/Content | `bash -n`, `shellcheck -S error`, équilibre des heredocs, cohérence `VERSION` | CI |
| **Compilation** | 11 modules Python embarqués + modules `scale/` et `content/` | `py_compile` (extraction des embarqués) | CI |
| **Parse UI** | JS de `console.html` et `copilot.html` | `node --check` (extraction) | CI |
| **Unitaire / non-régression** | copilot (résilience + isolation tenant), bus Scale, pack Content | `unittest` (5 + 16 + 45 tests) | CI |
| **Robustesse (fuzz)** | parseurs d'entrées non fiables (CTI, VEX, minuteur, playbooks) face à ~30 valeurs hostiles | `content/tests/test_fuzz.py` | CI |

## Matrice de couverture par composant

| Composant | Couverture | Détail |
|---|---|---|
| **Copilot** (pipeline NL→SIEM) | ✅ forte | `tests/test_copilot_pipeline.py` : plan→requête→recherche→réponse, repli heuristique, auto-réparation sur mapping cassé, **filtre tenant toujours présent, aucune fuite** |
| **Bus Scale** | ✅ forte | offsets, isolation tenant, DLQ, replay, rotation de segment, lecture résiliente, backend Kafka échoue proprement, assainissement de topic hostile |
| **Pack Content** | ✅ forte | parseurs CTI (+ refus de redirection anti-fuite Auth-Key), store IOC (dedupe/TTL/export), Atomic (+ parseur de secours), playbooks (validation/mapping/rendu), VEX CycloneDX (validité schéma, priorités, enrichissement), minuteur réglementaire (régimes, échéances, dépassement, fuseaux, dossier), **fuzz anti-plantage sur entrées malformées** |
| **Normalisation OCSF-lite** | ✅ | mapping sévérité, familles, observables |
| **Installateur — phases** | ⚠️ partielle | syntaxe + compilation des modules ; **pas de test d'exécution des phases** |
| **Console — endpoints** | ⚠️ partielle | logique `api_regtimer` testée hors console (mapping cas→dossier) ; **pas de test d'intégration HTTP** |
| **Déploiement bout-en-bout** | ❌ | aucun smoke-test sur une VM réelle en CI |

## Angles morts et risques

1. **Phases d'installation** non exécutées en CI (seule la syntaxe l'est) — une régression de logique Bash passe la CI.
2. **Endpoints console** (`ThreadingHTTPServer`) non testés en intégration — auth, CSRF, DLS forcé, routage.
3. **Pas de smoke-deploy** : la chaîne complète (Wazuh + indexeur + services) n'est validée que manuellement.

## Plan priorisé

1. **Rendre les modules importables** (voir ADR 0001, chemin de migration) pour couvrir console/copilot/soar par des tests unitaires comme `scale/` et `content/`. *(ROI élevé)*
2. **Harnais d'endpoint console** : instancier le handler avec une session factice et un indexeur simulé (comme `test_copilot_pipeline.py`) pour tester auth, CSRF, isolation tenant et routage sans VM. *(ROI élevé)*
3. **Smoke-deploy en conteneur** : job CI optionnel qui lance `bootstrap.sh --dry-run` puis un sous-ensemble de phases dans une image Ubuntu, vérifiant que les services démarrent. *(ROI moyen, coût CI)*
4. ~~**Property-based / fuzz** sur les parseurs (CTI, VEX, minuteur, playbooks) pour durcir contre des entrées malformées.~~ ✅ **Fait** (`content/tests/test_fuzz.py`) — a révélé et corrigé 5 plantages sur entrées hostiles (itération de dict, type non-hashable, `None`/`str` au lieu de dict).

## Comment lancer les tests en local

```bash
# statique (cf. skill sentinel-build-guard)
bash -n install/sentinel-agentic-soc-install.sh && shellcheck -S error install/sentinel-agentic-soc-install.sh
# unitaires
python3 -m unittest tests/test_copilot_pipeline.py
python3 -m unittest discover -s scale/tests
python3 -m unittest discover -s content/tests
```

> La CI (`.github/workflows/ci.yml`) rejoue l'ensemble à chaque push/PR ; toute régression casse le build.
