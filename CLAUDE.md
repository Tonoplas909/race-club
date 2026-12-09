# Race Club — consignes pour Claude

## Rappels

- Textes du jeu et commentaires en français.
- `src/core/**` reste pur : pas de three.js, pas de DOM, pas de `Math.random`, `Date` ni `performance` (le hasard du décor passe par `rng` de `src/core/math.ts`).
- Après un changement de physique ou de circuit : `npx vitest run` (le pilote automatique doit boucler un tour valide sur chaque circuit avec chaque voiture, sans toucher les barrières, et la hiérarchie Tourisme > GT > Formule doit être respectée).
- Après un changement de circuit : `npx vite-node tools/apercu-circuits.ts` puis ouvrir `apercu-circuits.html` (servi par `npm run dev`) pour voir le tracé.
- Avant de livrer : `npx vitest run`, `npx tsc --noEmit`, `npm run build`.
- Version : `package.json` (affichée en bas du menu).
- Un push sur `main` lance les tests puis publie sur GitHub Pages (https://tonoplas909.github.io/race-club/).

## Essais dans le navigateur

En développement, `window.__race` donne accès au rendu et à la séance en cours : `__race.session.avancer(30)` fait avancer la simulation de 30 s au pilote automatique, indépendamment de la cadence d'affichage (utile quand le panneau du navigateur est en arrière-plan). F2 active ou coupe le pilote automatique.

## Idées

Les idées pour la suite sont dans `docs/IDEES.md`.
