# Audit finecomb — SENTINEL-AGENTIC-SOC

Passe de validation indépendante (checklist exhaustive finecomb), orientée sur
des angles non couverts par l'audit OWASP 2025 et la revue council :
**concurrence / thread-safety**, **ReDoS**, **atomicité des écritures fichier**,
épuisement de ressources, secrets. Version auditée : 4.36.0.

## Synthèse

**Aucun finding Critique ou Élevé.** La cible (console/copilot `ThreadingHTTPServer`
stdlib + couche données fichier) est globalement saine. Un durcissement
concurrence appliqué ; un constat ReDoS borné documenté.

| # | Dimension | Sévérité | État |
|---|-----------|----------|------|
| 1 | Concurrence — rate-limit muté hors verrou | Faible | ✅ Corrigé |
| 2 | ReDoS — regex de caviardage email, O(n²) au pire | Faible (info) | Documenté (entrée bornée) |

## Ce qui est sain (vérifié)

- **Couche données** (`sentinel_modules`) : `threading.RLock()` + écriture
  `*.tmp` puis `os.replace` **atomique** → pas de corruption ni d'écriture
  partielle sous accès concurrents. Journaux en append. Correct.
- **Sessions** : `SESSIONS` protégé par `SLOCK` (lecture, purge d'expiration,
  comparaison CSRF en temps constant via `secrets.compare_digest`).
- **Autres regex** sur entrée non fiable : quantificateurs bornés ou non
  ambigus (id de cas `CASE-\d{8}-[0-9a-f]+`, domaines délimités par points,
  IBAN `{3,7}`) → pas de backtracking catastrophique.
- **Corps de requête** borné (`_json_body` cap 16 Kio) → pas d'épuisement mémoire.

## Findings

### 1 — [Faible] Concurrence : rate-limit muté hors verrou · ✅ Corrigé
- **Emplacement :** `_rate_ok` (handlers console ET copilot).
- **Problème :** `sess["hits"]` était lu-modifié-écrit **sans `SLOCK`**. Sous
  `ThreadingHTTPServer`, deux requêtes concurrentes d'une même session peuvent
  voir `len < plafond` simultanément et dépasser `ASK_PER_MIN`.
- **Impact :** contournement partiel d'un plafond de requêtes (contrôle de coût
  souple, **pas** une frontière d'authentification). Faible.
- **Correctif :** lecture-modification-écriture de `hits` encapsulée dans
  `with SLOCK:` dans les deux handlers (appel hors verrou → aucun interblocage).

### 2 — [Faible/info] ReDoS borné sur la regex de caviardage email
- **Emplacement :** `sentinelai._RE_EMAIL.sub("<EMAIL>", text)` (caviardage PII
  avant journalisation/LLM).
- **Analyse :** `[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}` a le profil
  email classique, mais un **seul** groupe répété → backtracking **O(n²)** au
  pire (polynomial), **pas** exponentiel. Sur du texte SOC borné, négligeable.
- **Recommandation :** si cette fonction devait un jour traiter des blobs non
  bornés, ancrer/limiter la longueur. Pas de correctif nécessaire aujourd'hui.

## Limites
Revue statique. Les chemins concurrents ne sont pas rejoués sous charge réelle ;
l'atomicité `os.replace` est garantie par POSIX, non testée ici sous contention.
