# SENTINEL-AGENTIC-SOC — Pack de contenu enterprise

> **Du moteur au contenu.** La plateforme fournit les *moteurs* (SIEM, SOAR, BAS, CTI, rapports). Ce pack fournit le *contenu* qui les rend immédiatement opérationnels : renseignement sur les menaces, émulation d'adversaire, sources de détection et playbooks de réponse. **Opt-in, idempotent, stdlib** (une seule dépendance optionnelle : PyYAML, uniquement pour Atomic).

Installé à côté de la plateforme, sans y toucher :

```bash
sudo ./content/install-content.sh
sentinel-content status
```

Toutes les capacités sont **désactivées par défaut** ; activez-les dans `/etc/sentinel-soc/content.env` (`CONTENT_ENABLED=true` + le flag voulu).

---

## 1. Feeds CTI abuse.ch

Récupère des IOC des services gratuits d'[abuse.ch](https://abuse.ch) — **ThreatFox** (IOC malware), **URLhaus** (URL malveillantes), **Feodo Tracker** (IP de C2) — les normalise et les dédoublonne dans un store JSONL (`/var/lib/sentinel-soc/content/intel/iocs.jsonl`) avec TTL.

```bash
sentinel-content cti pull            # récupère tous les feeds
sentinel-content cti stats           # compte par type/source
sentinel-content cti export iocs.csv # export CSV (pour la couche Threat Intel)
```

- **Clé requise** : depuis 2024, ThreatFox/URLhaus exigent une clé gratuite abuse.ch. Renseignez `ABUSECH_AUTH_KEY` dans `content.env` ; sans elle, ces sources sont ignorées proprement (Feodo reste accessible).
- **Réseau** : autorisez la sortie HTTPS vers `*.abuse.ch` sur la VM.
- **Planification** : un timer systemd (`sentinel-content-cti.timer`) rafraîchit deux fois par jour quand la capacité est active.

## 2. Atomic Red Team (BAS)

Cartographie le catalogue [Atomic Red Team](https://github.com/redcanaryco/atomic-red-team) (licence **MIT**) : par technique MITRE, les tests d'émulation disponibles, croisés avec les techniques **déjà observées** dans votre SIEM pour répondre à « ai-je une détection pour ce que je peux émuler ? ».

```bash
git clone --depth 1 https://github.com/redcanaryco/atomic-red-team /opt/atomic-red-team
sentinel-content atomic coverage --observed T1110,T1041,T1486
```

- **Rien n'est exécuté ici** : ce module ne fait que cataloguer/cartographier. L'exécution reste pilotée, confirmée et tracée par le module Pentest/BAS de la plateforme (actions privilégiées off par défaut).
- PyYAML est installé automatiquement si la capacité Atomic est activée ; un parseur de secours stdlib prend le relais sinon.

## 3. Sources de détection curées (rule-sync)

Un manifeste (`rule-sources.json`) de sources Sigma/YARA/ATT&CK **avec leur licence** et un drapeau de compatibilité commerciale, branché dans `sentinel-soc rule-sync`.

```bash
sentinel-content rules sources       # liste + licences (✓/✗ commercial)
```

> ⚠️ **Licences** : SigmaHQ (DRL) et YARA-Rules sont permissifs ; **Neo23x0/signature-base est CC-BY-NC** (non commercial) et reste désactivé par défaut pour une offre payante. Vérifiez avant toute redistribution.

## 4. Playbooks de réponse à incident

**Dix playbooks originaux**, structurés selon les phases NIST SP 800-61 (détection → confinement → éradication → rétablissement → post-incident) et inspirés de la méthodologie CERT-SG IRM (sans copier de texte licencié). Chaque playbook se **mappe automatiquement** à une alerte via ses groupes de règle / techniques MITRE.

| Playbook | Sévérité | Techniques couvertes |
|---|---|---|
| `pb-ransomware` | critical | T1486, T1490, T1489, T1485 |
| `pb-phishing` | high | T1566, T1204 |
| `pb-data-exfiltration` | high | T1041, T1048, T1567, T1530, T1030, T1560 |
| `pb-brute-force` | high | T1110 |
| `pb-malware` | high | T1059, T1105, T1055, T1569 |
| `pb-web-exploit` | critical | T1190, T1505, T1133 |
| `pb-privilege-escalation` | critical | T1068 |
| `pb-credential-theft` | critical | T1558 (Kerberos golden/silver ticket) |
| `pb-persistence` | high | T1136, T1543, T1547, T1053, T1200, T1098 |
| `pb-recon-discovery` | medium | T1595, T1589, T1087, T1083, T1046, T1018, T1082 |
| `pb-email-compromise` | high | T1114 (règle de transfert / BEC) |

Les six derniers ont été ajoutés pour **résorber toutes les lacunes *detection-only*** : désormais **100 % des 72 techniques du catalogue disposent d'un playbook de réponse**. Le `pb-recon-discovery` illustre une **réponse graduée honnête** (CLAUDE.md §5) : un scan externe est mis sous surveillance, mais une découverte *interne* est traitée comme un pivot actif.

```bash
sentinel-content playbooks list
sentinel-content playbooks match web attack        # -> pb-web-exploit
sentinel-content playbooks show pb-credential-theft   # rendu Markdown
```

Chargeables dans le module Playbooks de la console ; les étapes post-incident renvoient vers l'expert de notification réglementaire (RGPD/NIS2/DORA/CRA).

## 4bis. Bibliothèque de détection ATT&CK

Le normaliseur OCSF (`scale/sentinel_ocsf.py`) produit une enveloppe portant un `finding.mitre` — l'ID de technique tel que tagué par le moteur de règles. Un ID brut n'est pas actionnable. `content/sentinel_detections.py` est la couche de **detection-engineering** de la plateforme : un **catalogue curé de 72 techniques réparties sur 13 des 14 tactiques** ATT&CK Enterprise, chacune enrichie d'une tactique, d'une sévérité, de sources de données et d'un **groupe de règle** qui la relie à un playbook de réponse. Le catalogue inclut des **sous-techniques** (granularité fine : `T1059.001` PowerShell vs `.003` cmd vs `.004` shell Unix ; `T1566.001` pièce jointe vs `.002` lien ; `T1110.003` pulvérisation de mots de passe ; `T1003.001` mémoire LSASS…) qui **héritent du playbook de leur technique parente** via le même groupe de règle.

```bash
sentinel-content detections coverage                 # matrice ATT&CK : techniques, tactiques, lacunes
sentinel-content detections list --tactic TA0006     # techniques d'une tactique (Accès aux identifiants)
echo '{"finding":{"mitre":["T1486","T1490"]}}' | sentinel-content detections enrich -
```

- **Enrichissement déterministe** : `enrich()` prend une enveloppe OCSF-lite et rend, pour chaque technique connue, une détection triée par sévérité, avec le **playbook recommandé**. Le mapping technique → playbook est **dérivé** des playbooks livrés (`sentinel_playbooks`) — jamais recopié : source unique de vérité.
- **Couverture honnête** (exigence « pas d'échec silencieux ») : **les 72 techniques disposent d'un playbook** (0 lacune detection-only), et les **14 tactiques** sont toujours affichées — la seule tactique sans technique (*Développement de ressources*, pré-compromission) reste un **angle mort visible**, pas masqué. Un garde-fou de test échoue si une future technique est ajoutée sans playbook.
- **Robuste** : `finding.mitre` absent, chaîne unique, liste, ou technique hors catalogue — aucune exception, les inconnues sont rapportées dans `unknown`.

![Couverture ATT&CK de la bibliothèque de détection](../vigie/docs/screenshots/detections.png)

## 5. VEX CycloneDX

`sentinel_vex.py` génère un document **VEX CycloneDX 1.5** valide à partir de l'inventaire de vulnérabilités, avec les signaux de priorisation (CVSS, EPSS, KEV, exposition) en `properties`. États et justifications conformes au schéma CycloneDX.

```bash
sentinel-content vex --input vulns.json --subject "Tenant Défense" --out vex.json
```

Enrichissable en CVSS/EPSS/KEV via le connecteur Ansvar (`from_technical_detail(..., enrich=...)`). Voir `docs/VULN-PRIORITIZATION.md`.

## 6. Minuteur réglementaire

`sentinel_reg_timer.py` calcule les échéances de notification UE (CRA art. 14, NIS2 art. 23, RGPD art. 33) à partir de l'instant de connaissance d'un incident, signale les étapes dépassées, et pré-remplit un squelette de notification. Délais ancrés dans le texte officiel cité (EUR-Lex). Voir `docs/REGULATORY-OBLIGATIONS.md`.

```bash
sentinel-content regtimer --aware 2026-12-13T03:40:00Z --manufacturer --severe-incident --essential-entity --significant-incident --personal-data
```

---

## Tests & CI

`content/tests/` (**68 tests** stdlib, sans réseau) couvre les parseurs CTI, le store (dédoublonnage/TTL/export), le catalogue Atomic (+ parseur de secours), les playbooks (validation, mapping, rendu), le scoring de priorité, le fuzz des parseurs, et la **bibliothèque de détection** (`test_detections.py` : intégrité du catalogue, cohérence de la couverture, enrichissement et tri par sévérité, robustesse aux entrées hostiles). Exécutés en CI (`python3 -m unittest discover -s content/tests`).

```bash
python3 -m unittest discover -s content/tests -v
```
