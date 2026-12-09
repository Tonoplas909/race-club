import * as THREE from 'three';
import { CARS, ORDRE_VOITURES } from '../core/physics/cars';
import type { Aides, VoitureId } from '../core/physics/types';
import { CIRCUITS } from '../core/track/circuits';
import { buildPiste, type Piste } from '../core/track/piste';
import { formatTemps } from '../core/race/chrono';
import { creerVoiture3D, type Voiture3D } from '../game/voiture3d';
import { carteSvg } from '../game/carte';
import { cleRecord, enregistrer, type Sauvegarde } from '../save';
import { CAMERAS, panneauCamera } from './reglages-camera';
import { createCarState } from '../core/physics/car';

/**
 * Menu principal : choix de la voiture (présentée en 3D sur un plateau tournant), du circuit et des aides.
 */

const pistes = new Map<string, Piste>();
const pisteDe = (id: string): Piste => {
  if (!pistes.has(id)) pistes.set(id, buildPiste(CIRCUITS.find((c) => c.id === id)!));
  return pistes.get(id)!;
};

/** Caractéristiques affichées (0..1, relatives au garage). */
function caracteristiques(id: VoitureId): { nom: string; valeur: number; texte: string }[] {
  const p = CARS[id];
  const max = (f: (q: typeof p) => number) => Math.max(...ORDRE_VOITURES.map((v) => f(CARS[v])));
  const rapport = (q: typeof p) => q.power / q.mass;
  return [
    { nom: 'Puissance', valeur: rapport(p) / max(rapport), texte: `${Math.round(p.power / 735.5)} ch` },
    { nom: 'Poids', valeur: p.mass / max((q) => q.mass), texte: `${p.mass} kg` },
    { nom: 'Vitesse', valeur: p.maxSpeed / max((q) => q.maxSpeed), texte: `${Math.round(p.maxSpeed * 3.6 * 0.94)} km/h` },
    { nom: 'Appui', valeur: p.downforce / max((q) => q.downforce), texte: p.downforce > 1 ? 'très fort' : p.downforce > 0.5 ? 'moyen' : 'faible' },
  ];
}

export class Menu {
  private racine: HTMLDivElement;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private plateau = new THREE.Group();
  private voiture: Voiture3D | null = null;
  private angle = 0.7;
  private actif = true;
  /** volet de la caméra personnalisée ouvert (conservé quand le menu se redessine) */
  private persoOuvert = false;
  private dernier = performance.now();

  constructor(
    private conteneur: HTMLElement,
    private renderer: THREE.WebGLRenderer,
    private save: Sauvegarde,
    private lancer: () => void,
  ) {
    this.racine = document.createElement('div');
    this.racine.className = 'menu';
    conteneur.appendChild(this.racine);
    this.construireScene();
    this.dessiner();
    window.addEventListener('resize', this.redimensionner);
    window.addEventListener('keydown', this.clavier);
    this.redimensionner();
    requestAnimationFrame(this.image);
  }

  private construireScene(): void {
    const s = this.scene;
    s.background = new THREE.Color(0x111318);
    s.fog = new THREE.Fog(0x111318, 14, 30);
    s.add(new THREE.HemisphereLight(0xbfd4ff, 0x202024, 1.2));
    const cle = new THREE.SpotLight(0xffffff, 120, 30, 0.6, 0.5);
    cle.position.set(4, 8, 5);
    cle.castShadow = true;
    cle.shadow.mapSize.set(1024, 1024);
    s.add(cle);
    const contre = new THREE.DirectionalLight(0xff9a5a, 1.2);
    contre.position.set(-6, 3, -6);
    s.add(contre);
    const sol = new THREE.Mesh(new THREE.CircleGeometry(4.2, 64), new THREE.MeshStandardMaterial({ color: 0x1d2027, roughness: 0.45, metalness: 0.3 }));
    sol.rotation.x = -Math.PI / 2;
    sol.receiveShadow = true;
    this.plateau.add(sol);
    const anneau = new THREE.Mesh(new THREE.RingGeometry(4.15, 4.25, 64), new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
    anneau.rotation.x = -Math.PI / 2;
    anneau.position.y = 0.005;
    this.plateau.add(anneau);
    const fond = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.9 }));
    fond.rotation.x = -Math.PI / 2;
    fond.position.y = -0.01;
    fond.receiveShadow = true;
    s.add(fond, this.plateau);
    this.camera.position.set(0, 2.6, 13);
    this.camera.lookAt(0, 0.55, 0);
  }

  private montrerVoiture(): void {
    if (this.voiture) this.plateau.remove(this.voiture.groupe);
    const p = CARS[this.save.voiture];
    this.voiture = creerVoiture3D(p);
    const c = createCarState(0, 0, 0);
    c.steer = 0.25;
    this.voiture.maj(c);
    // centre du modèle au milieu du plateau
    this.voiture.groupe.position.set(0, 0, -(p.cgToFront - (p.wheelbase - p.cgToFront)) / 2);
    this.plateau.add(this.voiture.groupe);
  }

  private dessiner(): void {
    const s = this.save;
    const p = CARS[s.voiture];
    const r = this.racine;
    r.innerHTML = `
      <header class="menu-titre">
        <h1>Race<span>Club</span></h1>
        <p>Contre-la-montre sur circuit</p>
      </header>
      <section class="menu-bloc">
        <h2>Voiture</h2>
        <div class="choix-voitures">
          ${ORDRE_VOITURES.map((id) => `<button class="carte-choix ${id === s.voiture ? 'choisi' : ''}" data-voiture="${id}">
            <span class="classe">${CARS[id].classe}</span><span class="nom">${CARS[id].nom}</span></button>`).join('')}
        </div>
        <p class="description">${p.description}</p>
        <dl class="caracs">
          ${caracteristiques(s.voiture).map((c) => `<div><dt>${c.nom}</dt><dd><i style="transform:scaleX(${c.valeur.toFixed(2)})"></i></dd><span>${c.texte}</span></div>`).join('')}
        </dl>
      </section>
      <section class="menu-bloc">
        <h2>Circuit</h2>
        <div class="choix-circuits">
          ${CIRCUITS.map((c) => {
            const rec = s.records[cleRecord(c.id, s.voiture)];
            return `<button class="carte-circuit ${c.id === s.circuit ? 'choisi' : ''}" data-circuit="${c.id}">
              <span class="plan" data-plan="${c.id}"></span>
              <span class="lieu">${c.lieu}</span>
              <span class="nom">${c.nom}</span>
              <span class="infos">${(pisteDe(c.id).longueur / 1000).toFixed(2)} km · ${rec ? `record ${formatTemps(rec.temps)}` : 'pas de temps'}</span>
            </button>`;
          }).join('')}
        </div>
        <p class="description">${CIRCUITS.find((c) => c.id === s.circuit)?.description ?? ''}</p>
      </section>
      <section class="menu-bloc">
        <h2>Aides au pilotage</h2>
        <div class="aides">
          ${(
            [
              ['abs', 'ABS', 'les roues ne bloquent pas au freinage'],
              ['antipatinage', 'Antipatinage', 'la puissance passe sans patiner'],
              ['stabilite', 'Stabilité', 'rattrape l\'arrière quand il décroche'],
            ] as [keyof Aides, string, string][]
          ).map(([k, nom, aide]) => `<label class="interrupteur"><input type="checkbox" data-aide="${k}" ${s.aides[k] ? 'checked' : ''}><span class="bascule"></span><span><b>${nom}</b><small>${aide}</small></span></label>`).join('')}
        </div>
      </section>
      <section class="menu-bloc">
        <h2>Paramètres</h2>
        <div class="parametres">
          <div class="parametre">
            <span class="libelle">Caméra au départ</span>
            <div class="choix-cameras">
              ${CAMERAS.map((nom, i) => `<button class="pastille ${i === s.camera % CAMERAS.length ? 'choisi' : ''}" data-camera="${i}">${nom}</button>`).join('')}
            </div>
          </div>
          <label class="interrupteur"><input type="checkbox" data-son ${s.son ? 'checked' : ''}><span class="bascule"></span><span><b>Son</b><small>moteur, pneus et chocs</small></span></label>
          <details class="perso" ${this.persoOuvert ? 'open' : ''}>
            <summary>Régler la caméra personnalisée</summary>
            <div data-reglages-camera></div>
          </details>
        </div>
      </section>
      <div class="menu-action">
        <button class="en-piste" data-action="lancer">En piste <kbd>Entrée</kbd></button>
        <p class="touches">Flèches ou ZQSD · manette : gâchettes et stick · C caméra · R replacer · Échap pause</p>
      </div>
      <footer class="version">${__VERSION__}</footer>`;
    r.querySelector('[data-reglages-camera]')!.appendChild(panneauCamera(s.cameraPerso, (fini) => { if (fini) enregistrer(s); }));
    const perso = r.querySelector<HTMLDetailsElement>('details.perso')!;
    perso.addEventListener('toggle', () => { this.persoOuvert = perso.open; });
    for (const plan of r.querySelectorAll<HTMLElement>('[data-plan]')) {
      plan.appendChild(carteSvg(pisteDe(plan.dataset.plan!), 22).svg);
    }
    r.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.voiture) { s.voiture = b.dataset.voiture as VoitureId; this.changer(); this.montrerVoiture(); }
      else if (b.dataset.circuit) { s.circuit = b.dataset.circuit; this.changer(); }
      else if (b.dataset.camera) { s.camera = Number(b.dataset.camera); this.changer(); }
      else if (b.dataset.action === 'lancer') this.fermer(true);
    };
    r.onchange = (e) => {
      const i = e.target as HTMLInputElement;
      if (i.dataset.aide) { s.aides[i.dataset.aide as keyof Aides] = i.checked; enregistrer(s); }
      if (i.dataset.son !== undefined) { s.son = i.checked; enregistrer(s); }
    };
    if (!this.voiture) this.montrerVoiture();
  }

  private changer(): void {
    enregistrer(this.save);
    const defil = this.racine.scrollTop;
    this.dessiner();
    this.racine.scrollTop = defil;
  }

  private clavier = (e: KeyboardEvent): void => {
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this.fermer(true); }
  };

  private redimensionner = (): void => {
    const w = this.conteneur.clientWidth, h = this.conteneur.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    // la voiture se place dans la partie droite de l'écran (le menu occupe la gauche sur grand écran)
    this.camera.setViewOffset(w, h, w > 900 ? -w * 0.2 : 0, w > 900 ? 0 : h * 0.18, w, h);
    this.camera.updateProjectionMatrix();
  };

  private image = (t: number): void => {
    if (!this.actif) return;
    const dt = Math.min(0.1, (t - this.dernier) / 1000);
    this.dernier = t;
    this.angle += dt * 0.35;
    this.plateau.rotation.y = this.angle;
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.image);
  };

  private fermer(lancer: boolean): void {
    if (!this.actif) return;
    this.actif = false;
    window.removeEventListener('resize', this.redimensionner);
    window.removeEventListener('keydown', this.clavier);
    this.camera.clearViewOffset();
    this.racine.remove();
    if (lancer) this.lancer();
  }
}
