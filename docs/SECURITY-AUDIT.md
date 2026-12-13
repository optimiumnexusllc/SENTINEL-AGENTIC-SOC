# SENTINEL-AGENTIC-SOC — Audit de sécurité (changements de session)

> Revue de sécurité ciblée, orientée preuves, des composants ajoutés récemment : endpoint console `/api/regtimer`, pack de contenu (`content/`), édition Scale (`scale/`). Mode : audit + remédiation. Portée OWASP : injection, path traversal, SSRF, auth/authz, isolation tenant, données non fiables, fuite de credential, XSS, supply-chain.

## Résumé exécutif

Le code examiné est robuste. **Une seule faiblesse confirmée** (sévérité **Low**, défense en profondeur) a été identifiée et **corrigée** ; aucune vulnérabilité Critical/High/Medium. Plusieurs risques potentiels examinés se sont révélés déjà mitigés en amont.

## Findings

### [Low] Fuite possible de la clé Auth-Key abuse.ch sur redirection HTTP — CORRIGÉ

Repository : optimiumnexusllc/SENTINEL-AGENTIC-SOC
Feature : feeds CTI (récupération réseau)
File : `content/sentinel_cti_feeds.py` · fonction `_http`
Type : SAST / sensitive-data-exposure
OWASP : A07:2021 (Identification & Auth Failures) / A10 (SSRF, voie de redirection)

Source → sink : `_http` ajoute l'en-tête `Auth-Key` (clé abuse.ch, secret) à la requête ; l'opener urllib par défaut **suit les redirections 3xx** et recopie les en-têtes custom vers la cible, y compris **cross-host**. Une redirection (serveur compromis, MITM en l'absence de TLS strict, changement d'endpoint) enverrait la clé à un hôte tiers.

Pourquoi risqué : exfiltration d'un secret d'API. Impact réel limité (endpoints abuse.ch constants, HTTPS vérifié), d'où **Low**.

Remédiation (appliquée) : opener dédié `_NoRedirect` qui **refuse toute redirection** (lève `HTTPError` au lieu de la suivre), combiné à un `HTTPSHandler` à contexte vérifiant les certificats. Les endpoints abuse.ch étant directs, une redirection est anormale. Test de non-régression ajouté (`test_http_opener_refuses_redirects`).

## Points vérifiés et jugés sains (false positives / déjà mitigés)

| Zone | Vérification | Verdict |
|---|---|---|
| `/api/regtimer` — param `case` | passé à `Cases.get()`, validé par `^CASE-\d{8}-[0-9a-f]+$` avant tout accès disque | **pas de path traversal** |
| `/api/regtimer` — auth | `_session(need_csrf=False)`, lecture seule, pas de mutation | OK (CSRF non requis en GET lecture) |
| `/api/regtimer` — isolation tenant | garde : un analyste non-admin ne charge que les cas de ses tenants | **pas de fuite inter-tenant** |
| Client JS regtimer | tous les `innerHTML` via échappement `h()` ; `notification_md` → blob de téléchargement, jamais injecté au DOM ; titre de cas échappé | **pas de XSS** |
| `sentinel_atomic` / `sentinel_playbooks` | chemins issus de la config opérateur (`ATOMIC_DIR`, `PLAYBOOKS_DIR`), pas d'entrée utilisateur ; `yaml.safe_load` (jamais `load`) | OK |
| `sentinel_vex` / `sentinel_reg_timer` | transformations pures ; `datetime.fromisoformat` (pas d'`eval`) | OK |
| Bus Scale (`sentinel_bus`) | `topic_for` assaini (charset sans `.`/`/`), `valid_topic` rejette `..`/`/` | **pas de traversal de topic** (durci en session précédente) |
| Supply-chain | stdlib only ; une dépendance optionnelle (PyYAML, `safe_load`) installée par l'opérateur | risque faible |

## Validation Summary

1. **Checks completed** : injection, path traversal, SSRF/redirection, auth/authz, isolation tenant, XSS source-to-sink, données non fiables (réseau), supply-chain sur les fichiers cités.
2. **Checks retried** : relecture du flux `case → Cases.get → _read_json` après suspicion de traversal → confirmé mitigé par la regex de `get()`.
3. **Newly identified after retry** : aucune au-delà du finding Low ci-dessus.
4. **Partial confidence** : surface AI/LLM du copilot (injection de prompt via contenu d'alerte) — **hors périmètre de cette passe**, déjà documentée comme risque résiduel dans `THREAT-MODEL.md`.
5. **Not covered** : revue exhaustive des ~16k lignes de l'installateur historique (hors changements de session) — voir ADR de dette technique.
6. **Reasons for non-coverage** : périmètre volontairement limité aux ajouts récents.
7. **False-positive checks** : le param `case` (traversal) et le rendu `notification_md` (XSS) ont été vérifiés et écartés.
8. **Overall confidence** : **élevée** sur le périmètre audité (ajouts de session) ; le reste de la plateforme relève d'un audit dédié.

> Cet audit ne prouve pas l'absence d'autres problèmes hors périmètre. Il couvre les composants ajoutés cette session.
