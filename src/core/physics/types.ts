export type VoitureId = 'tourisme' | 'gt' | 'formule';
export type Transmission = 'traction' | 'propulsion';
/** Surface sous la voiture : la piste, les vibreurs, l'herbe ou le bac à graviers. */
export type Surface = 'piste' | 'vibreur' | 'herbe' | 'gravier';

export interface CarParams {
  id: VoitureId;
  nom: string;
  /** classe affichée au menu */
  classe: string;
  description: string;
  transmission: Transmission;
  /** monoplace : roues découvertes (modèle 3D) */
  monoplace: boolean;
  mass: number;          // kg, pilote compris
  wheelbase: number;     // m
  cgToFront: number;     // m, centre de gravité → essieu avant
  cgHeight: number;      // m
  gyration: number;      // m, rayon de giration en lacet (inertie = masse × gyration²)
  power: number;         // W, puissance maximale à la roue
  engineForceMax: number;// N, force motrice maximale (1re, à bas régime)
  maxSpeed: number;      // m/s, vitesse de pointe (fixe la traînée : puissance = traînée × v)
  rollResist: number;    // N/(m/s)
  /** appui aérodynamique (N par (m/s)²) : il s'ajoute au poids sur les pneus, donc au grip, avec le carré de la vitesse */
  downforce: number;
  /** part de l'appui sur l'avant (0..1) */
  aeroBalance: number;
  brakeForce: number;    // N, freinage maximal demandé (avant la limite d'adhérence)
  brakeBias: number;     // part du freinage sur l'avant
  muFront: number;
  muRear: number;
  tireB: number;
  tireC: number;
  maxSteer: number;      // rad, braquage max à l'arrêt
  steerSpeed: number;    // rad/s
  steerReturn: number;   // rad/s
  /** braquage à fond en vitesse : multiple de la dérive du pic du pneu ajoutée à l'angle du virage (1 = juste au pic) */
  steerGrip: number;
  /** nombre de rapports (boîte automatique) */
  gears: number;
  rpmIdle: number;
  rpmMax: number;
  length: number;        // m
  width: number;         // m
  /** couleur de carrosserie par défaut */
  couleur: number;
}

/** Aides au pilotage, réglables au menu. */
export interface Aides {
  /** freins qui ne bloquent pas */
  abs: boolean;
  /** antipatinage : la puissance est limitée à ce que tiennent les pneus */
  antipatinage: boolean;
  /** stabilité : contre-braquage léger et gaz réduits quand l'arrière part */
  stabilite: boolean;
}

export const AIDES_DEFAUT: Readonly<Aides> = Object.freeze({ abs: true, antipatinage: true, stabilite: true });

export interface CarState {
  x: number; z: number;
  /** cap : l'avant pointe vers (sin heading, cos heading) */
  heading: number;
  vx: number; vz: number;
  yawRate: number;
  /** braquage effectif des roues avant (rad, + à gauche) */
  steer: number;
  steerInput: number;
  /** accélérations lissées (m/s²), pour le transfert de masse et la caisse */
  ax: number;
  ay: number;
  speed: number;
  vLong: number;
  vLat: number;
  /** angle de dérive (rad) */
  beta: number;
  gear: number;
  rpm: number;
  reverse: boolean;
  throttleSmooth: number;
  /** temps restant de coupure au passage de rapport (s) */
  shiftCut: number;
  /** témoins des aides (pour le HUD et le son) */
  absActif: boolean;
  tcActif: boolean;
  espActif: boolean;
  /** 0..1 : roues bloquées, patinage ou glisse (fumée, crissement) */
  glisse: number;
  /** angle de rotation des roues (rad), pour le rendu */
  wheelSpin: number;
  surface: Surface;
}

export interface StepContext {
  params: CarParams;
  aides: Aides;
  surface: Surface;
}
