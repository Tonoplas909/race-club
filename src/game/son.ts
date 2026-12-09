import type { CarParams, CarState } from '../core/physics/types';

/**
 * Son de la voiture, synthétisé (Web Audio) : moteur (deux dents de scie filtrées qui suivent le régime),
 * crissement des pneus, grondement hors piste et chocs. Démarre au premier clic (règle des navigateurs).
 */
export class Son {
  private ctx: AudioContext | null = null;
  private maitre!: GainNode;
  private osc1!: OscillatorNode;
  private osc2!: OscillatorNode;
  private filtre!: BiquadFilterNode;
  private gainMoteur!: GainNode;
  private gainPneus!: GainNode;
  private gainSol!: GainNode;
  private bruit!: AudioBuffer;
  actif = true;

  demarrer(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.maitre = ctx.createGain();
    this.maitre.gain.value = this.actif ? 0.5 : 0;
    this.maitre.connect(ctx.destination);
    // bruit blanc partagé
    this.bruit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.filtre = ctx.createBiquadFilter();
    this.filtre.type = 'lowpass';
    this.filtre.Q.value = 4;
    this.gainMoteur = ctx.createGain();
    this.gainMoteur.gain.value = 0;
    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    this.osc1.connect(this.filtre);
    this.osc2.connect(g2).connect(this.filtre);
    this.filtre.connect(this.gainMoteur).connect(this.maitre);
    this.osc1.start();
    this.osc2.start();

    const pneus = this.boucleBruit();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1300;
    bp.Q.value = 6;
    this.gainPneus = ctx.createGain();
    this.gainPneus.gain.value = 0;
    pneus.connect(bp).connect(this.gainPneus).connect(this.maitre);

    const sol = this.boucleBruit();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    this.gainSol = ctx.createGain();
    this.gainSol.gain.value = 0;
    sol.connect(lp).connect(this.gainSol).connect(this.maitre);
  }

  private boucleBruit(): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.bruit;
    src.loop = true;
    src.start(0, Math.random() * 2);
    return src;
  }

  basculer(actif: boolean): void {
    this.actif = actif;
    if (this.ctx) this.maitre.gain.setTargetAtTime(actif ? 0.5 : 0, this.ctx.currentTime, 0.05);
  }

  /** Silence (pause, menu). */
  silence(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.gainMoteur.gain.setTargetAtTime(0, t, 0.05);
    this.gainPneus.gain.setTargetAtTime(0, t, 0.05);
    this.gainSol.gain.setTargetAtTime(0, t, 0.05);
  }

  maj(car: CarState, p: CarParams, gaz: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // moteur 4 temps : allumages par seconde = régime / 60 × cylindres / 2
    const cylindres = p.monoplace ? 6 : p.id === 'gt' ? 8 : 4;
    const f = (car.rpm / 60) * (cylindres / 2);
    this.osc1.frequency.setTargetAtTime(f, t, 0.02);
    this.osc2.frequency.setTargetAtTime(f / 2, t, 0.02);
    const charge = Math.max(0, gaz);
    this.filtre.frequency.setTargetAtTime(500 + charge * 2600 + (car.rpm / p.rpmMax) * 1200, t, 0.03);
    this.gainMoteur.gain.setTargetAtTime(0.07 + charge * 0.1, t, 0.05);
    const vit = Math.min(1, car.speed / 20);
    const surPiste = car.surface === 'piste' || car.surface === 'vibreur';
    this.gainPneus.gain.setTargetAtTime(surPiste ? car.glisse * vit * 0.22 : 0, t, 0.05);
    const sol = car.surface === 'gravier' ? 0.5 : car.surface === 'herbe' ? 0.25 : car.surface === 'vibreur' ? 0.18 : 0;
    this.gainSol.gain.setTargetAtTime(sol * vit, t, 0.05);
  }

  /** Choc contre une barrière, `force` en m/s de vitesse perdue. */
  choc(force: number): void {
    if (!this.ctx || force < 1) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.bruit;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const g = ctx.createGain();
    const v = Math.min(1, force / 15) * 0.8;
    g.gain.setValueAtTime(v, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    src.connect(lp).connect(g).connect(this.maitre);
    src.start();
    src.stop(ctx.currentTime + 0.4);
  }
}
