import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { Seance } from "../public/js/seance.js";

const RENEW_MS = 55 * 60 * 1000;

/** Laisse les promesses en attente se résoudre (setImmediate n'est pas simulé). */
const flush = () => new Promise((r) => setImmediate(r));

async function advance(ms) {
  mock.timers.tick(ms);
  await flush();
}

/** Faux moteur : connect() reste en attente jusqu'à resolve() / reject() par le test. */
function fakeMoteur(ctx, renewAfterMs) {
  const m = {
    ctx,
    renewAfterMs,
    closed: false,
    detached: false,
    track: null,
    vad: null,
    connect: () =>
      new Promise((resolve, reject) => {
        m.resolve = async () => (resolve(), flush());
        m.reject = async (error = new Error("refusé")) => (reject(error), flush());
      }),
    detachAudio: () => (m.detached = true),
    replaceTrack: (track) => (m.track = track),
    close: () => (m.closed = true),
  };
  return m;
}

function setup({ renewAfterMs = RENEW_MS, withVad = true } = {}) {
  const moteurs = [];
  const events = [];
  const mics = [];
  const transcript = {};
  const seance = new Seance({
    transcript,
    createMic: () => {
      const mic = { opened: [], closed: false, open: async (o) => (mic.opened.push(o), { id: mic.opened.length }), close: () => (mic.closed = true) };
      mics.push(mic);
      return mic;
    },
    createMoteur: (ctx) => {
      const m = fakeMoteur(ctx, renewAfterMs);
      if (withVad) m.updateVad = (vad) => (m.vad = vad);
      moteurs.push(m);
      return m;
    },
    onEvent: (type, data) => events.push([type, data]),
  });
  const types = () => events.map(([type]) => type);
  const last = () => moteurs[moteurs.length - 1];
  const started = async () => {
    const promise = seance.start({ deviceId: "mic-1", processing: true });
    await flush();
    await last().resolve();
    await promise;
  };
  return { seance, moteurs, events, mics, transcript, types, last, started };
}

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  mock.method(console, "warn", () => {});
  mock.method(console, "error", () => {});
});
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

// ==========================================
// Démarrage / arrêt
// ==========================================
test("démarre : ouvre le micro, connecte le moteur et programme le renouvellement", async () => {
  const { seance, mics, moteurs, events, types, started, transcript } = setup();
  await started();

  assert.equal(seance.running, true);
  assert.deepEqual(mics[0].opened, [{ deviceId: "mic-1", processing: true }]);
  assert.equal(moteurs[0].ctx.mic, mics[0]);
  assert.equal(moteurs[0].ctx.transcript, transcript);
  assert.deepEqual(types(), ["connecting", "renewalScheduled", "connected"]);
  assert.equal(events[1][1].at, Date.now() + RENEW_MS);
});

test("échec de connexion au démarrage : stopped startFailed, tout est fermé", async () => {
  const { seance, mics, last, events } = setup();
  const promise = seance.start({});
  await flush();
  await last().reject(new Error("HTTP 500"));
  await promise;

  assert.equal(seance.running, false);
  assert.equal(last().closed, true);
  assert.equal(mics[0].closed, true);
  const [type, data] = events.at(-1);
  assert.equal(type, "stopped");
  assert.equal(data.reason, "startFailed");
  assert.equal(data.error.message, "HTTP 500");
});

test("arrêt pendant la connexion : la session ouverte ensuite est fermée", async () => {
  const { seance, last, types } = setup();
  const promise = seance.start({});
  await flush();
  seance.stop();
  await last().resolve();
  await promise;

  assert.equal(last().closed, true);
  assert.equal(seance.running, false);
  assert.ok(!types().includes("connected"));
  assert.equal(types().filter((t) => t === "stopped").length, 1);
});

test("arrêt par l'utilisateur : ferme moteur et micro, stopped user", async () => {
  const { seance, moteurs, mics, events, started } = setup();
  await started();
  seance.stop();

  assert.equal(moteurs[0].closed, true);
  assert.equal(mics[0].closed, true);
  assert.deepEqual(events.at(-1), ["stopped", { reason: "user" }]);
  seance.stop();
  assert.equal(events.filter(([t]) => t === "stopped").length, 1);
});

// ==========================================
// Erreurs du moteur
// ==========================================
test("erreurs du moteur : quota → rateLimit, fatale → fatal, autre → error", async () => {
  for (const [flags, reason] of [[{ rateLimit: true }, "rateLimit"], [{ fatal: true }, "fatal"]]) {
    const { seance, last, events, started } = setup();
    await started();
    last().ctx.onError("oups", flags);
    assert.equal(seance.running, false);
    assert.deepEqual(events.at(-1), ["stopped", { reason, message: "oups" }]);
  }

  const { seance, last, events, started } = setup();
  await started();
  last().ctx.onError("passager");
  assert.equal(seance.running, true);
  assert.deepEqual(events.at(-1), ["error", { message: "passager" }]);
});

// ==========================================
// Reconnexion
// ==========================================
test("reconnexion après coupure, avec délai croissant", async () => {
  const { seance, moteurs, types, events, started } = setup();
  await started();
  moteurs[0].ctx.onClosed("canal fermé");
  await flush();

  assert.equal(moteurs[0].closed, true);
  assert.deepEqual(events.at(-1), ["reconnecting", { attempt: 1, reason: "canal fermé" }]);

  await advance(1000);
  await moteurs[1].reject();
  assert.deepEqual(events.at(-1), ["reconnecting", { attempt: 2, reason: "canal fermé" }]);

  await advance(1999);
  assert.equal(moteurs.length, 2, "pas de nouvel essai avant 2 s");
  await advance(1);
  await moteurs[2].resolve();

  assert.equal(seance.running, true);
  assert.deepEqual(types().slice(-2), ["renewalScheduled", "reconnected"]);
});

test("reconnexion impossible après 8 essais : stopped lost", async () => {
  const { seance, moteurs, events, started } = setup();
  await started();
  moteurs[0].ctx.onClosed("perdu");
  await flush();
  for (let attempt = 0; attempt < 8; attempt++) {
    await advance(Math.min(15000, 1000 * 2 ** attempt));
    await moteurs.at(-1).reject();
  }

  assert.equal(seance.running, false);
  assert.deepEqual(events.at(-1), ["stopped", { reason: "lost", cause: "perdu" }]);
});

test("arrêt puis redémarrage pendant une reconnexion : l'ancienne boucle s'arrête", async () => {
  const { seance, moteurs, started } = setup();
  await started();
  moteurs[0].ctx.onClosed("perdu");
  await flush();
  seance.stop();
  await started(); // moteurs[1], nouvelle séance
  await advance(1000);

  assert.equal(moteurs.length, 2, "aucune connexion lancée par l'ancienne boucle");
  assert.equal(moteurs[1].closed, false);
});

// ==========================================
// Renouvellement
// ==========================================
test("renouvellement programmé : nouvelle session avant fermeture de l'ancienne", async () => {
  const { moteurs, events, started } = setup();
  await started();
  await advance(RENEW_MS);
  assert.equal(moteurs.length, 2);
  assert.equal(moteurs[0].detached, false, "l'ancienne session envoie l'audio tant que la nouvelle n'est pas prête");

  await moteurs[1].resolve();
  assert.equal(moteurs[0].detached, true);
  assert.equal(moteurs[0].closed, false, "l'ancienne session finit ses phrases");
  assert.deepEqual(events.at(-1), ["renewed", { reason: "scheduled" }]);

  await advance(5000);
  assert.equal(moteurs[0].closed, true);
});

test("renouvellement demandé (réglages appliqués)", async () => {
  const { seance, moteurs, events, started } = setup();
  await started();
  const promise = seance.renew();
  await flush();
  await moteurs[1].resolve();
  await promise;
  assert.deepEqual(events.at(-1), ["renewed", { reason: "settings" }]);
});

test("renouvellement raté : renewFailed puis nouvel essai 30 s plus tard", async () => {
  const { moteurs, events, started } = setup();
  await started();
  await advance(RENEW_MS);
  await moteurs[1].reject(new Error("HTTP 502"));

  assert.equal(events.at(-1)[0], "renewFailed");
  assert.equal(events.at(-1)[1].error.message, "HTTP 502");
  assert.equal(moteurs[0].closed, false, "l'ancienne session continue");

  await advance(30000);
  assert.equal(moteurs.length, 3);
});

test("session retirée : ses événements sont ignorés, ses phrases continuent", async () => {
  const { seance, moteurs, events, started } = setup();
  await started();
  await advance(RENEW_MS);
  await moteurs[1].resolve();
  const count = events.length;

  const old = moteurs[0].ctx;
  old.onSpeech(true);
  old.onLatency(300);
  old.onStatus("vieux");
  old.onError("vieux", { fatal: true });
  old.onClosed("vieux");
  await flush();

  assert.equal(events.length, count);
  assert.equal(seance.running, true);
  assert.equal(old.transcript, moteurs[1].ctx.transcript);

  moteurs[1].ctx.onSpeech(true);
  assert.deepEqual(events.at(-1), ["speech", { speaking: true }]);
});

test("moteur sans renouvellement (Gemini) : rien n'est programmé", async () => {
  const { moteurs, events, started } = setup({ renewAfterMs: null });
  await started();
  assert.deepEqual(events.find(([t]) => t === "renewalScheduled"), ["renewalScheduled", { at: null }]);
  await advance(2 * RENEW_MS);
  assert.equal(moteurs.length, 1);
});

test("pas de renouvellement pendant une reconnexion", async () => {
  const { seance, moteurs, started } = setup();
  await started();
  moteurs[0].ctx.onClosed("perdu");
  await flush();
  await seance.renew();
  assert.equal(moteurs.length, 1);
});

// ==========================================
// Réglages en direct
// ==========================================
test("VAD : appliqué en direct si le moteur le permet", async () => {
  const { seance, last, started } = setup();
  assert.equal(seance.updateVad({ mode: "server" }), false, "pas de séance");
  await started();
  assert.equal(seance.updateVad({ mode: "server" }), true);
  assert.deepEqual(last().vad, { mode: "server" });

  const gemini = setup({ withVad: false });
  await gemini.started();
  assert.equal(gemini.seance.updateVad({ mode: "server" }), false);
});

test("bouton Couper : transmis à la session courante, si le moteur le permet", async () => {
  const { seance, last, started } = setup();
  assert.equal(seance.couper(), false, "pas de séance");
  await started();
  assert.equal(seance.couper(), false, "moteur sans coupe");
  let coupes = 0;
  last().couper = () => (coupes++, true);
  assert.equal(seance.couper(), true);
  assert.equal(coupes, 1);
});

test("changement de micro : la piste de la session courante est remplacée", async () => {
  const { seance, mics, last, started } = setup();
  assert.equal(await seance.changeMic({ deviceId: "mic-2" }), false, "pas de séance");
  await started();
  assert.equal(await seance.changeMic({ deviceId: "mic-2", processing: false }), true);
  assert.deepEqual(mics[0].opened.at(-1), { deviceId: "mic-2", processing: false });
  assert.deepEqual(last().track, { id: 2 });
});
