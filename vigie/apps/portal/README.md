# Portail Vigie (Next.js)

Portail analyste : vulnérabilités priorisées, incidents et conformité.
Next.js 15 (App Router, composants serveur), TypeScript strict, sortie
`standalone` pour une image conteneur minimale.

## Principes

- **Appels API côté serveur uniquement** ; le tenant n'est jamais dans l'URL
  (porté par le jeton d'accès). Erreur API non 2xx → exception (pas d'échec
  silencieux).
- **Accessibilité** (visée WCAG 2.1 AA) : table sémantique, lien d'évitement,
  focus visible, sens porté par le texte et non par la couleur seule, paires
  de couleurs contrastées en clair et en sombre.
- **Pas de donnée factice** : tant que l'échange OIDC n'est pas branché
  (brique suivante), les pages rendent un état « connexion requise ».

## Scripts

```bash
npm run dev       # développement
npm run verify    # tsc --noEmit + vitest (tests de composants et logique)
npm run build     # build de production (standalone)
```

## État

Tranche livrée : socle + verticale **vulnérabilités** (logique de priorité,
client API, table accessible), 15 tests. À suivre : authentification OIDC
(next-auth/Keycloak), écrans incidents + dossier de notification, administration.
