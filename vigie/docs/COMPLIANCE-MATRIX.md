# Vigie — Dossier de conformité citable (traçabilité obligations ↔ preuves)

Ce dossier relie chaque **obligation réglementaire** pertinente à la **preuve
concrète** déjà livrée et testée dans Vigie (chemin dans le dépôt + test). Les
textes d'articles sont cités depuis **EUR‑Lex**, récupérés via l'expert
réglementaire Ansvar (corpus `eu-regulations`, vérifiés le 2026‑12‑22).

> **Portée et honnêteté.** Ceci est une **matrice de traçabilité technique**, pas
> une certification ni un avis juridique (Vigie n'est pas avocat). La plateforme
> fournit des **moyens techniques** à l'appui des obligations ; la conformité
> effective dépend du déploiement de l'opérateur, de ses procédures et de la
> qualification de l'entité (entité essentielle/importante, fabricant, entité
> financière). Les délais sont cités d'après le texte des règlements ; une
> édition consolidée plus récente peut exister (voir les notes d'édition
> EUR‑Lex) — à vérifier avant tout usage réglementaire.

## 1. Mesures de gestion des risques / sécurité du traitement

**NIS2 art. 21** (mesures de gestion des risques) exige des mesures « techniques,
opérationnelles et organisationnelles » incluant au moins : analyse de risque et
sécurité des systèmes ; **traitement des incidents** ; **continuité d'activité,
sauvegarde et reprise après sinistre** ; **sécurité de la chaîne
d'approvisionnement** ; **traitement et divulgation des vulnérabilités** ;
**cryptographie** ; contrôle d'accès et gestion des actifs ; **authentification
multifacteur**. **RGPD art. 32** exige notamment chiffrement, **confidentialité,
intégrité, disponibilité et résilience**, capacité de **restauration** après
incident, et un **processus de test régulier** de l'efficacité des mesures.

| Exigence (NIS2 21 / RGPD 32) | Preuve livrée dans Vigie | Validation |
| --- | --- | --- |
| Traitement & divulgation des vulnérabilités, priorisation par le risque | `apps/api` ingestion Wazuh + `content/priority` (score §7, KEV/EPSS, override), `cti/` enrichissement | e2e priorité + CTI (tests API) |
| Traitement des incidents, décisions gouvernées | `soar/engine.ts` (« l'IA propose, le code vérifie ») + `incidents/`, `audit_log` **append‑only** | e2e SOAR (garde déterministe, 4‑eyes, idempotence) + contrôle RLS append‑only |
| Continuité / sauvegarde / **reprise après sinistre** | `deploy/dr/dr-drill.sh` (standby **synchrone**, RPO=0, RTO mesuré), HA CloudNativePG | **drill DR rejoué** (CI `dr-drill`) : 0 perte |
| **Sécurité de la chaîne d'approvisionnement** | SBOM CycloneDX + **signatures Sigstore** (images + binaires), builds **reproductibles**, politique d'admission Kyverno | CI `binaries-reproducible`, `deploy-manifests`, release signé |
| Contrôle d'accès, isolation, gestion des actifs | **RLS fail‑closed** (`packages/db`), OIDC/Keycloak (rôles), `agent-gateway` **mTLS anti‑usurpation** | test d'isolation RLS (6 contrôles) + handshake mTLS de bout en bout |
| Cryptographie | mTLS TLS 1.2+ (gateway), OIDC RS256/JWKS, secrets en **OpenBao** (hors dépôt) | tests gateway + auth e2e |
| **Test régulier de l'efficacité** des mesures | CI complète : 83 tests API, 82 portail, 6 contrôles RLS, tests Go, drill DR, reproductibilité | `ci-vigie.yml` à chaque push |

## 2. Notification des incidents et vulnérabilités (délais)

Vigie calcule et suit les **délais réglementaires** par tenant selon son profil
déclaré (`billing`/`admin` profil : fabricant / entité essentielle / entité
financière), via le service **regtimer** (`apps/regtimer`, `content/reg_timer`)
et le dossier de notification (`/v1/incidents/{id}/notification`,
`components/NotificationDossierView`).

| Régime / article | Délais (texte cité) | Preuve livrée dans Vigie |
| --- | --- | --- |
| **NIS2 art. 23** — obligations de signalement | **alerte précoce ≤ 24 h**, **notification ≤ 72 h**, **rapport final ≤ 1 mois** | regtimer calcule ces échéances ; dossier de notification horodaté (aware_at → échéances), badges d'échéance au portail |
| **RGPD art. 33** — notification à l'autorité de contrôle | **≤ 72 h** après connaissance ; documentation de la violation | regtimer (volet RGPD) ; `incident.personal_data`/`high_risk` déclenchent le régime ; `audit_log` documente |
| **DORA art. 19** — incidents TIC majeurs | notification initiale / intermédiaire / rapport final (gabarits art. 20) | regtimer (volet DORA, profil entité financière) |
| **CRA art. 14** — vulnérabilité **activement exploitée** (fabricant) | **alerte précoce ≤ 24 h**, **notification ≤ 72 h**, **rapport final ≤ 14 j** après correctif | regtimer (volet CRA, profil fabricant) ; le facteur « exploité » du scoring (CTI/KEV) marque les cas déclencheurs |

> Le déclenchement d'un régime dépend du **profil déclaré** du tenant
> (onboarding/administration) : sans déclaration, Vigie ne prétend pas qu'un
> régime s'applique (principe « pas de code factice » / honnêteté).

## 3. Traçabilité et preuve

- **Journal d'audit append‑only** (`audit_log`, UPDATE/DELETE révoqués même au
  rôle applicatif) : répond au besoin de **documentation vérifiable** (RGPD
  art. 33(5)) et aux rapports finaux (NIS2 23, DORA 19, CRA 14).
- **Attestation de la chaîne logicielle** (SBOM + provenance SLSA + signatures)
  utile au suivi de vulnérabilités et aux exigences de chaîne d'approvisionnement.

## Sources utilisées (6 provisions, corpus `eu-regulations`, vérifiées 2026‑12‑22)

| # | Reference | Match | Texte (obligation) | URL EUR‑Lex |
|---|-----------|-------|--------------------|-------------|
| 1 | NIS2, art_21 | strict | Mesures de gestion des risques de cybersécurité | https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_21 |
| 2 | NIS2, art_23 | strict | Obligations de signalement (24 h / 72 h / 1 mois) | https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_23 |
| 3 | GDPR, art_32 | strict | Sécurité du traitement | https://eur-lex.europa.eu/eli/reg/2016/679/oj#art_32 |
| 4 | GDPR, art_33 | strict | Notification d'une violation à l'autorité (72 h) | https://eur-lex.europa.eu/eli/reg/2016/679/oj#art_33 |
| 5 | DORA, art_19 | strict | Signalement des incidents TIC majeurs | https://eur-lex.europa.eu/eli/reg/2022/2554/oj#art_19 |
| 6 | CRA, art_14 | strict | Obligations de signalement des fabricants (24 h / 72 h / 14 j) | https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14 |

*Éditeur : Office des publications de l'Union européenne (EUR‑Lex) · licence
EUR‑Lex‑Decision‑2011‑833. Textes servis comme édition originale du Journal
officiel ; vérifier l'existence d'une édition consolidée plus récente.*
