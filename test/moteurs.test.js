import { test } from "node:test";
import assert from "node:assert/strict";
import { OPENAI_TRANSLATE, OPENAI_REALTIME } from "../public/js/providers/openai.js";
import { GEMINI } from "../public/js/providers/gemini.js";

const settings = (vad = {}) => ({ vad: { mode: "semantic", ...vad } });

test("OpenAI Translate : seulement la réduction de bruit, avec une note", () => {
  assert.deepEqual(OPENAI_TRANSLATE.reglages(settings()), ["noiseReduction"]);
  assert.ok(OPENAI_TRANSLATE.note);
  assert.equal(OPENAI_TRANSLATE.parole, false);
  assert.equal(OPENAI_TRANSLATE.couper, false);
});

test("OpenAI Realtime : lignes VAD selon le mode, appliquées en direct", () => {
  assert.deepEqual(OPENAI_REALTIME.reglages(settings({ mode: "semantic" })), [
    "sourceLang", "instructions", "vadMode", "vadEagerness", "vadMaxSegment", "noiseReduction",
  ]);
  assert.deepEqual(OPENAI_REALTIME.reglages(settings({ mode: "server" })), [
    "sourceLang", "instructions", "vadMode", "vadSilence", "vadPrefix", "vadMaxSegment", "noiseReduction",
  ]);
  assert.equal(OPENAI_REALTIME.vadLive, true);
  assert.equal(OPENAI_REALTIME.parole, true);
  assert.equal(OPENAI_REALTIME.couper, true);
});

test("Gemini : réactivité, silence et préfixe quel que soit le mode, au démarrage", () => {
  const expected = ["sourceLang", "instructions", "vadEagerness", "vadSilence", "vadPrefix"];
  assert.deepEqual(GEMINI.reglages(settings({ mode: "semantic" })), expected);
  assert.deepEqual(GEMINI.reglages(settings({ mode: "server" })), expected);
  assert.equal(GEMINI.vadLive, false);
  assert.equal(GEMINI.parole, false);
  assert.equal(GEMINI.couper, true);
});

// ==========================================
// OpenAI Realtime : coupe forcée et bouton « Couper »
// ==========================================
function realtimeSession({ maxSegmentMs = 8000 } = {}) {
  const sent = [];
  const mic = { silences: [], level: () => 60, silence: (ms) => mic.silences.push(ms) };
  let segs = 0;
  const transcript = { begin: () => ++segs, recentFinals: () => [], append() {}, set() {}, finalize() {} };
  const session = OPENAI_REALTIME.create({
    mic,
    transcript,
    settings: { vad: { mode: "semantic", maxSegmentMs } },
    onSpeech() {},
    onLatency() {},
    onError: (message) => assert.fail(message),
  });
  session.dc = { readyState: "open", send: (json) => sent.push(JSON.parse(json)), close() {} };
  const consigne = (event) =>
    event.response.input.some((item) => item.content?.some((c) => /coupé en plein discours/.test(c.text)));
  return { session, sent, mic, consigne };
}

test("OpenAI Realtime : une coupe forcée valide le segment, et les deux morceaux savent qu'ils sont coupés", () => {
  const { session, sent, consigne } = realtimeSession();
  session.handleEvent({ type: "input_audio_buffer.speech_started" });
  session.forceCommit();
  assert.deepEqual(sent.at(-1), { type: "input_audio_buffer.commit" });

  session.handleEvent({ type: "input_audio_buffer.committed", item_id: "a" });
  session.handleEvent({ type: "input_audio_buffer.committed", item_id: "b" });
  session.handleEvent({ type: "input_audio_buffer.committed", item_id: "c" });
  const reponses = sent.filter((e) => e.type === "response.create");
  assert.deepEqual(reponses.map(consigne), [true, true, false]);
  session.close();
});

test("OpenAI Realtime : coupe forcée sans rien à valider, pas d'erreur affichée", () => {
  const { session, sent, consigne } = realtimeSession();
  session.forceCommit();
  session.handleEvent({ type: "error", error: { code: "input_audio_buffer_commit_empty", message: "buffer too small" } });
  session.handleEvent({ type: "input_audio_buffer.committed", item_id: "a" });
  assert.equal(consigne(sent.at(-1)), false);
  session.close();
});

test("OpenAI Realtime : bouton Couper, son coupé puis segment validé si la détection ne l'a pas fait", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { session, sent, mic } = realtimeSession();
  session.couper();
  assert.deepEqual(mic.silences, [350]);
  t.mock.timers.tick(350);
  assert.deepEqual(sent.at(-1), { type: "input_audio_buffer.commit" });

  // La détection valide pendant la pause : pas de seconde validation
  sent.length = 0;
  session.couper();
  session.handleEvent({ type: "input_audio_buffer.committed", item_id: "a" });
  t.mock.timers.tick(350);
  assert.equal(sent.filter((e) => e.type === "input_audio_buffer.commit").length, 0);
  session.close();
});

test("Gemini : bouton Couper, un silence un peu plus long que celui qui termine une phrase", () => {
  const silences = [];
  const make = (silenceMs) =>
    GEMINI.create({ mic: { silence: (ms) => silences.push(ms) }, transcript: {}, settings: { vad: { silenceMs } } });
  make(200).couper();
  make(600).couper();
  assert.deepEqual(silences, [350, 650]);
});
