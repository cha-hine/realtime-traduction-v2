/**
 * Réglages de session partagés par le serveur (validation de ce qu'envoie le navigateur)
 * et le navigateur (nettoyage de ce qui est relu du stockage, VAD en direct).
 * Les libellés des langues restent dans le navigateur, les instructions par défaut sur le serveur.
 */
export const SOURCE_LANGS = ["gujarati", "urdu", "hindi", "arabic", "auto"];
export const NOISE_REDUCTIONS = ["near_field", "far_field"];
export const MAX_INSTRUCTIONS = 20000;

export const DEFAULT_VAD = { mode: "semantic", eagerness: "high", silenceMs: 400, prefixMs: 200, threshold: 0.5 };

const clampNum = (value, def, min, max) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

export const oneOf = (value, allowed, def) => (allowed.includes(value) ? value : def);

export function normalizeVad(vad = {}) {
  return {
    mode: oneOf(vad.mode, ["semantic", "server"], DEFAULT_VAD.mode),
    eagerness: oneOf(vad.eagerness, ["low", "medium", "high", "auto"], DEFAULT_VAD.eagerness),
    silenceMs: clampNum(vad.silenceMs, DEFAULT_VAD.silenceMs, 100, 2000),
    prefixMs: clampNum(vad.prefixMs, DEFAULT_VAD.prefixMs, 0, 1000),
    threshold: clampNum(vad.threshold, DEFAULT_VAD.threshold, 0.1, 0.95),
  };
}

/** Jamais de confiance aveugle : chaque champ est ramené à une valeur permise. */
export function normalizeSessionSettings(raw = {}) {
  return {
    sourceLang: oneOf(raw.sourceLang, SOURCE_LANGS, "gujarati"),
    // "" = instructions par défaut pour la langue
    instructions: typeof raw.instructions === "string" ? raw.instructions.trim().slice(0, MAX_INSTRUCTIONS) : "",
    noiseReduction: oneOf(raw.noiseReduction, NOISE_REDUCTIONS, null),
    vad: normalizeVad(raw.vad || {}),
  };
}
