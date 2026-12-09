import { describe, it, expect } from 'vitest';
import { createCarState, stepCar } from '../src/core/physics/car';
import { CARS, ORDRE_VOITURES } from '../src/core/physics/cars';
import { AIDES_DEFAUT, type Aides, type CarState, type VoitureId } from '../src/core/physics/types';
import type { InputState } from '../src/core/input';

const DT = 1 / 120;
const KMH = 3.6;

function rouler(id: VoitureId, entree: (c: CarState, t: number) => InputState | null, aides: Aides = AIDES_DEFAUT, car = createCarState(0, 0, 0), max = 120) {
  const params = CARS[id];
  let t = 0;
  for (; t < max; t += DT) {
    const i = entree(car, t);
    if (!i) break;
    stepCar(car, i, { params, aides, surface: 'piste' }, DT);
  }
  return { car, t };
}

function lancee(id: VoitureId, kmh: number): CarState {
  const c = createCarState(0, 0, 0);
  c.vz = kmh / KMH; c.speed = c.vLong = c.vz;
  c.gear = CARS[id].gears;
  return c;
}

describe('voitures de course', () => {
  it('0 à 100 km/h : la Formule devant la GT, devant la Tourisme', () => {
    const temps = ORDRE_VOITURES.map((id) => rouler(id, (c) => (c.speed * KMH < 100 ? { gaz: 1, frein: 0, direction: 0 } : null)).t);
    console.log('0-100 (s)', ORDRE_VOITURES.map((id, i) => `${id} ${temps[i].toFixed(2)}`).join(' · '));
    expect(temps[0]).toBeGreaterThan(4); expect(temps[0]).toBeLessThan(7.5);
    expect(temps[1]).toBeLessThan(temps[0]);
    expect(temps[2]).toBeLessThan(temps[1] + 0.3);
    expect(temps[2]).toBeGreaterThan(2);
  });

  it('vitesse de pointe proche de la fiche', () => {
    for (const id of ORDRE_VOITURES) {
      const { car } = rouler(id, () => ({ gaz: 1, frein: 0, direction: 0 }), AIDES_DEFAUT, createCarState(0, 0, 0), 90);
      const vmax = CARS[id].maxSpeed * KMH;
      console.log('pointe', id, (car.speed * KMH).toFixed(0), '/', vmax.toFixed(0), 'rapport', car.gear);
      expect(car.speed * KMH).toBeGreaterThan(vmax * 0.9);
      expect(car.speed * KMH).toBeLessThan(vmax * 1.01);
    }
  });

  it('freinage de 200 à 0 : la Formule s\'arrête le plus court', () => {
    const d = ORDRE_VOITURES.map((id) => {
      const { car } = rouler(id, (c) => (c.vLong > 0.5 ? { gaz: 0, frein: 1, direction: 0 } : null), AIDES_DEFAUT, lancee(id, 200));
      return car.z;
    });
    console.log('freinage 200-0 (m)', d.map((x) => x.toFixed(0)).join(' · '));
    expect(d[2]).toBeLessThan(d[1]);
    expect(d[1]).toBeLessThan(d[0]);
    expect(d[2]).toBeGreaterThan(50);
    expect(d[0]).toBeLessThan(200);
  });

  it('sans ABS, un freinage à fond bloque les roues et allonge la distance', () => {
    const sans = { ...AIDES_DEFAUT, abs: false };
    const avec = rouler('gt', (c) => (c.vLong > 0.5 ? { gaz: 0, frein: 1, direction: 0 } : null), AIDES_DEFAUT, lancee('gt', 150)).car.z;
    let bloque = false;
    const sansAbs = rouler('gt', (c) => { if (c.glisse > 0.9) bloque = true; return c.vLong > 0.5 ? { gaz: 0, frein: 1, direction: 0 } : null; }, sans, lancee('gt', 150)).car.z;
    expect(bloque).toBe(true);
    expect(sansAbs).toBeGreaterThan(avec);
  });

  it('l\'appui donne plus de grip latéral à haute vitesse à la Formule qu\'à la GT', () => {
    // virage tenu à 200 km/h, braquage plein : accélération latérale stabilisée
    const lat = (['gt', 'formule'] as VoitureId[]).map((id) => {
      let maxAy = 0;
      rouler(id, (c, t) => {
        if (t > 3) return null;
        if (t > 1.5) maxAy = Math.max(maxAy, Math.abs(c.ay));
        return { gaz: c.speed * KMH < 200 ? 0.6 : 0.2, frein: 0, direction: 1 };
      }, AIDES_DEFAUT, lancee(id, 200));
      return maxAy / 9.81;
    });
    console.log('g latéraux à 200 km/h', lat.map((x) => x.toFixed(2)).join(' · '));
    expect(lat[1]).toBeGreaterThan(lat[0] * 1.2);
  });

  it('avec les aides, une GT plein gaz en virage serré ne part pas en tête-à-queue', () => {
    for (const id of ORDRE_VOITURES) {
      let pire = 0;
      rouler(id, (c, t) => {
        if (t > 8) return null;
        if (c.speed > 12) pire = Math.max(pire, Math.abs(c.beta));
        return { gaz: 1, frein: 0, direction: t > 1 ? 1 : 0 };
      });
      console.log('dérive max', id, (pire * 180 / Math.PI).toFixed(1), '°');
      expect(pire).toBeLessThan(25 * Math.PI / 180);
    }
  });

  it('sans antipatinage ni stabilité, la GT peut partir en travers plein gaz', () => {
    const libre: Aides = { abs: true, antipatinage: false, stabilite: false };
    let pire = 0;
    rouler('gt', (c, t) => {
      if (t > 6) return null;
      pire = Math.max(pire, Math.abs(c.beta));
      return { gaz: 1, frein: 0, direction: t > 0.8 ? 1 : 0 };
    }, libre);
    console.log('GT libre : dérive max', (pire * 180 / Math.PI).toFixed(1), '°');
    expect(pire).toBeGreaterThan(15 * Math.PI / 180);
  });
});
