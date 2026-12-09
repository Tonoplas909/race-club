import type { CarParams, VoitureId } from './types';

const KMH = 1 / 3.6;

/** Les voitures du garage. Puissances à la roue, appuis en N par (m/s)². */
export const CARS: Record<VoitureId, CarParams> = {
  tourisme: {
    id: 'tourisme', nom: 'Berline Tourisme', classe: 'Tourisme',
    description: 'Traction légère et joueuse : elle pardonne, mais il faut doser les gaz en sortie de virage.',
    transmission: 'traction', monoplace: false,
    mass: 1250, wheelbase: 2.65, cgToFront: 1.05, cgHeight: 0.5, gyration: 1.45,
    power: 210_000, engineForceMax: 9_500, maxSpeed: 240 * KMH, rollResist: 12,
    downforce: 0.15, aeroBalance: 0.45,
    brakeForce: 24_000, brakeBias: 0.64,
    muFront: 1.25, muRear: 1.42, tireB: 11, tireC: 1.4,
    maxSteer: 0.6, steerSpeed: 2.6, steerReturn: 4.5, steerGrip: 0.95,
    gears: 6, rpmIdle: 1000, rpmMax: 7500,
    length: 4.4, width: 1.85, couleur: 0x2e6bd8,
  },
  gt: {
    id: 'gt', nom: 'Coupé GT', classe: 'GT',
    description: 'Propulsion puissante et lourde : beaucoup de couple, un aileron qui commence à travailler au-delà de 150 km/h.',
    transmission: 'propulsion', monoplace: false,
    mass: 1300, wheelbase: 2.7, cgToFront: 1.3, cgHeight: 0.45, gyration: 1.4,
    power: 420_000, engineForceMax: 13_500, maxSpeed: 290 * KMH, rollResist: 12,
    downforce: 0.9, aeroBalance: 0.4,
    brakeForce: 32_000, brakeBias: 0.6,
    muFront: 1.35, muRear: 1.55, tireB: 12, tireC: 1.4,
    maxSteer: 0.55, steerSpeed: 2.6, steerReturn: 4.5, steerGrip: 0.95,
    gears: 6, rpmIdle: 1100, rpmMax: 8200,
    length: 4.6, width: 2.0, couleur: 0xd8282e,
  },
  formule: {
    id: 'formule', nom: 'Monoplace F', classe: 'Formule',
    description: 'Légère et collée au sol par l\'appui : plus elle va vite, plus elle tient. Freinages très tardifs, lente en épingle.',
    transmission: 'propulsion', monoplace: true,
    mass: 640, wheelbase: 3.0, cgToFront: 1.75, cgHeight: 0.3, gyration: 1.25,
    power: 460_000, engineForceMax: 11_000, maxSpeed: 330 * KMH, rollResist: 8,
    downforce: 1.4, aeroBalance: 0.36,
    brakeForce: 34_000, brakeBias: 0.57,
    muFront: 1.55, muRear: 1.75, tireB: 14, tireC: 1.45,
    maxSteer: 0.45, steerSpeed: 3, steerReturn: 5, steerGrip: 0.95,
    gears: 8, rpmIdle: 4000, rpmMax: 12500,
    length: 5.0, width: 1.9, couleur: 0xf2a81d,
  },
};

export const ORDRE_VOITURES: VoitureId[] = ['tourisme', 'gt', 'formule'];
