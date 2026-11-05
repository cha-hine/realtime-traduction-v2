import { test } from "node:test";
import assert from "node:assert/strict";
import { CoupeForcee, CREUX_MS } from "../public/js/coupe.js";

/** Fait parler pendant ms, un tick toutes les 20 ms ; renvoie l'heure de chaque coupe. */
function parler(coupe, from, ms, niveau = () => 60) {
  const coupes = [];
  for (let t = from; t <= from + ms; t += 20) if (coupe.tick(t, niveau(t))) coupes.push(t);
  return coupes;
}

test("parole continue sans creux : coupe à la durée max, puis à nouveau après la même durée", () => {
  const coupe = new CoupeForcee({ maxMs: 8000 });
  coupe.parole(0);
  assert.deepEqual(parler(coupe, 0, 17000), [8000, 16000]);
});

test("creux de voix dans la fenêtre : coupe à la fin du mot, avant la durée max", () => {
  const coupe = new CoupeForcee({ maxMs: 8000 });
  coupe.parole(0);
  // creux de 200 ms à 6 s (la fenêtre s'ouvre à 5 s)
  const niveau = (t) => (t >= 6000 && t < 6200 ? 20 : 60);
  const [premiere] = parler(coupe, 0, 9000, niveau);
  assert.equal(premiere, 6000 + CREUX_MS);
});

test("creux trop tôt ou trop court : ignoré", () => {
  const coupe = new CoupeForcee({ maxMs: 8000 });
  coupe.parole(0);
  const niveau = (t) => ((t >= 2000 && t < 2300) || (t >= 6000 && t < 6040) ? 20 : 60);
  assert.deepEqual(parler(coupe, 0, 8000, niveau), [8000]);
});

test("fin de parole ou segment validé : le compteur repart de zéro", () => {
  const coupe = new CoupeForcee({ maxMs: 8000 });
  coupe.parole(0);
  assert.deepEqual(parler(coupe, 0, 5000), []);
  coupe.silence();
  assert.deepEqual(parler(coupe, 5000, 10000), [], "pas de coupe pendant le silence");

  coupe.parole(20000);
  parler(coupe, 20000, 4000);
  coupe.segmentValide(24000); // la détection a validé, la parole continue
  assert.deepEqual(parler(coupe, 24000, 8000), [32000]);
});

test("durée max à 0 : jamais de coupe ; réglable en direct", () => {
  const coupe = new CoupeForcee({ maxMs: 0 });
  coupe.parole(0);
  assert.deepEqual(parler(coupe, 0, 30000), []);
  coupe.setMax(5000);
  coupe.segmentValide(30000);
  assert.deepEqual(parler(coupe, 30000, 5000), [35000]);
});
