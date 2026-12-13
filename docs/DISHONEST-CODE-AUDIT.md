# Audit « code malhonnête » — SENTINEL-AGENTIC-SOC

Deux audits parallèles (plugin dishonest-code-audit) sur le code de production
(console/copilot embarqués, `content/`, `scale/`) :
- **silent-failure-hunter** — chemins d'erreur : exceptions avalées, succès
  affiché alors que le backend a échoué, `fetch` sans gestion d'erreur.
- **stub-audit** — chemins « heureux » : boutons inertes, données figées
  servies comme live, TODO sur du livré, affordances factices.

Version auditée : 4.37.0. Aucune injection de prompt détectée dans le dépôt.

## Synthèse

| Spécialiste | HIGH | MEDIUM | LOW | Faux positifs / intentionnel |
|---|---|---|---|---|
| stub-audit | 0 | 0 | 1 | ~13 |
| silent-failure-hunter | 0 | 3 | 7 | 3 |

**Aucun finding HIGH.** Verdict stub : codebase réellement implémentée — chaque
bouton mène à un vrai appel serveur, les vues sont calculées sur requêtes
OpenSearch live ou état disque, les fallbacks (IA dégradée, YARA absent,
presse-papiers) sont honnêtes. Verdict silent-failure : gestion d'erreur
inhabituellement disciplinée — tout chemin mutateur renvoie un vrai 4xx/5xx et
le JS conditionne chaque toast de succès à `r.ok` ; le client Wazuh et
`provision_tenant_rbac` **lèvent** au lieu de renvoyer un faux succès.

## Corrigé

| # | Finding | Correctif |
|---|---------|-----------|
| SAFE-001 | Écriture d'audit `except OSError: pass` **silencieux** (console, copilot, broker, SOAR) → une opération mutatrice pouvait réussir et afficher « OK » pendant que son enregistrement d'audit était perdu (écart de contrôle conformité HDS/NIS2). | `LOG.error("AUDIT WRITE FAILED …")` dans les 4 écrivains : l'échec part dans journald (l'enregistrement d'audit y survit). L'opération n'est **pas** bloquée (ne pas interdire une réponse de sécurité parce que le disque d'audit est plein — voir note). |
| SAFE-003 | `api_overview` : `except Exception: pass` englobant → une panne totale de l'indexeur renvoyait 200 avec `threat=0` (faux « tout va bien »), sans champ d'erreur (contrairement aux endpoints vuln/compliance voisins). | Champ `overview_error` ajouté au payload (type de l'exception) ; les champs existants sont inchangés (aucun risque de régression UI). |
| SAFE-009 | VEX : `from_technical_detail` avalait l'échec d'enrichissement CVE → CVSS/EPSS/KEV silencieusement absents, **sous-estimant `priority()`** dans un document réglementaire, sans marqueur. | L'échec est marqué (`enrichment_error`) et **surfacé** dans le `detail` du VEX : « enrichissement indisponible ». |
| STUB-LOW | Boucle `forEach` morte (corps vide, commentaire « placeholders ») dans `console.html` ; les boutons étaient en réalité câblés plus bas. | Code mort retiré. |

## Documenté (non corrigé — correctif cosmétique évité)

- **SAFE-002** — `search_resilient` (copilot) : sur erreur d'agrégation/field-data,
  les clauses `match`/`wildcard` de l'analyste sont abandonnées et une requête
  quasi-`match_all` est rejouée, mais le panneau d'audit montre la requête
  **d'origine**. Surfacer honnêtement « requête dégradée » nécessite de propager
  un drapeau jusqu'à l'UI — à faire délibérément (plumbing UI), pas en demi-mesure.
  *Atténuation existante : `plan.intent` et la requête réelle sont visibles.*
- **SAFE-004…SAFE-008 (LOW)** — rapport tech « aucun événement » indistinct d'une
  erreur ; `execCommand("copy")` legacy ignore son retour ; loaders de lecture
  silencieux sur panne persistante (panneau vide sans feedback) ; toast « N mis à
  jour » masquant des échecs partiels ; playbooks invalides silencieusement
  écartés. Petits écarts d'honnêteté UI, à traiter par lot côté front.

## Faux positifs notables (vérifiés sûrs)

- `rule_deploy` code en dur `"ok": True` : la fonction appelée **lève** sur tout
  échec → jamais un faux succès (recommandation défensive : `"ok": ok`).
- `tenant_provision` calcule `ok` depuis la seule étape « role DLS » : cette
  étape est `required=True` et lève (→502) avant le calcul si l'isolation
  échoue → le contrôle critique d'isolation tenant est correctement reflété.

## Note de déploiement
SAFE-001 est corrigé en **journalisant** l'échec d'audit, pas en faisant échouer
l'opération. Un déploiement à exigence de preuve forte (audit infalsifiable)
peut vouloir la variante *fail-closed* (refuser la mutation si l'audit n'a pu
être écrit) ; c'est un arbitrage disponibilité/traçabilité laissé à l'opérateur.

## Limites
Revue statique à deux cadrages (erreur / succès). Les chemins non couverts et
les LOW UI sont listés ci-dessus.
