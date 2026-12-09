import * as THREE from 'three';
import './style.css';
import { CARS } from './core/physics/cars';
import { circuitParId } from './core/track/circuits';
import { Commandes } from './input/commandes';
import { Session } from './game/session';
import { Son } from './game/son';
import { Menu } from './ui/menu';
import { charger } from './save';

const conteneur = document.getElementById('jeu')!;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
conteneur.appendChild(renderer.domElement);

const save = charger();
const commandes = new Commandes();
const son = new Son();
son.actif = save.son;

function menu(): void {
  new Menu(conteneur, renderer, save, () => {
    son.demarrer();
    commandes.vider();
    new Session(conteneur, renderer, circuitParId(save.circuit), CARS[save.voiture], { ...save.aides }, save, commandes, son, menu);
  });
}
menu();

// outils de diagnostic en développement (console : __race.renderer.info)
if (import.meta.env.DEV) (window as unknown as { __race: unknown }).__race = { renderer, THREE };
