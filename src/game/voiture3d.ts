import * as THREE from 'three';
import type { CarParams, CarState } from '../core/physics/types';

/**
 * Modèles 3D des voitures, construits en code (profils extrudés) : berline de tourisme, coupé GT et monoplace.
 * Repère du modèle : avant vers +z, gauche vers +x, origine au centre de gravité, au sol.
 */

export interface Voiture3D {
  groupe: THREE.Group;
  maj(car: CarState): void;
}

interface Options {
  /** fantôme du meilleur tour : translucide, sans ombre */
  fantome?: boolean;
  couleur?: number;
}

/** Profil latéral (z, y) extrudé sur la largeur, centré en x. */
function profil(points: [number, number][], largeur: number, biseau = 0.06): THREE.BufferGeometry {
  const forme = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(forme, {
    depth: largeur - 2 * biseau, bevelEnabled: biseau > 0, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 2, curveSegments: 4,
  });
  g.translate(0, 0, -(largeur - 2 * biseau) / 2);
  // rotation d'un quart de tour : la longueur de la forme passe sur z, l'extrusion sur x
  g.rotateY(-Math.PI / 2);
  return g;
}

function boite(l: number, h: number, p: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), mat);
  m.position.set(x, y, z);
  return m;
}

export function creerVoiture3D(p: CarParams, opts: Options = {}): Voiture3D {
  const groupe = new THREE.Group();
  const caisse = new THREE.Group();
  groupe.add(caisse);
  const fantome = !!opts.fantome;
  const transp = fantome ? { transparent: true, opacity: 0.32, depthWrite: false } : {};
  const couleur = opts.couleur ?? p.couleur;
  const mCarrosserie = new THREE.MeshStandardMaterial({ color: fantome ? 0x9fd4ff : couleur, metalness: 0.35, roughness: 0.35, ...transp });
  const mNoir = new THREE.MeshStandardMaterial({ color: fantome ? 0x9fd4ff : 0x15161a, metalness: 0.2, roughness: 0.6, ...transp });
  const mVitre = new THREE.MeshStandardMaterial({ color: fantome ? 0x9fd4ff : 0x1b2430, metalness: 0.6, roughness: 0.15, ...transp });
  const mBlanc = new THREE.MeshStandardMaterial({ color: fantome ? 0x9fd4ff : 0xf2f2f2, roughness: 0.5, ...transp });
  const mPneu = new THREE.MeshStandardMaterial({ color: fantome ? 0x9fd4ff : 0x1a1a1a, roughness: 0.9, ...transp });
  const mJante = new THREE.MeshStandardMaterial({ color: fantome ? 0x9fd4ff : 0x9a9ea6, metalness: 0.8, roughness: 0.3, ...transp });

  const a = p.cgToFront, b = p.wheelbase - a;
  // décalage : les profils sont dessinés depuis le milieu de l'empattement, le modèle est centré sur le CG
  const dz = (a - b) / 2;
  const pieces: THREE.Object3D[] = [];
  const ajoute = (...o: THREE.Object3D[]) => { for (const x of o) { x.position.z -= dz; pieces.push(x); } };

  let rayonAV = 0.33, rayonAR = 0.33, largeurAV = 0.24, largeurAR = 0.26, voie = 1.55;
  // feux avant et arrière (lumineux), communs aux voitures fermées
  const feux = (zAv: number, zAr: number, yAv: number, yAr: number, ecart: number) => {
    const mPhare = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff1c0, emissiveIntensity: fantome ? 0 : 0.8, ...transp });
    const mFeu = new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff1a0a, emissiveIntensity: fantome ? 0 : 1.2, ...transp });
    for (const s of [-1, 1]) {
      ajoute(boite(0.42, 0.09, 0.06, mPhare, s * ecart, yAv, zAv), boite(0.42, 0.07, 0.05, mFeu, s * ecart, yAr, zAr));
    }
  };
  if (p.id === 'tourisme') {
    // caisse pleine largeur, habitacle plus étroit (les flancs rentrent au-dessus de la ceinture de caisse)
    const corps = new THREE.Mesh(profil([[-2.2, 0.25], [2.2, 0.25], [2.25, 0.55], [2.0, 0.8], [0.9, 0.9], [-1.85, 0.97], [-2.2, 0.92]], p.width), mCarrosserie);
    const habitacle = new THREE.Mesh(profil([[0.92, 0.86], [0.3, 1.36], [-1.2, 1.4], [-1.86, 0.98], [-1.86, 0.88]], p.width - 0.32), mCarrosserie);
    const vitres = new THREE.Mesh(profil([[0.84, 0.92], [0.32, 1.3], [-1.15, 1.34], [-1.78, 1.0], [-1.78, 0.93]], p.width - 0.28, 0.02), mVitre);
    const capot = [-0.22, 0.22].map((x) => boite(0.3, 0.015, 1.15, mBlanc, x, 0.9, 1.45));
    const toit = [-0.22, 0.22].map((x) => boite(0.3, 0.015, 1.35, mBlanc, x, 1.41, -0.45));
    const aileron = boite(1.5, 0.05, 0.3, mNoir, 0, 1.08, -2.05);
    const matsAil = [-0.5, 0.5].map((x) => boite(0.05, 0.14, 0.12, mNoir, x, 1.0, -2.05));
    const lame = boite(p.width - 0.1, 0.06, 0.25, mNoir, 0, 0.22, 2.2);
    const bouclier = boite(p.width - 0.2, 0.2, 0.06, mNoir, 0, 0.33, -2.24);
    const jupes = [-1, 1].map((s) => boite(0.05, 0.12, 2.4, mNoir, s * (p.width / 2 + 0.01), 0.31, 0));
    ajoute(corps, habitacle, vitres, ...capot, ...toit, aileron, ...matsAil, lame, bouclier, ...jupes);
    feux(2.22, -2.24, 0.62, 0.78, 0.58);
    rayonAV = rayonAR = 0.32;
  } else if (p.id === 'gt') {
    const corps = new THREE.Mesh(profil([[-2.3, 0.2], [2.3, 0.2], [2.38, 0.42], [2.0, 0.64], [0.75, 0.77], [-1.95, 0.85], [-2.3, 0.8]], p.width), mCarrosserie);
    const habitacle = new THREE.Mesh(profil([[0.78, 0.74], [0.05, 1.16], [-0.95, 1.2], [-1.98, 0.88], [-1.98, 0.76]], p.width - 0.42), mCarrosserie);
    const vitres = new THREE.Mesh(profil([[0.7, 0.8], [0.07, 1.12], [-0.9, 1.15], [-1.8, 0.9], [-1.8, 0.82]], p.width - 0.38, 0.02), mVitre);
    const prises = [-1, 1].map((s) => boite(0.04, 0.2, 0.6, mNoir, s * (p.width / 2 + 0.01), 0.52, -0.75));
    const lame = boite(p.width, 0.05, 0.4, mNoir, 0, 0.2, 2.3);
    const diffuseur = boite(p.width - 0.3, 0.22, 0.35, mNoir, 0, 0.3, -2.2);
    const ailettes = [-0.5, -0.17, 0.17, 0.5].map((x) => boite(0.03, 0.2, 0.36, mCarrosserie, x, 0.3, -2.2));
    const mats = [-0.55, 0.55].map((x) => boite(0.06, 0.42, 0.2, mNoir, x, 1.05, -2.05));
    const aileron = boite(1.85, 0.05, 0.42, mNoir, 0, 1.27, -2.1);
    const derives = [-0.94, 0.94].map((x) => boite(0.03, 0.3, 0.5, mNoir, x, 1.22, -2.1));
    const jupes = [-1, 1].map((s) => boite(0.05, 0.1, 2.5, mNoir, s * (p.width / 2 + 0.01), 0.27, 0.05));
    ajoute(corps, habitacle, vitres, ...prises, lame, diffuseur, ...ailettes, aileron, ...mats, ...derives, ...jupes);
    // bande centrale blanche sur le capot et le toit
    ajoute(boite(0.42, 0.015, 1.2, mBlanc, 0, 0.77, 1.4), boite(0.42, 0.015, 0.95, mBlanc, 0, 1.21, -0.45));
    feux(2.28, -2.3, 0.52, 0.7, 0.62);
    rayonAV = 0.33; rayonAR = 0.35; largeurAV = 0.28; largeurAR = 0.32;
  } else {
    // Monoplace : coque étroite, pontons, ailerons, halo, casque du pilote, roues découvertes
    const coque = new THREE.Mesh(profil([[-1.9, 0.14], [1.3, 0.14], [2.55, 0.2], [2.58, 0.28], [1.3, 0.52], [0.35, 0.68], [-0.25, 0.66], [-0.6, 0.98], [-1.0, 0.95], [-1.55, 0.6], [-1.95, 0.38]], 0.72, 0.05), mCarrosserie);
    const pontons = new THREE.Mesh(profil([[-1.45, 0.14], [0.45, 0.14], [0.55, 0.5], [-0.1, 0.56], [-1.45, 0.4]], 1.45, 0.06), mCarrosserie);
    const fondPlat = boite(1.4, 0.03, 3.2, mNoir, 0, 0.1, -0.35);
    const aileronAV = boite(1.95, 0.04, 0.5, mNoir, 0, 0.12, 2.45);
    const voletAV = boite(1.95, 0.03, 0.22, mCarrosserie, 0, 0.2, 2.3);
    const derivesAV = [-0.98, 0.98].map((x) => boite(0.03, 0.22, 0.6, mNoir, x, 0.18, 2.42));
    const aileronAR = boite(1.0, 0.04, 0.42, mNoir, 0, 0.9, -2.15);
    const voletAR = boite(1.0, 0.03, 0.22, mCarrosserie, 0, 1.0, -2.25);
    const derivesAR = [-0.51, 0.51].map((x) => boite(0.03, 0.55, 0.6, mNoir, x, 0.78, -2.15));
    const pilier = boite(0.08, 0.35, 0.1, mNoir, 0, 0.75, -1.95);
    const casque = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), fantome ? mBlanc : new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: 0.3 }));
    casque.position.set(0, 0.78, -0.05);
    const visiere = boite(0.24, 0.06, 0.05, mVitre, 0, 0.8, 0.1);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 6, 18, Math.PI), mNoir);
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(0, 0.86, -0.05);
    const haloPilier = boite(0.06, 0.2, 0.06, mNoir, 0, 0.77, 0.3);
    const numero = boite(0.3, 0.01, 0.3, mBlanc, 0, 0.53, 1.4);
    ajoute(coque, pontons, fondPlat, aileronAV, voletAV, ...derivesAV, aileronAR, voletAR, ...derivesAR, pilier, casque, visiere, halo, haloPilier, numero);
    rayonAV = 0.33; rayonAR = 0.35; largeurAV = 0.3; largeurAR = 0.4; voie = 1.55;
    // bras de suspension apparents
    for (const [z, x] of [[a, 0.5], [-b, 0.48]] as [number, number][]) {
      for (const s of [-1, 1]) {
        const bras = boite(0.7, 0.03, 0.06, mNoir, s * x * 0.75, 0.32, z + dz);
        ajoute(bras);
      }
    }
  }
  for (const o of pieces) {
    o.traverse((m) => { if (m instanceof THREE.Mesh) { m.castShadow = !fantome; m.receiveShadow = !fantome; } });
    caisse.add(o);
  }

  // Roues : pivot (braquage) → roue (rotation)
  const roues: { pivot: THREE.Group; roue: THREE.Group; avant: boolean }[] = [];
  for (const avant of [true, false]) {
    for (const s of [-1, 1]) {
      const r = avant ? rayonAV : rayonAR, l = avant ? largeurAV : largeurAR;
      const pivot = new THREE.Group();
      // voitures fermées : la roue affleure le flanc (un peu en dehors, pour qu'on la voie de côté)
      const v = p.monoplace ? voie : p.width - l + 0.1;
      pivot.position.set((s * v) / 2, r, avant ? a : -b);
      const roue = new THREE.Group();
      const pneu = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 22), mPneu);
      pneu.rotation.z = Math.PI / 2;
      const jante = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.66, l + 0.01, 10), mJante);
      jante.rotation.z = Math.PI / 2;
      const rayon = boite(l + 0.02, r * 1.1, 0.06, mNoir, 0, 0, 0);
      const rayon2 = rayon.clone(); rayon2.rotation.x = Math.PI / 2;
      roue.add(pneu, jante, rayon, rayon2);
      roue.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = !fantome; });
      pivot.add(roue);
      groupe.add(pivot);
      roues.push({ pivot, roue, avant });
    }
  }

  // raideur de caisse : la monoplace ne bouge presque pas
  const roulis = p.monoplace ? 0.002 : p.id === 'gt' ? 0.006 : 0.01;
  const tangage = p.monoplace ? 0.0015 : p.id === 'gt' ? 0.004 : 0.006;
  return {
    groupe,
    maj(car: CarState) {
      groupe.position.set(car.x, 0, car.z);
      groupe.rotation.y = car.heading;
      caisse.rotation.z = car.ay * roulis;
      caisse.rotation.x = -car.ax * tangage;
      caisse.position.y = car.surface === 'vibreur' ? Math.sin(car.wheelSpin * 6) * 0.015 : 0;
      for (const r of roues) {
        r.pivot.rotation.y = r.avant ? car.steer : 0;
        r.roue.rotation.x = car.wheelSpin;
      }
    },
  };
}
