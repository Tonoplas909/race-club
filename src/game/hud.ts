import type { CarParams, CarState, Aides } from '../core/physics/types';
import type { Piste } from '../core/track/piste';
import { formatEcart, formatTemps, tempsTour, ecart, type Chrono } from '../core/race/chrono';
import { carteSvg } from './carte';

/** Interface de course : chrono et secteurs, écart, liste des tours, plan, vitesse, rapport, compte-tours, aides. */

function el<K extends keyof HTMLElementTagNameMap>(tag: K, classe: string, parent?: HTMLElement, texte?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  parent?.appendChild(e);
  return e;
}

export class Hud {
  readonly racine: HTMLDivElement;
  private tour: HTMLDivElement;
  private temps: HTMLDivElement;
  private ecartEl: HTMLDivElement;
  private secteurs: HTMLSpanElement[];
  private meilleur: HTMLSpanElement;
  private tours: HTMLOListElement;
  private vitesse: HTMLDivElement;
  private rapport: HTMLDivElement;
  private rpm: HTMLDivElement;
  private leds: HTMLSpanElement[];
  private aides: Record<'abs' | 'tc' | 'esp', HTMLSpanElement>;
  private message: HTMLDivElement;
  private finMessage = 0;
  private point: SVGCircleElement;
  private fantome: SVGCircleElement;
  private proj: (x: number, z: number) => [number, number];

  constructor(parent: HTMLElement, piste: Piste, private params: CarParams, aidesActives: Aides) {
    this.racine = el('div', 'hud', parent);
    const chrono = el('div', 'hud-chrono', this.racine);
    this.tour = el('div', 'hud-tour', chrono, 'Tour de lancement');
    this.temps = el('div', 'hud-temps', chrono, formatTemps(0));
    this.ecartEl = el('div', 'hud-ecart', chrono);
    const sect = el('div', 'hud-secteurs', chrono);
    this.secteurs = [0, 1, 2].map((i) => el('span', 'secteur', sect, `S${i + 1}`));
    const m = el('div', 'hud-meilleur', chrono);
    el('span', 'etiquette', m, 'Meilleur');
    this.meilleur = el('span', 'valeur', m, formatTemps(null));
    this.tours = el('ol', 'hud-tours', chrono);

    const carte = el('div', 'hud-carte', this.racine);
    const { svg, point } = carteSvg(piste, 14);
    this.proj = point;
    const ns = 'http://www.w3.org/2000/svg';
    this.fantome = document.createElementNS(ns, 'circle');
    this.fantome.setAttribute('r', '16');
    this.fantome.setAttribute('class', 'carte-fantome');
    this.point = document.createElementNS(ns, 'circle');
    this.point.setAttribute('r', '20');
    this.point.setAttribute('class', 'carte-joueur');
    svg.append(this.fantome, this.point);
    carte.appendChild(svg);

    const comp = el('div', 'hud-compteur', this.racine);
    this.rapport = el('div', 'hud-rapport', comp, 'N');
    const v = el('div', 'hud-vitesse-bloc', comp);
    this.vitesse = el('div', 'hud-vitesse', v, '0');
    el('div', 'hud-unite', v, 'km/h');
    const ledBloc = el('div', 'hud-leds', comp);
    this.leds = Array.from({ length: 10 }, () => el('span', 'led', ledBloc));
    const barre = el('div', 'hud-rpm', comp);
    this.rpm = el('div', 'hud-rpm-niveau', barre);
    const aidesBloc = el('div', 'hud-aides', comp);
    this.aides = {
      abs: el('span', 'aide' + (aidesActives.abs ? '' : ' coupee'), aidesBloc, 'ABS'),
      tc: el('span', 'aide' + (aidesActives.antipatinage ? '' : ' coupee'), aidesBloc, 'TC'),
      esp: el('span', 'aide' + (aidesActives.stabilite ? '' : ' coupee'), aidesBloc, 'ESP'),
    };
    this.message = el('div', 'hud-message', this.racine);
    el('div', 'hud-aide-touches', this.racine, 'Échap : pause · C : caméra · R : replacer');
  }

  afficherMessage(texte: string, classe = '', duree = 2.5): void {
    this.message.textContent = texte;
    this.message.className = `hud-message visible ${classe}`;
    this.finMessage = performance.now() + duree * 1000;
  }

  /** Secteur fermé : violet = meilleur de la session, vert = plus rapide que le record, jaune sinon. */
  secteur(numero: number, temps: number, meilleur: boolean): void {
    const s = this.secteurs[numero - 1];
    s.textContent = formatTemps(temps).replace(/^0:/, '');
    s.className = `secteur ${meilleur ? 'violet' : 'jaune'}`;
  }

  nouveauTour(): void {
    this.secteurs.forEach((s, i) => { s.textContent = `S${i + 1}`; s.className = 'secteur'; });
  }

  ajouterTour(numero: number, temps: number, valide: boolean, record: boolean): void {
    const li = document.createElement('li');
    li.className = !valide ? 'invalide' : record ? 'record' : '';
    li.innerHTML = `<span>T${numero}</span><span>${formatTemps(temps)}</span>`;
    this.tours.prepend(li);
    while (this.tours.children.length > 5) this.tours.lastChild?.remove();
  }

  maj(car: CarState, c: Chrono, t: number, s: number, fantome: [number, number] | null): void {
    this.tour.textContent = c.lance ? `Tour ${c.tours + 1}` : 'Tour de lancement';
    this.tour.classList.toggle('invalide', c.lance && !c.valide);
    if (c.lance && !c.valide) this.tour.textContent += ' · invalidé';
    this.temps.textContent = formatTemps(tempsTour(c, t));
    const e = ecart(c, t, s);
    if (e === null) { this.ecartEl.textContent = ''; this.ecartEl.className = 'hud-ecart'; }
    else { this.ecartEl.textContent = formatEcart(e); this.ecartEl.className = `hud-ecart ${e < 0 ? 'avance' : 'retard'}`; }
    this.meilleur.textContent = formatTemps(c.meilleur);

    const kmh = Math.round(Math.abs(car.vLong) * 3.6);
    this.vitesse.textContent = String(kmh);
    this.rapport.textContent = car.gear < 0 ? 'R' : car.speed < 0.5 && car.rpm < this.params.rpmIdle * 1.1 ? 'N' : String(car.gear);
    const r = Math.max(0, Math.min(1, (car.rpm - this.params.rpmIdle) / (this.params.rpmMax - this.params.rpmIdle)));
    this.rpm.style.transform = `scaleX(${r.toFixed(3)})`;
    const allumees = Math.round(Math.max(0, (r - 0.6) / 0.38) * this.leds.length);
    const clignote = r > 0.97 && Math.floor(t * 10) % 2 === 0;
    this.leds.forEach((l, i) => {
      l.className = 'led' + (clignote ? '' : i < allumees ? (i < 4 ? ' vert' : i < 7 ? ' rouge' : ' bleu') : '');
    });
    this.aides.abs.classList.toggle('active', car.absActif);
    this.aides.tc.classList.toggle('active', car.tcActif);
    this.aides.esp.classList.toggle('active', car.espActif);

    const [px, py] = this.proj(car.x, car.z);
    this.point.setAttribute('cx', px.toFixed(1));
    this.point.setAttribute('cy', py.toFixed(1));
    if (fantome) {
      const [fx, fy] = this.proj(fantome[0], fantome[1]);
      this.fantome.setAttribute('cx', fx.toFixed(1));
      this.fantome.setAttribute('cy', fy.toFixed(1));
      this.fantome.style.display = '';
    } else this.fantome.style.display = 'none';

    if (this.finMessage && performance.now() > this.finMessage) {
      this.message.className = 'hud-message';
      this.finMessage = 0;
    }
  }

  detruire(): void {
    this.racine.remove();
  }
}
