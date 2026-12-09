/** Aperçu des circuits (SVG dans une page HTML) et contrôles : `npx vite-node tools/apercu-circuits.ts [fichier.html]`. */
import { writeFileSync } from 'node:fs';
import { CIRCUITS } from '../src/core/track/circuits';
import { buildPiste, LARGEUR_VIBREUR, type Piste } from '../src/core/track/piste';
import { verifierPiste } from '../src/core/track/verif';

function bord(p: Piste, d: (pt: Piste['points'][number]) => number): string {
  return p.points.map((pt) => { const k = d(pt); return `${(pt.x + pt.tz * k).toFixed(1)},${(-(pt.z - pt.tx * k)).toFixed(1)}`; }).join(' ');
}

let html = '<!doctype html><meta charset="utf-8"><body style="background:#223;color:#eee;font:14px sans-serif">';
for (const c of CIRCUITS) {
  const p = buildPiste(c);
  const v = verifierPiste(p);
  const xs = p.points.map((q) => q.x), zs = p.points.map((q) => -q.z);
  const m = 60, minX = Math.min(...xs) - m, maxX = Math.max(...xs) + m, minZ = Math.min(...zs) - m, maxZ = Math.max(...zs) + m;
  const w = p.largeur / 2;
  // miroir en x : même orientation que le plan du jeu (la droite de l'écran est −x)
  let svg = `<svg viewBox="${-maxX} ${minZ} ${maxX - minX} ${maxZ - minZ}" width="${Math.min(900, (maxX - minX) * 1.2)}" style="background:#3d6b30"><g transform="scale(-1,1)">`;
  svg += `<polygon points="${bord(p, (q) => w + q.degagementG)}" fill="none" stroke="#ddd" stroke-width="2"/>`;
  svg += `<polygon points="${bord(p, (q) => -(w + q.degagementD))}" fill="none" stroke="#ddd" stroke-width="2"/>`;
  for (const q of p.points) {
    if (q.gravierG) svg += `<circle cx="${q.x + q.tz * (w + 8)}" cy="${-(q.z - q.tx * (w + 8))}" r="5" fill="#d8c48f"/>`;
    if (q.gravierD) svg += `<circle cx="${q.x - q.tz * (w + 8)}" cy="${-(q.z + q.tx * (w + 8))}" r="5" fill="#d8c48f"/>`;
  }
  svg += `<polygon points="${bord(p, () => 0)}" fill="none" stroke="#555" stroke-width="${p.largeur}" stroke-linejoin="round"/>`;
  for (const q of p.points) if (q.vibreurG) svg += `<circle cx="${q.x + q.tz * (w + LARGEUR_VIBREUR / 2)}" cy="${-(q.z - q.tx * (w + LARGEUR_VIBREUR / 2))}" r="1.2" fill="#e33"/><circle cx="${q.x - q.tz * (w + LARGEUR_VIBREUR / 2)}" cy="${-(q.z + q.tx * (w + LARGEUR_VIBREUR / 2))}" r="1.2" fill="#e33"/>`;
  const p0 = p.points[0];
  svg += `<circle cx="${p0.x}" cy="${-p0.z}" r="8" fill="#fff"/><line x1="${p0.x}" y1="${-p0.z}" x2="${p0.x + p0.tx * 40}" y2="${-(p0.z + p0.tz * 40)}" stroke="#fff" stroke-width="3"/>`;
  for (const o of v.chevauchements) svg += `<line x1="${p.points[o.a].x}" y1="${-p.points[o.a].z}" x2="${p.points[o.b].x}" y2="${-p.points[o.b].z}" stroke="#f0f" stroke-width="2"/>`;
  svg += '</g></svg>';
  html += `<h2>${c.nom}</h2><p>${v.longueur.toFixed(0)} m · rayon min ${v.rayonMin.toFixed(0)} m · chevauchements ${v.chevauchements.length}</p>${svg}`;
  console.log(c.id, `${v.longueur.toFixed(0)} m`, `rayon min ${v.rayonMin.toFixed(1)} m`, `chevauchements ${v.chevauchements.length}`);
}
const fichier = process.argv[2] ?? 'apercu-circuits.html';
writeFileSync(fichier, html);
console.log('→', fichier);
