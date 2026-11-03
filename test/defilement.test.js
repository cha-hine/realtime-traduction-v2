import { test } from "node:test";
import assert from "node:assert/strict";
import { Defilement } from "../public/js/defilement.js";

const HEIGHT = 600; // hauteur de l'écran
const LINE = 100; // hauteur d'une phrase

/** Mesures pour n phrases de même hauteur empilées. */
const mesures = (n, { lastHeight = LINE } = {}) => ({
  height: HEIGHT,
  anchorTop: n >= 2 ? (n - 2) * LINE : 0,
  lastTop: (n - 1) * LINE,
  lastHeight,
});

/** Fait tourner le défilement pendant `ms` à `fps` images/s ; renvoie toutes les positions. */
function run(defilement, m, options, { ms = 5000, fps = 60 } = {}) {
  const frame = 1000 / fps;
  const frames = Math.round((ms * fps) / 1000); // compte entier : pas d'image en trop par arrondi
  const ys = [];
  for (let i = 0; i < frames; i++) ys.push(defilement.avancer(m, options, frame));
  return ys;
}

const OPTIONS = { speed: 1.2, catchUp: true };

test("s'arrête pile quand l'avant-dernière phrase atteint le haut, sans la dépasser", () => {
  const d = new Defilement(HEIGHT);
  const ys = run(d, mesures(3), OPTIONS, { ms: 20000 });
  assert.equal(ys.at(-1), -LINE);
  assert.ok(ys.every((y) => y >= -LINE));
});

test("ralenti avant l'arrêt : arrive quand même en un temps fini", () => {
  const d = new Defilement(-LINE + 0.5);
  const ys = run(d, mesures(3), OPTIONS, { ms: 1000 });
  assert.equal(ys.at(-1), -LINE);
  const arrival = ys.indexOf(-LINE);
  assert.ok(arrival >= 0 && arrival < 30, `arrivé à l'image ${arrival}`);
});

test("rattrapage : accélère quand la dernière phrase est sous l'écran, sans dépasser 14 px/image", () => {
  const d = new Defilement(0);
  const m = { height: HEIGHT, anchorTop: 4900, lastTop: 5000, lastHeight: LINE };
  const ys = run(d, m, OPTIONS, { ms: 2000 });
  const steps = ys.slice(1).map((y, i) => ys[i] - y);
  assert.ok(Math.max(...steps) <= 14);
  assert.ok(steps.at(-1) > 13, `vitesse finale ${steps.at(-1)}`);
});

test("rattrapage désactivé : s'arrête même si la dernière phrase dépasse de l'écran", () => {
  const d = new Defilement(HEIGHT);
  const ys = run(d, mesures(3, { lastHeight: 2000 }), { speed: 1.2, catchUp: false }, { ms: 20000 });
  assert.equal(ys.at(-1), -LINE);
});

test("vitesse 0 : le texte ne bouge pas", () => {
  const d = new Defilement(HEIGHT);
  const ys = run(d, mesures(3), { speed: 0, catchUp: false });
  assert.ok(ys.every((y) => y === HEIGHT));
});

test("une seule phrase : elle sert de repère et s'arrête en haut", () => {
  const d = new Defilement(HEIGHT);
  const ys = run(d, mesures(1), OPTIONS, { ms: 20000 });
  assert.equal(ys.at(-1), 0);
});

test("même distance parcourue en 1 s à 30, 60 et 144 images/s", () => {
  const far = { height: HEIGHT, anchorTop: 100000, lastTop: 100100, lastHeight: LINE };
  const distance = (fps) => {
    const d = new Defilement(0);
    return -run(d, far, { speed: 2, catchUp: false }, { ms: 1000, fps }).at(-1);
  };
  const ref = distance(60);
  for (const fps of [30, 144]) {
    const gap = Math.abs(distance(fps) - ref) / ref;
    assert.ok(gap < 0.02, `${fps} i/s : écart ${(gap * 100).toFixed(2)} %`);
  }
});

test("image très longue (onglet caché) : avance d'au plus 100 ms", () => {
  const d = new Defilement(10000);
  d.velocity = 2;
  const y = d.avancer(mesures(3), { speed: 2, catchUp: false }, 5000);
  assert.ok(10000 - y <= 2 * 6 + 1e-9);
});

test("decaler et repartir déplacent la position", () => {
  const d = new Defilement(HEIGHT);
  d.decaler(-40);
  assert.equal(d.y, HEIGHT - 40);
  d.repartir(800);
  assert.equal(d.y, 800);
});
