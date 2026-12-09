# 🏁 Race Club

Jeu de course sur circuit en 3D, jouable dans le navigateur. Même famille que *Drift Club* et *Rallye Club* : ici, on enchaîne les tours chronométrés en solo, en voiture de course ou en monoplace.

## Lancer le jeu

```powershell
npm install
npm run dev
```

Puis ouvrir l'adresse affichée (http://localhost:5174 avec la configuration `.claude/launch.json`).

Version en ligne : **https://tonoplas909.github.io/race-club/**. Elle est republiée automatiquement à chaque push sur `main` par `.github/workflows/deploy.yml` (tests, puis compilation, puis publication). Dans les réglages du dépôt, *Pages → Source* doit être sur **GitHub Actions**.

## Commandes

| Action | Clavier | Manette |
|---|---|---|
| Accélérer | ↑ / Z / W | Gâchette droite, A |
| Freiner / marche arrière | ↓ / S | Gâchette gauche, X |
| Diriger | ← → / Q D / A D | Stick gauche, croix |
| Caméra (poursuite, proche, cockpit, hélico) | C | Y |
| Replacer sur la piste (invalide le tour) | R | B |
| Recommencer la séance | Retour arrière | Select |
| Pause | Échap / P | Start |

En développement seulement : **F2** active le pilote automatique.

## Contenu

- **3 voitures** : Berline Tourisme (traction), Coupé GT (propulsion) et Monoplace F (gros appui aérodynamique).
- **5 circuits**, chacun avec son décor : Autodrome des Pins (forêt, 4,8 km, très rapide), Circuit du Port (ville, 2,9 km, entre les murs), Grand Prix des Dunes (désert au couchant, 5,1 km), Col des Aiguilles (montagne, 2,7 km, technique), Riviera (bord de mer, 3,2 km). Vibreurs, bacs à graviers, barrières, tribunes et panneaux de freinage.
- Les tracés sont dessinés comme des plans : des coins `[x, y, rayon]` reliés par des lignes droites (`src/core/track/circuits.ts`, `trace.ts`).
- **Tour lancé** : le chrono démarre au premier passage de la ligne. Trois secteurs, écart en direct avec le meilleur tour, limites de piste (le tour est invalidé si la voiture quitte entièrement la piste et les vibreurs).
- **Caméras** : poursuite, proche, cockpit, hélico et une caméra **personnalisée** (distance, hauteur, regard, champ de vision, souplesse, effet de vitesse), réglable en direct dans le menu pause ou dans les paramètres du menu principal.
- **Fantôme** du meilleur tour et records sauvegardés par circuit et par voiture (dans le `localStorage` du navigateur).
- **Aides réglables** : ABS, antipatinage, stabilité. Toutes activées, la conduite est accessible au clavier ; sans elles, roues qui bloquent, patinage et survirage.

## Physique

`src/core/physics/car.ts` reprend le modèle de Drift Club (deux essieux, pneus Pacejka, transfert de masse, cercle d'adhérence, transition cinématique à basse vitesse) et ajoute :

- l'**appui aérodynamique**, qui charge les pneus avec le carré de la vitesse (la Formule tient 1,6 g à 80 km/h et près de 3 g à 260 km/h) ;
- la **traction ou propulsion** et une **boîte automatique** à N rapports, comme Rallye Club ;
- **ABS et antipatinage** qui gardent la marge latérale du pneu en virage, et une **stabilité** (contre-braquage, gaz et frein arrière relâchés, lacet plafonné) ;
- un braquage à fond qui amène juste les pneus avant à leur limite, quelle que soit la vitesse : au clavier, on tourne au maximum du grip sans faire partir la voiture ;
- un arrière plus raide et plus adhérent que l'avant : à la limite, la voiture sous-vire au lieu de partir en tête-à-queue.

## Code

- `src/core/` : logique pure (sans three.js ni DOM), testée : physique, circuits (`track/`), chrono et pilote automatique (`race/`).
- `src/game/` : rendu three.js (décor, voitures), séance de course, interface, son.
- `src/ui/menu.ts` : menu et présentation des voitures.
- `tests/` : `npx vitest run`. Le test `tour.test.ts` fait boucler un tour au pilote automatique sur chaque circuit avec chaque voiture.
- `tools/apercu-circuits.ts` : aperçu des circuits (SVG) et contrôle des chevauchements, `npx vite-node tools/apercu-circuits.ts`.
