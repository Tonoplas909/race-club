import * as THREE from 'three';
import { NO_INPUT, type InputState } from '../core/input';
import { createCarState, stepCar } from '../core/physics/car';
import type { Aides, CarParams, CarState } from '../core/physics/types';
import { barriere, LARGEUR_VIBREUR, poseA, projeter, surfaceA, type CircuitDef, type Projection } from '../core/track/piste';
import { creerChrono, majChrono, formatTemps, formatEcart, type Chrono } from '../core/race/chrono';
import { clamp, wrapAngle } from '../core/math';
import { pilote } from '../core/race/pilote';
import { construireMonde, type Monde } from './scene';
import { creerVoiture3D, type Voiture3D } from './voiture3d';
import { Hud } from './hud';
import type { Commandes } from '../input/commandes';
import type { Son } from './son';
import { cleRecord, enregistrer, type Record as RecordTour, type Sauvegarde } from '../save';
import { CAMERAS, CAMERA_PERSO as PERSO, panneauCamera } from '../ui/reglages-camera';

/**
 * Une séance d'essais libres : une voiture, un circuit, des tours chronométrés sans limite.
 * Physique à pas fixe (120 Hz), rendu à la cadence de l'écran. Le meilleur tour est sauvegardé avec son fantôme.
 */

const DT = 1 / 120;
/** fréquence d'enregistrement du fantôme (images par seconde) */
const FPS_FANTOME = 20;


export class Session {
  private monde: Monde;
  private car: CarState;
  private voiture: Voiture3D;
  private fantome3d: Voiture3D;
  private camera: THREE.PerspectiveCamera;
  private hud: Hud;
  private chrono: Chrono;
  private proj: Projection;
  private t = 0;
  private reste = 0;
  private enPause = false;
  private pauseEl: HTMLDivElement;
  private dernierInstant = 0;
  private cam = { x: 0, y: 3, z: 0, cap: 0, secousse: 0 };
  private modeCamera: number;
  private entree: InputState = NO_INPUT;
  /** enregistrement du tour en cours : x, z, cap à 20 images/s */
  private enregistrement: number[] = [];
  private prochaineImage = 0;
  private fantome: number[] | null;
  private record: RecordTour | null;
  private numeroTour = 0;
  private arrete = false;
  /** pilote automatique (développement : touche F2) */
  private auto = false;

  constructor(
    private conteneur: HTMLElement,
    private renderer: THREE.WebGLRenderer,
    private def: CircuitDef,
    private params: CarParams,
    private aides: Aides,
    private save: Sauvegarde,
    private commandes: Commandes,
    private son: Son,
    private quitter: () => void,
  ) {
    this.monde = construireMonde(def);
    this.record = save.records[cleRecord(def.id, params.id)] ?? null;
    this.fantome = this.record?.fantome ?? null;
    this.chrono = creerChrono(this.monde.piste.longueur, this.record?.temps ?? null, this.record?.trace ?? null);
    if (this.record) this.chrono.meilleursSecteurs = [...this.record.secteurs];
    this.car = this.placerSurGrille();
    this.proj = projeter(this.monde.piste, this.car.x, this.car.z);
    this.voiture = creerVoiture3D(params);
    this.fantome3d = creerVoiture3D(params, { fantome: true });
    this.fantome3d.groupe.visible = false;
    this.monde.scene.add(this.voiture.groupe, this.fantome3d.groupe);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 7000);
    this.modeCamera = save.camera % CAMERAS.length;
    this.hud = new Hud(conteneur, this.monde.piste, params, aides);
    this.pauseEl = this.creerPause();
    this.placerCamera(true);
    this.redimensionner();
    window.addEventListener('resize', this.redimensionner);
    if (import.meta.env.DEV) {
      window.addEventListener('keydown', this.toucheDev);
      (window as unknown as { __race: Record<string, unknown> }).__race.session = this;
    }
    this.dernierInstant = performance.now();
    requestAnimationFrame(this.image);
  }

  private placerSurGrille(): CarState {
    const pose = poseA(this.monde.piste, -30, 0);
    const car = createCarState(pose.x, pose.z, pose.cap);
    return car;
  }

  /** Développement : fait avancer la simulation de `secondes` d'un coup (pilote automatique si `auto`). */
  avancer(secondes: number, auto = true): string {
    this.auto = auto;
    for (let k = 0; k < secondes / DT; k++) this.pas();
    this.rendre(DT);
    return this.hud.racine.innerText;
  }

  private toucheDev = (e: KeyboardEvent): void => {
    if (e.code !== 'F2') return;
    e.preventDefault();
    this.auto = !this.auto;
    this.hud.afficherMessage(this.auto ? 'Pilote automatique' : 'Pilotage manuel', 'discret', 1.2);
  };

  private redimensionner = (): void => {
    const w = this.conteneur.clientWidth, h = this.conteneur.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  };

  private creerPause(): HTMLDivElement {
    const d = document.createElement('div');
    d.className = 'pause';
    d.innerHTML = `
      <div class="pause-boite">
        <h2>Pause</h2>
        <p class="pause-info"></p>
        <button data-action="reprendre" class="principal">Reprendre</button>
        <button data-action="recommencer">Recommencer la séance</button>
        <button data-action="camera">Caméra : <span></span></button>
        <button data-action="regler">Régler la caméra personnalisée</button>
        <button data-action="son">Son : <span></span></button>
        <button data-action="menu">Changer de voiture ou de circuit</button>
      </div>
      <div class="pause-boite pause-reglages">
        <h2>Caméra</h2>
        <p class="pause-info">Réglages de la caméra personnalisée, en direct.</p>
        <div data-reglages></div>
        <button data-action="retour" class="principal">Retour</button>
      </div>`;
    d.querySelector('[data-reglages]')!.appendChild(panneauCamera(this.save.cameraPerso, (fini) => { if (fini) enregistrer(this.save); }));
    d.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest('button')?.dataset.action;
      if (a === 'reprendre') this.basculerPause(false);
      if (a === 'recommencer') { this.recommencer(); this.basculerPause(false); }
      if (a === 'camera') { this.changerCamera(); this.majPause(); }
      if (a === 'regler') this.reglerCamera(true);
      if (a === 'retour') this.reglerCamera(false);
      if (a === 'son') { this.save.son = !this.save.son; this.son.basculer(this.save.son); enregistrer(this.save); this.majPause(); }
      if (a === 'menu') this.arreter();
    });
    this.conteneur.appendChild(d);
    return d;
  }

  private majPause(): void {
    const spans = this.pauseEl.querySelectorAll('button span');
    spans[0].textContent = CAMERAS[this.modeCamera];
    spans[1].textContent = this.save.son ? 'activé' : 'coupé';
    const info = this.pauseEl.querySelector('.pause-info')!;
    info.textContent = `${this.params.nom} · ${this.def.nom} · meilleur tour ${formatTemps(this.chrono.meilleur)}`;
  }

  /** Ouvre (ou ferme) les réglages de la caméra personnalisée : le voile de la pause s'efface pour voir le résultat. */
  private reglerCamera(ouvrir: boolean): void {
    if (ouvrir && this.modeCamera !== PERSO) this.choisirCamera(PERSO);
    this.pauseEl.classList.toggle('reglage', ouvrir);
    const cible = this.pauseEl.querySelector<HTMLElement>(ouvrir ? '.pause-reglages input' : '[data-action="regler"]');
    cible?.focus();
    this.majPause();
  }

  private basculerPause(p: boolean): void {
    this.enPause = p;
    this.pauseEl.classList.toggle('visible', p);
    if (!p) this.pauseEl.classList.remove('reglage');
    if (p) { this.majPause(); this.son.silence(); (this.pauseEl.querySelector('button') as HTMLButtonElement).focus(); }
    this.commandes.vider();
  }

  private changerCamera(): void {
    this.choisirCamera((this.modeCamera + 1) % CAMERAS.length);
  }

  private choisirCamera(mode: number): void {
    this.modeCamera = mode;
    this.save.camera = this.modeCamera;
    enregistrer(this.save);
    this.placerCamera(true);
    this.hud.afficherMessage(`Caméra ${CAMERAS[this.modeCamera]}`, 'discret', 1.2);
  }

  private recommencer(): void {
    this.car = this.placerSurGrille();
    this.proj = projeter(this.monde.piste, this.car.x, this.car.z);
    const m = this.chrono.meilleur, tr = this.chrono.traceMeilleur, ms = this.chrono.meilleursSecteurs;
    this.chrono = creerChrono(this.monde.piste.longueur, m, tr);
    this.chrono.meilleursSecteurs = ms;
    this.enregistrement = [];
    this.numeroTour = 0;
    this.hud.nouveauTour();
    this.placerCamera(true);
  }

  /** Replace la voiture au centre de la piste, à l'arrêt (le tour en cours est invalidé). */
  private replacer(): void {
    const pose = poseA(this.monde.piste, this.proj.s, 0);
    const c = createCarState(pose.x, pose.z, pose.cap);
    c.gear = 1;
    this.car = c;
    if (this.chrono.lance && this.chrono.valide) {
      this.chrono.valide = false;
      this.hud.afficherMessage('Tour invalidé', 'alerte');
    }
    this.placerCamera(true);
  }

  private arreter(): void {
    if (this.arrete) return;
    this.arrete = true;
    window.removeEventListener('resize', this.redimensionner);
    window.removeEventListener('keydown', this.toucheDev);
    this.son.silence();
    this.hud.detruire();
    this.pauseEl.remove();
    this.monde.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); }
      }
    });
    this.quitter();
  }

  private image = (instant: number): void => {
    if (this.arrete) return;
    const dtImage = Math.min(0.1, (instant - this.dernierInstant) / 1000);
    this.dernierInstant = instant;
    const a = this.commandes.actions();
    if (a.pause) this.basculerPause(!this.enPause);
    if (!this.enPause) {
      if (a.camera) this.changerCamera();
      if (a.replacer) this.replacer();
      if (a.recommencer) this.recommencer();
      this.reste += dtImage;
      while (this.reste >= DT) {
        this.pas();
        this.reste -= DT;
      }
      this.son.maj(this.car, this.params, this.entree.gaz);
    }
    this.rendre(dtImage);
    requestAnimationFrame(this.image);
  };

  /** Un pas de physique. */
  private pas(): void {
    const piste = this.monde.piste;
    this.entree = this.commandes.lire(DT);
    if (this.auto) this.entree = pilote(piste, this.params, this.car, this.proj, 0.9);
    const surface = surfaceA(piste, this.proj);
    stepCar(this.car, this.entree, { params: this.params, aides: this.aides, surface }, DT);
    this.proj = projeter(piste, this.car.x, this.car.z, this.proj.i);
    this.collisionBarriere();
    this.t += DT;

    // limites de piste : la voiture entière au-delà des vibreurs
    const horsLimites = Math.abs(this.proj.d) > piste.largeur / 2 + LARGEUR_VIBREUR + this.params.width / 2;
    const etaitLance = this.chrono.lance;
    for (const e of majChrono(this.chrono, this.t, this.proj.s, horsLimites)) {
      if (e.type === 'depart') {
        this.hud.afficherMessage('C\'est parti !', 'discret', 1.2);
      } else if (e.type === 'invalide') {
        this.hud.afficherMessage('Tour invalidé · limites de piste', 'alerte');
      } else if (e.type === 'secteur') {
        this.hud.secteur(e.numero, e.temps, e.meilleur);
      } else if (e.type === 'tour') {
        this.numeroTour++;
        this.hud.ajouterTour(this.numeroTour, e.temps, e.valide, e.record);
        if (e.record) {
          const ancien = this.record?.temps;
          this.hud.afficherMessage(ancien ? `Nouveau record ! ${formatTemps(e.temps)} (${formatEcart(e.temps - ancien)})` : `Premier temps : ${formatTemps(e.temps)}`, 'record', 3.5);
          this.fantome = this.enregistrement.slice();
          this.record = {
            temps: e.temps, secteurs: e.secteurs, trace: this.chrono.traceMeilleur ?? [],
            fantome: this.fantome.map((x) => Math.round(x * 100) / 100), date: new Date().toISOString(),
          };
          this.save.records[cleRecord(this.def.id, this.params.id)] = this.record;
          enregistrer(this.save);
        } else if (!e.valide) {
          this.hud.afficherMessage(`${formatTemps(e.temps)} · tour invalidé`, 'alerte');
        } else {
          this.hud.afficherMessage(formatTemps(e.temps), 'discret', 2);
        }
      }
      if (e.type === 'tour' || (e.type === 'depart' && !etaitLance)) {
        this.hud.nouveauTour();
        this.enregistrement = [];
        this.prochaineImage = 0;
      }
    }
    // enregistrement du fantôme
    if (this.chrono.lance) {
      const tt = this.t - this.chrono.debutTour;
      if (tt >= this.prochaineImage) {
        this.enregistrement.push(this.car.x, this.car.z, this.car.heading);
        this.prochaineImage += 1 / FPS_FANTOME;
      }
    }
  }

  private collisionBarriere(): void {
    const piste = this.monde.piste;
    const p = piste.points[this.proj.i];
    const lim = barriere(piste, this.proj) - this.params.width / 2 - 0.2;
    const ad = Math.abs(this.proj.d);
    if (ad <= lim) return;
    const sens = Math.sign(this.proj.d);
    // normale vers l'intérieur de la piste : −sens × normale gauche (tz, −tx)
    const nx = -sens * p.tz, nz = sens * p.tx;
    const c = this.car;
    c.x += nx * (ad - lim);
    c.z += nz * (ad - lim);
    const vn = c.vx * nx + c.vz * nz;
    if (vn < 0) {
      const tx = c.vx - vn * nx, tz = c.vz - vn * nz;
      // rebond faible, frottement le long du mur
      const frott = clamp(1 - (-vn) * 0.03, 0.6, 0.97);
      c.vx = tx * frott - vn * nx * 0.25;
      c.vz = tz * frott - vn * nz * 0.25;
      c.yawRate *= 0.5;
      // la voiture s'aligne un peu sur le mur
      const capMur = Math.atan2(p.tx, p.tz);
      const versMur = wrapAngle(capMur - c.heading);
      if (Math.abs(versMur) < Math.PI / 2) c.heading += versMur * 0.1;
      if (-vn > 1.5) {
        this.son.choc(-vn);
        this.cam.secousse = Math.min(1, -vn / 15);
      }
    }
  }

  private positionFantome(): [number, number, number] | null {
    if (!this.fantome || !this.chrono.lance || this.fantome.length < 6) return null;
    const k = (this.t - this.chrono.debutTour) * FPS_FANTOME;
    const i = Math.floor(k);
    const n = this.fantome.length / 3;
    if (i >= n - 1) return null;
    const u = k - i;
    const f = this.fantome;
    const h = f[i * 3 + 2] + wrapAngle(f[i * 3 + 5] - f[i * 3 + 2]) * u;
    return [f[i * 3] + (f[i * 3 + 3] - f[i * 3]) * u, f[i * 3 + 1] + (f[i * 3 + 4] - f[i * 3 + 1]) * u, h];
  }

  private placerCamera(net: boolean, dt = 0): void {
    const c = this.car;
    const k = net ? 1 : 1 - Math.exp(-dt * 7);
    // la caméra suit le cap, en lissant (en glisse, elle regarde un peu vers la trajectoire)
    const capCible = c.speed > 5 ? c.heading + wrapAngle(Math.atan2(c.vx, c.vz) - c.heading) * 0.35 : c.heading;
    const mode = this.modeCamera;
    const perso = this.save.cameraPerso;
    // caméra personnalisée : la souplesse règle la vitesse à laquelle elle rattrape la voiture
    const rappel = mode === PERSO ? 30 - 27.5 * perso.souplesse : 0;
    this.cam.cap += wrapAngle(capCible - this.cam.cap) * (net ? 1 : 1 - Math.exp(-dt * (mode === PERSO ? rappel * 0.8 : 6)));
    const fx = Math.sin(this.cam.cap), fz = Math.cos(this.cam.cap);
    let dist = 6.8, haut = 2.3, viseAvant = 5, viseHaut = 0.9;
    if (mode === 1) { dist = 4.6; haut = 1.6; viseAvant = 6; viseHaut = 0.8; }
    if (mode === 3) { dist = 14; haut = 7; viseAvant = 8; viseHaut = 0; }
    if (this.params.monoplace && mode < 2) { dist -= 0.4; haut -= 0.4; }
    if (mode === PERSO) { dist = perso.distance; haut = perso.hauteur; viseAvant = 5 + perso.distance * 0.2; viseHaut = perso.regard; }
    const suivi = mode === PERSO ? 1 - Math.exp(-dt * rappel) : Math.min(1, k * 2.2);
    const cam = this.camera;
    if (mode === 2) {
      // cockpit : dans l'axe de la voiture, à hauteur des yeux
      const hf = Math.sin(c.heading), hz = Math.cos(c.heading);
      const recul = this.params.monoplace ? -0.15 : -0.1;
      const yeux = this.params.monoplace ? 0.92 : this.params.id === 'gt' ? 1.05 : 1.2;
      cam.position.set(c.x + hf * recul, yeux, c.z + hz * recul);
      cam.lookAt(c.x + hf * 30, yeux - 0.6, c.z + hz * 30);
      this.cam.x = cam.position.x; this.cam.z = cam.position.z; this.cam.y = yeux;
    } else {
      const tx = c.x - fx * dist, tz = c.z - fz * dist;
      this.cam.x += (tx - this.cam.x) * (net ? 1 : suivi);
      this.cam.z += (tz - this.cam.z) * (net ? 1 : suivi);
      this.cam.y += (haut - this.cam.y) * (mode === PERSO ? (net ? 1 : suivi) : k);
      cam.position.set(this.cam.x, this.cam.y, this.cam.z);
      cam.lookAt(c.x + fx * viseAvant, viseHaut, c.z + fz * viseAvant);
    }
    if (this.cam.secousse > 0.01) {
      const s = this.cam.secousse * 0.25;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      this.cam.secousse *= Math.exp(-dt * 8);
    }
    // vibreurs : légère vibration
    if (c.surface === 'vibreur' && c.speed > 10) cam.position.y += Math.sin(this.t * 90) * 0.015;
    const effet = mode !== PERSO || perso.effetVitesse ? clamp(c.speed * 3.6 - 80, 0, 220) * 0.06 : 0;
    const fovCible = (mode === PERSO ? perso.champ : 60) + effet;
    cam.fov += (fovCible - cam.fov) * (net ? 1 : 1 - Math.exp(-dt * 3));
    cam.updateProjectionMatrix();
  }

  private rendre(dt: number): void {
    this.voiture.maj(this.car);
    const f = this.positionFantome();
    if (f) {
      const g = this.fantome3d.groupe;
      g.visible = true;
      g.position.set(f[0], 0, f[1]);
      g.rotation.y = f[2];
      // le fantôme s'efface quand il est tout près de la voiture
      const d = Math.hypot(f[0] - this.car.x, f[1] - this.car.z);
      g.visible = d > 3;
    } else this.fantome3d.groupe.visible = false;
    this.placerCamera(false, dt);
    const sol = this.monde.soleil;
    const dir = sol.position.clone().sub(sol.target.position).normalize();
    sol.target.position.set(this.car.x, 0, this.car.z);
    sol.position.copy(sol.target.position).addScaledVector(dir, 150);
    this.hud.maj(this.car, this.chrono, this.t, this.proj.s, f ? [f[0], f[1]] : null);
    this.renderer.render(this.monde.scene, this.camera);
  }
}
