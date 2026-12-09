import * as THREE from 'three';
import { buildPiste, LARGEUR_VIBREUR, projeter, barriere, poseA, type Piste, type PointPiste } from '../core/track/piste';
import type { CircuitDef } from '../core/track/piste';
import { rng } from '../core/math';

/**
 * Décor 3D d'un circuit : sol, ruban de piste, lignes blanches, vibreurs, bacs à graviers, barrières (rails et murs
 * de pneus), ligne d'arrivée avec portique, tribunes et forêt. Tout est construit à partir des échantillons de la piste.
 */

export interface Monde {
  piste: Piste;
  scene: THREE.Scene;
  soleil: THREE.DirectionalLight;
}

/** Bord gauche (+) ou droit (−) d'un point, à l'écart d. */
function cote(p: PointPiste, d: number): [number, number] {
  return [p.x + p.tz * d, p.z - p.tx * d];
}

/**
 * Bande le long de la piste entre les écarts `d0` et `d1` (fonctions du point), sur les points où `garder` est vrai.
 * `couleur` : couleur de chaque tronçon.
 */
function bande(
  piste: Piste,
  d0: (p: PointPiste) => number,
  d1: (p: PointPiste) => number,
  y: number,
  garder: (p: PointPiste, i: number) => boolean,
  couleur: (p: PointPiste, i: number) => THREE.Color,
  uv = false,
): THREE.BufferGeometry {
  const P = piste.points, n = P.length;
  const pos: number[] = [], col: number[] = [], uvs: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    if (!garder(a, i) || !garder(b, (i + 1) % n)) continue;
    const c = couleur(a, i);
    const a0 = cote(a, d0(a)), a1 = cote(a, d1(a)), b0 = cote(b, d0(b)), b1 = cote(b, d1(b));
    // deux triangles, faces vers le haut quel que soit le sens de d0/d1
    const quad = [a0, b0, b1, a0, b1, a1];
    const signe = d1(a) > d0(a) ? 1 : -1;
    const ordre = signe > 0 ? quad : [a0, b1, b0, a0, a1, b1];
    for (const [x, z] of ordre) { pos.push(x, y, z); col.push(c.r, c.g, c.b); }
    if (uv) {
      const va = a.s / 8, vb = (i + 1 === n ? piste.longueur : b.s) / 8;
      const q = signe > 0 ? [[0, va], [0, vb], [1, vb], [0, va], [1, vb], [1, va]] : [[0, va], [1, vb], [0, vb], [0, va], [1, va], [1, vb]];
      for (const [u, v] of q) uvs.push(u, v);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** Paroi verticale à l'écart `d` (fonction du point), de hauteur h. */
function paroi(piste: Piste, d: (p: PointPiste) => number, y0: number, h: number, couleur: (p: PointPiste, i: number) => THREE.Color): THREE.BufferGeometry {
  const P = piste.points, n = P.length;
  const pos: number[] = [], col: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    const [ax, az] = cote(a, d(a)), [bx, bz] = cote(b, d(b));
    const c = couleur(a, i);
    const v = [[ax, y0, az], [bx, y0, bz], [bx, y0 + h, bz], [ax, y0, az], [bx, y0 + h, bz], [ax, y0 + h, az]];
    for (const [x, y, z] of v) { pos.push(x, y, z); col.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Texture d'asphalte : grain fin et traces de gomme au centre. */
function textureAsphalte(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3c3e42';
  ctx.fillRect(0, 0, 256, 256);
  const r = rng(7);
  for (let i = 0; i < 9000; i++) {
    const v = 45 + Math.floor(r() * 40);
    ctx.fillStyle = `rgba(${v},${v},${v + 3},${0.35 + r() * 0.4})`;
    ctx.fillRect(r() * 256, r() * 256, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  // trajectoire gommée : plus sombre au milieu
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.35, 'rgba(10,10,12,0.25)');
  grad.addColorStop(0.65, 'rgba(10,10,12,0.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Texture d'herbe tondue en bandes. */
function textureHerbe(base: number): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d')!;
  const col = new THREE.Color(base);
  const clair = col.clone().multiplyScalar(1.08), fonce = col.clone().multiplyScalar(0.93);
  ctx.fillStyle = `#${clair.getHexString()}`;
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = `#${fonce.getHexString()}`;
  ctx.fillRect(0, 64, 128, 64);
  const r = rng(3);
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},0.05)`;
    ctx.fillRect(r() * 128, r() * 128, 1, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function construireMonde(def: CircuitDef): Monde {
  const piste = buildPiste(def);
  const amb = def.ambiance;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(amb.ciel);
  scene.fog = new THREE.Fog(amb.brume, 250, 1400);

  // Lumières
  const hemi = new THREE.HemisphereLight(amb.ciel, 0x4a5a3a, 1.1);
  scene.add(hemi);
  const soleil = new THREE.DirectionalLight(0xfff2dd, 2.4);
  const sh = amb.soleilHauteur, sa = amb.soleilAzimut;
  soleil.position.set(Math.cos(sh) * Math.sin(sa) * 100, Math.sin(sh) * 100, Math.cos(sh) * Math.cos(sa) * 100);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(2048, 2048);
  const sc = soleil.shadow.camera;
  sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 400;
  soleil.shadow.bias = -0.0005;
  scene.add(soleil, soleil.target);

  // Sol
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of piste.points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const taille = Math.max(maxX - minX, maxZ - minZ) + 3000;
  const herbe = textureHerbe(amb.herbe);
  herbe.repeat.set(taille / 24, taille / 24);
  herbe.rotation = 0.6;
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(taille, taille), new THREE.MeshLambertMaterial({ map: herbe }));
  sol.rotation.x = -Math.PI / 2;
  sol.position.set(cx, 0, cz);
  sol.receiveShadow = true;
  scene.add(sol);

  const w = piste.largeur / 2;
  const blanc = new THREE.Color(0xf4f4f0), rouge = new THREE.Color(0xd42a22), gris = new THREE.Color(0x9aa0a6);
  const tout = () => true;

  // Bacs à graviers
  const sable = new THREE.Color(0xcdb68a);
  const matCouleurs = new THREE.MeshLambertMaterial({ vertexColors: true });
  const gravierG = bande(piste, () => w, (p) => w + Math.min(p.degagementG - 1, 24), 0.015, (p) => p.gravierG, () => sable);
  const gravierD = bande(piste, () => -w, (p) => -(w + Math.min(p.degagementD - 1, 24)), 0.015, (p) => p.gravierD, () => sable);
  for (const g of [gravierG, gravierD]) { const m = new THREE.Mesh(g, matCouleurs); m.receiveShadow = true; scene.add(m); }

  // Bande d'asphalte de dégagement le long de la piste (1 m), puis la piste
  const bordure = new THREE.Color(0x55585c);
  scene.add(new THREE.Mesh(bande(piste, () => w, () => w + 1, 0.02, tout, () => bordure), matCouleurs));
  scene.add(new THREE.Mesh(bande(piste, () => -w, () => -w - 1, 0.02, tout, () => bordure), matCouleurs));
  const asphalte = textureAsphalte();
  const route = new THREE.Mesh(
    bande(piste, () => -w, () => w, 0.03, tout, () => new THREE.Color(1, 1, 1), true),
    new THREE.MeshLambertMaterial({ map: asphalte, vertexColors: true }),
  );
  route.receiveShadow = true;
  scene.add(route);

  // Lignes blanches de bord de piste
  scene.add(new THREE.Mesh(bande(piste, () => w - 0.45, () => w - 0.15, 0.04, tout, () => blanc), matCouleurs));
  scene.add(new THREE.Mesh(bande(piste, () => -w + 0.45, () => -w + 0.15, 0.04, tout, () => blanc), matCouleurs));

  // Vibreurs rouges et blancs (un peu surélevés)
  const rayure = (_: PointPiste, i: number) => (Math.floor(i / 2) % 2 === 0 ? rouge : blanc);
  const vg = bande(piste, () => w - 0.1, () => w + LARGEUR_VIBREUR, 0.06, (p) => p.vibreurG, rayure);
  const vd = bande(piste, () => -w + 0.1, () => -w - LARGEUR_VIBREUR, 0.06, (p) => p.vibreurD, rayure);
  for (const g of [vg, vd]) { const m = new THREE.Mesh(g, matCouleurs); m.receiveShadow = true; scene.add(m); }

  // Ligne d'arrivée en damier
  const damier = document.createElement('canvas');
  damier.width = 16; damier.height = 2;
  const dctx = damier.getContext('2d')!;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { dctx.fillStyle = (i + j) % 2 ? '#111' : '#fff'; dctx.fillRect(i, j, 1, 1); }
  const tDamier = new THREE.CanvasTexture(damier);
  tDamier.magFilter = THREE.NearestFilter;
  const p0 = piste.points[0];
  const gLigne = new THREE.PlaneGeometry(piste.largeur, 1.6);
  gLigne.rotateX(-Math.PI / 2);
  const ligne = new THREE.Mesh(gLigne, new THREE.MeshLambertMaterial({ map: tDamier }));
  ligne.rotation.y = Math.atan2(p0.tx, p0.tz);
  ligne.position.set(p0.x, 0.045, p0.z);
  scene.add(ligne);

  // Grille de départ : cases peintes derrière la ligne
  const caseMat = new THREE.MeshBasicMaterial({ color: 0xf4f4f0 });
  for (let k = 1; k <= 6; k++) {
    const pose = poseA(piste, -k * 9, k % 2 ? 2.5 : -2.5);
    const gCase = new THREE.PlaneGeometry(2.4, 0.25);
    gCase.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(gCase, caseMat);
    m.rotation.y = pose.cap;
    m.position.set(pose.x, 0.045, pose.z);
    scene.add(m);
  }

  // Barrières : rails gris sur les droites, murs de pneus rouges et blancs derrière les graviers
  const pneusG = (p: PointPiste, i: number) => (p.gravierG ? (Math.floor(i / 1) % 2 ? rouge : blanc) : gris);
  const pneusD = (p: PointPiste, i: number) => (p.gravierD ? (Math.floor(i / 1) % 2 ? rouge : blanc) : gris);
  const matBarriere = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const g of [paroi(piste, (p) => w + p.degagementG, 0, 1.0, pneusG), paroi(piste, (p) => -(w + p.degagementD), 0, 1.0, pneusD)]) {
    const m = new THREE.Mesh(g, matBarriere);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }
  // grillage de sécurité derrière les barrières
  const matGrille = new THREE.MeshLambertMaterial({ color: 0x8a9096, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
  scene.add(new THREE.Mesh(paroi(piste, (p) => w + p.degagementG + 0.8, 1, 2.5, () => gris), matGrille));
  scene.add(new THREE.Mesh(paroi(piste, (p) => -(w + p.degagementD + 0.8), 1, 2.5, () => gris), matGrille));

  ajouterPortique(scene, piste);
  ajouterTribunes(scene, piste, def.id.length * 17);
  ajouterArbres(scene, piste, amb.arbres, minX, maxX, minZ, maxZ);
  ajouterPanneauxFreinage(scene, piste);

  return { piste, scene, soleil };
}

function ajouterPortique(scene: THREE.Scene, piste: Piste): void {
  const p0 = piste.points[0];
  const cap = Math.atan2(p0.tx, p0.tz);
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0x24262b });
  const w = piste.largeur / 2 + 2;
  for (const s of [-1, 1]) {
    const poteau = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 0.6), mat);
    poteau.position.set(s * w, 3.5, 0);
    poteau.castShadow = true;
    g.add(poteau);
  }
  const poutre = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 0.6, 1.4, 0.8), mat);
  poutre.position.y = 7;
  poutre.castShadow = true;
  g.add(poutre);
  // feux de départ
  const feu = new THREE.MeshBasicMaterial({ color: 0x33ff66 });
  for (let k = -2; k <= 2; k++) {
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.25, 12), feu);
    f.position.set(k * 0.8, 7, -0.41);
    f.rotation.y = Math.PI;
    g.add(f);
  }
  g.position.set(p0.x, 0, p0.z);
  // le groupe est construit avec x = largeur : on le tourne pour que z suive la piste
  g.rotation.y = cap;
  scene.add(g);
}

function ajouterTribunes(scene: THREE.Scene, piste: Piste, graine: number): void {
  const r = rng(graine);
  const matBeton = new THREE.MeshLambertMaterial({ color: 0xb8bcc2 });
  const matToit = new THREE.MeshLambertMaterial({ color: 0xe8e8ec });
  const couleursPublic = [0xd93a3a, 0x2f6fd6, 0xf1c232, 0xffffff, 0x2aa84a, 0x222222, 0xe07b2a];
  const spectateur = new THREE.BoxGeometry(0.5, 0.7, 0.4);
  const matPublic = new THREE.MeshLambertMaterial();
  const instances: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  // une tribune de chaque côté de la ligne droite de départ, et une dans chaque grand freinage
  const places: { s: number; gauche: boolean; long: number }[] = [
    { s: -60, gauche: true, long: 110 },
    { s: 40, gauche: false, long: 70 },
  ];
  for (const t of places) {
    const pose = poseA(piste, t.s);
    const proj = projeter(piste, pose.x, pose.z, pose.i);
    const sens = t.gauche ? 1 : -1;
    const d = sens * (barriere(piste, { ...proj, d: sens }) + 6);
    const centre = poseA(piste, t.s, d);
    const g = new THREE.Group();
    const rangs = 8;
    for (let k = 0; k < rangs; k++) {
      const marche = new THREE.Mesh(new THREE.BoxGeometry(t.long, 0.6 + k * 0.7, 1.2), matBeton);
      marche.position.set(0, (0.6 + k * 0.7) / 2, -sens * k * 1.2);
      marche.castShadow = true;
      marche.receiveShadow = true;
      g.add(marche);
      for (let x = -t.long / 2 + 0.6; x < t.long / 2; x += 0.75) {
        if (r() < 0.25) continue;
        const m = new THREE.Matrix4().makeTranslation(x, 0.6 + k * 0.7 + 0.35, -sens * k * 1.2);
        instances.push({ m, c: new THREE.Color(couleursPublic[Math.floor(r() * couleursPublic.length)]) });
      }
    }
    const toit = new THREE.Mesh(new THREE.BoxGeometry(t.long + 2, 0.3, rangs * 1.2 + 2), matToit);
    toit.position.set(0, 0.6 + rangs * 0.7 + 3, (-sens * (rangs * 1.2)) / 2);
    toit.castShadow = true;
    g.add(toit);
    g.position.set(centre.x, 0, centre.z);
    // la longueur (x local) suit la piste : x local = tangente
    g.rotation.y = centre.cap - Math.PI / 2;
    // dans ce repère, +z local pointe vers la droite de la piste : les gradins montent vers −sens × z
    g.updateMatrixWorld(true);
    const mesh = new THREE.InstancedMesh(spectateur, matPublic, instances.length);
    instances.forEach((inst, i) => {
      mesh.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(g.matrixWorld, inst.m));
      mesh.setColorAt(i, inst.c);
    });
    instances.length = 0;
    scene.add(g, mesh);
  }
}

function ajouterArbres(scene: THREE.Scene, piste: Piste, densite: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
  const r = rng(42);
  const nombre = Math.round(1600 * densite);
  const tronc = new THREE.CylinderGeometry(0.25, 0.35, 2.4, 6);
  tronc.translate(0, 1.2, 0);
  const feuillage = new THREE.ConeGeometry(2.2, 7, 7);
  feuillage.translate(0, 5.6, 0);
  const matTronc = new THREE.MeshLambertMaterial({ color: 0x5a3d26 });
  const matFeuille = new THREE.MeshLambertMaterial({ color: 0x2f5a2c });
  const mt = new THREE.InstancedMesh(tronc, matTronc, nombre);
  const mf = new THREE.InstancedMesh(feuillage, matFeuille, nombre);
  mf.castShadow = true;
  const marge = 350;
  let k = 0;
  const tmp = new THREE.Object3D();
  const c = new THREE.Color();
  for (let essai = 0; essai < nombre * 4 && k < nombre; essai++) {
    const x = minX - marge + r() * (maxX - minX + 2 * marge);
    const z = minZ - marge + r() * (maxZ - minZ + 2 * marge);
    const pr = projeter(piste, x, z);
    const lim = barriere(piste, pr) + 6;
    if (Math.abs(pr.d) < lim) continue;
    const ech = 0.7 + r() * 0.8;
    tmp.position.set(x, 0, z);
    tmp.rotation.y = r() * Math.PI * 2;
    tmp.scale.set(ech, ech * (0.8 + r() * 0.5), ech);
    tmp.updateMatrix();
    mt.setMatrixAt(k, tmp.matrix);
    mf.setMatrixAt(k, tmp.matrix);
    mf.setColorAt(k, c.setHSL(0.28 + r() * 0.08, 0.35 + r() * 0.2, 0.18 + r() * 0.1));
    k++;
  }
  mt.count = k;
  mf.count = k;
  scene.add(mt, mf);
}

/** Panneaux de distance (150, 100, 50 m) avant les gros freinages. */
function ajouterPanneauxFreinage(scene: THREE.Scene, piste: Piste): void {
  const P = piste.points, n = P.length;
  const pas = piste.pas;
  const panneaux: { s: number; texte: string; gauche: boolean }[] = [];
  // un gros freinage : une droite d'au moins 200 m suivie d'un virage serré
  let droite = 0;
  for (let i = 0; i < n * 2; i++) {
    const p = P[i % n];
    if (Math.abs(p.courbure) < 1 / 400) droite += pas;
    else {
      if (droite > 200 && Math.abs(p.courbure) > 1 / 120 && i >= n) {
        for (const m of [150, 100, 50]) panneaux.push({ s: p.s - m, texte: String(m), gauche: p.courbure < 0 });
      }
      droite = 0;
    }
    if (i === n * 2 - 1) break;
  }
  const textures = new Map<string, THREE.Texture>();
  const tex = (t: string) => {
    if (!textures.has(t)) {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 96;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 64, 96);
      ctx.fillStyle = '#111'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(t, 32, 48);
      textures.set(t, new THREE.CanvasTexture(c));
    }
    return textures.get(t)!;
  };
  for (const pn of panneaux) {
    const sens = pn.gauche ? 1 : -1;
    const pose = poseA(piste, pn.s, sens * (piste.largeur / 2 + 4));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.5), new THREE.MeshLambertMaterial({ map: tex(pn.texte), side: THREE.DoubleSide }));
    m.position.set(pose.x, 1.1, pose.z);
    m.rotation.y = pose.cap + Math.PI;
    scene.add(m);
  }
}
