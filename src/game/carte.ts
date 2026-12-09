import type { Piste } from '../core/track/piste';

/**
 * Plan du circuit vu du ciel (nord en haut) : la droite de l'écran est −x dans le monde (voir la caméra de dessus).
 */
export function carteSvg(piste: Piste, epaisseur = 10, classe = ''): { svg: SVGSVGElement; point: (x: number, z: number) => [number, number] } {
  const P = piste.points;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of P) { minX = Math.min(minX, -p.x); maxX = Math.max(maxX, -p.x); minY = Math.min(minY, -p.z); maxY = Math.max(maxY, -p.z); }
  const m = 40;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `${minX - m} ${minY - m} ${maxX - minX + 2 * m} ${maxY - minY + 2 * m}`);
  if (classe) svg.setAttribute('class', classe);
  const d = P.map((p, i) => `${i ? 'L' : 'M'}${(-p.x).toFixed(1)} ${(-p.z).toFixed(1)}`).join(' ') + 'Z';
  const chemin = document.createElementNS(ns, 'path');
  chemin.setAttribute('d', d);
  chemin.setAttribute('class', 'carte-piste');
  chemin.setAttribute('stroke-width', String(epaisseur));
  svg.appendChild(chemin);
  // ligne d'arrivée
  const p0 = P[0];
  const ligne = document.createElementNS(ns, 'line');
  const k = epaisseur * 1.4;
  ligne.setAttribute('x1', String(-(p0.x + p0.tz * k))); ligne.setAttribute('y1', String(-(p0.z - p0.tx * k)));
  ligne.setAttribute('x2', String(-(p0.x - p0.tz * k))); ligne.setAttribute('y2', String(-(p0.z + p0.tx * k)));
  ligne.setAttribute('class', 'carte-ligne');
  ligne.setAttribute('stroke-width', String(epaisseur * 0.6));
  svg.appendChild(ligne);
  return { svg, point: (x, z) => [-x, -z] };
}
