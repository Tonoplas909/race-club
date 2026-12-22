import { describe, it, expect } from 'vitest';
import { CIRCUITS } from '../src/core/track/circuits';
import { barriere, buildPiste, projeter } from '../src/core/track/piste';
import { rng } from '../src/core/math';
import { emprise, placerReliefs, rayonSol, RELIEFS } from '../src/game/decor';

describe('décor', () => {
  for (const def of CIRCUITS) {
    it(`${def.nom} : les reliefs restent loin de la piste`, () => {
      const piste = buildPiste(def);
      const e = emprise(piste);
      let pire = Infinity;
      for (let graine = 1; graine <= 30; graine++) {
        for (const b of placerReliefs(piste, e, rng(graine), RELIEFS[def.ambiance.theme])) {
          const pr = projeter(piste, b.x, b.z);
          pire = Math.min(pire, Math.abs(pr.d) - barriere(piste, pr) - rayonSol(b));
        }
      }
      // au moins 80 m entre le pied d'un relief et les barrières
      expect(pire).toBeGreaterThanOrEqual(80);
    });
  }
});
