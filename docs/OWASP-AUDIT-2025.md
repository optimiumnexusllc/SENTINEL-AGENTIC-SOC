# Audit OWASP Top 10:2025 — SENTINEL-AGENTIC-SOC

Revue statique de première passe de la console + API embarquées
(`install/sentinel-agentic-soc-install.sh` : handlers `ThreadingHTTPServer`
console et copilot) et des modules `content/` / `scale/`. Ce document n'est
pas une preuve d'exploitabilité en production ; il liste des findings avec
**sévérité** (impact si réel) et **confiance** (force de la preuve) séparées.

Version auditée : 4.33.0 · Portée : contrôle d'accès, injection, auth/session,
secrets, crypto, SSRF, logging, conditions exceptionnelles, mauvaise config.

## Synthèse

**Aucun finding Critique ou Élevé.** La surface HTTP est saine : bind
`127.0.0.1` par défaut, TLS 1.2/1.3 durci à la terminaison nginx, pas de CORS
permissif, pas de SSRF, isolation tenant appliquée côté backend par
authentification *pass-through* (le serveur rejoue les identifiants de
l'utilisateur vers l'indexeur, qui applique son RBAC/DLS réel — pas
d'escalade de privilège côté console).

Un seul correctif appliqué cette passe : ajout de l'en-tête
**Content-Security-Policy** (seul en-tête de sécurité qui manquait). Deux
constats résiduels de faible sévérité sont documentés comme risques acceptés.

| # | Catégorie | Sévérité | Confiance | État |
|---|-----------|----------|-----------|------|
| 1 | A02 Mauvaise configuration — CSP absente | Moyenne | Élevée | ✅ Corrigé |
| 2 | A04 Défaillances cryptographiques — identifiant en clair en mémoire de session | Faible | Élevée | Risque accepté (inhérent au pass-through) |
| 3 | A10 Conditions exceptionnelles — message d'exception dans la 500 | Faible | Élevée | Risque accepté (console authentifiée, bind local) |
| 4 | A01 Contrôle d'accès — jeton CSRF non imposé sur la plupart des mutations | Faible (info) | Élevée | Mitigé par `SameSite=Strict` |

## Findings

### 1 — [Moyenne] A02 : Content-Security-Policy absente · ✅ Corrigé
- **Emplacement :** bloc `server` nginx (heredoc installeur), en-têtes `add_header`.
- **Preuve :** nginx posait HSTS, `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy` — mais
  **aucune** directive `Content-Security-Policy`.
- **Point d'entrée / portée :** toutes les réponses HTML (console, copilot,
  rapports exec/tech) servies via le proxy.
- **Impact potentiel :** absence de défense en profondeur contre le XSS (une
  injection échappant à l'échappement `h()` pourrait exfiltrer vers une origine
  tierce) et absence de verrou `base-uri` / `form-action`. CWE-693 (défaillance
  de mécanisme de protection).
- **Mitigations déjà présentes :** sorties échappées par `h()` ; `X-Frame-Options`
  couvre déjà le clickjacking ; pages 100 % autonomes (aucun script/CDN externe).
- **Correctif appliqué :**
  ```
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline';
    style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:;
    connect-src 'self'; frame-ancestors 'self'; base-uri 'none';
    form-action 'self'; object-src 'none'
  ```
  `'unsafe-inline'` est requis (gestionnaires d'événements et styles en ligne des
  pages autonomes) ; la CSP apporte malgré tout `connect-src 'self'`
  (anti-exfiltration), `frame-ancestors 'self'`, `base-uri 'none'`,
  `form-action 'self'` et `object-src 'none'`.
  **Portée (corrigée après revue council) :** la CSP est posée **uniquement sur
  les apps maison** (`location /console/` et `/copilot/`), **pas** au niveau
  serveur. La console SIEM (OpenSearch Dashboards) servie en `/` a besoin de
  `script-src 'unsafe-eval'` et de workers `blob:` ; une CSP serveur stricte
  l'aurait cassée (elle aurait été héritée par `/`). Conformément à la règle
  d'héritage `add_header` de nginx, les six en-têtes de sécurité sont re-listés
  dans chaque bloc `location` concerné.
- **Sévérité :** Moyenne (défense en profondeur sur une console d'administration
  sensible). **Confiance :** Élevée (en-tête confirmé absent, correctif vérifié).

### 2 — [Faible] A04 : identifiant utilisateur conservé en clair en mémoire
- **Emplacement :** `sentinel_console.py`, `login()` → `SESSIONS[token] = {... "pwd": pwd ...}`.
- **Chaîne :** le mot de passe est réutilisé à chaque requête
  (`sentinelai.Indexer(CFG, sess["user"], sess["pwd"])`) pour rejouer
  l'authentification vers l'indexeur avec les droits réels de l'utilisateur.
- **Impact :** un vidage mémoire (core dump, autre vulnérabilité de lecture)
  exposerait des identifiants vivants. CWE-316 (stockage en clair en mémoire).
- **Mitigations :** jamais persisté sur disque ; cookie `Secure; HttpOnly;
  SameSite=Strict` ; expiration de session ; verrou `SLOCK`.
- **Analyse :** **trade-off inhérent** au modèle pass-through (aucun magasin de
  secrets séparé, le backend applique l'isolation tenant avec les identifiants
  de l'utilisateur). Alternative = échange de jeton côté indexeur, non garanti
  disponible. **Risque accepté et documenté.** Sévérité Faible, confiance Élevée.

### 3 — [Faible] A10 : message d'exception renvoyé dans la réponse 500
- **Emplacement :** gardes `do_GET`/`do_POST` → `_send(500, {"error": ... + str(exc)[:300]})`.
- **Impact :** divulgation du type et du message d'exception au client
  (CWE-209). Utile au diagnostic admin, mais fuite d'information mineure.
- **Mitigations :** console authentifiée, bind `127.0.0.1`, message tronqué à
  300 caractères, pas de trace de pile. **Risque accepté** (valeur diagnostic >
  risque sur une console locale authentifiée). Sévérité Faible.

### 4 — [Faible/info] A01 : jeton CSRF généré mais non imposé sur la plupart des mutations
- **Emplacement :** la quasi-totalité des handlers appellent `_admin(need_csrf=False)`.
- **Analyse :** un jeton CSRF (`X-SENTINEL-CSRF`) existe et est vérifiable, mais
  n'est quasi jamais imposé ; la protection repose donc sur le cookie
  `SameSite=Strict`, qui **empêche** l'envoi du cookie en requête cross-site sur
  les navigateurs modernes. Risque réel faible ; recommandation de défense en
  profondeur : imposer le jeton sur les endpoints POST sensibles. Sévérité
  Faible/informationnel.

## Catégories évaluées sans finding

- **A01 (reste) :** isolation tenant appliquée côté backend (pass-through RBAC/DLS) ;
  accès `/reports/` sous regex stricte + préfixe tenant vérifié ; pas de
  path-traversal (chemins serveur ou `rid` générés) ; **pas de SSRF** (aucun
  `urlopen` sur URL fournie par l'utilisateur).
- **A05 Injection :** SOAR exécute via `bash -c` avec arguments **positionnels**
  (`$1 $2`…) puis argv `python3` — aucune réévaluation shell ; chaînes
  d'enrôlement affichées (non exécutées) et issues d'un fichier serveur ;
  requêtes indexeur via l'API (pas de SQL concaténé) ; aucun `os.system`.
- **A03 Chaîne d'approvisionnement :** modules Python **stdlib uniquement**
  (PyYAML optionnel) → surface de dépendances minimale.
- **A07 Authentification :** jetons de session `secrets.token_urlsafe(32)` ;
  délai de 1,5 s + limite de débit à l'échec ; délégation de la robustesse du
  mot de passe au backend Wazuh/indexeur.
- **A09 Logging :** `audit()` sur login/échec/actions ; aucun secret journalisé
  (vérifié).

## Limites de la revue

Revue **statique** : ne confirme pas l'intention métier, les en-têtes réellement
déployés, les versions runtime, les CVE de dépendances, ni le comportement
multi-service. Le scan dynamique (conformité, BOLA/BFLA) nécessite un endpoint
vivant et des identifiants — voir `docs/TESTING.md` (angle mort smoke-deploy).
