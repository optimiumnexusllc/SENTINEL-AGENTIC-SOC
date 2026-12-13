# Registre de dette technique — SENTINEL-AGENTIC-SOC

Inventaire priorisé de la dette technique, chaque item avec son coût, son
risque et un chemin de remédiation. Priorité = impact × probabilité, pondérée
par le coût de remédiation. État au v4.34.0.

## Vue d'ensemble

| # | Dette | Catégorie | Sévérité | Effort | Priorité |
|---|-------|-----------|----------|--------|----------|
| D1 | Modules non importables (effets de bord à l'import) | Testabilité | Élevée | Moyen | **P1** |
| D2 | Deux copies de l'installeur synchronisées à la main | Maintenabilité | Moyenne | Faible | **P1** |
| D3 | Pas de tests d'intégration endpoints/phases | Testabilité | Moyenne | Élevé | P2 |
| D4 | Installeur monolithique (~14,9k lignes, modules en heredoc) | Lisibilité | Moyenne | Élevé | P2 |
| D5 | Logique d'envoi HTTP dupliquée (chemins de téléchargement) | Duplication | Faible | Faible | P3 |
| D6 | Modules `content/`/`scale/` autonomes vs embarqués | Duplication | Faible | Moyen | P3 |

## Détail

### D1 — Modules non importables · P1
**Problème.** Plusieurs modules embarqués (console, copilot, soar) exécutent du
code au niveau module (lecture de `CFG` et de fichiers de config à l'import),
ce qui empêche de les `import` dans un test unitaire sans environnement complet.
C'est l'angle mort n°1 de `docs/TESTING.md` : console/copilot/soar ne sont
couverts que par `py_compile`, pas par des tests de comportement.
**Risque.** Une régression de logique (auth, isolation tenant, routage) passe la
CI. Déjà matérialisé par les bugs que seul le fuzz a attrapés côté `content/`.
**Remédiation (cf. ADR 0001).** Isoler les effets de bord derrière une
initialisation paresseuse ou une injection de `CFG` : `def get_cfg()` mémoïsé au
lieu d'un `CFG = load()` au niveau module ; garder la logique pure dans des
fonctions testables ; `if __name__ == "__main__":` pour le démarrage serveur.
Cible : couvrir le handler console comme `test_copilot_pipeline.py` couvre le
pipeline (session factice + indexeur simulé).
**Valeur.** Débloque D3 (harnais d'endpoint) à moindre coût.

### D2 — Deux copies de l'installeur · P1
**Problème.** `/home/claude/hds/…-install.sh` (copie de travail) et
`install/…-install.sh` (copie dépôt) doivent rester `diff -q` identiques, par
`cp` manuel. Risque de dérive silencieuse si un commit ne synchronise qu'une copie.
**Risque.** Dérive → la copie publiée diverge de la copie testée.
**Remédiation.** Source unique : conserver uniquement la copie dépôt et générer
la copie de travail à la demande ; OU ajouter un job CI qui échoue si les deux
chemins diffèrent (quand les deux sont versionnés). À défaut, documenter la
synchro comme étape obligatoire dans le skill de build-guard.

### D3 — Pas de tests d'intégration endpoints/phases · P2
**Problème.** Les endpoints console (auth, CSRF, DLS forcé, routage) et les
phases d'installation Bash ne sont testés qu'indirectement (syntaxe + compile).
**Remédiation.** Dépend de D1. Ensuite : harnais instanciant le handler avec une
session factice + indexeur simulé ; job CI optionnel de smoke-deploy en
conteneur (`bootstrap.sh --dry-run` + sous-ensemble de phases). Cf. plan
`docs/TESTING.md`.

### D4 — Installeur monolithique · P2
**Problème.** ~14,9k lignes, 12 modules Python + 2 pages HTML embarqués en
heredoc. Les modules doivent être extraits pour être lintés/testés.
**Atténuation déjà en place.** CI extrait et compile chaque bloc ; `node --check`
sur le JS ; équilibre heredoc vérifié (30/30). Le choix mono-artefact est
assumé (cf. ADR 0001 : installation en une commande, aucune dépendance réseau).
**Remédiation (si besoin).** Garder les modules comme fichiers de dépôt source
de vérité + parité CI (partiellement fait pour `content/`/`scale/`), l'installeur
devenant un artefact assemblé. Non prioritaire tant que la parité CI tient.

### D5 — Logique d'envoi HTTP dupliquée · P3
**Problème.** Plusieurs chemins de téléchargement (markdown, JSON, navigator)
reconstruisent les en-têtes à la main au lieu de passer par `_send`/un assistant
commun, d'où un risque d'oubli d'en-tête (ex. la CSP est posée au niveau nginx,
donc non impactée, mais `nosniff`/`Content-Disposition` sont répétés).
**Remédiation.** Factoriser un `_send_attachment(ctype, filename, body)`.

### D6 — Doublons autonome/embarqué · P3
**Problème.** `content/`/`scale/` existent en fichiers de dépôt ET, pour certains,
en logique proche de l'embarqué. Risque de divergence de comportement.
**Remédiation.** Confirmer la source unique par pack (les packs `content`/`scale`
sont livrés par copie de fichiers, pas de heredoc — déjà sain) ; documenter quel
module vit où.

## Suivi
Les items P1 (D1, D2) sont les plus rentables : ils débloquent la couverture de
test réelle et suppriment un risque de dérive, pour un effort faible à moyen.
