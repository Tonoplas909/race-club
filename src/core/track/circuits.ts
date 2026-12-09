import type { CircuitDef } from './piste';

/**
 * Les circuits. Points de contrôle en mètres, dans le sens de la course, le premier sur la ligne d'arrivée.
 * Après une modification : `npx vite-node tools/apercu-circuits.ts` (aperçu) et `npx vitest run` (contrôles).
 */
export const CIRCUITS: CircuitDef[] = [
  {
    id: 'pins',
    nom: 'Anneau des Pins',
    description: 'Court et coulé, au milieu d\'une forêt de pins : idéal pour apprendre les trajectoires.',
    largeur: 13,
    ambiance: { ciel: 0x9fc8ea, brume: 0xc9dcea, herbe: 0x4f8a3a, arbres: 0.9, soleilHauteur: 0.9, soleilAzimut: 0.6 },
    points: [
      [0, 0], [0, 200], [0, 380], [25, 460], [90, 490], [155, 465], [180, 400],
      [185, 300], [215, 230], [290, 200], [370, 160], [410, 70], [395, -30],
      [350, -90], [330, -130], [290, -150], [200, -170], [110, -185], [40, -160], [8, -90],
    ],
  },
  {
    id: 'corniche',
    nom: 'Circuit de la Corniche',
    description: 'Technique, au bord de la mer : une épingle serrée, une chicane rapide et des freinages appuyés.',
    largeur: 12,
    ambiance: { ciel: 0x7fb6e8, brume: 0xbfd8ee, herbe: 0x6f8f3e, arbres: 0.4, soleilHauteur: 0.7, soleilAzimut: -0.8 },
    points: [
      [0, 0], [0, 250], [0, 450], [-20, 520], [-80, 545], [-140, 520], [-150, 460],
      [-130, 380], [-150, 320], [-230, 300], [-330, 310], [-400, 270], [-410, 190],
      [-360, 130], [-280, 110], [-240, 60], [-270, -10], [-350, -40], [-400, -110],
      [-380, -200], [-300, -240], [-200, -230], [-110, -250], [-40, -210], [-5, -130],
    ],
  },
  {
    id: 'lacs',
    nom: 'Grand Prix des Lacs',
    description: 'Long et rapide : une immense ligne droite, des courbes à fond et un dernier secteur tortueux.',
    largeur: 14,
    ambiance: { ciel: 0xf0b58a, brume: 0xf2cdb0, herbe: 0x5c8a40, arbres: 0.6, soleilHauteur: 0.25, soleilAzimut: 2.4 },
    points: [
      [0, 0], [0, 400], [0, 800], [10, 920], [70, 990], [170, 1000], [260, 950],
      [300, 860], [380, 800], [480, 790], [560, 730], [580, 620], [540, 520],
      [560, 420], [640, 360], [700, 260], [690, 140], [620, 60], [520, 40],
      [460, -20], [470, -110], [420, -190], [320, -200], [250, -150], [190, -200],
      [120, -260], [50, -230], [10, -140],
    ],
  },
];

export function circuitParId(id: string): CircuitDef {
  return CIRCUITS.find((c) => c.id === id) ?? CIRCUITS[0];
}
