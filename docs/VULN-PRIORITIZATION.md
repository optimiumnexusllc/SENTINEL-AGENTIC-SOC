# SENTINEL-AGENTIC-SOC — Priorisation des vulnérabilités & VEX

> Méthode de décision pour les vulnérabilités détectées, fondée sur des données **publiques** que la plateforme exploite déjà (CVSS, **EPSS** de FIRST, **KEV** de CISA) plus l'exposition réelle du parc. Aucune donnée légale/licenciée n'est requise pour ce document. La version « décisions chiffrées contre seuils déclarés + plan d'investissement coûté » avec l'expert `vulnerability-decisions` nécessite le connecteur Ansvar (dernière section).

## Le problème : CVSS seul sur-alerte

Le score CVSS mesure la *gravité théorique*, pas la *probabilité d'exploitation* ni l'*exposition réelle*. Prioriser au seul CVSS noie les équipes. SENTINEL combine quatre signaux :

| Signal | Source | Ce qu'il apporte |
|---|---|---|
| **CVSS** base | NVD / détecteur | gravité intrinsèque (0–10) |
| **EPSS** | FIRST.org (cache 24 h) | probabilité d'exploitation à 30 j (0–1) |
| **KEV** | CISA (catalogue) | exploitation **déjà observée** dans la nature (booléen) |
| **Exposition** | SIEM (nb d'agents touchés) | surface réelle dans *votre* parc |

Déjà implémenté côté plateforme : `_vuln_priority(sev, kev, epss)`, `_vuln_risk(cvss, epss, kev, agents)` (0–100), `_vuln_threat(kev, epss)`.

## Score de risque (déterministe)

```
risk = f(CVSS, EPSS, KEV, exposition)
  - KEV = vrai              -> plancher élevé (exploité = urgent, quel que soit l'EPSS)
  - EPSS élevé (> 0.5)      -> forte pondération (exploitation probable)
  - CVSS élevé + EPSS bas   -> gravité réelle mais faible pression temporelle
  - exposition (n agents)   -> multiplie l'impact métier
```

### Bandes de décision & SLA recommandés

| Bande | Condition typique | Action | SLA |
|---|---|---|---|
| **P1 — Immédiat** | KEV = vrai, ou risk ≥ 75 | Patch/mitigation d'urgence, playbook | 24–48 h |
| **P2 — Élevé** | EPSS ≥ 0.5 ou CVSS ≥ 9 | Patch planifié prioritaire | 7 j |
| **P3 — Moyen** | CVSS 7–8.9, EPSS < 0.5 | Cycle de patch normal | 30 j |
| **P4 — Faible** | CVSS < 7, EPSS bas, exposition nulle | Suivi, lot trimestriel | 90 j |

> Les seuils sont des **valeurs par défaut** : à ajuster selon l'appétit au risque et le contexte (HDS = plancher plus strict sur les actifs traitant des données de santé).

## Décisions de report (deferral)

Toute vulnérabilité qui **reste ouverte** au-delà de son SLA doit produire un **enregistrement de décision** : CVE, bande, justification du report, compensations en place, date de revue, approbateur. Cela transforme « on n'a pas patché » en décision tracée et défendable (utile en audit NIS2/DORA/HDS).

## VEX (Vulnerability Exploitability eXchange)

Un **VEX** déclare, pour chaque CVE, si le produit/déploiement est réellement **affecté**. Il évite de courir après des CVE non exploitables dans *votre* contexte.

États CycloneDX 1.5 (`analysis.state`) : `exploitable`, `not_affected`, `resolved`, `in_triage`, `false_positive`. La justification (requise si `not_affected`) utilise le vocabulaire CycloneDX : `code_not_present`, `code_not_reachable`, `requires_configuration`, `requires_environment`, `protected_at_runtime`, `protected_by_mitigating_control`, etc.

**Implémenté** : `content/sentinel_vex.py` génère un VEX CycloneDX 1.5 valide (stdlib), signaux de priorisation en `properties`.

```bash
# depuis un inventaire de vulnérabilités (liste ou {subject, vulnerabilities})
sentinel-content vex --input vulns.json --subject "Tenant Défense" --out vex.json
```

Extrait produit (conforme CycloneDX 1.5) :
```json
{
  "bomFormat": "CycloneDX", "specVersion": "1.5",
  "serialNumber": "urn:uuid:…",
  "vulnerabilities": [{
    "id": "CVE-2024-3094",
    "source": {"name": "NVD", "url": "https://nvd.nist.gov/vuln/detail/CVE-2024-3094"},
    "ratings": [{"source": {"name": "NVD"}, "score": 10.0, "severity": "critical", "method": "CVSSv31"}],
    "analysis": {"state": "exploitable", "response": ["update"],
                 "detail": "xz-utils · 4 agent(s) · KEV · EPSS 0.94 · P1"},
    "affects": [{"ref": "subject:…"}],
    "properties": [
      {"name": "sentinel:priority", "value": "P1"},
      {"name": "sentinel:epss", "value": "0.9400"},
      {"name": "sentinel:kev", "value": "true"},
      {"name": "sentinel:exposed_agents", "value": "4"}]
  }]
}
```

### Intégration
1. **Générer** un VEX par tenant via `from_technical_detail(detail, tenant=…, enrich=…)` — l'agrégation des vulnérabilités est déjà fournie par `sentinelai.technical_detail`.
2. **Enrichir** CVSS/EPSS/KEV via le paramètre `enrich` (par ex. un appel au connecteur Ansvar : `get_epss_score`, `check_kev_status`, `get_cve_details`).
3. **Joindre/Exporter** le CycloneDX pour le rapport technique et le partage avec clients/auditeurs.

## Version « experte » (via connecteur Ansvar)
L'expert `vulnerability-decisions` produit en plus : scoring **contextuel contre vos seuils déclarés**, **plan d'investissement coûté** des contrôles, enregistrements de report formalisés, et un **VEX fusionné** — avec, pour la partie réglementaire, des citations opposables. Il nécessite les outils du connecteur **Ansvar AI** actifs dans la conversation.
