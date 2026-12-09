import { clamp, wrapAngle } from '../math';
import type { Surface } from '../physics/types';
import { tracer, type Coin } from './trace';

/**
 * Circuit : une boucle fermée de points de contrôle (en mètres, plan x/z), lissée par une spline de Catmull-Rom
 * centripète puis rééchantillonnée à pas régulier. Chaque échantillon connaît sa tangente, sa courbure, ses vibreurs,
 * ses bacs à graviers et la distance jusqu'aux barrières de chaque côté.
 *
 * Côtés : « gauche » est à gauche dans le sens de la course. Normale gauche de la tangente (tx, tz) : (tz, −tx).
 */

export type Theme = 'foret' | 'ville' | 'desert' | 'montagne' | 'cote';

export interface CircuitDef {
  id: string;
  nom: string;
  /** lieu, affiché au menu */
  lieu: string;
  description: string;
  /** plan du tracé : coins [x, y, rayon] dans le sens de la course (voir trace.ts) ; le départ est au milieu de la
   * ligne droite qui mène au premier coin */
  coins: Coin[];
  /** largeur de la piste (m) */
  largeur: number;
  /** circuit permanent (dégagements, graviers, rails) ou urbain (murs de béton au ras de la piste) */
  style: 'permanent' | 'urbain';
  /** ambiance du décor */
  ambiance: Ambiance;
}

export interface Ambiance {
  theme: Theme;
  ciel: number;
  /** couleur de l'horizon (dégradé du ciel et brume) */
  horizon: number;
  sol: number;
  /** densité de la végétation (0..1) */
  vegetation: number;
  /** soleil : hauteur (rad) et direction (rad) */
  soleilHauteur: number;
  soleilAzimut: number;
  /** couleur de la lumière du soleil */
  soleil: number;
  /** mer d'un côté du circuit (côté du plan) */
  mer?: 'nord' | 'sud' | 'est' | 'ouest';
}

export interface PointPiste {
  x: number; z: number;
  /** tangente unitaire */
  tx: number; tz: number;
  /** abscisse curviligne (m) */
  s: number;
  /** courbure (1/m), + = virage à gauche */
  courbure: number;
  vibreurG: boolean; vibreurD: boolean;
  gravierG: boolean; gravierD: boolean;
  /** distance du bord de piste à la barrière (m) */
  degagementG: number; degagementD: number;
}

export interface Piste {
  def: CircuitDef;
  points: PointPiste[];
  longueur: number;
  pas: number;
  largeur: number;
}

export const LARGEUR_VIBREUR = 1.6;
const PAS = 2;

/** Catmull-Rom centripète fermée : points denses le long de la courbe. */
function spline(ctrl: [number, number][], sub = 24): [number, number][] {
  const n = ctrl.length;
  const out: [number, number][] = [];
  const P = (i: number) => ctrl[((i % n) + n) % n];
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const d = (a: [number, number], b: [number, number]) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    for (let k = 0; k < sub; k++) {
      const t = t1 + ((t2 - t1) * k) / sub;
      const lerpP = (a: [number, number], b: [number, number], ta: number, tb: number): [number, number] => {
        const u = (t - ta) / (tb - ta);
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      };
      const A1 = lerpP(p0, p1, t0, t1), A2 = lerpP(p1, p2, t1, t2), A3 = lerpP(p2, p3, t2, t3);
      const B1 = lerpP(A1, A2, t0, t2), B2 = lerpP(A2, A3, t1, t3);
      out.push(lerpP(B1, B2, t1, t2));
    }
  }
  return out;
}

/** Moyenne glissante circulaire sur ±k échantillons. */
function lisser(v: number[], k: number): number[] {
  const n = v.length;
  return v.map((_, i) => {
    let s = 0;
    for (let j = -k; j <= k; j++) s += v[(i + j + n) % n];
    return s / (2 * k + 1);
  });
}

export function buildPiste(def: CircuitDef): Piste {
  const dense = spline(tracer(def.coins).points, 4);
  // longueur cumulée de la courbe dense
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[dense.length];
  const n = Math.round(total / PAS);
  const pas = total / n;
  // rééchantillonnage à pas constant
  const pos: [number, number][] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * pas;
    while (cum[j + 1] < s) j++;
    const a = dense[j], b = dense[(j + 1) % dense.length];
    const u = (s - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
    pos.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  const caps = pos.map((_, i) => {
    const a = pos[(i - 1 + n) % n], b = pos[(i + 1) % n];
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  });
  const courbureBrute = caps.map((_, i) => wrapAngle(caps[(i + 1) % n] - caps[(i - 1 + n) % n]) / (2 * pas));
  const courbure = lisser(courbureBrute, 3);
  // vibreurs : dans les virages, des deux côtés ; graviers : à l'extérieur, prolongés en sortie de virage
  const kv = lisser(courbure, Math.round(12 / pas));
  const kg = lisser(courbure, Math.round(30 / pas));
  const sortie = Math.round(40 / pas);
  const points: PointPiste[] = pos.map(([x, z], i) => {
    const h = caps[i];
    const k = kv[i];
    // le virage qui « pousse » ce point vers l'extérieur : le plus fort entre ici et un peu avant (sortie)
    let kOut = 0;
    for (let d = 0; d <= sortie; d += 2) {
      const c = kg[(i - d + n) % n];
      if (Math.abs(c) > Math.abs(kOut)) kOut = c;
    }
    const urbain = def.style === 'urbain';
    const vibreur = Math.abs(k) > (urbain ? 1 / 60 : 1 / 260);
    const gravier = !urbain && Math.abs(kOut) > 1 / 180;
    // dégagement : 10 m sur les droites, jusqu'à 30 m à l'extérieur des virages serrés ; en ville, des murs à 3 m
    // (un peu plus à l'extérieur des virages : échappatoires)
    const ext = urbain ? clamp((Math.abs(kOut) - 1 / 80) * 300, 0, 4) : clamp((Math.abs(kOut) - 1 / 400) * 3500, 0, 20);
    const base = urbain ? 3 : 10;
    return {
      x, z, tx: Math.sin(h), tz: Math.cos(h), s: i * pas, courbure: courbure[i],
      vibreurG: vibreur, vibreurD: vibreur,
      gravierG: gravier && kOut < 0, gravierD: gravier && kOut > 0,
      degagementG: base + (kOut < 0 ? ext : 0),
      degagementD: base + (kOut > 0 ? ext : 0),
    };
  });
  // les dégagements varient en douceur
  const dg = lisser(points.map((p) => p.degagementG), 6), dd = lisser(points.map((p) => p.degagementD), 6);
  points.forEach((p, i) => { p.degagementG = dg[i]; p.degagementD = dd[i]; });
  return { def, points, longueur: total, pas, largeur: def.largeur };
}

export interface Projection {
  /** indice du segment [i, i+1] */
  i: number;
  /** abscisse curviligne (m) */
  s: number;
  /** écart latéral au centre (m), + = gauche */
  d: number;
  /** distance au carré au segment (recherche) */
  dist2: number;
}

function projSegment(piste: Piste, i: number, x: number, z: number): Projection {
  const P = piste.points, n = P.length;
  const a = P[i], b = P[(i + 1) % n];
  const ex = b.x - a.x, ez = b.z - a.z;
  const len2 = ex * ex + ez * ez;
  const u = clamp(((x - a.x) * ex + (z - a.z) * ez) / len2, 0, 1);
  const px = a.x + ex * u, pz = a.z + ez * u;
  const dx = x - px, dz = z - pz;
  const len = Math.sqrt(len2);
  // normale gauche du segment : (ez, −ex) / len
  const d = (dx * ez - dz * ex) / len;
  return { i, s: a.s + u * len, d, dist2: dx * dx + dz * dz };
}

/** Point de la piste le plus proche de (x, z). `indice` : dernier segment connu, pour chercher autour. */
export function projeter(piste: Piste, x: number, z: number, indice = -1): Projection {
  const n = piste.points.length;
  let best: Projection | null = null;
  if (indice >= 0) {
    for (let k = -25; k <= 25; k++) {
      const p = projSegment(piste, (indice + k + n) % n, x, z);
      if (!best || p.dist2 < best.dist2) best = p;
    }
    const limite = piste.largeur / 2 + 40;
    if (best && best.dist2 < limite * limite) return best;
  }
  best = null;
  for (let i = 0; i < n; i++) {
    const p = projSegment(piste, i, x, z);
    if (!best || p.dist2 < best.dist2) best = p;
  }
  return best!;
}

/** Surface sous un point (écart latéral `d` au segment `i`). */
export function surfaceA(piste: Piste, proj: Projection): Surface {
  const p = piste.points[proj.i];
  const bord = piste.largeur / 2;
  const ad = Math.abs(proj.d);
  if (ad <= bord) return 'piste';
  const gauche = proj.d > 0;
  if (ad <= bord + LARGEUR_VIBREUR && (gauche ? p.vibreurG : p.vibreurD)) return 'vibreur';
  return (gauche ? p.gravierG : p.gravierD) ? 'gravier' : 'herbe';
}

/** Écart latéral de la barrière de ce côté (m, toujours positif). */
export function barriere(piste: Piste, proj: Projection): number {
  const p = piste.points[proj.i];
  return piste.largeur / 2 + (proj.d > 0 ? p.degagementG : p.degagementD);
}

/** Position et cap à une abscisse s, décalé de `d` (+ gauche). */
export function poseA(piste: Piste, s: number, d = 0): { x: number; z: number; cap: number; i: number } {
  const P = piste.points, n = P.length;
  const ss = ((s % piste.longueur) + piste.longueur) % piste.longueur;
  const i = Math.min(n - 1, Math.floor(ss / piste.pas));
  const a = P[i], b = P[(i + 1) % n];
  const u = (ss - a.s) / piste.pas;
  const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
  const tx = a.tx + (b.tx - a.tx) * u, tz = a.tz + (b.tz - a.tz) * u;
  const l = Math.hypot(tx, tz) || 1;
  return { x: x + (tz / l) * d, z: z - (tx / l) * d, cap: Math.atan2(tx, tz), i };
}
