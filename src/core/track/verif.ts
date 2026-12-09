import type { Piste } from './piste';

/** Contrôles d'un circuit : rayon de virage minimal et barrières qui ne se croisent pas. */
export interface Verification {
  longueur: number;
  rayonMin: number;
  /** paires de points trop proches (barrières qui se chevauchent) */
  chevauchements: { a: number; b: number; distance: number; requis: number }[];
}

export function verifierPiste(piste: Piste): Verification {
  const P = piste.points, n = P.length;
  let kMax = 0;
  for (const p of P) kMax = Math.max(kMax, Math.abs(p.courbure));
  const chevauchements: Verification['chevauchements'] = [];
  const ecart = Math.round(200 / piste.pas);
  for (let a = 0; a < n; a += 2) {
    for (let b = a + ecart; b < n; b += 2) {
      if (n - (b - a) < ecart) continue;
      const pa = P[a], pb = P[b];
      const dx = pb.x - pa.x, dz = pb.z - pa.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 120) continue;
      // côté de a qui fait face à b, et réciproquement (normale gauche (tz, −tx))
      const cotea = dx * pa.tz - dz * pa.tx > 0 ? pa.degagementG : pa.degagementD;
      const coteb = -dx * pb.tz + dz * pb.tx > 0 ? pb.degagementG : pb.degagementD;
      const requis = piste.largeur + cotea + coteb + 2;
      if (dist < requis) chevauchements.push({ a, b, distance: dist, requis });
    }
  }
  return { longueur: piste.longueur, rayonMin: 1 / Math.max(kMax, 1e-6), chevauchements };
}
