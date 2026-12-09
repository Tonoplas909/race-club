import { describe, it, expect } from 'vitest';
import { CIRCUITS } from '../src/core/track/circuits';
import { buildPiste, projeter, surfaceA, poseA } from '../src/core/track/piste';
import { verifierPiste } from '../src/core/track/verif';

describe('circuits', () => {
  for (const def of CIRCUITS) {
    it(`${def.nom} : tracé valide`, () => {
      const p = buildPiste(def);
      const v = verifierPiste(p);
      expect(v.chevauchements).toEqual([]);
      expect(v.rayonMin).toBeGreaterThan(15);
      expect(p.longueur).toBeGreaterThan(1500);
    });
  }

  it('projection : centre, côtés et surfaces', () => {
    const p = buildPiste(CIRCUITS[0]);
    for (const s of [0, 333, 777, 1234]) {
      const c = poseA(p, s);
      const pr = projeter(p, c.x, c.z);
      expect(Math.abs(pr.s - s)).toBeLessThan(1);
      expect(Math.abs(pr.d)).toBeLessThan(0.1);
      expect(surfaceA(p, pr)).toBe('piste');
      const g = poseA(p, s, 5);
      expect(projeter(p, g.x, g.z, pr.i).d).toBeCloseTo(5, 0);
      const loin = poseA(p, s, -(p.largeur / 2 + 6));
      expect(['herbe', 'gravier']).toContain(surfaceA(p, projeter(p, loin.x, loin.z)));
    }
  });
});
