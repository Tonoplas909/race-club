import type { InputState } from '../core/input';

/**
 * Commandes du joueur : clavier (flèches, ZQSD, WASD) et manette (gâchettes, stick gauche), fusionnées.
 * Au clavier, la direction monte progressivement (la physique lisse aussi le braquage).
 */

export interface Actions {
  pause: boolean;
  camera: boolean;
  replacer: boolean;
  recommencer: boolean;
}

const TOUCHES = {
  gaz: ['ArrowUp', 'KeyW', 'KeyZ'],
  frein: ['ArrowDown', 'KeyS'],
  gauche: ['ArrowLeft', 'KeyA', 'KeyQ'],
  droite: ['ArrowRight', 'KeyD'],
  pause: ['Escape', 'KeyP'],
  camera: ['KeyC'],
  replacer: ['KeyR'],
  recommencer: ['Backspace'],
};

const ZONE_MORTE = 0.12;

export class Commandes {
  private bas = new Set<string>();
  private appuis = new Set<string>();
  private manettePrec: boolean[] = [];
  private directionClavier = 0;
  /** dernier périphérique utilisé (pour les textes d'aide) */
  manetteActive = false;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.bas.add(e.code);
      this.appuis.add(e.code);
      this.manetteActive = false;
      if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Backspace') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.bas.delete(e.code));
    window.addEventListener('blur', () => this.bas.clear());
  }

  private touche(liste: string[]): boolean {
    return liste.some((k) => this.bas.has(k));
  }

  private manette(): Gamepad | null {
    for (const g of navigator.getGamepads?.() ?? []) if (g && g.connected) return g;
    return null;
  }

  /** Lit les commandes de pilotage pour ce pas de temps. */
  lire(dt: number): InputState {
    const g = this.touche(TOUCHES.gauche), d = this.touche(TOUCHES.droite);
    const cible = (g ? 1 : 0) - (d ? 1 : 0);
    // direction clavier : rampe (0 → plein en 0,15 s), retour immédiat
    if (cible === 0) this.directionClavier = 0;
    else if (cible * this.directionClavier < 0) this.directionClavier = 0;
    else this.directionClavier += Math.sign(cible) * Math.min(Math.abs(cible - this.directionClavier), dt / 0.15);
    let entree: InputState = {
      gaz: this.touche(TOUCHES.gaz) ? 1 : 0,
      frein: this.touche(TOUCHES.frein) ? 1 : 0,
      direction: this.directionClavier,
    };
    const gp = this.manette();
    if (gp) {
      const x = gp.axes[0] ?? 0;
      const ax = Math.abs(x);
      const stick = ax < ZONE_MORTE ? 0 : -Math.sign(x) * Math.pow((ax - ZONE_MORTE) / (1 - ZONE_MORTE), 1.6);
      const croix = (gp.buttons[14]?.pressed ? 1 : 0) - (gp.buttons[15]?.pressed ? 1 : 0);
      const gaz = Math.max(gp.buttons[7]?.value ?? 0, gp.buttons[0]?.pressed ? 1 : 0);
      const frein = Math.max(gp.buttons[6]?.value ?? 0, gp.buttons[2]?.pressed ? 1 : 0);
      const dir = stick !== 0 ? stick : croix;
      if (gaz > 0.05 || frein > 0.05 || dir !== 0) this.manetteActive = true;
      if (this.manetteActive) {
        entree = {
          gaz: Math.max(entree.gaz, gaz > 0.05 ? gaz : 0),
          frein: Math.max(entree.frein, frein > 0.05 ? frein : 0),
          direction: entree.direction !== 0 ? entree.direction : dir,
        };
      }
    }
    return entree;
  }

  /** Actions ponctuelles depuis le dernier appel. */
  actions(): Actions {
    const a: Actions = { pause: false, camera: false, replacer: false, recommencer: false };
    for (const k of this.appuis) {
      if (TOUCHES.pause.includes(k)) a.pause = true;
      if (TOUCHES.camera.includes(k)) a.camera = true;
      if (TOUCHES.replacer.includes(k)) a.replacer = true;
      if (TOUCHES.recommencer.includes(k)) a.recommencer = true;
    }
    this.appuis.clear();
    const gp = this.manette();
    if (gp) {
      const b = gp.buttons.map((x) => x.pressed);
      const front = (i: number) => b[i] && !this.manettePrec[i];
      if (front(9)) a.pause = true;
      if (front(3)) a.camera = true;
      if (front(1)) a.replacer = true;
      if (front(8)) a.recommencer = true;
      this.manettePrec = b;
    }
    return a;
  }

  /** Vide les appuis en attente (changement d'écran). */
  vider(): void {
    this.appuis.clear();
    this.bas.clear();
  }
}
