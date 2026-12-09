import { CIRCUITS } from './core/track/circuits';
import { CAMERA_PERSO_DEFAUT, reglagesValides, type ReglagesCamera } from './ui/reglages-camera';
import { AIDES_DEFAUT, type Aides, type VoitureId } from './core/physics/types';

/** Sauvegarde locale (navigateur) : réglages et records par circuit et par voiture. */

export interface Record {
  temps: number;
  secteurs: number[];
  /** temps écoulé tous les 10 m (écart en direct) */
  trace: number[];
  /** fantôme : x, z, cap tous les 1/20 s, arrondis */
  fantome: number[];
  date: string;
}

export interface Sauvegarde {
  voiture: VoitureId;
  circuit: string;
  aides: Aides;
  camera: number;
  /** réglages de la caméra personnalisée */
  cameraPerso: ReglagesCamera;
  son: boolean;
  records: { [cle: string]: Record };
}

const CLE = 'race-club:v1';

function defaut(): Sauvegarde {
  return { voiture: 'gt', circuit: 'autodrome', aides: { ...AIDES_DEFAUT }, camera: 0, cameraPerso: { ...CAMERA_PERSO_DEFAUT }, son: true, records: {} };
}

export function charger(): Sauvegarde {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return defaut();
    const s = { ...defaut(), ...(JSON.parse(brut) as Partial<Sauvegarde>) };
    // circuit disparu (anciens circuits de la 0.1) : on revient au premier
    if (!CIRCUITS.some((c) => c.id === s.circuit)) s.circuit = CIRCUITS[0].id;
    s.cameraPerso = reglagesValides(s.cameraPerso);
    return s;
  } catch {
    return defaut();
  }
}

export function enregistrer(s: Sauvegarde): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(s));
  } catch {
    // stockage plein ou interdit : on continue sans sauvegarder
  }
}

export const cleRecord = (circuit: string, voiture: VoitureId): string => `${circuit}:${voiture}`;
