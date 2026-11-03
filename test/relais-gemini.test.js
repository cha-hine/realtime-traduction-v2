import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { relayGemini, GEMINI_MODEL } from "../server/gemini.js";
import { buildInstructions } from "../server/prompt.js";

const OPEN = 1;
const CLOSED = 3;

/** Faux navigateur : ce que le relais lui envoie est relu en JSON. */
class FakeClient extends EventEmitter {
  readyState = OPEN;
  sent = [];
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    if (this.readyState === CLOSED) return;
    this.readyState = CLOSED;
    this.emit("close");
  }
  start(settings = { sourceLang: "urdu" }) {
    this.emit("message", Buffer.from(JSON.stringify({ type: "start", settings })), false);
  }
  audio(...bytes) {
    this.emit("message", Buffer.from(bytes), true);
  }
  types() {
    return this.sent.map((m) => m.type);
  }
}

/** Faux Google : le test décide quand la connexion s'ouvre, répond ou se ferme. */
class FakeUpstream extends EventEmitter {
  readyState = 0;
  sent = [];
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  open() {
    this.readyState = OPEN;
    this.emit("open");
  }
  reply(msg) {
    this.emit("message", Buffer.from(JSON.stringify(msg)));
  }
  ready() {
    this.open();
    this.reply({ setupComplete: {} });
  }
  close(code = 1000, reason = "") {
    if (this.readyState === CLOSED) return;
    this.readyState = CLOSED;
    this.emit("close", code, Buffer.from(reason));
  }
  setup() {
    return this.sent.find((m) => m.setup)?.setup;
  }
  audio() {
    return this.sent.filter((m) => m.realtimeInput).map((m) => [...Buffer.from(m.realtimeInput.audio.data, "base64")]);
  }
}

function setup({ apiKey = "clé" } = {}) {
  const client = new FakeClient();
  const upstreams = [];
  relayGemini(client, {
    apiKey,
    openUpstream: () => {
      const ws = new FakeUpstream();
      upstreams.push(ws);
      return ws;
    },
  });
  return { client, upstreams, last: () => upstreams.at(-1) };
}

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout"] });
  for (const level of ["log", "warn", "error"]) mock.method(console, level, () => {});
});
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

// ==========================================
// Démarrage
// ==========================================
test("démarrage : setup avec les réglages validés, puis ready", () => {
  const { client, upstreams } = setup();
  client.start({ sourceLang: "urdu", vad: { silenceMs: 600, prefixMs: 100, eagerness: "low" } });
  upstreams[0].ready();

  const s = upstreams[0].setup();
  assert.equal(s.model, `models/${GEMINI_MODEL}`);
  assert.equal(s.systemInstruction.parts[0].text, buildInstructions("urdu"));
  assert.equal(s.realtimeInputConfig.automaticActivityDetection.silenceDurationMs, 600);
  assert.equal(s.realtimeInputConfig.automaticActivityDetection.endOfSpeechSensitivity, "END_SENSITIVITY_LOW");
  assert.deepEqual(s.sessionResumption, {});
  assert.deepEqual(client.sent, [{ type: "ready", model: GEMINI_MODEL }]);
});

test("clé API absente : error puis fermeture", () => {
  const { client, upstreams } = setup({ apiKey: "" });
  assert.equal(client.sent[0].type, "error");
  assert.match(client.sent[0].message, /GEMINI_API_KEY/);
  assert.equal(client.readyState, CLOSED);
  assert.equal(upstreams.length, 0);
});

test("message de démarrage invalide : error puis fermeture", () => {
  const { client, upstreams } = setup();
  client.emit("message", Buffer.from("{pas du json"), false);
  assert.deepEqual(client.types(), ["error"]);
  assert.equal(client.readyState, CLOSED);
  assert.equal(upstreams.length, 0);
});

// ==========================================
// Audio et texte
// ==========================================
test("audio envoyé avant setupComplete : mis en tampon puis renvoyé dans l'ordre", () => {
  const { client, upstreams } = setup();
  client.start();
  client.audio(1);
  client.audio(2);
  assert.deepEqual(upstreams[0].audio(), []);

  upstreams[0].ready();
  client.audio(3);
  assert.deepEqual(upstreams[0].audio(), [[1], [2], [3]]);
});

test("tampon limité à 400 morceaux : les plus anciens sont perdus", () => {
  const { client, upstreams } = setup();
  client.start();
  for (let i = 0; i < 405; i++) client.audio(i % 256);
  upstreams[0].ready();
  const audio = upstreams[0].audio();
  assert.equal(audio.length, 400);
  assert.deepEqual(audio[0], [5]);
});

test("texte traduit et fin de tour transmis au navigateur", () => {
  const { client, upstreams } = setup();
  client.start();
  upstreams[0].ready();
  upstreams[0].reply({ serverContent: { outputTranscription: { text: "Bonjour" } } });
  upstreams[0].reply({ serverContent: { turnComplete: true } });
  assert.deepEqual(client.sent.slice(1), [{ type: "delta", text: "Bonjour" }, { type: "turn_complete" }]);
});

// ==========================================
// goAway : reprise sans coupure
// ==========================================
test("goAway : nouvelle connexion avec le handle, bascule de l'audio, ancienne fermée après 4 s", () => {
  const { client, upstreams } = setup();
  client.start();
  const [a] = upstreams;
  a.ready();
  a.reply({ sessionResumptionUpdate: { resumable: true, newHandle: "h1" } });
  a.reply({ goAway: { timeLeft: "10s" } });

  assert.equal(upstreams.length, 2);
  const b = upstreams[1];
  client.audio(7); // tant que b n'est pas prête, a reçoit toujours l'audio
  assert.deepEqual(a.audio(), [[7]]);

  b.ready();
  assert.deepEqual(b.setup().sessionResumption, { handle: "h1" });
  client.audio(8);
  assert.deepEqual(b.audio(), [[8]]);
  a.reply({ serverContent: { outputTranscription: { text: "fin de phrase" } } });
  assert.deepEqual(client.sent.at(-1), { type: "delta", text: "fin de phrase" });

  mock.timers.tick(3999);
  assert.notEqual(a.readyState, CLOSED);
  mock.timers.tick(1);
  assert.equal(a.readyState, CLOSED);
  assert.equal(client.readyState, OPEN);
});

test("goAway puis remplacement impossible : le navigateur est déconnecté (plus de blocage silencieux)", () => {
  const { client, upstreams, last } = setup();
  client.start();
  upstreams[0].ready();
  upstreams[0].reply({ goAway: {} });
  upstreams[0].close(); // Google coupe l'ancienne connexion

  last().close(1011, "indisponible");
  for (let i = 0; i < 5; i++) {
    mock.timers.tick(500);
    last().close(1011, "indisponible");
  }

  assert.equal(upstreams.length, 7);
  assert.equal(client.readyState, CLOSED);
  assert.ok(!client.types().includes("error"), "pas d'erreur fatale : la Séance reconnecte");
});

// ==========================================
// Coupures
// ==========================================
test("coupure : reconnecting puis reprise avec délai croissant", () => {
  const { client, upstreams, last } = setup();
  client.start();
  upstreams[0].ready();
  upstreams[0].reply({ sessionResumptionUpdate: { resumable: true, newHandle: "h2" } });
  upstreams[0].close(1011, "réseau");

  assert.equal(client.sent.at(-1).type, "reconnecting");
  mock.timers.tick(999);
  assert.equal(upstreams.length, 1);
  mock.timers.tick(1);
  assert.equal(upstreams.length, 2);

  last().close(1011, "réseau"); // 2ᵉ échec : 2 s
  mock.timers.tick(1999);
  assert.equal(upstreams.length, 2);
  mock.timers.tick(1);

  client.audio(9); // pendant la reprise : en tampon
  last().ready();
  assert.deepEqual(last().setup().sessionResumption, { handle: "h2" });
  assert.deepEqual(last().audio(), [[9]]);
  assert.equal(client.sent.at(-1).type, "ready");
});

test("reprises épuisées après une coupure : fermeture simple, sans error", () => {
  const { client, upstreams, last } = setup();
  client.start();
  upstreams[0].ready();
  upstreams[0].close(1011, "réseau");
  for (let i = 0; i < 5; i++) {
    mock.timers.tick(4000);
    last().close(1011, "réseau");
  }
  assert.equal(upstreams.length, 6);
  assert.equal(client.readyState, CLOSED);
  assert.ok(!client.types().includes("error"));
});

test("configuration refusée (1007/1008) : error puis fermeture, sans nouvel essai", () => {
  for (const code of [1007, 1008]) {
    const { client, upstreams } = setup();
    client.start();
    upstreams[0].open();
    upstreams[0].close(code, "modèle inconnu");
    mock.timers.tick(10000);
    assert.deepEqual(client.sent.at(-1), { type: "error", message: "Gemini: modèle inconnu" });
    assert.equal(client.readyState, CLOSED);
    assert.equal(upstreams.length, 1);
  }
});

test("navigateur déconnecté pendant un goAway : toutes les connexions vers Google sont fermées", () => {
  const { client, upstreams } = setup();
  client.start();
  upstreams[0].ready();
  upstreams[0].reply({ goAway: {} });
  upstreams[1].open(); // remplaçante en cours de configuration

  client.close();
  assert.deepEqual(upstreams.map((ws) => ws.readyState), [CLOSED, CLOSED]);
  mock.timers.tick(10000);
  assert.equal(upstreams.length, 2, "aucune reprise après la fermeture du navigateur");
});
