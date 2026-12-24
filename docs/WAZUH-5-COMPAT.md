# Compatibilité Wazuh 5.0 — état et feuille de route

> **TL;DR** : SENTINEL-AGENTIC-SOC (série 4.38.x) est intégré à **Wazuh 4.14.x**,
> paquets **gelés** (`apt-mark hold`). **Wazuh 5.0 est un changement d'architecture
> majeur et cassant** pour l'intégration SENTINEL : **ne lancez pas** la montée de
> version majeure proposée par la console tant qu'une version de SENTINEL
> compatible 5.0 n'est pas publiée. Le preflight de l'installateur **refuse**
> désormais de s'exécuter sur un socle déjà monté en 5.x, avec un message clair.

## Pourquoi un garde-fou

Wazuh 5.0.0 (publié le 15 déc. 2026) restructure le cœur de la plateforme. Les
changements suivants touchent directement les hypothèses de l'intégration SENTINEL :

| Changement Wazuh 5.0 | Hypothèse SENTINEL 4.38.x | Impact si upgrade en place |
|---|---|---|
| **Filebeat supprimé** (manager → indexeur en direct) | healthcheck vérifie le service `filebeat` ; flux d'alertes | healthcheck en échec ; chaîne d'ingestion à revoir |
| **`analysisd` remplacé** par un moteur de normalisation (décodeurs YAML WCS) | pipeline IA accroché aux règles `analysisd` **100900–100905** | le triage IA ne s'appliquerait plus tel quel |
| **Détection dans l'indexeur** (Security Analytics, syntaxe type Sigma) | règles locales + `rule-sync` Sigma côté manager | modèle de détection à migrer |
| **Schéma WCS** imposé (normalisation/recherche/visualisation) | mappings et requêtes `wazuh-alerts-4.x` | index/mappings et requêtes à réaligner |
| **OpenSearch 2.x → 3.x** (indexer + dashboard) | chemins/config du dashboard (branding, `opensearch_dashboards.yml`) | rebranding profond et config à réadapter |
| **CTI/contenu découplés** (distribution cloud) | détecteur de vuln + sources de règles locales | nouveau canal de contenu à intégrer |
| **HTTPS agent–manager** (nouveau `wazuh-remoted`) | enrôlement/agents 4.x | compatibilité à valider (agents 4.14.x restent compatibles en mode réduit) |

## Comportement actuel de l'installateur

- **Série ciblée** : `WAZUH_SERIES=4.14` (modifiable, mais l'intégration suppose la
  série majeure 4).
- **Gel** : `apt-mark hold wazuh-manager wazuh-indexer wazuh-dashboard filebeat`
  après installation — une MAJ `apt` n'emporte pas la plateforme par accident.
- **Garde de série majeure (preflight)** : le preflight inspecte les **trois
  paquets cœur** (`wazuh-manager`, `wazuh-indexer`, `wazuh-dashboard`). Il **échoue
  vite** avec la marche à suivre si :
  - tous sont sur une **série majeure différente** de celle ciblée (ex. 5.x), ou
  - ils sont dans un **état mixte** (montée de version partielle — p. ex. indexeur
    déjà en 5.x alors que le manager est encore en 4.x), le cas le plus pénible à
    diagnostiquer à la main.
  La décision est rendue par une fonction pure (`_series_guard_verdict`) couverte
  par des tests unitaires.
- **`sentinel-soc upgrade-notes`** distingue désormais une montée **mineure** (même
  série, prise en charge) d'une montée **majeure vers 5.0** (non prise en charge).

## Recommandation

Restez sur **Wazuh 4.14.x** (gelé). N'appliquez pas l'« upgrade » 5.0 depuis la
console. Wazuh maintient la compatibilité des **agents 4.14.x** avec un manager
5.x (capacités réduites), ce qui laisse le temps de migrer sans casser les points
de collecte.

## Feuille de route d'une version SENTINEL compatible 5.0

1. **Ingestion sans Filebeat** : adapter le healthcheck et le flux d'alertes au lien
   direct manager → indexeur.
2. **Pipeline IA sur le nouveau moteur** : porter l'enrichissement/triage sur les
   décodeurs YAML WCS et le canal Security Analytics (règles type Sigma côté indexeur)
   en remplacement des règles `analysisd` 100900–100905.
3. **Détection** : migrer les règles locales et `rule-sync` vers le modèle Security
   Analytics de l'indexeur.
4. **Schéma WCS** : réaligner mappings, templates d'index et requêtes de la console
   unifiée et du copilot.
5. **OpenSearch 3.x** : réadapter le rebranding profond et la configuration du
   dashboard.
6. **CTI/contenu cloud** : brancher le détecteur de vulnérabilités et les sources de
   règles sur le nouveau canal de distribution de contenu.
7. **Validation** : healthcheck de bout en bout (dont test IA et isolation
   multi-tenant) sur un socle 5.x avant de lever le garde-fou.

*Ce document est mis à jour à mesure que la compatibilité 5.0 progresse.*
