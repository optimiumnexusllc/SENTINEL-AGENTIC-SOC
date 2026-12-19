# Politiques d'admission (Kyverno)

Rendent **contraignante** la chaîne d'approvisionnement signée : un pod ne peut
démarrer en `vigie-prod` que si ses images Vigie sont **signées** (cosign
keyless) par le workflow de release de ce dépôt.

- `verify-images.yaml` — `ClusterPolicy` `verifyImages` en mode **Enforce** :
  - `imageReferences: ghcr.io/optimiumnexusllc/vigie-*` ;
  - attestor **keyless** (issuer GitHub Actions, subject = workflow de release
    sur tag `vigie-v*`, transparence Rekor) ;
  - `mutateDigest: true` : le tag admis est réécrit en **digest immuable** ;
  - `required: true` : pas de signature valide ⇒ admission **refusée**.

Prérequis cluster : Kyverno installé (hors de ce dépôt). Synchronisé par
l'`Application` ArgoCD `vigie-policy` (voir `../argocd/policy.yaml`).

## Vérifier / tester

```bash
# Validation de schéma (CRD Kyverno) :
kubeconform -strict -schema-location default \
  -schema-location 'https://raw.githubusercontent.com/datreeio/CRDs-catalog/main/{{.Group}}/{{.Kind}}_{{.Version}}.json' \
  deploy/policy/kyverno/verify-images.yaml

# Contrôle structurel sans réseau :
python3 -I deploy/policy/validate_policy.py
```

## Extension

Pour exiger aussi la **provenance SLSA** (et non la seule signature), ajouter un
bloc `attestations` ciblant le predicateType `https://slsa.dev/provenance/v1`
avec les mêmes attestors keyless.
