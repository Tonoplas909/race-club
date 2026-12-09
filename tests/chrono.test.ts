import { describe, it, expect } from 'vitest';
import { creerChrono, majChrono, ecart, formatTemps, type EvenementChrono } from '../src/core/race/chrono';

const L = 1200;
/** Fait rouler à vitesse constante de s0 sur `distance` m ; renvoie les événements. */
function rouler(c: ReturnType<typeof creerChrono>, t0: number, s0: number, distance: number, v: number, hors?: (s: number) => boolean) {
  const ev: EvenementChrono[] = [];
  const dt = 0.05;
  let t = t0;
  for (let d = 0; d <= distance; d += v * dt, t += dt) {
    const s = (s0 + d) % L;
    ev.push(...majChrono(c, t, s, hors ? hors(s) : false));
  }
  return { ev, t };
}

describe('chronométrage', () => {
  it('tour lancé : départ au premier passage, puis un tour complet', () => {
    const c = creerChrono(L);
    const { ev } = rouler(c, 0, L - 100, 100 + L + 20, 40);
    expect(ev[0].type).toBe('depart');
    const tour = ev.find((e) => e.type === 'tour');
    expect(tour && tour.type === 'tour' && Math.abs(tour.temps - L / 40) < 0.1).toBe(true);
    expect(ev.filter((e) => e.type === 'secteur')).toHaveLength(2);
    expect(c.meilleur).not.toBeNull();
  });

  it('sortir des limites invalide le tour, qui ne devient pas le meilleur', () => {
    const c = creerChrono(L);
    const { ev } = rouler(c, 0, L - 50, 50 + L + 10, 40, (s) => s > 500 && s < 520);
    expect(ev.some((e) => e.type === 'invalide')).toBe(true);
    const tour = ev.find((e) => e.type === 'tour');
    expect(tour?.type === 'tour' && !tour.valide).toBe(true);
    expect(c.meilleur).toBeNull();
  });

  it('un raccourci (sans les points de passage) ne compte pas', () => {
    const c = creerChrono(L);
    rouler(c, 0, L - 50, 60, 40);
    // téléportation juste avant la ligne
    majChrono(c, 10, L - 5, false);
    const ev = majChrono(c, 10.2, 3, false);
    expect(ev.some((e) => e.type === 'tour')).toBe(false);
  });

  it('écart en direct avec le meilleur tour', () => {
    const c = creerChrono(L);
    const r1 = rouler(c, 0, L - 50, 50 + L + 5, 40);
    // deuxième tour plus lent
    let t = r1.t;
    let dernierEcart = 0;
    for (let d = 5; d < 600; d += 1.5, t += 0.05) {
      majChrono(c, t, d, false);
      dernierEcart = ecart(c, t, d) ?? NaN;
    }
    expect(dernierEcart).toBeGreaterThan(0);
  });

  it('format', () => {
    expect(formatTemps(83.4567)).toBe('1:23.457');
    expect(formatTemps(null)).toBe('–:––.–––');
  });
});
