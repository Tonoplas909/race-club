/**
 * Chronométrage d'un tour lancé : on part avant la ligne, le chrono démarre au premier passage. Trois secteurs
 * (points de passage au tiers et aux deux tiers). Un tour ne compte que si l'on a franchi les deux points de passage
 * dans l'ordre (pas de raccourci, pas de demi-tour). Sortir des limites de piste invalide le tour.
 * Module pur : le temps est fourni par l'appelant.
 */

/** Pas de la trace de temps (m) : sert à l'écart en direct avec le meilleur tour. */
export const PAS_TRACE = 10;

export interface Chrono {
  longueur: number;
  /** tours bouclés (le tour en cours a le numéro `tours + 1`) */
  tours: number;
  /** le chrono tourne (après le premier passage de la ligne) */
  lance: boolean;
  debutTour: number;
  /** points de passage franchis dans ce tour (0, 1 ou 2) */
  passages: number;
  /** temps de chaque secteur fermé dans ce tour */
  secteurs: number[];
  debutSecteur: number;
  valide: boolean;
  dernier: number | null;
  dernierValide: boolean;
  meilleur: number | null;
  meilleursSecteurs: (number | null)[];
  /** temps écoulé dans le tour, tous les PAS_TRACE mètres */
  trace: number[];
  /** trace du meilleur tour (écart en direct) */
  traceMeilleur: number[] | null;
  sPrec: number;
}

export type EvenementChrono =
  | { type: 'depart' }
  | { type: 'secteur'; numero: number; temps: number; meilleur: boolean }
  | { type: 'tour'; temps: number; valide: boolean; record: boolean; secteurs: number[] }
  | { type: 'invalide' };

export function creerChrono(longueur: number, meilleur: number | null = null, traceMeilleur: number[] | null = null): Chrono {
  return {
    longueur, tours: 0, lance: false, debutTour: 0, passages: 0, secteurs: [], debutSecteur: 0, valide: true,
    dernier: null, dernierValide: false, meilleur, meilleursSecteurs: [null, null, null], trace: [], traceMeilleur, sPrec: -1,
  };
}

/** Temps écoulé dans le tour en cours. */
export function tempsTour(c: Chrono, t: number): number {
  return c.lance ? t - c.debutTour : 0;
}

/** Écart en direct avec le meilleur tour (s, négatif = en avance), ou null. */
export function ecart(c: Chrono, t: number, s: number): number | null {
  if (!c.lance || !c.traceMeilleur || !c.valide) return null;
  const k = s / PAS_TRACE;
  const i = Math.floor(k);
  const a = c.traceMeilleur[i], b = c.traceMeilleur[i + 1] ?? a;
  if (a === undefined || b === undefined) return null;
  return t - c.debutTour - (a + (b - a) * (k - i));
}

/** Avance le chrono : `s` abscisse sur la piste, `horsLimites` : la voiture a quitté la piste (vibreurs compris). */
export function majChrono(c: Chrono, t: number, s: number, horsLimites: boolean): EvenementChrono[] {
  const ev: EvenementChrono[] = [];
  const L = c.longueur;
  const prec = c.sPrec;
  c.sPrec = s;
  if (prec < 0) return ev;
  const ligne = prec > L * 0.75 && s < L * 0.25;
  const recul = prec < L * 0.25 && s > L * 0.75;
  if (recul) {
    // marche arrière sur la ligne : le tour en cours ne pourra plus compter
    c.passages = -1;
    return ev;
  }
  if (c.lance && c.valide && horsLimites) {
    c.valide = false;
    ev.push({ type: 'invalide' });
  }
  for (let k = 0; k < 2; k++) {
    const cp = (L * (k + 1)) / 3;
    if (c.lance && c.passages === k && prec < cp && s >= cp && s - prec < 60) {
      c.passages = k + 1;
      const temps = t - c.debutSecteur;
      c.debutSecteur = t;
      c.secteurs.push(temps);
      const m = c.meilleursSecteurs[k];
      const meilleur = c.valide && (m === null || temps < m);
      if (meilleur) c.meilleursSecteurs[k] = temps;
      ev.push({ type: 'secteur', numero: k + 1, temps, meilleur });
    }
  }
  if (c.lance) {
    const i = Math.floor(s / PAS_TRACE);
    if (c.trace[i] === undefined && !ligne) c.trace[i] = t - c.debutTour;
  }
  if (!ligne) return ev;

  if (!c.lance) {
    c.lance = true;
    ev.push({ type: 'depart' });
  } else if (c.passages === 2) {
    const temps = t - c.debutTour;
    const dernierSecteur = t - c.debutSecteur;
    const secteurs = [...c.secteurs, dernierSecteur];
    const m = c.meilleursSecteurs[2];
    if (c.valide && (m === null || dernierSecteur < m)) c.meilleursSecteurs[2] = dernierSecteur;
    const record = c.valide && (c.meilleur === null || temps < c.meilleur);
    if (record) {
      c.meilleur = temps;
      c.traceMeilleur = c.trace.slice();
    }
    c.tours++;
    c.dernier = temps;
    c.dernierValide = c.valide;
    ev.push({ type: 'tour', temps, valide: c.valide, record, secteurs });
  }
  // nouveau tour (y compris après un tour qui ne compte pas)
  c.debutTour = t;
  c.debutSecteur = t;
  c.passages = 0;
  c.secteurs = [];
  c.valide = true;
  c.trace = [0];
  return ev;
}

/** Format d'un temps : 1:23.456 */
export function formatTemps(t: number | null): string {
  if (t === null || !Number.isFinite(t)) return '–:––.–––';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Format d'un écart : +0.123 / −0.456 */
export function formatEcart(d: number): string {
  return `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(3)}`;
}
