import { DEFAULT_VAD, NOISE_REDUCTIONS, SOURCE_LANGS, normalizeVad, oneOf } from "./shared/reglages.js";

/**
 * Réglages : valeurs du panneau, mémorisées dans le navigateur.
 * - values : lecture seule (objet figé, remplacé à chaque changement)
 * - set(chemin, valeur) : "vad.silenceMs", "instructions"… → sauvegarde + onChange(chemin, effet)
 * - effet : "session" (nouvelle session nécessaire), "vad" (en direct si le moteur le permet),
 *           "micro", "affichage"
 * - instructions : vide = texte par défaut du serveur pour la langue. Un texte identique
 *   au texte par défaut est enregistré vide : « personnalisées » veut dire « non vide ».
 */
const STORAGE_KEY = "traduction-settings";

const DEFAULTS = {
  provider: "openai-realtime",
  sourceLang: "gujarati",
  instructions: "",
  vad: DEFAULT_VAD,
  noiseReduction: "",
  browserProcessing: true,
  scrollSpeed: 1.2,
  catchUp: true,
  micId: "",
};

const EFFETS = {
  provider: "session",
  sourceLang: "session",
  instructions: "session",
  noiseReduction: "session",
  vad: "vad",
  micId: "micro",
  browserProcessing: "micro",
  scrollSpeed: "affichage",
  catchUp: "affichage",
};

const clampSpeed = (value) => Math.min(6, Math.max(0, Math.round((Number(value) || 0) * 10) / 10));

const freeze = (values) => Object.freeze({ ...values, vad: Object.freeze({ ...values.vad }) });

export class Reglages {
  constructor({ storage }) {
    this.storage = storage;
    this.listeners = new Set();
    this.defaultInstructions = "";
    this.values = freeze(this.load());
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  set(chemin, value) {
    const [root, key] = chemin.split(".");
    if (!(root in EFFETS)) throw new Error(`Réglage inconnu : ${chemin}`);
    const before = JSON.stringify(this.values[root]);
    let next;
    if (root === "vad") next = normalizeVad({ ...this.values.vad, [key]: value });
    else if (root === "instructions") next = this.isDefaultText(value) ? "" : value;
    else if (root === "scrollSpeed") next = clampSpeed(value);
    else next = value;
    if (JSON.stringify(next) === before) return;

    this.values = freeze({ ...this.values, [root]: next });
    this.save();
    this.listeners.forEach((fn) => fn(chemin, EFFETS[root]));
  }

  /** Texte par défaut de la langue choisie (fourni par le serveur). */
  setInstructionsParDefaut(text) {
    this.defaultInstructions = text || "";
    if (this.values.instructions && this.isDefaultText(this.values.instructions)) {
      this.values = freeze({ ...this.values, instructions: "" });
      this.save();
    }
  }

  instructionsPersonnalisees() {
    return this.values.instructions.trim() !== "";
  }

  /** Texte à montrer dans le panneau : personnalisé, sinon celui par défaut. */
  instructionsAffichees() {
    return this.instructionsPersonnalisees() ? this.values.instructions : this.defaultInstructions;
  }

  /** Réglages de session envoyés au serveur (qui les valide à nouveau). */
  toServer() {
    const { sourceLang, instructions, vad, noiseReduction } = this.values;
    return { sourceLang, instructions: instructions.trim(), vad, noiseReduction: noiseReduction || null };
  }

  // ==========================================
  // Interne
  // ==========================================
  isDefaultText(text) {
    const trimmed = String(text ?? "").trim();
    return !trimmed || trimmed === this.defaultInstructions.trim();
  }

  load() {
    let saved = {};
    try {
      saved = JSON.parse(this.storage?.getItem(STORAGE_KEY) || "{}") || {};
    } catch {
      /* stockage indisponible ou illisible : valeurs par défaut */
    }
    return {
      provider: typeof saved.provider === "string" ? saved.provider : DEFAULTS.provider,
      sourceLang: oneOf(saved.sourceLang, SOURCE_LANGS, DEFAULTS.sourceLang),
      instructions: typeof saved.instructions === "string" ? saved.instructions : "",
      vad: normalizeVad({ ...DEFAULT_VAD, ...saved.vad }),
      noiseReduction: oneOf(saved.noiseReduction, NOISE_REDUCTIONS, ""),
      browserProcessing: typeof saved.browserProcessing === "boolean" ? saved.browserProcessing : DEFAULTS.browserProcessing,
      scrollSpeed: saved.scrollSpeed === undefined ? DEFAULTS.scrollSpeed : clampSpeed(saved.scrollSpeed),
      catchUp: typeof saved.catchUp === "boolean" ? saved.catchUp : DEFAULTS.catchUp,
      micId: typeof saved.micId === "string" ? saved.micId : "",
    };
  }

  save() {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.values));
    } catch {
      /* stockage indisponible : réglages non mémorisés */
    }
  }
}
