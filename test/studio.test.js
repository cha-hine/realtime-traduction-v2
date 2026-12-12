import { test } from "node:test";
import assert from "node:assert/strict";
import { ZONES, STAGE, INSET, innerZone, atemBox, patternBox } from "../public/js/shared/studio.js";

test("une zone plein écran donne taille 100 %, position 0/0, aucun recadrage", () => {
  const box = atemBox({ x: 0, y: 0, w: STAGE.w, h: STAGE.h });
  assert.deepEqual(
    { s: box.sizePct, x: box.x, y: box.y, c: box.cropSidePct, t: box.cropTopBottomPct },
    { s: 100, x: 0, y: 0, c: 0, t: 0 },
  );
});

test("diapo (fit) : l'image entière tient, centrée à gauche et un peu au-dessus du milieu", () => {
  const box = atemBox(ZONES.diapo, "fit");
  assert.equal(box.sizePct, 72.5);
  assert.ok(box.x < 0, "à gauche du centre");
  assert.ok(box.y > 0, "au-dessus du centre");
  assert.equal(box.cropSidePct, 0);
  assert.equal(box.cropTopBottomPct, 0);
});

test("caméra (fill) : la zone portrait est remplie en recadrant les côtés", () => {
  const box = atemBox(ZONES.camera, "fill");
  assert.equal(box.sizePct, 78.33);
  assert.ok(box.x > 0, "à droite du centre");
  assert.ok(box.cropSidePct > 30 && box.cropSidePct < 35);
  assert.equal(box.cropTopBottomPct, 0);
  assert.equal(box.visiblePx.w, ZONES.camera.w);
  assert.equal(box.visiblePx.h, ZONES.camera.h);
});

test("les zones ne se chevauchent pas et restent dans la scène", () => {
  const list = Object.values(ZONES);
  for (const z of list) {
    assert.ok(z.x >= 0 && z.y >= 0 && z.x + z.w <= STAGE.w && z.y + z.h <= STAGE.h);
  }
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const separes = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
      assert.ok(separes, `${a.label} et ${b.label} se chevauchent`);
    }
  }
});

test("la zone intérieure laisse la marge du cadre vert de chaque côté", () => {
  const z = innerZone(ZONES.diapo);
  assert.equal(z.x, ZONES.diapo.x + INSET);
  assert.equal(z.w, ZONES.diapo.w - 2 * INSET);
  assert.equal(z.h, ZONES.diapo.h - 2 * INSET);
});

test("diapo dans la zone intérieure : taille 71,04 %, centre inchangé", () => {
  const box = atemBox(innerZone(ZONES.diapo), "fit");
  assert.equal(box.sizePct, 71.04);
  assert.equal(box.x, -4.13);
  assert.equal(box.y, 1.68);
});

test("fenêtre pattern de la caméra : à droite, plus haute que large", () => {
  const p = patternBox(ZONES.camera);
  assert.ok(p.centerX > 0.8 && p.centerX < 0.9);
  assert.ok(Math.abs(p.centerYFromTop + p.centerYFromBottom - 1) < 0.002);
  assert.ok(p.heightPct > p.widthPct);
  assert.equal(p.sizePct, p.heightPct);
  assert.equal(p.px.w, ZONES.camera.w - 2 * INSET);
});