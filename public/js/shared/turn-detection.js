/**
 * Détection de fin de phrase (VAD) pour gpt-realtime, partagée par le serveur
 * (ouverture de session) et le navigateur (réglages en direct).
 * create_response:false → le serveur ne lance PAS de réponse automatique :
 * c'est le client qui demande une traduction hors conversation par segment.
 * interrupt_response:false → une reprise de parole n'annule pas la traduction en cours.
 */
export function buildTurnDetection(vad) {
  const common = { create_response: false, interrupt_response: false };
  if (vad.mode === "server") {
    return {
      type: "server_vad",
      threshold: vad.threshold,
      prefix_padding_ms: vad.prefixMs,
      silence_duration_ms: vad.silenceMs,
      ...common,
    };
  }
  return { type: "semantic_vad", eagerness: vad.eagerness, ...common };
}
