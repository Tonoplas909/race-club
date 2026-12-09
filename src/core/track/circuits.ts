import type { CircuitDef } from './piste';

/**
 * Les circuits, dessinés comme des plans : des coins [x, y, rayon] en mètres (x vers la droite, y vers le haut, comme
 * le plan affiché en course), reliés par des lignes droites et arrondis par un virage du rayon donné. Le départ est au
 * milieu de la ligne droite qui mène au premier coin.
 * Après une modification : `npx vite-node tools/apercu-circuits.ts` (aperçu) et `npx vitest run` (contrôles).
 */
export const CIRCUITS: CircuitDef[] = [
  {
    id: 'autodrome',
    nom: 'Autodrome des Pins',
    lieu: 'Forêt',
    description: 'Le temple de la vitesse : de très longues lignes droites sous les pins, deux chicanes où il faut piler et une grande parabolique à prendre à fond.',
    largeur: 14,
    style: 'permanent',
    ambiance: { theme: 'foret', ciel: 0x5f9fd8, horizon: 0xd2e3ee, sol: 0x4c8a36, vegetation: 1, soleilHauteur: 0.85, soleilAzimut: 0.6, soleil: 0xfff2dd },
    coins: [
      [800, 0, 16], [828, -26, 16], // première chicane, au bout de la ligne droite des stands
      [1350, -26, 260], // la Grande Courbe, à fond
      [1390, 430, 24], [1425, 462, 24], // deuxième chicane
      [1450, 700, 70], [1250, 870, 75], // les deux virages du Bois
      [560, 820, 55], [470, 760, 55], [380, 800, 55], // les esses gauche-droite-gauche
      [-280, 780, 110], [-280, 0, 150], // la parabolique
    ],
  },
  {
    id: 'port',
    nom: 'Circuit du Port',
    lieu: 'Ville',
    description: 'En pleine ville, entre les murs : une chicane sur le quai, des angles droits entre les immeubles et une épingle serrée devant le grand hôtel. La moindre erreur se paie.',
    largeur: 11,
    style: 'urbain',
    ambiance: { theme: 'ville', ciel: 0x6fa6dc, horizon: 0xdbe6ef, sol: 0x6d7076, vegetation: 0.5, soleilHauteur: 0.75, soleilAzimut: -0.7, soleil: 0xfff4e4, mer: 'sud' },
    coins: [
      [150, 0, 20], [172, 14, 20], // chicane du quai
      [500, 14, 22],
      [500, 180, 18], [700, 180, 18],
      [700, 420, 20],
      [300, 420, 18], [300, 384, 18], // épingle de l'hôtel
      [450, 384, 16], [450, 250, 16],
      [-200, 250, 20],
      [-200, 0, 18],
    ],
  },
  {
    id: 'dunes',
    nom: 'Grand Prix des Dunes',
    lieu: 'Désert',
    description: 'Au coucher du soleil, entre les mesas : la plus longue ligne droite du championnat finit dans une épingle, puis des courbes rapides au milieu des dunes.',
    largeur: 15,
    style: 'permanent',
    ambiance: { theme: 'desert', ciel: 0x4f7fc4, horizon: 0xf4b07a, sol: 0xd6ad74, vegetation: 0.5, soleilHauteur: 0.28, soleilAzimut: 2.3, soleil: 0xffc185 },
    coins: [
      [1000, 0, 22], // épingle au bout de la ligne droite
      [800, 160, 150], [500, 250, 160], // courbes rapides
      [250, 180, 35], [150, 380, 40],
      [350, 520, 180],
      [900, 600, 50], [1000, 800, 45], // virage lent vers l'ouest
      [300, 900, 60],
      [-200, 700, 40],
      [-250, 0, 120],
    ],
  },
  {
    id: 'col',
    nom: 'Col des Aiguilles',
    lieu: 'Montagne',
    description: 'Un ruban étroit au pied des sommets enneigés : des esses à enchaîner sans lever le pied, une épingle et un long carrousel où il faut garder la vitesse.',
    largeur: 12,
    style: 'permanent',
    ambiance: { theme: 'montagne', ciel: 0x3f86d6, horizon: 0xdde9f5, sol: 0x5c8f44, vegetation: 0.9, soleilHauteur: 0.6, soleilAzimut: -2.2, soleil: 0xffffff },
    coins: [
      [450, 0, 40], [560, 90, 40], [560, 220, 40], [680, 330, 40], // les esses
      [660, 470, 22], // épingle
      [400, 250, 60], [250, 400, 50],
      [320, 650, 35], [180, 640, 35], // le carrousel
      [100, 400, 45], [-50, 300, 40],
      [-100, 0, 60],
    ],
  },
  {
    id: 'riviera',
    nom: 'Riviera',
    lieu: 'Côte',
    description: 'Le long de la plage, entre les palmiers : une ligne droite face à la mer, des enchaînements qui montent vers le phare et une épingle avant de redescendre.',
    largeur: 13,
    style: 'permanent',
    ambiance: { theme: 'cote', ciel: 0x3f9fe6, horizon: 0xd2ecf7, sol: 0x8da552, vegetation: 0.8, soleilHauteur: 0.95, soleilAzimut: 1.2, soleil: 0xfff6e0, mer: 'sud' },
    coins: [
      [900, 0, 28],
      [950, 180, 90], [800, 330, 70], [850, 520, 40],
      [650, 640, 45], [500, 560, 45],
      [350, 650, 25], // virage du phare
      [150, 500, 120], [100, 250, 30], [300, 200, 30],
      [250, 80, 40], [-50, 60, 30], [-60, 0, 30], // épingle avant la plage
    ],
  },
];

export function circuitParId(id: string): CircuitDef {
  return CIRCUITS.find((c) => c.id === id) ?? CIRCUITS[0];
}
