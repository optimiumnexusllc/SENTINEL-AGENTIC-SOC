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

### RGPD — Article 33 (Règlement (EU) 2016/679), extraits cités
Pour une **violation de données personnelles** (pertinent en contexte HDS) :
- §1 : le responsable de traitement notifie « **without undue delay** and, where feasible, **not later than 72 hours** after having become aware of it », à l'autorité de contrôle (art. 55), « unless the personal data breach is unlikely to result in a risk to the rights and freedoms of natural persons ». Au-delà de 72 h, « accompanied by reasons for the delay ».
- §2 : le sous-traitant notifie le responsable « without undue delay ».
- §3 : la notification décrit la nature (catégories et nombre approx. de personnes et d'enregistrements), les coordonnées du DPO, les conséquences probables, les mesures prises/proposées.
- §5 : le responsable **documente** toute violation (faits, effets, mesures correctives).

### CRA — Article 13 (Règlement (EU) 2024/2847) : traitement des vulnérabilités, extraits cités
Au-delà du reporting, le CRA impose un **traitement des vulnérabilités dans la durée** (renvoyant à la Partie II de l'Annexe I) :
- §6 : en cas de vulnérabilité dans un composant (y compris open source), la signaler au mainteneur et la **corriger** selon les exigences de traitement des vulnérabilités (Annexe I, Partie II) ; partager le correctif « where appropriate in a machine-readable format ».
- §8 : garantir que les vulnérabilités sont « handled effectively » pendant la **période de support** (« at least five years ») ; disposer de **politiques de divulgation coordonnée des vulnérabilités** (Annexe I, Partie II, point 5).
- §9 : conserver chaque mise à jour de sécurité disponible « for a minimum of 10 years ».
- §24 : la Commission peut spécifier le format du **SBOM** (Annexe I, Partie II, point 1).

### RGPD — Article 34 (communication aux personnes), extraits cités
- §1 : lorsque la violation « is likely to result in a **high risk** to the rights and freedoms », le responsable la communique à la personne concernée « **without undue delay** ».
- §2 : la communication décrit en langage clair la nature de la violation et au moins les informations des points (b), (c), (d) de l'art. 33(3).
- §3 : communication **non requise** si mesures de protection appropriées appliquées (ex. **chiffrement**), ou mesures ultérieures écartant le risque élevé, ou effort disproportionné (→ communication publique équivalente).

### DORA — Article 19 (incidents TIC majeurs), extraits cités
Pour une **entité financière** : signalement d'un **incident TIC majeur** à l'autorité compétente (art. 46), en **trois temps** — « an **initial notification** », « an **intermediate report** … as soon as the status … has changed significantly », « a **final report, when the root cause analysis has been completed** … and when the actual impact figures are available ». §3 : informer les **clients** « without undue delay » en cas d'impact sur leurs intérêts.
> ⚠️ **Délais précis** : DORA art. 19 renvoie les limites de temps exactes au **RTS adopté au titre de l'art. 20** (non codées ici — le minuteur marque ces étapes « non horaires » plutôt que d'inventer des heures).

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

L'étape « Post-incident » des playbooks IR (`content/playbooks/*.json`) renvoie explicitement vers l'évaluation de ces délais.

## Minuteur réglementaire (implémenté)

`content/sentinel_reg_timer.py` calcule, à partir de l'instant de **connaissance** de l'incident et d'indicateurs de rôle fournis par l'analyste, les **régimes applicables** (CRA art. 14, NIS2 art. 23, RGPD art. 33) et leurs **échéances** (24 h / 72 h / rapport final), signale les étapes **dépassées**, et pré-remplit un squelette de notification depuis les données de l'incident (IoC, sévérité, mesures). Chaque régime porte sa **référence EUR-Lex**.

```bash
sentinel-content regtimer --aware 2026-12-13T03:40:00Z --severity critical \
  --manufacturer --severe-incident --essential-entity --significant-incident --personal-data
# -> échéances 24h/72h/rapport final par régime, statut (à venir / imminent / DÉPASSÉ)
sentinel-content regtimer --input incident.json --json   # + squelette de notification
```

Les délais sont **codés d'après le texte officiel cité** (ci-dessus), jamais de mémoire.

**Intégré à la console** : l'onglet **Incidents** expose un panneau « Minuteur réglementaire » (endpoint lecture seule `/api/regtimer`) : saisir l'instant de connaissance et cocher les indicateurs de rôle → échéances 24 h/72 h/rapport final par régime, avec liens EUR-Lex et statut (à venir / imminent / DÉPASSÉ). Si le pack de contenu n'est pas installé, le panneau l'indique proprement.

**Export du dossier de notification** : une fois les échéances calculées, le bouton « Exporter la notification (Markdown) » télécharge un **dossier prêt à compléter** — éléments de l'incident (IoC, mesures, actifs), puis par régime : destinataires, échéances datées et **checklist du contenu requis** (cité). En CLI : `sentinel-content regtimer ... --notify-md`, ou `--input incident.json` pour un dossier **pré-rempli depuis un incident réel** (évaluation, cause racine, données personnelles). Répond au format « machine-readable » attendu par le CRA art. 14(8).

**Depuis un incident réel de la console** : le panneau « Minuteur réglementaire » propose un sélecteur d'incident (onglet Incidents). En choisissant un cas, l'instant de connaissance, la sévérité et les **preuves** (IoC via les observables, mesures via les actions SOAR et les tâches terminées, nature via le titre) sont tirés du cas et pré-remplissent le dossier de notification — avec garde d'**isolation tenant** (un analyste ne voit que ses propres incidents). Le module calcule des échéances ; la qualification du rôle (fabricant, entité essentielle/importante, responsable de traitement) reste une entrée de l'analyste.

---

**Sources used (6 results from 1 source)**

| # | Reference | Jurisdiction | Match |
|---|---|---|---|
| 1 | CRA, art_14 — Reg. (EU) 2024/2847 — https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14 | EU | strict |
| 2 | NIS2, art_23 — Dir. (EU) 2022/2555 — https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_23 | EU | strict |
| 3 | GDPR, art_33 — Reg. (EU) 2016/679 — https://eur-lex.europa.eu/eli/reg/2016/679/oj#art_33 | EU | strict |
| 4 | CRA, art_13 — Reg. (EU) 2024/2847 — https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_13 | EU | strict |
| 5 | GDPR, art_34 — Reg. (EU) 2016/679 — https://eur-lex.europa.eu/eli/reg/2016/679/oj#art_34 | EU | strict |
| 6 | DORA, art_19 — Reg. (EU) 2022/2554 — https://eur-lex.europa.eu/eli/reg/2022/2554/oj#art_19 | EU | strict |

_Éditeur : Publications Office of the European Union · Licence : EUR-Lex-Decision-2011-833 · Vérifié le 2026-12-13 via le connecteur Ansvar (`get_provision`). Les extraits sont reproduits verbatim en anglais (langue du corpus) ; toute traduction est indicative._
