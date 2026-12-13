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

États VEX (CycloneDX) : `affected`, `not_affected`, `fixed`, `under_investigation`.

Pour chaque CVE détectée, SENTINEL peut émettre un VEX :
```json
{
  "bomFormat": "CycloneDX", "specVersion": "1.5",
  "vulnerabilities": [{
    "id": "CVE-2024-3094",
    "analysis": {
      "state": "affected",
      "justification": null,
      "response": ["update"],
      "detail": "xz-utils vulnérable sur 4 agents; KEV; EPSS 0.94 -> P1"
    },
    "affects": [{"ref": "pkg:deb/xz-utils"}]
  }, {
    "id": "CVE-2023-XXXX",
    "analysis": {
      "state": "not_affected",
      "justification": "vulnerable_code_not_in_execute_path",
      "detail": "composant présent mais chemin non atteignable dans notre déploiement"
    }
  }]
}
```

### Intégration recommandée
1. **Générer** un VEX par tenant depuis l'inventaire des vulnérabilités (agrégation déjà disponible via `technical_detail`).
2. **Joindre** le VEX au rapport technique du tenant (traçabilité).
3. **Exporter** en CycloneDX pour le partage avec clients/auditeurs.

> C'est le bon prolongement du module Vulnérabilités : je peux l'implémenter comme `content/sentinel_vex.py` (génération CycloneDX stdlib à partir du store de vulnérabilités + KEV/EPSS). Dites-moi si vous le voulez.

## Version « experte » (via connecteur Ansvar)
L'expert `vulnerability-decisions` produit en plus : scoring **contextuel contre vos seuils déclarés**, **plan d'investissement coûté** des contrôles, enregistrements de report formalisés, et un **VEX fusionné** — avec, pour la partie réglementaire, des citations opposables. Il nécessite les outils du connecteur **Ansvar AI** actifs dans la conversation.
