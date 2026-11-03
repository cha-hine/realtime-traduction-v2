import { normalizeSessionSettings } from "../public/js/shared/reglages.js";
import { buildInstructions } from "./prompt.js";

/** Valide les réglages envoyés par le navigateur (jamais de confiance aveugle). */
export function normalizeSettings(raw = {}) {
  const settings = normalizeSessionSettings(raw || {});
  // Instructions libres de l'utilisateur ; à défaut, le texte par défaut pour la langue.
  return { ...settings, instructions: settings.instructions || buildInstructions(settings.sourceLang) };
}
