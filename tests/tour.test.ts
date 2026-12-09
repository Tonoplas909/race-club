import { describe, it, expect } from 'vitest';
import { createCarState, stepCar } from '../src/core/physics/car';
import { CARS, ORDRE_VOITURES } from '../src/core/physics/cars';
import { AIDES_DEFAUT } from '../src/core/physics/types';
import { CIRCUITS } from '../src/core/track/circuits';
import { buildPiste, poseA, projeter, surfaceA, barriere, LARGEUR_VIBREUR } from '../src/core/track/piste';
import { creerChrono, majChrono, formatTemps } from '../src/core/race/chrono';
import { pilote } from '../src/core/race/pilote';

const DT = 1 / 120;

describe('un tour complet au pilote automatique', () => {
  for (const def of CIRCUITS) {
    it(`${def.nom} : chaque voiture boucle un tour valide sans toucher les barrières`, () => {
      const piste = buildPiste(def);
      const temps: string[] = [];
      const parVoiture: number[] = [];
      for (const id of ORDRE_VOITURES) {
        const params = CARS[id];
        const pose = poseA(piste, -30);
        const car = createCarState(pose.x, pose.z, pose.cap);
        let proj = projeter(piste, car.x, car.z);
        const chrono = creerChrono(piste.longueur);
        let t = 0, chocs = 0, tour: number | null = null, valide = false;
        while (t < 400 && tour === null) {
          const entree = pilote(piste, params, car, proj);
          stepCar(car, entree, { params, aides: AIDES_DEFAUT, surface: surfaceA(piste, proj) }, DT);
          proj = projeter(piste, car.x, car.z, proj.i);
          if (Math.abs(proj.d) > barriere(piste, proj) - params.width / 2 - 0.2) chocs++;
          t += DT;
          const hors = Math.abs(proj.d) > piste.largeur / 2 + LARGEUR_VIBREUR + params.width / 2;
          for (const e of majChrono(chrono, t, proj.s, hors)) if (e.type === 'tour') { tour = e.temps; valide = e.valide; }
        }
        expect(tour, `${id} n'a pas bouclé de tour`).not.toBeNull();
        expect(valide, `${id} : tour invalide`).toBe(true);
        expect(chocs).toBe(0);
        temps.push(`${id} ${formatTemps(tour)}`);
        parVoiture.push(tour!);
      }
      console.log(def.id, temps.join(' · '));
      // la hiérarchie des classes est respectée
      expect(parVoiture[1]).toBeLessThan(parVoiture[0]);
      expect(parVoiture[2]).toBeLessThan(parVoiture[1]);
    });
  }
});
