# Politique de sécurité — SENTINEL-AGENTIC-SOC

## Signaler une vulnérabilité

Merci de **ne pas** ouvrir d'issue publique pour une faille de sécurité.
Contact : **contact@optimiumnexus.com** (objet : « SECURITY SENTINEL »).

Merci d'inclure, si possible : la version (`VERSION`), une description, les
étapes de reproduction, et l'impact estimé. Nous accusons réception sous
72 heures et visons un correctif coordonné.

## Divulgation coordonnée

Nous privilégions la **divulgation coordonnée** : un délai raisonnable pour
corriger avant publication, et un crédit au rapporteur s'il le souhaite.

## Posture de sécurité

La plateforme a été auditée sur plusieurs passes indépendantes, documentées
dans `docs/` :

- `docs/OWASP-AUDIT-2025.md` — OWASP Top 10:2025
- `docs/FINECOMB-AUDIT.md` — concurrence, ReDoS, atomicité
- `docs/DISHONEST-CODE-AUDIT.md` — failles silencieuses / code factice
- `docs/SECURITY-AUDIT.md` — audit manuel
- `docs/THREAT-MODEL.md` — modèle de menace STRIDE

## Périmètre

Dans le périmètre : l'installeur, la console/copilot embarqués, les paquets
`content/` et `scale/`. Hors périmètre : Wazuh/OpenSearch en amont (voir leurs
propres politiques), et tout déploiement modifié par l'opérateur.

## security.txt

Un fichier `security.txt` conforme (RFC 9116) est servi à
`/.well-known/security.txt` et pointe vers ce document.
