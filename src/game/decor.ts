import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { barriere, projeter, type CircuitDef, type Piste } from '../core/track/piste';
import { rng } from '../core/math';

/**
 * Décor propre à chaque thème de circuit : forêt de pins, ville au bord du port, désert de mesas, montagne enneigée,
 * côte avec plage et phare. Tout le hasard passe par `rng` (graine fixe) : le décor est le même à chaque visite.
 */

/** Rectangle englobant la piste (monde) et son centre. */
export interface Emprise {
  minX: number; maxX: number; minZ: number; maxZ: number;
  cx: number; cz: number;
  /** demi-diagonale (m) */
  rayon: number;
}

export function emprise(piste: Piste): Emprise {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of piste.points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  return { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, rayon: Math.hypot(maxX - minX, maxZ - minZ) / 2 };
}

/** Bord de la mer (le côté du plan donné, 45 m au-delà de la piste) : fonction « dans la mer », et ligne du rivage. */
export function mer(def: CircuitDef, e: Emprise): { dedans: (x: number, z: number, marge?: number) => boolean; bord: number; axe: 'x' | 'z'; signe: number } | null {
  const cote = def.ambiance.mer;
  if (!cote) return null;
  // plan : x vers la droite = −x monde, y vers le haut = +z monde
  const recul = 45;
  const m = {
    sud: { axe: 'z' as const, signe: -1, bord: e.minZ - recul },
    nord: { axe: 'z' as const, signe: 1, bord: e.maxZ + recul },
    est: { axe: 'x' as const, signe: -1, bord: e.minX - recul },
    ouest: { axe: 'x' as const, signe: 1, bord: e.maxX + recul },
  }[cote];
  return { ...m, dedans: (x, z, marge = 0) => ((m.axe === 'x' ? x : z) - m.bord) * m.signe > -marge };
}

/** Distance au-delà des barrières (m) : négative sur la piste ou dans les dégagements. */
function horsPiste(piste: Piste, x: number, z: number): { libre: number; s: number } {
  const pr = projeter(piste, x, z);
  return { libre: Math.abs(pr.d) - barriere(piste, pr), s: pr.s };
}

/** Instances posées au sol : position, angle, échelle (x, y, z), couleur facultative. */
interface Pose { x: number; z: number; rot: number; sx: number; sy: number; sz: number; couleur?: THREE.Color; y?: number }

function instancier(scene: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], poses: Pose[], ombre = true): void {
  if (!poses.length) return;
  const m = new THREE.InstancedMesh(geo, mat, poses.length);
  const o = new THREE.Object3D();
  poses.forEach((p, i) => {
    o.position.set(p.x, p.y ?? 0, p.z);
    o.rotation.set(0, p.rot, 0);
    o.scale.set(p.sx, p.sy, p.sz);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (p.couleur) m.setColorAt(i, p.couleur);
  });
  m.castShadow = ombre;
  m.receiveShadow = true;
  scene.add(m);
}

/** Géométrie colorée (attribut `color` uniforme) : pour fusionner des pièces de couleurs différentes. */
function teinte(g: THREE.BufferGeometry, couleur: number): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(couleur);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  return geo;
}

/**
 * Semis d'objets autour de la piste : `nombre` positions tirées dans l'emprise élargie de `marge`, à au moins `pres`
 * mètres des barrières et au plus `loin`, hors de la mer.
 */
function semer(piste: Piste, e: Emprise, r: () => number, nombre: number, pres: number, loin: number, marge: number, eau: ReturnType<typeof mer>, accepter?: (x: number, z: number, libre: number) => boolean): { x: number; z: number; libre: number }[] {
  const res: { x: number; z: number; libre: number }[] = [];
  for (let essai = 0; essai < nombre * 6 && res.length < nombre; essai++) {
    const x = e.minX - marge + r() * (e.maxX - e.minX + 2 * marge);
    const z = e.minZ - marge + r() * (e.maxZ - e.minZ + 2 * marge);
    if (eau?.dedans(x, z, 8)) continue;
    const { libre } = horsPiste(piste, x, z);
    if (libre < pres || libre > loin) continue;
    if (accepter && !accepter(x, z, libre)) continue;
    res.push({ x, z, libre });
  }
  return res;
}

// ————————————————————————————————————————————— végétation

function pins(scene: THREE.Object3D, piste: Piste, e: Emprise, r: () => number, nombre: number, eau: ReturnType<typeof mer>, teinteBase = 0.3): void {
  const tronc = new THREE.CylinderGeometry(0.25, 0.35, 2.4, 6);
  tronc.translate(0, 1.2, 0);
  const etages = mergeGeometries([
    new THREE.ConeGeometry(2.4, 4.5, 8).translate(0, 4.2, 0),
    new THREE.ConeGeometry(1.9, 3.8, 8).translate(0, 6.0, 0),
    new THREE.ConeGeometry(1.3, 3.0, 8).translate(0, 7.8, 0),
  ])!;
  const pos = semer(piste, e, r, nombre, 5, 400, 380, eau);
  const poses: Pose[] = pos.map((p) => {
    const ech = 0.7 + r() * 0.9;
    return { x: p.x, z: p.z, rot: r() * 6.28, sx: ech, sy: ech * (0.85 + r() * 0.5), sz: ech, couleur: new THREE.Color().setHSL(teinteBase + r() * 0.06, 0.35 + r() * 0.2, 0.17 + r() * 0.1) };
  });
  instancier(scene, tronc, new THREE.MeshLambertMaterial({ color: 0x5a3d26 }), poses.map((p) => ({ ...p, couleur: undefined })), false);
  instancier(scene, etages, new THREE.MeshLambertMaterial({ color: 0xffffff }), poses);
}

function feuillus(scene: THREE.Object3D, piste: Piste, e: Emprise, r: () => number, nombre: number, eau: ReturnType<typeof mer>): void {
  const tronc = new THREE.CylinderGeometry(0.2, 0.3, 3, 6).translate(0, 1.5, 0);
  const houppe = new THREE.IcosahedronGeometry(2.6, 1).translate(0, 4.6, 0);
  const pos = semer(piste, e, r, nombre, 5, 300, 300, eau);
  const poses: Pose[] = pos.map((p) => {
    const ech = 0.7 + r() * 0.7;
    return { x: p.x, z: p.z, rot: r() * 6.28, sx: ech, sy: ech * (0.8 + r() * 0.4), sz: ech, couleur: new THREE.Color().setHSL(0.2 + r() * 0.08, 0.4 + r() * 0.2, 0.25 + r() * 0.1) };
  });
  instancier(scene, tronc, new THREE.MeshLambertMaterial({ color: 0x6b4a30 }), poses.map((p) => ({ ...p, couleur: undefined })), false);
  instancier(scene, houppe, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), poses);
}

/** Palmiers : tronc courbe en segments et palmes retombantes. */
function palmiers(scene: THREE.Object3D, poses: Pose[]): void {
  const segs: THREE.BufferGeometry[] = [];
  let x = 0, y = 0;
  for (let k = 0; k < 6; k++) {
    const h = 1.5;
    const g = new THREE.CylinderGeometry(0.2 - k * 0.015, 0.25 - k * 0.015, h, 6);
    g.rotateZ(-0.05 - k * 0.03);
    g.translate(x + 0.04 * k, y + h / 2, 0);
    segs.push(g);
    x += 0.08 + k * 0.05;
    y += h * 0.98;
  }
  const tronc = mergeGeometries(segs)!;
  const palmes: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const g = new THREE.BoxGeometry(0.7, 0.05, 3.6);
    g.translate(0, 0, 1.8);
    g.rotateX(0.35 + (k % 2) * 0.25);
    g.rotateY((k / 8) * Math.PI * 2);
    g.translate(x, y, 0);
    palmes.push(g);
  }
  const couronne = mergeGeometries(palmes)!;
  instancier(scene, tronc, new THREE.MeshLambertMaterial({ color: 0x8a6a48 }), poses.map((p) => ({ ...p, couleur: undefined })));
  instancier(scene, couronne, new THREE.MeshLambertMaterial({ color: 0xffffff }), poses.map((p) => ({ ...p, couleur: p.couleur ?? new THREE.Color(0x3f7a2c) })));
}

function rochers(scene: THREE.Object3D, piste: Piste, e: Emprise, r: () => number, nombre: number, couleur: number, taille: number, eau: ReturnType<typeof mer>): void {
  const pos = semer(piste, e, r, nombre, 4, 500, 400, eau);
  const base = new THREE.Color(couleur);
  const poses: Pose[] = pos.map((p) => {
    // un rocher s'étale jusqu'à 1,4 × ech : jamais sur le dégagement
    const ech = Math.min(taille * (0.4 + r() * r() * 2.5), (p.libre - 1) / 1.4);
    return { x: p.x, z: p.z, y: -ech * 0.25, rot: r() * 6.28, sx: ech * (0.8 + r() * 0.6), sy: ech * (0.5 + r() * 0.5), sz: ech, couleur: base.clone().multiplyScalar(0.8 + r() * 0.35) };
  });
  instancier(scene, new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), poses);
}

function cactus(scene: THREE.Object3D, piste: Piste, e: Emprise, r: () => number, nombre: number): void {
  const pieces = [
    new THREE.CylinderGeometry(0.35, 0.4, 4.5, 7).translate(0, 2.25, 0),
    new THREE.CylinderGeometry(0.22, 0.22, 1.2, 6).rotateZ(Math.PI / 2).translate(0.75, 1.8, 0),
    new THREE.CylinderGeometry(0.22, 0.22, 1.6, 6).translate(1.3, 2.5, 0),
    new THREE.CylinderGeometry(0.2, 0.2, 0.9, 6).rotateZ(Math.PI / 2).translate(-0.6, 2.6, 0),
    new THREE.CylinderGeometry(0.2, 0.2, 1.3, 6).translate(-1.0, 3.2, 0),
  ];
  const geo = mergeGeometries(pieces)!;
  const pos = semer(piste, e, r, nombre, 5, 450, 450, null);
  const poses: Pose[] = pos.map((p) => {
    const ech = 0.6 + r() * 0.8;
    return { x: p.x, z: p.z, rot: r() * 6.28, sx: ech, sy: ech, sz: ech, couleur: new THREE.Color().setHSL(0.27 + r() * 0.05, 0.35, 0.28 + r() * 0.08) };
  });
  instancier(scene, geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), poses);
}

function buissons(scene: THREE.Object3D, piste: Piste, e: Emprise, r: () => number, nombre: number, couleur: number): void {
  const pos = semer(piste, e, r, nombre, 3, 450, 450, null);
  const base = new THREE.Color(couleur);
  const poses: Pose[] = pos.map((p) => {
    const ech = 0.5 + r() * 0.9;
    return { x: p.x, z: p.z, y: -0.2, rot: r() * 6.28, sx: ech * 1.3, sy: ech * 0.6, sz: ech, couleur: base.clone().multiplyScalar(0.8 + r() * 0.4) };
  });
  instancier(scene, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), poses, false);
}

// ————————————————————————————————————————————— relief lointain

export type FormeRelief = 'pic' | 'mesa' | 'colline';

/** Paramètres d'une couronne de reliefs : nombre, distance au-delà de l'emprise (m), hauteur (m), couleurs. */
export interface ParamRelief { forme: FormeRelief; nombre: number; distMin: number; distMax: number; hMin: number; hMax: number; bas: number; haut: number }

/** Un relief posé : centre, hauteur, dimensions de la base (pour un pic ou une mesa, `a` est le rayon), angle. */
export interface Bosse { x: number; z: number; h: number; a: number; b: number; haut: number; rot: number }

/** Reliefs de chaque thème. */
export const RELIEFS: Record<CircuitDef['ambiance']['theme'], ParamRelief> = {
  foret: { forme: 'colline', nombre: 26, distMin: 700, distMax: 1600, hMin: 60, hMax: 160, bas: 0x3f6a34, haut: 0x557d43 },
  ville: { forme: 'colline', nombre: 20, distMin: 900, distMax: 1800, hMin: 90, hMax: 220, bas: 0x5f7a4a, haut: 0x7d8f60 },
  desert: { forme: 'mesa', nombre: 22, distMin: 500, distMax: 1700, hMin: 70, hMax: 220, bas: 0xa4502e, haut: 0xd88b55 },
  montagne: { forme: 'pic', nombre: 34, distMin: 700, distMax: 2300, hMin: 450, hMax: 1100, bas: 0x66707c, haut: 0xf4f7fa },
  cote: { forme: 'colline', nombre: 22, distMin: 600, distMax: 1500, hMin: 90, hMax: 260, bas: 0x5d7c3e, haut: 0x86955a },
};

/** Rayon de l'empreinte au sol d'un relief, déformation comprise. */
export function rayonSol(b: Bosse): number {
  return Math.max(b.a, b.b) + b.h * 0.25;
}

/** Écart minimal (m) entre le pied d'un relief et les barrières. */
export const RECUL_RELIEF = 100;

/** Emplacements des reliefs autour du circuit : jamais sur la piste, quelle que soit leur taille. */
export function placerReliefs(piste: Piste, e: Emprise, r: () => number, p: ParamRelief, eviter?: (x: number, z: number) => boolean): Bosse[] {
  const res: Bosse[] = [];
  for (let k = 0; k < p.nombre; k++) {
    const ang = ((k + r() * 0.8) / p.nombre) * Math.PI * 2;
    let dist = e.rayon + p.distMin + r() * (p.distMax - p.distMin);
    const h = p.hMin + r() * (p.hMax - p.hMin);
    let a: number, b: number, haut = 0;
    if (p.forme === 'pic') { a = b = h * (0.9 + r() * 0.7); }
    else if (p.forme === 'mesa') { haut = h * (1.2 + r() * 1.5); a = b = h * (1.6 + r() * 1.6); }
    else { a = h * (3 + r() * 3); b = h * (2.5 + r() * 2); }
    const bosse: Bosse = { x: 0, z: 0, h, a, b, haut, rot: r() * 6.28 };
    // le pied du relief doit rester loin des barrières : on l'éloigne du centre tant qu'il mord sur la piste
    const pied = rayonSol(bosse) + RECUL_RELIEF;
    for (let essai = 0; essai < 20; essai++) {
      bosse.x = e.cx + Math.cos(ang) * dist; bosse.z = e.cz + Math.sin(ang) * dist;
      const manque = pied - horsPiste(piste, bosse.x, bosse.z).libre;
      if (manque <= 0) break;
      dist += manque + 20;
    }
    if (eviter?.(bosse.x, bosse.z)) continue;
    res.push(bosse);
  }
  return res;
}

/**
 * Couronne de reliefs lointains (montagnes, mesas, collines) autour du circuit, en une seule géométrie colorée.
 * `forme` : 'pic' (cône irrégulier, neige au sommet), 'mesa' (table à flancs raides, strates), 'colline' (dôme bas).
 */
function relief(scene: THREE.Object3D, piste: Piste, e: Emprise, r: () => number, p: ParamRelief, eviter?: (x: number, z: number) => boolean): void {
  const forme = p.forme;
  const geos: THREE.BufferGeometry[] = [];
  const cBas = new THREE.Color(p.bas), cHaut = new THREE.Color(p.haut), c = new THREE.Color();
  placerReliefs(piste, e, r, p, eviter).forEach(({ x, z, h, a, b, haut, rot }, k) => {
    let g: THREE.BufferGeometry;
    if (forme === 'pic') g = new THREE.ConeGeometry(a, h, 9, 5);
    else if (forme === 'mesa') g = new THREE.CylinderGeometry(haut, a, h, 10, 4);
    else g = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(a, h, b);
    g = g.toNonIndexed();
    if (forme !== 'colline') g.translate(0, h / 2, 0);
    const pos = g.attributes.position;
    // déformation douce : même déplacement pour les sommets confondus (hachage de la position)
    const bruit = (px: number, py: number, pz: number) => {
      const s = Math.sin(px * 12.9898 + py * 78.233 + pz * 37.719 + k * 11.3) * 43758.5453;
      return s - Math.floor(s) - 0.5;
    };
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const t = py / h;
      if (t > 0.02 && t < 0.98) {
        pos.setX(i, px + bruit(px, py, pz) * h * 0.35);
        pos.setZ(i, pz + bruit(pz, px, py) * h * 0.35);
      }
      if (forme === 'pic') c.copy(t > 0.62 + bruit(px, 0, pz) * 0.15 ? cHaut : cBas).multiplyScalar(0.9 + t * 0.2);
      else if (forme === 'mesa') c.copy(cBas).lerp(cHaut, t).multiplyScalar(Math.floor(t * 4) % 2 ? 0.92 : 1.05);
      else c.copy(cBas).lerp(cHaut, t);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.deleteAttribute('uv');
    g.rotateY(rot);
    g.translate(x, forme === 'colline' ? -h * 0.1 : 0, z);
    geos.push(g);
  });
  if (!geos.length) return;
  const merged = mergeGeometries(geos)!;
  merged.computeVertexNormals();
  const m = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  scene.add(m);
}

/** Dunes basses autour du circuit (désert). */
function dunes(scene: THREE.Object3D, piste: Piste, e: Emprise, r: () => number, couleur: number): void {
  const pos = semer(piste, e, r, 140, 40, 700, 700, null);
  const poses: Pose[] = pos.map((p) => {
    // la dune s'étire de 1,8 × ech : son bord reste à 5 m au moins des barrières
    const ech = Math.min((p.libre - 5) / 1.8, 20 + r() * 50);
    return { x: p.x, z: p.z, y: -ech * 0.05, rot: r() * 6.28, sx: ech * 1.8, sy: ech * (0.12 + r() * 0.1), sz: ech, couleur: new THREE.Color(couleur).multiplyScalar(0.95 + r() * 0.1) };
  });
  instancier(scene, new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffffff }), poses, false);
}

// ————————————————————————————————————————————— bâti

function textureFacade(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d9d4ca';
  ctx.fillRect(0, 0, 64, 128);
  const r = rng(11);
  for (let y = 4; y < 124; y += 12) {
    for (let x = 4; x < 60; x += 10) {
      const v = 40 + Math.floor(r() * 60);
      ctx.fillStyle = `rgb(${v},${v + 12},${v + 25})`;
      ctx.fillRect(x, y, 6, 8);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Ville : immeubles serrés derrière les murs, plus hauts loin de la piste ; quai, yachts et palmiers au bord de l'eau. */
function ville(scene: THREE.Object3D, piste: Piste, e: Emprise, r: () => number, eau: ReturnType<typeof mer>): void {
  const facade = new THREE.MeshLambertMaterial({ map: textureFacade() });
  const toit = new THREE.MeshLambertMaterial({ color: 0x77736c });
  const mats = [facade, facade, toit, toit, facade, facade];
  const boite = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const poses: Pose[] = [];
  const pas = 26;
  const marge = 420;
  for (let x = e.minX - marge; x < e.maxX + marge; x += pas) {
    for (let z = e.minZ - marge; z < e.maxZ + marge; z += pas) {
      const px = x + (r() - 0.5) * 6, pz = z + (r() - 0.5) * 6;
      if (eau?.dedans(px, pz, 30)) continue;
      const { libre, s } = horsPiste(piste, px, pz);
      // tribunes près de la ligne d'arrivée : on leur laisse la place
      const pres = Math.min(s, piste.longueur - s) < 150;
      const largeur = 12 + r() * 10, profond = 12 + r() * 10;
      if (libre < 5 + Math.hypot(largeur, profond) / 2 + (pres ? 20 : 0) || r() < 0.08) continue;
      const loin = Math.min(1, libre / 250);
      const h = 9 + r() * (14 + loin * 45);
      const teinteFacade = new THREE.Color().setHSL(0.08 + r() * 0.06, 0.25 + r() * 0.25, 0.62 + r() * 0.25);
      poses.push({ x: px, z: pz, rot: 0, sx: largeur, sy: h, sz: profond, couleur: teinteFacade });
    }
  }
  instancier(scene, boite, mats, poses);

  if (!eau) return;
  // quai de béton et yachts dans le port
  const longueur = eau.axe === 'z' ? e.maxX - e.minX + 900 : e.maxZ - e.minZ + 900;
  const quai = new THREE.Mesh(new THREE.BoxGeometry(eau.axe === 'z' ? longueur : 4, 1.2, eau.axe === 'z' ? 4 : longueur), new THREE.MeshLambertMaterial({ color: 0xb9b5ab }));
  quai.position.set(eau.axe === 'x' ? eau.bord : e.cx, 0.3, eau.axe === 'z' ? eau.bord : e.cz);
  quai.receiveShadow = true;
  scene.add(quai);
  const coque = mergeGeometries([
    teinte(new THREE.BoxGeometry(3.6, 1.4, 14).translate(0, 0.7, 0), 0xf4f4f2),
    teinte(new THREE.ConeGeometry(1.8, 4, 4, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 0.55, 1).translate(0, 0.9, 9), 0xf4f4f2),
    teinte(new THREE.BoxGeometry(2.8, 1.6, 6).translate(0, 2.2, -1), 0xe9edf0),
    teinte(new THREE.BoxGeometry(2.9, 0.5, 5).translate(0, 2.4, -0.8), 0x23313d),
  ])!;
  const bateaux: Pose[] = [];
  for (let k = 0; k < 40; k++) {
    const t = (r() - 0.5) * longueur * 0.8;
    const d = 18 + r() * 160;
    const ech = 0.8 + r() * 0.9;
    const x = eau.axe === 'z' ? e.cx + t : eau.bord + eau.signe * d;
    const z = eau.axe === 'z' ? eau.bord + eau.signe * d : e.cz + t;
    bateaux.push({ x, z, y: 0.05, rot: (eau.axe === 'z' ? Math.PI / 2 : 0) + (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.3, sx: ech, sy: ech, sz: ech });
  }
  instancier(scene, coque, new THREE.MeshLambertMaterial({ vertexColors: true }), bateaux);
  // palmiers le long du quai
  const allee: Pose[] = [];
  for (let t = -longueur / 2; t < longueur / 2; t += 22) {
    const x = eau.axe === 'z' ? e.cx + t : eau.bord - eau.signe * 6;
    const z = eau.axe === 'z' ? eau.bord - eau.signe * 6 : e.cz + t;
    if (horsPiste(piste, x, z).libre < 3) continue;
    const ech = 0.9 + r() * 0.3;
    allee.push({ x, z, rot: r() * 6.28, sx: ech, sy: ech, sz: ech });
  }
  palmiers(scene, allee);
}

/** Villas blanches à toit de tuiles, éparses sur la côte. */
function villas(scene: THREE.Object3D, piste: Piste, e: Emprise, r: () => number, nombre: number, eau: ReturnType<typeof mer>): void {
  const pos = semer(piste, e, r, nombre, 25, 350, 350, eau);
  const poses: Pose[] = pos.map((p) => {
    const l = 9 + r() * 8;
    return { x: p.x, z: p.z, rot: r() * 6.28, sx: l, sy: 5 + r() * 4, sz: l * (0.6 + r() * 0.3) };
  });
  instancier(scene, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xf2ede4 }), poses);
  const toits = poses.map((p) => ({ ...p, y: p.sy, sx: p.sx * 0.78, sz: p.sz * 0.78, sy: 3 }));
  instancier(scene, new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xb8542f, flatShading: true }), toits);
}

/** Phare rayé rouge et blanc, à l'extérieur du point le plus « haut » du plan. */
function phare(scene: THREE.Object3D, piste: Piste): void {
  let haut = piste.points[0];
  for (const p of piste.points) if (p.z > haut.z) haut = p;
  // côté extérieur : celui qui s'éloigne du centre de la boucle (vers +z)
  const sens = haut.tx > 0 ? -1 : 1; // normale gauche (tz, −tx) : vers +z si −tx > 0
  const d = sens * (piste.largeur / 2 + (sens > 0 ? haut.degagementG : haut.degagementD) + 30);
  const x = haut.x + haut.tz * d, z = haut.z - haut.tx * d;
  const g = new THREE.Group();
  const blanc = new THREE.MeshLambertMaterial({ color: 0xf6f4ef });
  const rouge = new THREE.MeshLambertMaterial({ color: 0xc8322a });
  const tour = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, 26, 16), blanc);
  tour.position.y = 13;
  g.add(tour);
  for (const y of [5, 13, 21]) {
    const bande = new THREE.Mesh(new THREE.CylinderGeometry(3.2 - (y / 26) * 1.0 + 0.03, 3.2 - ((y - 3) / 26) * 1.0 + 0.03, 3, 16), rouge);
    bande.position.y = y - 1.5 + 1.5;
    g.add(bande);
  }
  const balcon = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.4, 16), new THREE.MeshLambertMaterial({ color: 0x2a2a2a }));
  balcon.position.y = 26.2;
  g.add(balcon);
  const lanterne = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 2.6, 12), new THREE.MeshBasicMaterial({ color: 0xfff1b0 }));
  lanterne.position.y = 27.7;
  g.add(lanterne);
  const dome = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.6, 12), rouge);
  dome.position.y = 29.8;
  g.add(dome);
  const socle = new THREE.Mesh(new THREE.BoxGeometry(9, 3, 9), new THREE.MeshLambertMaterial({ color: 0xe8e2d6 }));
  socle.position.y = 1.5;
  g.add(socle);
  g.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, 0, z);
  scene.add(g);
}

// ————————————————————————————————————————————— eau

/** Mer : grand plan bleu brillant au-delà du rivage, et plage (côte) ou quai (ville). */
function ajouterMer(scene: THREE.Object3D, e: Emprise, eau: NonNullable<ReturnType<typeof mer>>, plage: boolean): void {
  const L = 12000;
  const g = new THREE.PlaneGeometry(L, L / 2);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: 0x1c6aa6, specular: 0x9cc8e8, shininess: 90 }));
  m.receiveShadow = true;
  if (eau.axe === 'z') m.position.set(e.cx, 0.08, eau.bord + eau.signe * (L / 4));
  else { m.rotation.y = Math.PI / 2; m.position.set(eau.bord + eau.signe * (L / 4), 0.08, e.cz); }
  scene.add(m);
  // écume au bord de l'eau
  const ecume = new THREE.Mesh(new THREE.PlaneGeometry(L, 3).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe6f2f5 }));
  if (eau.axe === 'z') ecume.position.set(e.cx, 0.09, eau.bord + eau.signe * 1.5);
  else { ecume.rotation.y = Math.PI / 2; ecume.position.set(eau.bord + eau.signe * 1.5, 0.09, e.cz); }
  scene.add(ecume);
  if (plage) {
    const sable = new THREE.Mesh(new THREE.PlaneGeometry(L, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe6d3a3 }));
    if (eau.axe === 'z') sable.position.set(e.cx, 0.01, eau.bord - eau.signe * 12);
    else { sable.rotation.y = Math.PI / 2; sable.position.set(eau.bord - eau.signe * 12, 0.01, e.cz); }
    sable.receiveShadow = true;
    scene.add(sable);
  }
}

// ————————————————————————————————————————————— assemblage

export function ajouterDecor(parent: THREE.Object3D, piste: Piste, def: CircuitDef, e: Emprise): void {
  // tout le décor sous un même nœud : on peut le retrouver (et le mesurer) d'un bloc
  const scene = new THREE.Group();
  scene.name = 'decor';
  parent.add(scene);
  const amb = def.ambiance;
  const r = rng(def.id.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
  const eau = mer(def, e);
  const v = amb.vegetation;
  if (eau) ajouterMer(scene, e, eau, amb.theme === 'cote');
  const horsMer = (x: number, z: number) => !!eau?.dedans(x, z, 200);
  switch (amb.theme) {
    case 'foret':
      pins(scene, piste, e, r, Math.round(2200 * v), eau);
      feuillus(scene, piste, e, r, Math.round(300 * v), eau);
      relief(scene, piste, e, r, RELIEFS.foret);
      break;
    case 'ville':
      ville(scene, piste, e, r, eau);
      relief(scene, piste, e, r, RELIEFS.ville, horsMer);
      break;
    case 'desert':
      dunes(scene, piste, e, r, amb.sol);
      cactus(scene, piste, e, r, Math.round(500 * v));
      buissons(scene, piste, e, r, Math.round(700 * v), 0x8a8a4a);
      rochers(scene, piste, e, r, 260, 0xa0583a, 2.5, null);
      relief(scene, piste, e, r, RELIEFS.desert);
      break;
    case 'montagne':
      pins(scene, piste, e, r, Math.round(2600 * v), eau, 0.32);
      rochers(scene, piste, e, r, 320, 0x8a8c90, 2.2, eau);
      relief(scene, piste, e, r, RELIEFS.montagne);
      break;
    case 'cote': {
      // les palmes s'étalent jusqu'à 6 m du tronc : on les plante à 7 m des barrières
      const pos = semer(piste, e, r, Math.round(700 * v), 7, 300, 300, eau);
      palmiers(scene, pos.map((p) => { const ech = 0.8 + r() * 0.6; return { x: p.x, z: p.z, rot: r() * 6.28, sx: ech, sy: ech * (0.8 + r() * 0.5), sz: ech, couleur: new THREE.Color().setHSL(0.25 + r() * 0.06, 0.45, 0.28 + r() * 0.08) }; }));
      buissons(scene, piste, e, r, Math.round(500 * v), 0x4f7a34);
      villas(scene, piste, e, r, 70, eau);
      phare(scene, piste);
      relief(scene, piste, e, r, RELIEFS.cote, horsMer);
      break;
    }
  }
}
