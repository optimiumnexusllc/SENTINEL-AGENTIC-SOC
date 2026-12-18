# Déploiement Vigie — Kustomize + GitOps (ArgoCD)

Déploiement déclaratif de l'API et du service `regtimer`. **Kustomize** (natif
ArgoCD) plutôt que Helm : rendu reproductible et validable en CI.

```
deploy/
  kustomize/
    base/              API + regtimer, durcis, sondes, PDB, NetworkPolicy
    overlays/prod/     namespace vigie-prod (PSA restricted), tags, replicas
  argocd/
    application.yaml   Application ArgoCD -> overlays/prod (auto-sync + self-heal)
```

## Sécurité

- Conteneurs **non-root** (uid 10001), `readOnlyRootFilesystem`, `cap drop ALL`,
  `seccomp RuntimeDefault`, `allowPrivilegeEscalation: false`.
- `regtimer` n'est joignable **que depuis l'API** (NetworkPolicy ; refus d'entrée
  par défaut). Service interne, jamais exposé.
- Namespace en **Pod Security « restricted »**.
- Rôle PostgreSQL **non superutilisateur** (`vigie_app`) : la RLS reste en vigueur.

## Secrets (OpenBao)

**Aucun secret dans le dépôt** (CLAUDE.md §6). L'API attend un Secret
`vigie-api-secrets` (clé `PGPASSWORD`, et tout autre secret) provisionné hors
dépôt par OpenBao (External Secrets Operator ou Vault Agent Injector). La
configuration non secrète est dans le ConfigMap `vigie-config`.

## Validation (exécutée en CI)

```bash
kustomize build deploy/kustomize/overlays/prod \
  | kubeconform -strict -summary \
      -schema-location default \
      -schema-location 'https://raw.githubusercontent.com/datreeio/CRDs-catalog/main/{{.Group}}/{{.Kind}}_{{.Version}}.json'
```

Un contrôle structurel sans dépendance est aussi fourni :
`python3 deploy/validate_manifests.py`.
