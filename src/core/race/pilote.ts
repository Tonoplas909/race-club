import type { InputState } from '../input';
import { clamp, wrapAngle } from '../math';
import type { CarParams, CarState } from '../physics/types';
import { poseA, type Piste, type Projection } from '../track/piste';

/** Pilote automatique simple (tests, démonstration et essais en développement) : suit le milieu de la piste et freine avant les virages. */
export function pilote(piste: Piste, p: CarParams, car: CarState, proj: Projection, prudence = 0.85): InputState {
  const v = Math.max(0, car.vLong);
  // direction : vers un point devant sur la ligne médiane
  const vise = poseA(piste, proj.s + Math.max(12, v * 0.7));
  const cap = Math.atan2(vise.x - car.x, vise.z - car.z);
  const err = wrapAngle(cap - car.heading);
  const direction = clamp(err * 4, -1, 1);
  // vitesse visée : la plus contraignante des vitesses de virage à venir, compte tenu du freinage
  const G = 9.81;
  const decel = 0.8 * G * Math.min(p.muFront, p.muRear);
  let cible = Infinity;
  const portee = (v * v) / (2 * decel) + 40;
  for (let d = 0; d < portee; d += piste.pas * 2) {
    const i = Math.floor(((proj.s + d) % piste.longueur) / piste.pas) % piste.points.length;
    const k = Math.abs(piste.points[i].courbure);
    if (k < 1e-4) continue;
    const vMin = Math.sqrt(1 / k);
    // grip latéral à cette vitesse, appui compris (résolution approchée : deux itérations)
    let vv = vMin * 3;
    for (let it = 0; it < 3; it++) {
      const grip = (Math.min(p.muFront, p.muRear) * (p.mass * G + p.downforce * vv * vv)) / p.mass;
      vv = Math.sqrt((grip * prudence) / k);
    }
    cible = Math.min(cible, Math.sqrt(vv * vv + 2 * decel * d));
  }
  const ecart = cible - v;
  // en plein virage serré, on dose les gaz : une traction qui accélère fort élargit sa trajectoire
  const kIci = Math.abs(piste.points[proj.i].courbure);
  const gripIci = (Math.min(p.muFront, p.muRear) * (p.mass * G + p.downforce * v * v)) / p.mass;
  const charge = (v * v * kIci) / gripIci;
  const gazPlein = charge > 0.7 ? 0.45 : 1;
  return { gaz: ecart > 1 ? gazPlein : ecart > 0 ? 0.4 : 0, frein: ecart < -1 ? clamp(-ecart / 4, 0, 1) : 0, direction };
}
