import type { InputState } from '../input';
import { clamp, lerp, smoothstep, wrapAngle, DEG } from '../math';
import type { CarParams, CarState, StepContext, Surface } from './types';

/**
 * Physique d'une voiture de circuit : modèle « bicyclette » à deux essieux, repris de Drift Club (pneus Pacejka,
 * transfert de masse longitudinal, cercle d'adhérence, transition cinématique à basse vitesse), avec ce qu'il faut
 * pour la course : appui aérodynamique qui grandit avec le carré de la vitesse, traction ou propulsion et boîte de
 * vitesses comme Rallye Club, ABS et antipatinage réglables, surfaces du circuit.
 *
 * Repère : l'avant pointe vers (sin cap, cos cap) dans le plan (x, z) ; latéral + = gauche.
 * Module pur : ni three.js, ni DOM, ni hasard.
 */

const G = 9.81;
/** Part minimale de force latérale conservée quand le pneu est saturé en long (cercle d'adhérence adouci) */
const LAT_MIN = 0.35;
/** Coupure de puissance au passage d'un rapport (s) */
const SHIFT_CUT = 0.06;
/**
 * Raideur des pneus arrière par rapport à l'avant. Dans un modèle à deux essieux, des pneus identiques donnent une
 * voiture neutre, qui part en tête-à-queue dès qu'elle dépasse sa limite. Un arrière plus raide (comme le transfert
 * de charge et les réglages d'une vraie voiture de course) la rend sous-vireuse au bord du grip : elle élargit au
 * lieu de tourner sur elle-même.
 */
const RAIDEUR_ARRIERE = 1.25;

/** Effet de chaque surface : adhérence, résistance au roulement ajoutée (N/(m/s) par kg). */
export const SURFACES: Record<Surface, { grip: number; frottement: number }> = {
  piste: { grip: 1, frottement: 0 },
  vibreur: { grip: 0.92, frottement: 0.01 },
  herbe: { grip: 0.55, frottement: 0.06 },
  gravier: { grip: 0.5, frottement: 0.3 },
};

export function createCarState(x: number, z: number, heading: number): CarState {
  return {
    x, z, heading, vx: 0, vz: 0, yawRate: 0, steer: 0, steerInput: 0, ax: 0, ay: 0,
    speed: 0, vLong: 0, vLat: 0, beta: 0, gear: 1, rpm: 0, reverse: false, throttleSmooth: 0, shiftCut: 0,
    absActif: false, tcActif: false, espActif: false, glisse: 0, wheelSpin: 0, surface: 'piste',
  };
}

export function copyCarState(src: CarState, dst?: CarState): CarState {
  return Object.assign(dst ?? ({} as CarState), src);
}

/** Vitesse en haut de chaque rapport (m/s) : rapports plus serrés en haut de boîte. */
export function gearTops(p: CarParams): number[] {
  const tops: number[] = [];
  for (let g = 1; g <= p.gears; g++) tops.push(p.maxSpeed * 1.04 * Math.pow(g / p.gears, 0.78));
  return tops;
}

/** Coefficient de traînée : à la vitesse de pointe, toute la puissance part dans l'air. */
export function dragCoef(p: CarParams): number {
  return p.power / (p.maxSpeed * p.maxSpeed * p.maxSpeed);
}

function tireForce(alpha: number, load: number, mu: number, B: number, C: number): number {
  return -mu * load * Math.sin(C * Math.atan(B * alpha));
}

/** Une roue motrice ou freinée : force longitudinale transmise et part de grip latéral qui reste. */
interface Essieu { fx: number; lat: number; bloque: boolean; patine: boolean; aide: boolean }

/**
 * `latUse` : part du grip déjà prise par le virage (pas précédent). L'antipatinage garde la marge latérale :
 * il ne donne en long que ce qui reste dans le cercle d'adhérence, sans quoi l'arrière d'une propulsion décroche.
 */
function essieu(demande: number, max: number, abs: boolean, motrice: boolean, tc: boolean, latUse: number): Essieu {
  const use = Math.abs(demande) / Math.max(1, max);
  // L'ABS et l'antipatinage gardent la marge latérale : en virage, ils ne donnent en long que ce qui reste
  const aideMax = 0.95 * Math.max(0.3, Math.sqrt(1 - latUse * latUse));
  const aide: Essieu = { fx: Math.sign(demande) * aideMax * max, lat: Math.max(LAT_MIN, Math.sqrt(1 - aideMax * aideMax)), bloque: false, patine: false, aide: true };
  // Freinage au-delà de l'adhérence : l'ABS relâche, sinon la roue bloque (glisse, plus de guidage)
  if (demande < 0 && abs && use > aideMax) return aide;
  if (demande < 0 && use > 0.97) return { fx: -0.75 * max, lat: 0.12, bloque: true, patine: false, aide: false };
  // Motricité au-delà de l'adhérence : l'antipatinage coupe, sinon la roue patine
  if (demande > 0 && motrice && tc && use > aideMax) return aide;
  if (demande > 0 && motrice && use > 0.97) {
    return { fx: 0.8 * max, lat: 0.3, bloque: false, patine: true, aide: false };
  }
  return { fx: demande, lat: Math.max(LAT_MIN, Math.sqrt(1 - use * use)), bloque: false, patine: false, aide: false };
}

/** Avance la voiture d'un pas `dt` (modifie `car`). */
export function stepCar(car: CarState, input: InputState, ctx: StepContext, dt: number): void {
  const p = ctx.params, aides = ctx.aides;
  const surf = SURFACES[ctx.surface];
  car.surface = ctx.surface;
  const m = p.mass, L = p.wheelbase, a = p.cgToFront, b = L - a;
  const sinH = Math.sin(car.heading), cosH = Math.cos(car.heading);
  const vLong0 = car.vx * sinH + car.vz * cosH;
  const vLat0 = car.vx * cosH - car.vz * sinH;
  const speed0 = Math.hypot(car.vx, car.vz);
  // Dérive de l'essieu arrière (et non du centre de gravité, qui dérive aussi en virage serré sans glisser) : c'est
  // elle qui dit si l'arrière décroche. Au-delà du pic du pneu, la voiture survire.
  const alphaR0 = speed0 > 4 ? Math.atan2(vLat0 - car.yawRate * b, Math.abs(vLong0)) : 0;
  const pic = Math.tan(Math.PI / (2 * p.tireC)) / p.tireB;
  const picR = pic / RAIDEUR_ARRIERE;
  const survirage = Math.max(0, Math.abs(alphaR0) - picR * 1.1) * Math.sign(alphaR0);

  // Direction : à fond, on braque juste ce qu'il faut pour amener les pneus avant à leur limite (angle cinématique
  // du virage le plus serré tenable + dérive du pic du pneu). Au clavier, braquer à fond ne fait donc pas partir la
  // voiture : elle tourne au maximum de son grip, appui compris. Retour au centre rapide.
  const dirIn = clamp(input.direction, -1, 1);
  const gripLat = (Math.min(p.muFront, p.muRear) * SURFACES[ctx.surface].grip * (m * G + p.downforce * speed0 * speed0)) / m;
  const maxSteer = Math.min(p.maxSteer, pic * p.steerGrip + (L * gripLat) / Math.max(1, speed0 * speed0));
  const target = dirIn * maxSteer;
  const cur = car.steerInput;
  // entrée de braquage plus douce en vitesse (un coup de volant sec à 250 km/h ferait décrocher l'arrière)
  const douceur = 0.35 + 0.65 * (maxSteer / p.maxSteer);
  const rate = target * cur >= 0 && Math.abs(target) < Math.abs(cur) ? p.steerReturn : (target * cur < 0 ? p.steerSpeed * 1.6 : p.steerSpeed) * douceur;
  car.steerInput += clamp(target - cur, -rate * dt, rate * dt);
  let steer = car.steerInput;
  // Stabilité : léger contre-braquage quand l'arrière décroche (l'aide s'efface si le joueur braque déjà contre)
  let esp = false;
  if (aides.stabilite && vLong0 > 5 && survirage !== 0) { steer += 0.6 * clamp(survirage, -0.6, 0.6); esp = true; }
  steer = clamp(steer, -p.maxSteer, p.maxSteer);
  car.steer = steer;

  // Marche avant / arrière
  if (!car.reverse) {
    if (input.frein > 0 && vLong0 <= 0.5 && input.gaz === 0) car.reverse = true;
  } else if (input.gaz > 0 && vLong0 >= -0.5) {
    car.reverse = false;
  }
  const throttle = car.reverse ? -input.frein : input.gaz;
  const brake = car.reverse ? input.gaz : input.frein;
  const tsRate = Math.abs(throttle) > Math.abs(car.throttleSmooth) ? 5 : 10;
  car.throttleSmooth += clamp(throttle - car.throttleSmooth, -tsRate * dt, tsRate * dt);
  let drive = car.throttleSmooth;
  // Stabilité : gaz réduits quand une propulsion part en travers
  if (aides.stabilite && drive > 0 && p.transmission === 'propulsion') drive *= 1 - 0.8 * smoothstep(0, 8 * DEG, Math.abs(survirage));

  // Charges : poids, transfert de masse longitudinal, appui aérodynamique
  const appui = p.downforce * vLong0 * vLong0;
  const Fzf = Math.max(0.1 * m * G, (m * G * b) / L - (m * car.ax * p.cgHeight) / L + appui * p.aeroBalance);
  const Fzr = Math.max(0.1 * m * G, (m * G * a) / L + (m * car.ax * p.cgHeight) / L + appui * (1 - p.aeroBalance));
  const muF = p.muFront * surf.grip, muR = p.muRear * surf.grip;

  // Boîte automatique
  const tops = gearTops(p);
  const vAbsLong = Math.abs(vLong0);
  if (car.reverse) car.gear = -1;
  else {
    if (car.gear < 1) car.gear = 1;
    if (car.gear < p.gears && vAbsLong > tops[car.gear - 1] * 0.97) { car.gear++; car.shiftCut = SHIFT_CUT; }
    else if (car.gear > 1 && vAbsLong < tops[car.gear - 2] * 0.82) car.gear--;
  }
  car.shiftCut = Math.max(0, car.shiftCut - dt);

  // Force motrice : limitée en bas par la motricité du moteur, en haut par la puissance
  let Fdrive = 0;
  if (drive > 0 && car.shiftCut === 0) Fdrive = drive * Math.min(p.engineForceMax, p.power / Math.max(vAbsLong, 1));
  else if (drive < 0 && vLong0 > -10) Fdrive = drive * p.engineForceMax * 0.4;

  // Freins
  let FbF = 0, FbR = 0;
  if (brake > 0 && Math.abs(vLong0) > 0.3) {
    const dir = Math.sign(vLong0);
    FbF = -dir * brake * p.brakeForce * p.brakeBias;
    FbR = -dir * brake * p.brakeForce * (1 - p.brakeBias);
    // Stabilité : l'arrière qui décroche au freinage est relâché (répartiteur électronique)
    if (aides.stabilite && survirage !== 0) { FbR *= 1 - smoothstep(0, 5 * DEG, Math.abs(survirage)); esp = true; }
  }
  const avantMotrice = p.transmission === 'traction';
  const sens = vLong0 >= 0 ? 1 : -1;
  // les demandes sont exprimées « dans le sens de la marche » pour distinguer freinage et motricité
  const dF = (FbF + (avantMotrice ? Fdrive : 0)) * sens;
  const dR = (FbR + (avantMotrice ? 0 : Fdrive)) * sens;
  const latF = clamp((m * Math.abs(car.ay) * b) / L / (muF * Fzf), 0, 0.95);
  const latR = clamp((m * Math.abs(car.ay) * a) / L / (muR * Fzr), 0, 0.95);
  const eF = essieu(dF, muF * Fzf, aides.abs, avantMotrice, aides.antipatinage, latF);
  const eR = essieu(dR, muR * Fzr, aides.abs, !avantMotrice, aides.antipatinage, latR);
  const Ffx = eF.fx * sens, Frx = eR.fx * sens;
  car.absActif = (eF.aide || eR.aide) && brake > 0;
  car.tcActif = (eF.aide || eR.aide) && drive > 0 && brake === 0;

  // Forces latérales
  const vAbs = Math.max(vAbsLong, 0.5);
  const alphaF = Math.atan2(vLat0 + car.yawRate * a, vAbs) - steer * sens;
  const alphaR = Math.atan2(vLat0 - car.yawRate * b, vAbs);
  const Fyf = tireForce(alphaF, Fzf, muF, p.tireB, p.tireC) * eF.lat;
  const Fyr = tireForce(alphaR, Fzr, muR, p.tireB * RAIDEUR_ARRIERE, p.tireC) * eR.lat;
  const cosD = Math.cos(steer), sinD = Math.sin(steer);

  // Somme des forces (repère voiture : x = avant, y = gauche) et couple de lacet
  const resist = p.rollResist + surf.frottement * m;
  const Fx = Frx + Ffx * cosD - Fyf * sinD - dragCoef(p) * vLong0 * Math.abs(vLong0) - resist * vLong0;
  const Fy = Fyr + Fyf * cosD + Ffx * sinD;
  const torque = a * (Fyf * cosD + Ffx * sinD) - b * Fyr;

  // Intégration (Euler semi-implicite)
  car.vx += ((Fx * sinH + Fy * cosH) / m) * dt;
  car.vz += ((Fx * cosH - Fy * sinH) / m) * dt;
  car.yawRate += (torque / (m * p.gyration * p.gyration)) * dt;

  // Basse vitesse : transition vers un modèle cinématique (pas de tremblement à l'arrêt)
  const sp1 = Math.hypot(car.vx, car.vz);
  if (sp1 < 3) {
    const t = smoothstep(0.5, 3, sp1);
    const vl = car.vx * sinH + car.vz * cosH;
    const vt = car.vx * cosH - car.vz * sinH;
    car.yawRate = lerp((vl * Math.tan(steer)) / L, car.yawRate, t);
    const damp = (1 - t) * Math.min(1, 10 * dt);
    car.vx -= cosH * vt * damp;
    car.vz += sinH * vt * damp;
    if (sp1 < 0.3 && input.gaz === 0 && input.frein === 0) { car.vx *= 0.9; car.vz *= 0.9; }
  }

  // Amortissement de lacet en grande glisse : la voiture se rattrape ou part en tête-à-queue franchement
  const vl2 = car.vx * sinH + car.vz * cosH;
  const vt2 = car.vx * cosH - car.vz * sinH;
  const beta2 = Math.hypot(vl2, vt2) > 2 ? Math.atan2(vt2, Math.abs(vl2)) : 0;
  car.yawRate -= car.yawRate * 1.5 * smoothstep(15 * DEG, 60 * DEG, Math.abs(beta2)) * dt;
  // Stabilité (ESP) : le lacet ne dépasse pas celui du virage le plus serré tenable à cette vitesse (sur une vraie
  // voiture, l'ESP freine une roue ; ici on retire directement l'excès de rotation)
  if (aides.stabilite && Math.abs(vl2) > 5) {
    const rMax = (gripLat * 1.08) / Math.abs(vl2);
    const exces = Math.abs(car.yawRate) - rMax;
    if (exces > 0) { car.yawRate -= Math.sign(car.yawRate) * exces * Math.min(1, 8 * dt); esp = true; }
  }
  car.espActif = esp;
  car.yawRate = clamp(car.yawRate, -10, 10);

  // Position
  car.heading = wrapAngle(car.heading + car.yawRate * dt);
  car.x += car.vx * dt;
  car.z += car.vz * dt;

  // Valeurs dérivées
  const s2 = Math.sin(car.heading), c2 = Math.cos(car.heading);
  car.vLong = car.vx * s2 + car.vz * c2;
  car.vLat = car.vx * c2 - car.vz * s2;
  car.speed = Math.hypot(car.vx, car.vz);
  car.beta = car.speed > 2 ? Math.atan2(car.vLat, Math.abs(car.vLong)) : 0;
  car.ax += (clamp(Fx / m, -60, 60) - car.ax) * Math.min(1, 8 * dt);
  car.ay += (clamp(Fy / m, -60, 60) - car.ay) * Math.min(1, 8 * dt);
  const derive = clamp((Math.max(Math.abs(alphaR), Math.abs(alphaF) * 0.8) - 0.16) / 0.3, 0, 1) * smoothstep(4, 10, car.speed);
  car.glisse = clamp(Math.max(derive, eF.bloque || eR.bloque ? 1 : 0, eF.patine || eR.patine ? 0.8 : 0), 0, 1);
  car.wheelSpin = (car.wheelSpin + (car.vLong / 0.33) * dt) % (Math.PI * 2);

  // Régime moteur (compte-tours et son)
  if (car.reverse) car.rpm = lerp(p.rpmIdle, p.rpmMax, clamp(vAbsLong / 12, 0, 1) * 0.6);
  else {
    const top = tops[car.gear - 1];
    const cible = Math.max(p.rpmIdle + (throttle > 0 ? 800 : 0), (vAbsLong / top) * p.rpmMax);
    car.rpm += (clamp(cible, p.rpmIdle, p.rpmMax) - car.rpm) * Math.min(1, 15 * dt);
  }
}
