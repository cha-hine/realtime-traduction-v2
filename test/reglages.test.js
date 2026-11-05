import { test } from "node:test";
import assert from "node:assert/strict";
import { Reglages } from "../public/js/reglages.js";
import { SOURCE_LANGS } from "../public/js/shared/reglages.js";
import { normalizeSettings } from "../server/settings.js";
import { buildInstructions, SOURCE_LANGUAGES } from "../server/prompt.js";

const KEY = "traduction-settings";

function fakeStorage(initial) {
  const data = new Map(initial === undefined ? [] : [[KEY, initial]]);
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    saved: () => JSON.parse(data.get(KEY)),
  };
}

const brokenStorage = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("SecurityError");
  },
};

function setup(saved) {
  const storage = fakeStorage(saved === undefined ? undefined : JSON.stringify(saved));
  const reglages = new Reglages({ storage });
  const changes = [];
  reglages.onChange((chemin, effet) => changes.push([chemin, effet]));
  return { reglages, storage, changes };
}

// ==========================================
// Chargement
// ==========================================
test("stockage vide : valeurs par défaut", () => {
  const { reglages } = setup();
  assert.equal(reglages.values.provider, "openai-realtime");
  assert.equal(reglages.values.sourceLang, "gujarati");
  assert.deepEqual(reglages.values.vad, { mode: "semantic", eagerness: "high", silenceMs: 400, prefixMs: 200, threshold: 0.5, maxSegmentMs: 8000 });
  assert.equal(reglages.values.scrollSpeed, 1.2);
});

test("stockage partiel : complété par les valeurs par défaut", () => {
  const { reglages } = setup({ provider: "gemini", vad: { silenceMs: 800 } });
  assert.equal(reglages.values.provider, "gemini");
  assert.equal(reglages.values.vad.silenceMs, 800);
  assert.equal(reglages.values.vad.mode, "semantic");
});

test("stockage corrompu ou indisponible : valeurs par défaut, sans erreur", () => {
  const corrupted = new Reglages({ storage: fakeStorage("{pas du json") });
  assert.equal(corrupted.values.sourceLang, "gujarati");

  const broken = new Reglages({ storage: brokenStorage });
  assert.equal(broken.values.sourceLang, "gujarati");
  broken.set("scrollSpeed", 2); // la sauvegarde échoue en silence
  assert.equal(broken.values.scrollSpeed, 2);

  assert.equal(new Reglages({ storage: null }).values.catchUp, true);
});

test("valeurs hors bornes relues du stockage : ramenées dans les bornes", () => {
  const { reglages } = setup({ vad: { silenceMs: 99999, prefixMs: -5, mode: "n'importe" }, sourceLang: "klingon", noiseReduction: "x", scrollSpeed: 40 });
  assert.equal(reglages.values.vad.silenceMs, 2000);
  assert.equal(reglages.values.vad.prefixMs, 0);
  assert.equal(reglages.values.vad.mode, "semantic");
  assert.equal(reglages.values.sourceLang, "gujarati");
  assert.equal(reglages.values.noiseReduction, "");
  assert.equal(reglages.values.scrollSpeed, 6);
});

test("values est en lecture seule", () => {
  const { reglages } = setup();
  assert.throws(() => {
    "use strict";
    reglages.values.vad.silenceMs = 1;
  }, TypeError);
});

// ==========================================
// Changements
// ==========================================
test("chaque réglage annonce son effet, et seulement s'il change", () => {
  const { reglages, changes, storage } = setup();
  reglages.set("provider", "gemini");
  reglages.set("sourceLang", "urdu");
  reglages.set("noiseReduction", "far_field");
  reglages.set("vad.silenceMs", 600);
  reglages.set("micId", "abc");
  reglages.set("browserProcessing", false);
  reglages.set("scrollSpeed", 2);
  reglages.set("catchUp", false);
  reglages.set("vad.silenceMs", 600); // inchangé

  assert.deepEqual(changes, [
    ["provider", "session"],
    ["sourceLang", "session"],
    ["noiseReduction", "session"],
    ["vad.silenceMs", "vad"],
    ["micId", "micro"],
    ["browserProcessing", "micro"],
    ["scrollSpeed", "affichage"],
    ["catchUp", "affichage"],
  ]);
  assert.equal(storage.saved().vad.silenceMs, 600);
  assert.throws(() => reglages.set("inconnu", 1), /Réglage inconnu/);
});

test("VAD modifié : validé comme sur le serveur", () => {
  const { reglages } = setup();
  reglages.set("vad.silenceMs", 50);
  reglages.set("vad.eagerness", "frénétique");
  assert.equal(reglages.values.vad.silenceMs, 100);
  assert.equal(reglages.values.vad.eagerness, "high");
});

test("durée max d'un segment : 0 = désactivé, sinon entre 3 et 20 s", () => {
  const { reglages } = setup();
  reglages.set("vad.maxSegmentMs", 0);
  assert.equal(reglages.values.vad.maxSegmentMs, 0);
  reglages.set("vad.maxSegmentMs", 1000);
  assert.equal(reglages.values.vad.maxSegmentMs, 3000);
  reglages.set("vad.maxSegmentMs", 60000);
  assert.equal(reglages.values.vad.maxSegmentMs, 20000);
  reglages.set("vad.maxSegmentMs", "n'importe");
  assert.equal(reglages.values.vad.maxSegmentMs, 8000);
});

test("vitesse de défilement : arrondie au dixième, entre 0 et 6", () => {
  const { reglages } = setup();
  reglages.set("scrollSpeed", 1.2 + 0.1);
  assert.equal(reglages.values.scrollSpeed, 1.3);
  reglages.set("scrollSpeed", -1);
  assert.equal(reglages.values.scrollSpeed, 0);
});

// ==========================================
// Instructions
// ==========================================
test("instructions : un texte identique au texte par défaut est enregistré vide", () => {
  const { reglages, changes } = setup();
  reglages.setInstructionsParDefaut("Texte gujarati");
  assert.equal(reglages.instructionsPersonnalisees(), false);
  assert.equal(reglages.instructionsAffichees(), "Texte gujarati");

  reglages.set("instructions", "Majlis de Mouharram");
  assert.equal(reglages.instructionsPersonnalisees(), true);
  assert.equal(reglages.instructionsAffichees(), "Majlis de Mouharram");

  reglages.set("instructions", "  Texte gujarati \n");
  assert.equal(reglages.values.instructions, "");
  assert.equal(reglages.instructionsPersonnalisees(), false);
  assert.deepEqual(changes.at(-1), ["instructions", "session"]);
});

test("changement de langue : le nouveau texte par défaut s'affiche, le texte personnalisé reste", () => {
  const { reglages } = setup();
  reglages.setInstructionsParDefaut("Texte gujarati");
  reglages.setInstructionsParDefaut("Texte ourdou");
  assert.equal(reglages.instructionsAffichees(), "Texte ourdou");

  reglages.set("instructions", "Perso");
  reglages.setInstructionsParDefaut("Texte arabe");
  assert.equal(reglages.instructionsAffichees(), "Perso");
});

test("ancien stockage : texte identique au texte par défaut, nettoyé dès qu'il est connu", () => {
  const { reglages, storage } = setup({ instructions: "Texte gujarati" });
  reglages.setInstructionsParDefaut("Texte gujarati");
  assert.equal(reglages.instructionsPersonnalisees(), false);
  assert.equal(storage.saved().instructions, "");
});

test("toServer : réglages de session seulement, instructions vides par défaut", () => {
  const { reglages } = setup();
  reglages.set("instructions", "  Perso  ");
  assert.deepEqual(reglages.toServer(), {
    sourceLang: "gujarati",
    instructions: "Perso",
    vad: { mode: "semantic", eagerness: "high", silenceMs: 400, prefixMs: 200, threshold: 0.5, maxSegmentMs: 8000 },
    noiseReduction: null,
  });
});

// ==========================================
// Serveur
// ==========================================
test("serveur : normalizeSettings se comporte comme avant", () => {
  const s = normalizeSettings({ sourceLang: "urdu", vad: { mode: "server", silenceMs: 5000 }, noiseReduction: "near_field" });
  assert.equal(s.instructions, buildInstructions("urdu"));
  assert.equal(s.vad.silenceMs, 2000);
  assert.equal(s.noiseReduction, "near_field");

  assert.equal(normalizeSettings({ instructions: "  Perso  " }).instructions, "Perso");
  assert.equal(normalizeSettings(null).sourceLang, "gujarati");
  assert.equal(normalizeSettings({ instructions: "x".repeat(30000) }).instructions.length, 20000);
});

test("serveur et navigateur connaissent les mêmes langues", () => {
  assert.deepEqual(Object.keys(SOURCE_LANGUAGES), SOURCE_LANGS);
});
