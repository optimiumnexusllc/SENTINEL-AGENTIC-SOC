# Agent compagnon Vigie (Go)

Binaire léger (stdlib uniquement) qui expédie des signaux hôte à l'ingestion
Vigie (`POST /v1/ingest/wazuh`) **avec une clé d'idempotence par événement**.

## Pourquoi

L'ingestion est **exactement-une-fois en effet** (registre `ingest_receipt`).
L'agent en tire parti : chaque événement porte une `Idempotency-Key` **stable**
(dérivée d'une empreinte), réutilisée à **chaque tentative**. Un rejeu après
erreur réseau, 5xx ou redémarrage ne crée donc **jamais de doublon** côté
plateforme.

## Garanties (couvertes par tests)

- `BuildAlert` mappe un `Finding` vers la charge attendue par l'adaptateur ; le
  bloc vulnérabilité n'apparaît qu'avec une CVE (sinon : incident).
- `IdempotencyKey` est **déterministe** (stable pour le même événement, distincte
  sinon ; l'agent entre dans la clé).
- `Client.Ship` réessaie les erreurs **transitoires** (réseau, 5xx, 429) avec la
  **même clé**, n'insiste pas sur un 4xx (erreur de requête), et abandonne après
  `MaxAttempts`.

## Configuration (variables d'environnement)

| Variable | Rôle |
| --- | --- |
| `VIGIE_GATEWAY_URL` | URL de l'ingress agent (mTLS, phase 2) |
| `VIGIE_AGENT_TOKEN` | Jeton d'ingestion (rôle `ingest`) |
| `VIGIE_AGENT_ID` | Identifiant d'agent enrôlé |
| `VIGIE_RULE_ID` / `VIGIE_RULE_LEVEL` / `VIGIE_RULE_DESC` | Constat |
| `VIGIE_CVE` | CVE (optionnel : bascule en vulnérabilité) |
| `VIGIE_EVENT_FINGERPRINT` | Empreinte stable de l'événement (clé d'idempotence) |

## Développement

```bash
cd vigie/agent
go vet ./... && go test ./...
go build ./cmd/vigie-agent
```

> **Portée actuelle** : socle d'expédition fiable. La collecte périodique
> (découverte réseau en 3 passes, cf. PROGRAM-PLAN phase 3) enrichira ce socle
> sans le réécrire. Rien ici n'est factice : tout ce qui est livré est testé.
