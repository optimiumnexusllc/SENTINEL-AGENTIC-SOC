# Vigie — SOC‑as‑a‑Service enterprise, multi‑clients

Plateforme SOC managée **multi‑tenant**, enterprise‑grade, construite selon le
dossier technique « Plateforme SOC as a Service ». Vigie est le produit
**enterprise** ; [SENTINEL‑AGENTIC‑SOC](https://github.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC)
reste le SKU **Lite / mono‑tenant / une‑commande**. Les deux partagent les mêmes
**librairies métier** (`packages/content/`), portées depuis SENTINEL.

> **État : phase 0 (fondations).** Ce dépôt contient le plan de programme,
> l'architecture cible, les **contrats** (API, base de données, autorisation) et
> le kit d'automatisation. Les applications (`apps/*`, `agent*`) sont des
> emplacements de construction, remplis phase par phase — pas encore du code qui
> tourne. Rien ici ne prétend être fonctionnel tant que sa phase n'est pas
> livrée (principe « pas de code factice », hérité de l'audit dishonest‑code).

## Arborescence

```
vigie/
├── apps/
│   ├── web/              # Portail Next.js (phase 1)
│   ├── api/              # API NestJS/TypeScript (phase 1)
│   ├── worker/           # Workflows Temporal (phase 2)
│   └── ai/               # Passerelle IA Python/vLLM (phase 2)
├── agent-gateway/        # Ingress mTLS des agents (phase 2)
├── agent/                # Agent compagnon Go (phase 3)
├── packages/
│   ├── contracts/        # ★ OpenAPI 3.1 — source de vérité de l'API
│   ├── db/               # ★ Schéma PostgreSQL + RLS (isolation tenant)
│   ├── authz/            # ★ Modèle d'autorisation (rôles × ressources × actions)
│   └── content/          # ★ Librairies métier PORTÉES de SENTINEL (prouvées)
│       ├── vex.py        #   VEX CycloneDX + priority_score (§7)
│       ├── reg_timer.py  #   Notifications CRA/NIS2/DORA/RGPD (§10)
│       ├── playbooks.py  #   Playbooks IR
│       ├── cti_feeds.py  #   CTI abuse.ch
│       └── atomic.py     #   Atomic Red Team (BAS)
├── infra/
│   ├── helm/             # Charts Kubernetes (phase 1)
│   └── opentofu/         # IaC (phase 1)
├── docs/
│   ├── PROGRAM-PLAN.md   # ★ Phases, critères de sortie, ops/cert/juridique
│   ├── ARCHITECTURE.md   # ★ Architecture cible (3 zones, composants, flux)
│   └── adr/              # Décisions d'architecture
├── .claude/              # ★ Kit d'automatisation (hooks, sous‑agents, skills)
└── CLAUDE.md             # ★ Conventions de construction (garde‑fous)
```

★ = livré en phase 0 (ce qui rend le reste constructible et automatisable).

## Par où commencer
1. `docs/PROGRAM-PLAN.md` — la feuille de route et ce que « enterprise‑grade » exige.
2. `docs/ARCHITECTURE.md` — la cible technique.
3. `packages/contracts/openapi.yaml` + `packages/db/schema.sql` — les contrats.
4. `CLAUDE.md` — comment on construit (et comment l'IA est garde‑fouée).
