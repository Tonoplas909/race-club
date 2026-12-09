/**
 * Caméra personnalisée : réglages (sauvegardés) et panneau de curseurs, partagé par le menu pause et les paramètres
 * du menu principal.
 */

/** Caméras, dans l'ordre de la touche C ; la dernière est la caméra personnalisée. */
export const CAMERAS = ['Poursuite', 'Proche', 'Cockpit', 'Hélico', 'Personnalisée'];
export const CAMERA_PERSO = CAMERAS.length - 1;

export interface ReglagesCamera {
  /** recul derrière la voiture (m) */
  distance: number;
  /** hauteur de la caméra (m) */
  hauteur: number;
  /** hauteur du point visé devant la voiture (m) : plus bas, on regarde la piste ; plus haut, l'horizon */
  regard: number;
  /** champ de vision à l'arrêt (degrés, vertical) */
  champ: number;
  /** 0 : caméra rigide, collée à la voiture ; 1 : caméra souple, qui traîne dans les virages */
  souplesse: number;
  /** le champ de vision s'élargit avec la vitesse */
  effetVitesse: boolean;
}

/** Réglages de départ : ceux de la caméra Poursuite. */
export const CAMERA_PERSO_DEFAUT: ReglagesCamera = { distance: 6.8, hauteur: 2.3, regard: 0.9, champ: 60, souplesse: 0.5, effetVitesse: true };

type CleCurseur = Exclude<keyof ReglagesCamera, 'effetVitesse'>;

const CURSEURS: { cle: CleCurseur; nom: string; min: number; max: number; pas: number; texte: (v: number) => string }[] = [
  { cle: 'distance', nom: 'Distance', min: 2.5, max: 16, pas: 0.1, texte: (v) => `${v.toFixed(1)} m` },
  { cle: 'hauteur', nom: 'Hauteur', min: 0.6, max: 9, pas: 0.1, texte: (v) => `${v.toFixed(1)} m` },
  { cle: 'regard', nom: 'Regard', min: -1, max: 3, pas: 0.1, texte: (v) => (v < 0.5 ? 'vers la piste' : v > 1.6 ? 'vers l\'horizon' : 'droit devant') },
  { cle: 'champ', nom: 'Champ', min: 40, max: 95, pas: 1, texte: (v) => `${v.toFixed(0)}°` },
  { cle: 'souplesse', nom: 'Souplesse', min: 0, max: 1, pas: 0.05, texte: (v) => (v < 0.2 ? 'rigide' : v > 0.75 ? 'très souple' : `${Math.round(v * 100)} %`) },
];

/** Complète des réglages lus dans une sauvegarde (champs manquants ou hors bornes). */
export function reglagesValides(r: Partial<ReglagesCamera> | undefined): ReglagesCamera {
  const res = { ...CAMERA_PERSO_DEFAUT, ...(r ?? {}) };
  for (const c of CURSEURS) {
    const v = Number(res[c.cle]);
    res[c.cle] = Number.isFinite(v) ? Math.min(c.max, Math.max(c.min, v)) : CAMERA_PERSO_DEFAUT[c.cle];
  }
  res.effetVitesse = res.effetVitesse !== false;
  return res;
}

/**
 * Panneau de réglage. Modifie `r` en place ; `change(fini)` est appelé à chaque mouvement de curseur (`fini` vrai
 * quand le curseur est relâché : c'est le moment d'enregistrer).
 */
export function panneauCamera(r: ReglagesCamera, change: (fini: boolean) => void): HTMLElement {
  const d = document.createElement('div');
  d.className = 'reglages-camera';
  d.innerHTML = `
    ${CURSEURS.map((c) => `
      <label class="curseur">
        <span class="nom">${c.nom}</span>
        <input type="range" min="${c.min}" max="${c.max}" step="${c.pas}" data-cle="${c.cle}">
        <output data-sortie="${c.cle}"></output>
      </label>`).join('')}
    <label class="interrupteur">
      <input type="checkbox" data-cle="effetVitesse"><span class="bascule"></span>
      <span><b>Effet de vitesse</b><small>le champ s'élargit quand on accélère</small></span>
    </label>
    <button type="button" class="retablir">Rétablir les réglages de départ</button>`;
  const maj = () => {
    for (const c of CURSEURS) {
      d.querySelector<HTMLInputElement>(`input[data-cle="${c.cle}"]`)!.value = String(r[c.cle]);
      d.querySelector(`[data-sortie="${c.cle}"]`)!.textContent = c.texte(r[c.cle]);
    }
    d.querySelector<HTMLInputElement>('input[data-cle="effetVitesse"]')!.checked = r.effetVitesse;
  };
  const lire = (e: Event, fini: boolean) => {
    const i = e.target as HTMLInputElement;
    const cle = i.dataset.cle as keyof ReglagesCamera | undefined;
    if (!cle) return;
    e.stopPropagation();
    if (cle === 'effetVitesse') r.effetVitesse = i.checked;
    else r[cle] = Number(i.value);
    maj();
    change(fini);
  };
  d.addEventListener('input', (e) => lire(e, false));
  d.addEventListener('change', (e) => lire(e, true));
  d.querySelector('.retablir')!.addEventListener('click', (e) => {
    e.stopPropagation();
    Object.assign(r, CAMERA_PERSO_DEFAUT);
    maj();
    change(true);
  });
  // les flèches règlent les curseurs : elles ne doivent pas faire autre chose (menu, pilotage)
  const touchesCurseur = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];
  d.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).matches('input[type="range"]') && touchesCurseur.includes(e.code)) e.stopPropagation();
  });
  maj();
  return d;
}
