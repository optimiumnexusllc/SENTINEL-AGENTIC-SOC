# SENTINEL-AGENTIC-SOC — Audit d'accessibilité (WCAG 2.1 AA)

> Audit ciblé du panneau **Minuteur réglementaire** ajouté à la console (onglet Incidents), avec vérifications de portée console. Référentiel : WCAG 2.1 niveau AA.

## Résumé

Le panneau respecte l'essentiel de WCAG 2.1 AA. **Deux améliorations appliquées** (région de statut annoncée, en-têtes de tableau sémantiques) ; contrastes vérifiés par calcul ; une observation de portée plateforme (couleur violette comme petit texte) documentée.

## Contrastes (calculés) — sur fond `#0B1220`

| Couleur | Usage | Ratio | AA texte (4.5:1) | AA large/UI (3:1) |
|---|---|---|---|---|
| `#e8f0f8` texte principal | corps, valeurs | **16.3:1** | ✅ | ✅ |
| `#22D3EE` accent (liens EUR-Lex) | liens du tableau | **10.4:1** | ✅ | ✅ |
| `#8aa0b4` muted | libellés de champ, descriptions | **6.9:1** | ✅ | ✅ |
| `#ff6b6b` / `#ff9f6b` / `#f4c04e` | statuts (DÉPASSÉ/IMMINENT/…) | 6.8–11.1:1 | ✅ | ✅ |
| `#7C3AED` accent2 (violet) | **petit texte** | 3.29:1 | ❌ | ✅ |

Dans le panneau, tous les textes/liens passent AA. Le violet `accent2` n'est utilisé que pour des **grands nombres KPI** (≥ 24 px → seuil 3:1 respecté) et des bordures/dégradés, jamais comme petit texte → conforme à l'usage.

## Corrections appliquées (WCAG)

### 1.3.1 Information et relations — en-têtes de tableau
Les en-têtes du tableau d'échéances portent désormais `scope="col"` (`<th scope="col">`), pour une association ligne/colonne correcte au lecteur d'écran.

### 4.1.3 Messages de statut — région annoncée
La zone de résultat (`#rtResult`) reçoit `aria-live="polite"` et `role="status"` : le calcul des échéances (et les statuts « DÉPASSÉ » / « IMMINENT ») est annoncé aux technologies d'assistance sans déplacer le focus.

## Vérifié conforme (pas de correction nécessaire)

| Critère | Vérification | Verdict |
|---|---|---|
| 1.4.1 Utilisation de la couleur | les statuts portent un **libellé texte** (DÉPASSÉ/IMMINENT/à venir/non horaire), pas seulement une couleur | ✅ |
| 1.3.1 / 3.3.2 Étiquettes | chaque contrôle (sélecteur d'incident, date, cases à cocher) est **enveloppé dans un `<label>`** (association implicite) | ✅ |
| 2.1.1 Clavier | tous les contrôles sont natifs (`select`, `input`, `button`) → focalisables et actionnables au clavier | ✅ |
| 2.4.7 Focus visible | la console garde les contours par défaut ; le copilot remplace `outline:0` par un anneau d'accent visible (`box-shadow`) | ✅ |
| 4.1.2 Nom/rôle/valeur | boutons et liens ont un intitulé texte ; `target="_blank"` + `rel="noopener"` | ✅ |

## Observation de portée plateforme

- **`accent2` (#7C3AED) comme petit texte** échouerait AA (3.29:1). À éviter pour du texte normal ailleurs dans la console ; réservé aux grands titres/nombres et aux éléments non textuels. Recommandation : si un petit texte violet est requis, utiliser une teinte plus claire (ex. `#a98bff` ≈ 4.8:1).
- Les autres tableaux de la console (incidents, intel…) gagneraient aussi `scope="col"` — amélioration cohérente à généraliser.

## Passe 2 — scan console complet (v4.34.0)

Scan des contrôles construits dynamiquement en JS sur l'ensemble des onglets.
La navigation clavier est **native et correcte partout** (aucun widget custom,
que des `button`/`input`/`select` → focalisables, aucun piège clavier).

Écarts **4.1.2 Nom/rôle/valeur** (niveau A) trouvés et corrigés — contrôles sans
nom accessible :

| Contrôle | Correctif |
|---|---|
| Cases de sélection d'action SOAR (`soarck`) | `aria-label="Sélectionner cette action"` |
| Cases de sélection d'incident (`caseck`) | `aria-label="Sélectionner cet incident"` |
| Case « tout sélectionner » (`caseAll`) | `aria-label="Tout sélectionner"` |
| Sélecteurs statut / sévérité du tiroir incident | `aria-label="Statut"` / `aria-label="Sévérité"` |
| Champs des formulaires modaux (select/textarea/input) | `aria-label` dérivé de `f.label\|\|f.name` |

Les tâches cochables disposaient déjà d'un `<label>` implicite (case + texte) — OK.

## Confiance
Élevée sur le panneau audité. Un audit WCAG exhaustif de toute la console (tous onglets, navigation clavier bout-en-bout, test lecteur d'écran réel) dépasse ce périmètre ciblé.
