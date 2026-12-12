/**
 * Layout « Studio » (layout-aksis.jpeg) et calcul des réglages d'incrustation ATEM.
 *
 * Les zones sont exprimées en pixels sur une scène de référence 1920×1080.
 * Le CSS du layout (styles.css, section « Layout Studio ») reprend les mêmes
 * proportions : en cas de changement ici, adapter les pistes de la grille là-bas.
 */

export const STAGE = { w: 1920, h: 1080 };

/** `fit` : l'image entière tient dans la zone. `fill` : la zone est remplie, l'image est recadrée. */
export const ZONES = {
  diapo: { x: 16, y: 16, w: 1392, h: 846, label: "Diapo", mode: "fit" },
  camera: { x: 1424, y: 16, w: 480, h: 846, label: "Caméra", mode: "fill" },
  traduction: { x: 16, y: 878, w: 1888, h: 186, label: "Traduction", mode: "fit" },
};

/**
 * Marge (px de la scène) entre le cadre gris et l'image incrustée : l'incrustation
 * ne recouvre ni la bordure, ni les coins arrondis du cadre dessiné par le PC Traduction.
 */
export const INSET = 14;

export function innerZone(zone, inset = INSET) {
  return { x: zone.x + inset, y: zone.y + inset, w: zone.w - 2 * inset, h: zone.h - 2 * inset };
}

/**
 * Fenêtre d'une key « Pattern » (motif rectangulaire, sans mise à l'échelle) dans `zone`.
 * La position est donnée en fraction de l'écran ; Size et Symmetry sont des valeurs de
 * départ à affiner en visant le cadre gris (la correspondance exacte dépend du firmware).
 */
export function patternBox(zone, stage = STAGE) {
  const inner = innerZone(zone);
  const w = inner.w / stage.w;
  const h = inner.h / stage.h;
  const centerX = (inner.x + inner.w / 2) / stage.w;
  const centerY = (inner.y + inner.h / 2) / stage.h;
  return {
    widthPct: round2(w * 100),
    heightPct: round2(h * 100),
    centerX: Math.round(centerX * 1000) / 1000,
    centerYFromTop: Math.round(centerY * 1000) / 1000,
    centerYFromBottom: Math.round((1 - centerY) * 1000) / 1000,
    sizePct: round2(Math.max(w, h) * 100),
    symmetryPct: round2((Math.min(w, h) / Math.max(w, h)) * 100),
    px: { x: inner.x, y: inner.y, w: inner.w, h: inner.h },
  };
}

// Le DVE de l'ATEM place le centre de l'image sur une grille de 32 × 18 unités
// (X de −16 à +16, Y de −9 à +9, Y positif vers le haut).
const UNITS = { x: 32, y: 18 };

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Réglages DVE (taille, position, recadrage) pour qu'une source plein cadre 16:9
 * occupe `zone` à l'écran.
 * @param {{x:number,y:number,w:number,h:number}} zone  en pixels sur `stage`
 * @param {"fit"|"fill"} mode
 */
export function atemBox(zone, mode = "fit", stage = STAGE) {
  const zoneW = zone.w / stage.w;
  const zoneH = zone.h / stage.h;
  const scale = mode === "fill" ? Math.max(zoneW, zoneH) : Math.min(zoneW, zoneH);

  // Part de l'image source qui reste visible dans la zone (1 = tout).
  const visibleW = Math.min(1, zoneW / scale);
  const visibleH = Math.min(1, zoneH / scale);

  const centerX = (zone.x + zone.w / 2) / stage.w;
  const centerY = (zone.y + zone.h / 2) / stage.h;

  return {
    sizePct: round2(scale * 100),
    x: round2((centerX - 0.5) * UNITS.x),
    y: round2((0.5 - centerY) * UNITS.y),
    // Recadrage par côté, en % de l'image source.
    cropSidePct: round2(((1 - visibleW) / 2) * 100),
    cropTopBottomPct: round2(((1 - visibleH) / 2) * 100),
    // Surface réellement occupée, en pixels de `stage`.
    visiblePx: { w: Math.round(visibleW * scale * stage.w), h: Math.round(visibleH * scale * stage.h) },
  };
}
