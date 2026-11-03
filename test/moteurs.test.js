import { test } from "node:test";
import assert from "node:assert/strict";
import { OPENAI_TRANSLATE, OPENAI_REALTIME } from "../public/js/providers/openai.js";
import { GEMINI } from "../public/js/providers/gemini.js";

const settings = (vad = {}) => ({ vad: { mode: "semantic", ...vad } });

test("OpenAI Translate : seulement la réduction de bruit, avec une note", () => {
  assert.deepEqual(OPENAI_TRANSLATE.reglages(settings()), ["noiseReduction"]);
  assert.ok(OPENAI_TRANSLATE.note);
  assert.equal(OPENAI_TRANSLATE.parole, false);
});

test("OpenAI Realtime : lignes VAD selon le mode, appliquées en direct", () => {
  assert.deepEqual(OPENAI_REALTIME.reglages(settings({ mode: "semantic" })), [
    "sourceLang", "instructions", "vadMode", "vadEagerness", "noiseReduction",
  ]);
  assert.deepEqual(OPENAI_REALTIME.reglages(settings({ mode: "server" })), [
    "sourceLang", "instructions", "vadMode", "vadSilence", "vadPrefix", "noiseReduction",
  ]);
  assert.equal(OPENAI_REALTIME.vadLive, true);
  assert.equal(OPENAI_REALTIME.parole, true);
});

test("Gemini : réactivité, silence et préfixe quel que soit le mode, au démarrage", () => {
  const expected = ["sourceLang", "instructions", "vadEagerness", "vadSilence", "vadPrefix"];
  assert.deepEqual(GEMINI.reglages(settings({ mode: "semantic" })), expected);
  assert.deepEqual(GEMINI.reglages(settings({ mode: "server" })), expected);
  assert.equal(GEMINI.vadLive, false);
  assert.equal(GEMINI.parole, false);
});
