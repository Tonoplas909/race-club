/**
 * Tracé d'un circuit décrit comme un plan : une boucle de coins reliés par des lignes droites, chaque coin arrondi
 * par un virage de rayon constant (`[x, y, rayon]`). C'est la façon la plus simple de dessiner un vrai circuit :
 * des lignes droites franches et des virages typés (épingle de 12 m, courbe rapide de 200 m…).
 *
 * Coordonnées du plan : x vers la droite, y vers le haut, comme le plan affiché en course (vu du ciel, nord en haut).
 * Dans le monde 3D, la droite du plan est −x et le haut est +z.
 *
 * La ligne d'arrivée est au milieu de la ligne droite qui mène au premier coin.
 */

/** Un coin du plan : position (m) et rayon du virage qui l'arrondit (m). */
export type Coin = [x: number, y: number, rayon: number];

/** Pas d'échantillonnage (m) : la spline de la piste lisse ensuite entre ces points. */
const PAS = 6;

export interface Trace {
  /** points dans le monde (x, z), départ sur la ligne d'arrivée */
  points: [number, number][];
}

export function tracer(coins: Coin[]): Trace {
  const n = coins.length;
  if (n < 3) throw new Error('Il faut au moins trois coins');
  const P = (i: number) => coins[((i % n) + n) % n];
  // pour chaque coin : début et fin de l'arc, centre, angles
  const arcs = coins.map((c, i) => {
    const a = P(i - 1), b = P(i + 1);
    const l1 = Math.hypot(c[0] - a[0], c[1] - a[1]), l2 = Math.hypot(b[0] - c[0], b[1] - c[1]);
    const u1 = [(c[0] - a[0]) / l1, (c[1] - a[1]) / l1], u2 = [(b[0] - c[0]) / l2, (b[1] - c[1]) / l2];
    const croix = u1[0] * u2[1] - u1[1] * u2[0];
    const theta = Math.atan2(croix, u1[0] * u2[0] + u1[1] * u2[1]); // + = à gauche (sens trigonométrique)
    const t = c[2] * Math.tan(Math.abs(theta) / 2);
    return { c, u1, u2, theta, t, l1, l2 };
  });
  // les arrondis doivent tenir dans les lignes droites
  arcs.forEach((arc, i) => {
    const suivant = arcs[(i + 1) % n];
    if (arc.t + suivant.t > arc.l2 + 1e-6) {
      throw new Error(`Coins ${i} et ${(i + 1) % n} trop proches pour leurs rayons (${(arc.t + suivant.t).toFixed(0)} m pour ${arc.l2.toFixed(0)} m)`);
    }
  });
  const plan: [number, number][] = [];
  const ligne = (x0: number, y0: number, x1: number, y1: number) => {
    const L = Math.hypot(x1 - x0, y1 - y0);
    const k = Math.max(1, Math.round(L / PAS));
    for (let j = 1; j <= k; j++) plan.push([x0 + ((x1 - x0) * j) / k, y0 + ((y1 - y0) * j) / k]);
  };
  // départ : milieu de la ligne droite qui arrive au coin 0
  const dernier = arcs[n - 1], premier = arcs[0];
  const finDernier = [dernier.c[0] + dernier.u2[0] * dernier.t, dernier.c[1] + dernier.u2[1] * dernier.t];
  const debutPremier = [premier.c[0] - premier.u1[0] * premier.t, premier.c[1] - premier.u1[1] * premier.t];
  const depart: [number, number] = [(finDernier[0] + debutPremier[0]) / 2, (finDernier[1] + debutPremier[1]) / 2];
  plan.push(depart);
  let x = depart[0], y = depart[1];
  for (let i = 0; i <= n; i++) {
    const arc = arcs[i % n];
    const [cx, cy, r] = arc.c;
    const debut = [cx - arc.u1[0] * arc.t, cy - arc.u1[1] * arc.t];
    if (i === n) {
      // dernière ligne droite : jusqu'au point de départ
      ligne(x, y, depart[0], depart[1]);
      plan.pop();
      break;
    }
    ligne(x, y, debut[0], debut[1]);
    // arc : centre à gauche (virage à gauche) ou à droite de la direction d'arrivée
    const s = Math.sign(arc.theta) || 1;
    const nx = -arc.u1[1] * s, ny = arc.u1[0] * s;
    const ox = debut[0] + nx * r, oy = debut[1] + ny * r;
    const a0 = Math.atan2(debut[1] - oy, debut[0] - ox);
    const k = Math.max(2, Math.round((Math.abs(arc.theta) * r) / PAS));
    for (let j = 1; j <= k; j++) {
      const a = a0 + (arc.theta * j) / k;
      plan.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]);
    }
    [x, y] = plan[plan.length - 1];
  }
  // dédoublonnage des points confondus, passage au monde : x monde = −x plan, z = y plan
  const points: [number, number][] = [];
  for (const p of plan) {
    const q: [number, number] = [-p[0], p[1]];
    const prec = points[points.length - 1];
    if (!prec || Math.hypot(q[0] - prec[0], q[1] - prec[1]) > 0.5) points.push(q);
  }
  return { points };
}
