# Chaîne d'approvisionnement des images Vigie

Les images `vigie-api` et `vigie-regtimer` sont construites, **signées** et
**attestées** par le workflow `.github/workflows/release-vigie.yml` (déclenché
par un tag `vigie-vX.Y.Z`). Objectif : une image déployée est vérifiable de bout
en bout — qui l'a produite, à partir de quelle source, avec quel contenu.

## Ce qui est produit par release

- **Signature keyless** (cosign + Sigstore/Fulcio, OIDC GitHub) : aucune clé
  privée à stocker ; l'identité du workflow est scellée dans la transparence.
- **Provenance SLSA** (`actions/attest-build-provenance`) : lien vérifiable
  entre l'image (par digest) et le commit/workflow qui l'a bâtie.
- **SBOM CycloneDX** attesté et rattaché au digest : inventaire des composants
  (utile au suivi de vulnérabilités et aux obligations CRA, annexe I).

## Vérifier avant de déployer

```bash
IMAGE=ghcr.io/optimiumnexusllc/vigie-api
DIGEST=sha256:...   # digest publié par le release

# Signature émise par le workflow de CE dépôt (identité OIDC) :
cosign verify "${IMAGE}@${DIGEST}" \
  --certificate-identity-regexp '^https://github.com/optimiumnexusllc/sentinel-agentic-soc/' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com

# Provenance SLSA et SBOM :
cosign verify-attestation --type slsaprovenance "${IMAGE}@${DIGEST}" --certificate-oidc-issuer https://token.actions.githubusercontent.com --certificate-identity-regexp '^https://github.com/optimiumnexusllc/'
cosign download sbom "${IMAGE}@${DIGEST}"
```

## Épinglage par digest (GitOps)

Un tag est mutable ; un **digest** ne l'est pas. En production, l'overlay doit
épingler chaque image par digest (et idéalement une politique d'admission —
Kyverno/Sigstore policy-controller — qui **refuse** toute image non signée) :

```yaml
# vigie/deploy/kustomize/overlays/prod/kustomization.yaml
images:
  - name: ghcr.io/optimiumnexusllc/vigie-api
    digest: sha256:<rempli par le release / un image-updater>
```

Tant qu'un digest signé n'est pas disponible, l'overlay épingle par tag `0.1.0`
(voir le `kustomization.yaml`), et le job CI `deploy-manifests` valide le rendu.

---

## Binaires d'agent (Go)

Les binaires `vigie-agent`, `vigie-discover` et `vigie-agent-gateway` suivent la
**même chaîne d'attestation** que les images, jusqu'aux hôtes qui les exécutent.

- **Build reproductible** : `vigie/scripts/build-binaries.sh` produit des octets
  déterministes (`-trimpath`, `-buildvcs=false`, `-ldflags "-s -w -buildid="`,
  `CGO_ENABLED=0`). Le job CI `binaries-reproducible` **build deux fois et
  compare les empreintes** — un écart casse la CI.
- **Signature keyless** (cosign `sign-blob`, bundle Sigstore attaché).
- **Provenance SLSA** (`actions/attest-build-provenance`) liant chaque binaire
  au commit/workflow qui l'a bâti.
- **SBOM CycloneDX** par binaire (inventaire des modules Go embarqués).

Produits et publiés par le job `binaries` du release (`release-vigie.yml`).

### Vérifier un binaire avant installation

```bash
# Intégrité (empreinte publiée par le release) :
sha256sum -c SHA256SUMS

# Signature émise par le workflow de CE dépôt (identité OIDC) :
cosign verify-blob vigie-agent \
  --bundle vigie-agent.cosign.bundle \
  --certificate-identity-regexp '^https://github.com/optimiumnexusllc/sentinel-agentic-soc/' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

---

## Admission : images (cluster) et binaires (hôtes)

Deux portes d'admission rendent les attestations **contraignantes**, pas seulement disponibles.

**Images, en cluster (Kyverno, Enforce) :**
- `verify-images.yaml` — exige une **signature keyless** (identité du workflow de release, Rekor) **et** les **attestations** `https://slsa.dev/provenance/v1` (provenance SLSA) et `https://cyclonedx.org/bom` (SBOM CycloneDX) ; réécrit le tag en digest.
- `require-digest-pinned.yaml` — dans `vigie-prod`, toute image doit être **épinglée par digest** (`@sha256:`) et provenir de `ghcr.io/optimiumnexusllc` ; bloque `:latest`, images non épinglées et registres tiers.

Contrôle structurel : `deploy/policy/validate_policy.py` (CI) ; schéma : kubeconform (CI).

**Binaires, à l'installation sur les hôtes (pendant de l'admission) :**
- `scripts/verify-binary.sh <binaire> <bundle.cosign> <SHA256SUMS>` : vérifie l'**intégrité** (empreinte publiée) puis la **signature keyless** (`cosign verify-blob`, identité du dépôt) et **refuse l'installation** sinon. À câbler dans l'installeur d'hôte comme gate de déploiement.

---

## Relevé de conformité scellé

Le relevé PDF (`GET /v1/compliance/report.pdf`) est **scellé** pour l'archivage probant :

- **Empreinte** : SHA-256 d'une représentation canonique du contenu (profil +
  régimes applicables + échéances, **sans horodatage**), donc recalculable.
- **Sceau** : HMAC-SHA256 de l'empreinte avec une clé de service
  (`COMPLIANCE_SIGNING_KEY`, fournie par **OpenBao** via le secret
  `vigie-api-secrets` — aucune clé dans le dépôt). Sceau symétrique : il atteste
  l'intégrité et l'origine (cette instance Vigie), pas une signature à clé publique.

L'empreinte et le sceau figurent **dans le document** et en en-têtes
`X-Content-Digest` / `X-Compliance-Seal`. Sans clé configurée, le relevé est
émis **« non scellé »** (signalé, jamais masqué).

### Vérifier une archive

```bash
# Empreinte attendue du contenu courant (sans re-télécharger le PDF) :
curl -s -H "Authorization: Bearer <jeton>" https://<api>/v1/compliance/seal
# -> { "digest": "<sha256>", "seal": "<hmac>", "signed": true }
```

Comparer le `digest` renvoyé à l'empreinte imprimée dans le PDF archivé : s'ils
diffèrent, le contenu réglementaire du tenant a changé depuis l'émission.

### Horodatage RFC 3161 (date d'émission probante)

Vigie produit la **requête d'horodatage** standard (RFC 3161) de l'empreinte du
relevé ; l'échange avec une Autorité d'Horodatage (TSA) est opérationnel :

```bash
# 1) Obtenir la requête d'horodatage (DER) de l'empreinte courante :
curl -s -H "Authorization: Bearer <jeton>" https://<api>/v1/compliance/report.tsq -o releve.tsq

# 2) La soumettre à une TSA (ex. FreeTSA, ou la TSA interne) :
curl -s -H "Content-Type: application/timestamp-query" --data-binary @releve.tsq <TSA_URL> -o releve.tsr

# 3) Archiver releve.pdf + releve.tsr, puis vérifier la date :
openssl ts -verify -in releve.tsr -queryfile releve.tsq -CAfile <tsa-ca.pem>
```

Le jeton `.tsr` prouve que l'empreinte du relevé existait à la date attestée par
la TSA. La requête produite est conforme (vérifiée par `openssl ts -query -text`
et `openssl asn1parse`).

### Archivage WORM à l'émission (coffre S3)

`POST /v1/compliance/issue` **émet** un relevé et, en plus de l'inscrire au
registre append-only, **pousse** automatiquement trois objets vers un coffre
d'objets compatible S3 (write-once / WORM) lorsqu'il est configuré :

- `releves/{tenant}/{empreinte}/releve.pdf` — le relevé scellé ;
- `releves/{tenant}/{empreinte}/releve.tsr` — le jeton d'horodatage (si obtenu) ;
- `releves/{tenant}/{empreinte}/receipt.json` — le reçu (acteur, empreinte, dates).

Le client S3 est **écrit from scratch** (signature **AWS SigV4**, aucune
dépendance SDK, cohérent avec `pdf.ts`/`tsa.ts`). Configuration par
l'environnement, **secrets via OpenBao** (jamais dans le dépôt ni les logs) :

```
COMPLIANCE_ARCHIVE_ENDPOINT   # ex. https://s3.eu-west-3.amazonaws.com ou http://minio:9000
COMPLIANCE_ARCHIVE_BUCKET
COMPLIANCE_ARCHIVE_REGION     # défaut : us-east-1
COMPLIANCE_ARCHIVE_ACCESS_KEY
COMPLIANCE_ARCHIVE_SECRET_KEY
```

L'archivage a lieu **avant** l'insertion au registre : le champ `archived` est
donc connu au moment de l'INSERT, ce qui préserve le caractère append-only (la
ligne n'est jamais mise à jour après coup). Dégradation **honnête** : coffre non
configuré → archivage non tenté (`archived=false`) ; configuré mais PUT en échec
→ `archived=false` **et erreur journalisée** — jamais d'archivage feint.

### Vérifier une archive (côté auditeur, sans Vigie)

Le reçu archivé embarque le **sceau complet** (empreinte + HMAC), si bien qu'un
auditeur prouve l'intégrité d'une archive **sans rejouer la génération** ni
dépendre de Vigie — avec `openssl` seul :

```bash
vigie/scripts/verify-archive.sh <dossier-archive> --key <cle-de-sceau> --ca <tsa-ca.pem>
```

Contrôles exécutés : empreinte du reçu == empreinte imprimée dans le PDF ; sceau
du reçu == sceau du PDF ; `HMAC-SHA256(empreinte, clé) == sceau` (origine, si
`--key`) ; `openssl ts -verify -digest … -in releve.tsr` (date, si `--ca`). Toute
divergence sort en code ≠ 0 (« ARCHIVE REJETÉE »). La même logique est testée en
primitives pures (`compliance/verify.ts`). Portée **honnête** : ces contrôles
attestent la cohérence et le scellement des artefacts, pas la posture **vivante**
du tenant — pour cela, ré-émettre via `POST /v1/compliance/issue` et comparer les
empreintes.
