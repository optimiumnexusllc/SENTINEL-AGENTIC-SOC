# SENTINEL-AGENTIC-SOC — Obligations de notification (texte officiel cité)

> **Citations réelles**, récupérées via le connecteur Ansvar depuis EUR-Lex (Publications Office of the European Union, licence EUR-Lex-Decision-2011-833), vérifiées le 2026-12-13. Ce document reproduit les obligations de **reporting** applicables et montre comment SENTINEL-AGENTIC-SOC aide à les tenir. Il ne constitue pas un avis juridique : la détermination du rôle (qui est « entité essentielle/importante », qui est « fabricant d'un produit avec éléments numériques ») relève d'une analyse dédiée.

## Le point clé : une cadence commune **24 h / 72 h / rapport final**

Le **CRA** (produits avec éléments numériques) et **NIS2** (entités essentielles/importantes) imposent **la même chronologie** de notification — ce qui permet d'outiller un seul processus :

| Étape | CRA — Art. 14 (vuln. activement exploitée / incident grave) | NIS2 — Art. 23 (incident significatif) |
|---|---|---|
| **Alerte précoce** | **≤ 24 h** après connaissance | **≤ 24 h** après connaissance |
| **Notification** | **≤ 72 h** (nature de l'exploit/vuln, mesures) | **≤ 72 h** (évaluation initiale, sévérité, **IoC si disponibles**) |
| **Rapport intermédiaire** | sur demande du CSIRT | sur demande du CSIRT/autorité |
| **Rapport final** | vuln. : **≤ 14 j** après dispo d'un correctif · incident : **≤ 1 mois** | **≤ 1 mois** après la notification |
| **Destinataires** | CSIRT coordinateur **+ ENISA** (plateforme unique, art. 16) | CSIRT ou autorité compétente |

### CRA — Article 14 (Règlement (EU) 2024/2847), extraits cités
- §1 : « A manufacturer shall notify any **actively exploited vulnerability** … simultaneously to the CSIRT designated as coordinator … and to ENISA », via la plateforme unique de l'art. 16.
- §2(a) : « an **early warning** notification … **within 24 hours** of the manufacturer becoming aware of it ».
- §2(b) : « a vulnerability notification … **within 72 hours** … general information … about the product …, the general nature of the exploit and of the vulnerability … as well as any corrective or mitigating measures taken ».
- §2(c) : « a **final report, no later than 14 days** after a corrective or mitigating measure is available », incluant la description, la sévérité, l'impact, l'acteur malveillant éventuel et le détail du correctif.
- §3–4 : pour un **incident grave**, même cadence 24 h / 72 h / **rapport final ≤ 1 mois**.
- §5 : incident « severe » s'il affecte la capacité du produit à protéger « availability, authenticity, integrity or confidentiality of sensitive or important data or functions », ou conduit à « the introduction or execution of malicious code ».
- §8 : informer les utilisateurs impactés, « where appropriate in a structured, machine-readable format that is easily automatically processable ».

### NIS2 — Article 23 (Directive (EU) 2022/2555), extraits cités
- §1 : les entités essentielles et importantes notifient « **without undue delay** » leur CSIRT/autorité compétente de tout incident à impact significatif.
- §3 : incident « significant » s'il « has caused or is capable of causing severe operational disruption … or financial loss », ou « affected … other natural or legal persons by causing considerable material or non-material damage ».
- §4(a) : « an **early warning** … **within 24 hours** ».
- §4(b) : « an incident notification … **within 72 hours** … an initial assessment … including its severity and impact, as well as, **where available, the indicators of compromise** ».
- §4(d) : « a **final report not later than one month** … a detailed description of the incident, including its severity and impact; the type of threat or root cause; applied and ongoing mitigation measures; where applicable, the cross-border impact ».

## Comment SENTINEL-AGENTIC-SOC aide à tenir ces délais

Les notifications exigent, sous 72 h puis en rapport final, exactement ce que la plateforme produit déjà :

| Exigence (CRA/NIS2) | Fourni par SENTINEL |
|---|---|
| Détection horodatée, « becoming aware » traçable | SIEM + audit console → point de départ du compteur 24 h/72 h |
| Nature de l'exploit, **IoC** | Copilot (investigation), feeds CTI, enrichissement |
| Sévérité & impact | score de risque, priorisation CVSS×EPSS×KEV, verdicts IA |
| Mesures correctives/d'atténuation prises | file SOAR (actions tracées, 4-eyes), playbooks IR |
| Root cause, rapport détaillé | rapport **technique** par tenant |
| Format machine-readable (CRA §8) | export **VEX CycloneDX**, export IOC (CSV/STIX) |
| Suivi jusqu'au rapport final | enregistrements de décision/report (`docs/VULN-PRIORITIZATION.md`) |

L'étape « Post-incident » des playbooks IR (`content/playbooks/*.json`) renvoie explicitement vers l'évaluation de ces délais. Un **minuteur réglementaire** (24 h/72 h) à l'ouverture d'un incident grave est un prolongement naturel — je peux l'ajouter au module Incidents sur demande.

---

**Sources used (2 results from 1 source)**

| # | Reference | Jurisdiction | Match |
|---|---|---|---|
| 1 | CRA, art_14 — Reg. (EU) 2024/2847 — https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14 | EU | strict |
| 2 | NIS2, art_23 — Dir. (EU) 2022/2555 — https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_23 | EU | strict |

_Éditeur : Publications Office of the European Union · Licence : EUR-Lex-Decision-2011-833 · Vérifié le 2026-12-13 via le connecteur Ansvar (`get_provision`). Les extraits sont reproduits verbatim en anglais (langue du corpus) ; toute traduction est indicative._
