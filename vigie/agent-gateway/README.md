# Agent‑gateway mTLS (Go)

Ingress des agents Vigie. Authentifie chaque agent par **mTLS** (certificat
client signé par l'AC de confiance), dérive une **identité autoritative** et
relaie le signal à l'ingestion de l'API avec un jeton de rôle `ingest`.

## Propriété de sécurité clé

L'identité de l'agent vient **du certificat** (son Common Name), jamais du corps
de la requête : `agent.id` est **forcé** à l'identité du certificat. Un corps qui
revendiquerait un autre `agent_id` est **rejeté (403)** — un agent mutuellement
authentifié ne peut donc **pas se faire passer pour un autre**. La clé
d'idempotence posée par l'agent est transmise telle quelle (ingestion
exactement‑une‑fois).

## Garanties (couvertes par tests)

- `AgentIDFromCert` extrait le CN et borne sa forme (anti‑injection).
- `Handler` : 401 sans certificat client, 403 sur usurpation d'`agent_id`,
  identité du certificat imposée, statut/corps amont propagés.
- **Handshake mTLS de bout en bout** (`TestEndToEndMutualTLS`) : AC + certificats
  serveur/client générés en test ; seul un client au certificat signé par l'AC
  est accepté, et l'identité relayée est son CN ; un client sans certificat est
  refusé au handshake.

## Configuration (variables d'environnement)

| Variable | Rôle |
| --- | --- |
| `GATEWAY_ADDR` | Adresse d'écoute (déf. `:8443`) |
| `VIGIE_API_URL` | URL de l'API (ingestion) |
| `VIGIE_INGEST_TOKEN` | Jeton de rôle `ingest` (OpenBao) |
| `AGENT_CLIENT_CA` | PEM de l'AC des certificats clients d'agents |
| `GATEWAY_TLS_CERT` / `GATEWAY_TLS_KEY` | Certificat/clé serveur TLS |

## Développement

```bash
cd vigie/agent-gateway
go vet ./... && go test ./...
go build ./cmd/vigie-agent-gateway
```

> Rien ici n'est factice : tout ce qui est livré est testé, mTLS compris.
