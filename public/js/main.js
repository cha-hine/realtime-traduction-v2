/**
 * Traduction temps réel — orchestration (prompteur.html et index.html).
 */
import { Mic, listMicrophones } from "./audio.js";
import { Seance } from "./seance.js";
import { Reglages } from "./reglages.js";
import { Transcript, PrompteurView, attachSimpleView, attachHistory } from "./transcript.js";
import { OPENAI_TRANSLATE, OPENAI_REALTIME } from "./providers/openai.js";
import { GEMINI } from "./providers/gemini.js";

const IS_PROMPTEUR = document.body.classList.contains("prompteur");

// Moteurs, dans l'ordre du menu. Chacun décrit ses réglages (voir providers/openai.js).
const MOTEURS = Object.fromEntries([OPENAI_TRANSLATE, OPENAI_REALTIME, GEMINI].map((m) => [m.id, m]));
const moteur = () => MOTEURS[reglages.values.provider] || OPENAI_REALTIME;

const SOURCE_LABELS = {
  gujarati: "Gujarati (Khoja)",
  urdu: "Ourdou",
  hindi: "Hindi",
  arabic: "Arabe",
  auto: "Automatique",
};

// ==========================================
// État
// ==========================================
const reglages = new Reglages({ storage: storageOrNull() });
const transcript = new Transcript();
let serverConfig = { providers: {} };
const seance = new Seance({
  transcript,
  createMic: () => new Mic({ onLevel }),
  createMoteur: (ctx) => moteur().create({ ...ctx, settings: reglages.toServer() }),
  onEvent: onSeanceEvent,
});
let sessionInfoTimer = null;
const finalTimes = [];
// ?debug dans l'URL : accès console à la transcription (tests d'affichage sans micro)
if (new URLSearchParams(location.search).has("debug")) window.transcript = transcript;

const $ = (id) => document.getElementById(id);
const el = {
  startBtn: $("startBtn"),
  stopBtn: $("stopBtn"),
  cutBtns: [$("cutBtn"), $("miniCutBtn")].filter(Boolean),
  statusDot: $("statusIndicator")?.querySelector(".status-dot"),
  statusText: $("statusText"),
  sessionInfo: $("sessionInfo"),
  subtitles: $("subtitles"),
  historyContent: $("historyContent"),
  exportBtn: $("exportBtn"),
  toastContainer: $("toastContainer"),
  settingsHost: $("settingsHost"),
};

function storageOrNull() {
  try {
    return localStorage;
  } catch {
    return null; // stockage bloqué : réglages non mémorisés
  }
}

// ==========================================
// Initialisation
// ==========================================
document.addEventListener("DOMContentLoaded", async () => {
  renderSettingsPanel();
  initThemeToggle();
  initScrollKeys();

  if (IS_PROMPTEUR) {
    new PrompteurView(transcript, el.subtitles, {
      getSpeed: () => reglages.values.scrollSpeed,
      getCatchUp: () => reglages.values.catchUp,
    });
  } else {
    attachSimpleView(transcript, el.subtitles, {
      emptyText: () => (seance.running ? "En attente de parole..." : 'Cliquez sur "Démarrer" pour commencer'),
    });
  }
  attachHistory(transcript, el.historyContent, formatTime);
  transcript.subscribe((type) => type === "final" && countSegment());

  el.startBtn.addEventListener("click", start);
  el.stopBtn.addEventListener("click", () => seance.stop());
  el.cutBtns.forEach((btn) => btn.addEventListener("click", couper));
  initCutKey();
  el.exportBtn?.addEventListener("click", exportHistory);

  updateStatus("disconnected", "Prêt à démarrer");
  await loadServerConfig();
  await loadDefaultInstructions();
  refreshMicList();
  navigator.mediaDevices?.addEventListener("devicechange", refreshMicList);
});

async function loadServerConfig() {
  try {
    serverConfig = await (await fetch("/api/config")).json();
  } catch {
    showToast("Serveur injoignable", "error");
  }
  const select = $("providerSelect");
  for (const option of select.options) {
    const info = serverConfig.providers?.[option.value];
    if (info && !info.available) {
      option.disabled = true;
      option.textContent = `${MOTEURS[option.value].label} — clé manquante`;
    }
  }
}

async function loadDefaultInstructions() {
  const { sourceLang } = reglages.values;
  try {
    const res = await fetch(`/api/instructions?sourceLang=${encodeURIComponent(sourceLang)}`);
    reglages.setInstructionsParDefaut((await res.json()).instructions);
  } catch {
    return;
  }
  $("instructionsInput").value = reglages.instructionsAffichees();
  updateInstructionsBadge();
}

function updateInstructionsBadge() {
  $("instructionsBadge").textContent = reglages.instructionsPersonnalisees() ? "Personnalisées" : "Par défaut";
}

// ==========================================
// Panneau de réglages
// ==========================================
function renderSettingsPanel() {
  const providerOptions = Object.values(MOTEURS)
    .map((m) => `<option value="${m.id}">${m.label}</option>`)
    .join("");
  const sourceOptions = Object.entries(SOURCE_LABELS)
    .map(([value, label]) => `<option value="${value}">${label}</option>`)
    .join("");

  el.settingsHost.innerHTML = `
    <div class="vad-controls">
      <div class="vad-header"><span>Moteur de traduction</span><span class="vad-status" id="applyHint"></span></div>
      <div class="vad-row">
        <span class="vad-label">Fournisseur</span>
        <div class="vad-actions"><select class="vad-select" id="providerSelect">${providerOptions}</select></div>
      </div>
      <div class="vad-row" data-setting="sourceLang">
        <span class="vad-label">Langue parlée</span>
        <div class="vad-actions"><select class="vad-select" id="sourceSelect">${sourceOptions}</select></div>
      </div>
      <p class="settings-note" id="moteurNote"></p>
      <button id="applyBtn" class="btn btn-secondary btn-small" hidden>↻ Appliquer maintenant (sans coupure)</button>
    </div>

    <details class="vad-controls instructions-block" data-setting="instructions">
      <summary class="vad-header"><span>Instructions de traduction</span><span class="vad-status" id="instructionsBadge">Par défaut</span></summary>
      <textarea id="instructionsInput" class="instructions-input" rows="10" spellcheck="false"
        placeholder="Décrivez ce qu'il faut traduire : contexte, orateur, thème, termes à garder…"></textarea>
      <div class="instructions-actions">
        <button id="instructionsReset" class="btn btn-secondary btn-small">Rétablir le texte par défaut</button>
      </div>
    </details>

    <div class="vad-controls" data-setting="vadMode vadEagerness vadSilence vadPrefix vadMaxSegment">
      <div class="vad-header"><span>Découpage des phrases (VAD)</span><span class="vad-status" id="vadStatus"></span></div>
      <div class="vad-row" data-setting="vadMode">
        <span class="vad-label">Mode</span>
        <div class="vad-actions">
          <select class="vad-select" id="vadMode">
            <option value="semantic">Sémantique (fin de phrase)</option>
            <option value="server">Silence (plus rapide)</option>
          </select>
        </div>
      </div>
      <div class="vad-row" data-setting="vadEagerness">
        <span class="vad-label">Réactivité</span>
        <div class="vad-actions">
          <select class="vad-select" id="vadEagerness">
            <option value="low">Faible</option>
            <option value="medium">Moyenne</option>
            <option value="high">Élevée</option>
            <option value="auto">Auto</option>
          </select>
        </div>
      </div>
      <div class="vad-row" data-setting="vadSilence">
        <span class="vad-label">Silence (ms)</span>
        <div class="vad-actions">
          <input class="vad-slider" id="vadSilence" type="range" min="200" max="1500" step="50" />
          <span class="vad-value" id="vadSilenceValue"></span>
        </div>
      </div>
      <div class="vad-row" data-setting="vadPrefix">
        <span class="vad-label">Préfixe (ms)</span>
        <div class="vad-actions">
          <input class="vad-slider" id="vadPrefix" type="range" min="0" max="1000" step="50" />
          <span class="vad-value" id="vadPrefixValue"></span>
        </div>
      </div>
      <div class="vad-row" data-setting="vadMaxSegment" title="Si l'orateur parle sans pause, la phrase est coupée au plus tard après cette durée (0 = jamais)">
        <span class="vad-label">Coupe max (s)</span>
        <div class="vad-actions">
          <input class="vad-slider" id="vadMaxSegment" type="range" min="0" max="15" step="1" />
          <span class="vad-value" id="vadMaxSegmentValue"></span>
        </div>
      </div>
    </div>

    <div class="mic-controls">
      <label class="mic-label" for="micSelect">Microphone</label>
      <div class="mic-actions">
        <select id="micSelect" class="mic-select"></select>
        <button id="micRefresh" class="btn btn-secondary btn-small">Rafraîchir</button>
      </div>
    </div>

    <div class="vad-controls">
      <div class="vad-header"><span>Traitement audio</span></div>
      <label class="check-row"><input type="checkbox" id="browserProcessing" />
        Filtrage du navigateur (à décocher si le son vient de la table de mixage)</label>
      <div class="vad-row" data-setting="noiseReduction">
        <span class="vad-label">Réduction bruit OpenAI</span>
        <div class="vad-actions">
          <select class="vad-select" id="noiseReduction">
            <option value="">Aucune</option>
            <option value="near_field">Micro proche</option>
            <option value="far_field">Micro éloigné</option>
          </select>
        </div>
      </div>
    </div>

    <div class="vad-controls" ${IS_PROMPTEUR ? "" : "hidden"}>
      <div class="vad-header"><span>Vitesse défilement</span><span class="vad-status" id="scrollSpeedValue"></span></div>
      <div class="vad-row">
        <span class="vad-label">Ligne suivante</span>
        <div class="vad-actions"><input id="scrollSpeed" class="vad-slider" type="range" min="0" max="6" step="0.1" /></div>
      </div>
      <label class="check-row"><input type="checkbox" id="catchUp" />
        Rattrapage auto (accélère si la dernière phrase est hors écran)</label>
    </div>

    <div class="stats-panel">
      <div><span class="stats-value" id="statSegments">0</span><span class="stats-label">phrases</span></div>
      <div><span class="stats-value" id="statPerMin">0</span><span class="stats-label">/ minute</span></div>
      <div><span class="stats-value" id="statLatency">–</span><span class="stats-label">latence</span></div>
      <div id="speechStat"><span class="speech-dot" id="speechDot"></span><span class="stats-label">parole</span></div>
      <div class="audio-level-bar stats-level"><div class="audio-level-fill" id="audioLevel"></div></div>
    </div>
  `;

  // Valeurs initiales
  $("providerSelect").value = reglages.values.provider;
  $("sourceSelect").value = reglages.values.sourceLang;
  $("vadMode").value = reglages.values.vad.mode;
  $("vadEagerness").value = reglages.values.vad.eagerness;
  $("vadSilence").value = reglages.values.vad.silenceMs;
  $("vadPrefix").value = reglages.values.vad.prefixMs;
  $("vadMaxSegment").value = reglages.values.vad.maxSegmentMs / 1000;
  $("noiseReduction").value = reglages.values.noiseReduction;
  $("browserProcessing").checked = reglages.values.browserProcessing;
  $("scrollSpeed").value = reglages.values.scrollSpeed;
  $("catchUp").checked = reglages.values.catchUp;
  refreshSettingsVisibility();
  updateScrollSpeedDisplay();

  // Chaque contrôle ne fait qu'écrire son réglage : les effets sont gérés dans onReglage.
  const bind = (id, chemin, read = (e) => e.target.value, event = "change") =>
    $(id).addEventListener(event, (e) => reglages.set(chemin, read(e)));
  const num = (e) => Number(e.target.value);
  const checked = (e) => e.target.checked;
  bind("providerSelect", "provider");
  bind("sourceSelect", "sourceLang");
  bind("noiseReduction", "noiseReduction");
  bind("instructionsInput", "instructions", undefined, "input");
  bind("vadMode", "vad.mode");
  bind("vadEagerness", "vad.eagerness");
  bind("vadSilence", "vad.silenceMs", num);
  bind("vadPrefix", "vad.prefixMs", num);
  // 1 et 2 s sont ramenés à 3 s (minimum) : le curseur se recale sur la valeur retenue.
  bind("vadMaxSegment", "vad.maxSegmentMs", (e) => Number(e.target.value) * 1000);
  bind("micSelect", "micId");
  bind("browserProcessing", "browserProcessing", checked);
  bind("scrollSpeed", "scrollSpeed", num, "input");
  bind("catchUp", "catchUp", checked);

  $("instructionsReset").addEventListener("click", () => {
    reglages.set("instructions", "");
    $("instructionsInput").value = reglages.instructionsAffichees();
  });
  $("vadSilence").addEventListener("input", (e) => ($("vadSilenceValue").textContent = e.target.value));
  $("vadPrefix").addEventListener("input", (e) => ($("vadPrefixValue").textContent = e.target.value));
  $("vadMaxSegment").addEventListener("input", (e) => ($("vadMaxSegmentValue").textContent = maxSegmentLabel(e.target.value * 1000)));
  $("applyBtn").addEventListener("click", () => seance.renew("settings"));
  $("micRefresh").addEventListener("click", () => refreshMicList(true));
  reglages.onChange(onReglage);
}

/** Effet d'un réglage modifié (voir reglages.js). */
function onReglage(chemin, effet) {
  if (chemin === "instructions") updateInstructionsBadge();
  if (chemin === "sourceLang") loadDefaultInstructions();
  if (chemin === "scrollSpeed") updateScrollSpeedDisplay();
  if (effet === "session") {
    refreshSettingsVisibility();
    markNeedsApply();
  } else if (effet === "vad") {
    refreshSettingsVisibility();
    // VAD : appliqué en direct si le moteur le permet, sinon à la prochaine session
    if (!seance.updateVad(reglages.values.vad)) markNeedsApply();
  } else if (effet === "micro") {
    reopenMic();
  }
}

function refreshSettingsVisibility() {
  // Un bloc est visible si le moteur accepte au moins un des réglages qu'il contient.
  const { note, vadLive, parole } = moteur();
  const visibles = new Set(moteur().reglages(reglages.values));
  document.querySelectorAll("[data-setting]").forEach((node) => {
    node.hidden = !node.dataset.setting.split(" ").some((name) => visibles.has(name));
  });
  $("moteurNote").textContent = note || "";
  $("moteurNote").hidden = !note;
  $("vadStatus").textContent = vadLive ? "en direct" : "au démarrage";
  $("speechStat").hidden = !parole; // indicateur masqué si le moteur ne le signale pas
  $("vadSilenceValue").textContent = reglages.values.vad.silenceMs;
  $("vadPrefixValue").textContent = reglages.values.vad.prefixMs;
  $("vadMaxSegment").value = reglages.values.vad.maxSegmentMs / 1000;
  $("vadMaxSegmentValue").textContent = maxSegmentLabel(reglages.values.vad.maxSegmentMs);
  el.cutBtns.forEach((btn) => (btn.hidden = !moteur().couper));
}

const maxSegmentLabel = (ms) => (ms > 0 ? `${Math.max(3, ms / 1000)} s` : "jamais");

// ==========================================
// Bouton « Couper » : force une fin de phrase quand l'orateur ne fait pas de pause
// ==========================================
function couper() {
  if (!seance.couper()) return;
  el.cutBtns.forEach((btn) => {
    btn.classList.add("is-cutting");
    setTimeout(() => btn.classList.remove("is-cutting"), 400);
  });
}

// Touche C (hors champs de saisie), aussi pratique depuis un clavier sans fil
function initCutKey() {
  document.addEventListener("keydown", (e) => {
    if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    if (e.key.toLowerCase() !== "c" || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    e.preventDefault();
    couper();
  });
}

function setCutEnabled(enabled) {
  el.cutBtns.forEach((btn) => (btn.disabled = !enabled));
}

function markNeedsApply() {
  if (!seance.running) return;
  $("applyBtn").hidden = false;
  $("applyHint").textContent = "modifié";
}

function clearNeedsApply() {
  $("applyBtn").hidden = true;
  $("applyHint").textContent = "";
}

function updateScrollSpeedDisplay() {
  const value = reglages.values.scrollSpeed.toFixed(1);
  $("scrollSpeed").value = reglages.values.scrollSpeed;
  $("scrollSpeedValue").textContent = `${value} px/frame`;
  const mini = $("miniScrollValue");
  if (mini) mini.textContent = value;
}

// Vitesse via flèches gauche/droite et pointeur de diapo USB (PageUp/PageDown)
function initScrollKeys() {
  if (!IS_PROMPTEUR) return;
  document.addEventListener("keydown", (e) => {
    if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "PageDown") delta = 0.1;
    if (e.key === "ArrowLeft" || e.key === "PageUp") delta = -0.1;
    if (!delta) return;
    e.preventDefault();
    reglages.set("scrollSpeed", reglages.values.scrollSpeed + delta);
  });
}

function initThemeToggle() {
  const btn = $("themeToggleBtn");
  if (!btn) return;
  const apply = (dark) => {
    document.body.classList.toggle("dark", dark);
    $("themeToggleIcon").textContent = dark ? "☀️" : "🌙";
    $("themeToggleLabel").textContent = dark ? "Mode beige" : "Mode noir";
  };
  apply(localStorage.getItem("prompteur-dark") !== "0");
  btn.addEventListener("click", () => {
    const dark = !document.body.classList.contains("dark");
    apply(dark);
    localStorage.setItem("prompteur-dark", dark ? "1" : "0");
  });
}

// ==========================================
// Micro
// ==========================================
async function refreshMicList(requestPermission = false) {
  const select = $("micSelect");
  if (!navigator.mediaDevices?.enumerateDevices) {
    select.disabled = true;
    return;
  }
  if (requestPermission && !seance.running) {
    try {
      const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
      tmp.getTracks().forEach((t) => t.stop());
    } catch {
      showToast("Autorisation micro refusée", "error");
      return;
    }
  }
  const mics = await listMicrophones();
  select.replaceChildren(
    ...mics.map((m, i) => new Option(m.label || `Microphone ${i + 1}`, m.deviceId)),
  );
  select.disabled = mics.length === 0;
  if (!mics.length) select.append(new Option("Aucun micro", ""));
  if (mics.some((m) => m.deviceId === reglages.values.micId)) select.value = reglages.values.micId;
}

async function reopenMic() {
  try {
    if (await seance.changeMic(micOptions())) showToast("Micro changé", "success");
  } catch (error) {
    showToast(`Micro : ${error.message}`, "error");
  }
}

// Écrit dans la page seulement si le niveau a vraiment changé :
// évite de recalculer la mise en page à chaque image pendant le défilement.
let lastLevel = -1;
let lastDotColor = "";
function onLevel(level) {
  const rounded = Math.round(level / 4) * 4;
  if (rounded !== lastLevel) {
    lastLevel = rounded;
    const bar = $("audioLevel");
    if (bar) bar.style.width = `${rounded}%`;
  }
  const color = level < 5 ? "#4b5563" : level < 40 ? "#22c55e" : level < 75 ? "#eab308" : "#ef4444";
  if (color !== lastDotColor) {
    lastDotColor = color;
    const dot = $("miniAudioDot");
    if (dot) dot.style.background = color;
  }
}

// ==========================================
// Cycle de vie de la traduction (voir seance.js)
// ==========================================
const micOptions = () => ({ deviceId: reglages.values.micId, processing: reglages.values.browserProcessing });

async function start() {
  if (seance.running) return;
  el.startBtn.disabled = true;
  await seance.start(micOptions());
}

function onSeanceEvent(type, data) {
  switch (type) {
    case "connecting":
      updateStatus("connecting", "Connexion en cours...");
      break;
    case "connected":
      refreshMicList();
      clearNeedsApply();
      el.stopBtn.disabled = false;
      setCutEnabled(true);
      updateStatus("connected", `Traduction active — ${moteur().label}`);
      showToast("Traduction démarrée !", "success");
      break;
    case "reconnecting":
      updateStatus("connecting", `Reconnexion (${data.attempt})...`);
      break;
    case "reconnected":
      updateStatus("connected", "Reconnecté");
      showToast("Reconnexion réussie", "success");
      break;
    case "renewed":
      clearNeedsApply();
      console.log("🔄 Session renouvelée :", data.reason);
      if (data.reason === "settings") showToast("Réglages appliqués", "success");
      break;
    case "renewFailed":
      console.error("Échec renouvellement:", data.error);
      showToast(`Renouvellement impossible : ${data.error.message}`, "warning");
      break;
    case "renewalScheduled":
      showRenewal(data.at);
      break;
    case "speech":
      $("speechDot")?.classList.toggle("active", data.speaking);
      break;
    case "latency":
      $("statLatency").textContent = `${Math.round(data.ms)} ms`;
      break;
    case "status":
      updateStatus("connected", data.text);
      break;
    case "error":
      showToast(`Erreur : ${data.message}`, "error");
      break;
    case "stopped":
      onStopped(data);
      break;
  }
}

function onStopped({ reason, error, message }) {
  clearInterval(sessionInfoTimer);
  el.startBtn.disabled = false;
  el.stopBtn.disabled = true;
  setCutEnabled(false);
  el.sessionInfo.textContent = "";
  $("speechDot")?.classList.remove("active");
  clearNeedsApply();

  if (reason === "startFailed") {
    console.error("Erreur démarrage:", error);
    showToast(`Erreur : ${error.message}`, "error", 8000);
    updateStatus("error", "Erreur de connexion");
    return;
  }

  // Sauvegarde automatique de la séance
  if (transcript.finals().length) exportHistory();

  if (reason === "rateLimit") {
    updateStatus("disconnected", "Arrêté");
    showRateLimitAlert();
  } else if (reason === "fatal") {
    updateStatus("error", "Erreur");
    showToast(message, "error", 8000);
  } else if (reason === "lost") {
    showToast("Reconnexion impossible, traduction arrêtée", "error", 8000);
    updateStatus("error", "Connexion perdue");
  } else {
    updateStatus("disconnected", "Arrêté");
  }
}

function showRenewal(at) {
  clearInterval(sessionInfoTimer);
  if (!at) {
    el.sessionInfo.textContent = "";
    return;
  }
  const update = () => {
    const minutes = Math.max(0, Math.ceil((at - Date.now()) / 60000));
    el.sessionInfo.textContent = `Renouvellement dans ~${minutes} min`;
  };
  update();
  sessionInfoTimer = setInterval(update, 30000);
}

// ==========================================
// Statistiques / export
// ==========================================
function countSegment() {
  const now = Date.now();
  finalTimes.push(now);
  while (finalTimes.length && now - finalTimes[0] > 60000) finalTimes.shift();
  $("statSegments").textContent = transcript.finals().length;
  $("statPerMin").textContent = finalTimes.length;
}

function exportHistory() {
  const finals = transcript.finals();
  if (!finals.length) {
    showToast("Aucun historique à exporter", "warning");
    return;
  }
  const content = finals.map((s) => `[${formatTime(s.timestamp)}] ${s.text}`).join("\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), {
    href: url,
    download: `traduction-${formatDate(Date.now())}.txt`,
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Historique exporté !", "success");
}

// ==========================================
// Interface
// ==========================================
function updateStatus(state, text) {
  if (el.statusText) el.statusText.textContent = text;
  el.statusDot?.classList.remove("connected", "connecting", "error");
  if (state !== "disconnected") el.statusDot?.classList.add(state);
}

function showToast(message, type = "info", duration = 3000) {
  const toast = Object.assign(document.createElement("div"), {
    className: `toast ${type}`,
    textContent: message,
  });
  el.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(100px)";
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

function showRateLimitAlert() {
  const overlay = document.createElement("div");
  overlay.className = "rate-limit-overlay";
  overlay.innerHTML = `
    <div class="rate-limit-box">
      <div class="rate-limit-icon">⚠️</div>
      <h2>Limite de requêtes atteinte</h2>
      <p>Le fournisseur refuse temporairement les requêtes (quota ou crédits).
         Patientez quelques minutes, vérifiez vos crédits, ou changez de fournisseur.</p>
      <button class="btn btn-danger">Compris</button>
    </div>`;
  const close = () => overlay.remove();
  overlay.querySelector("button").addEventListener("click", close);
  document.addEventListener("keydown", (e) => e.key === "Escape" && close(), { once: true });
  document.body.appendChild(overlay);
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatDate(timestamp) {
  const d = new Date(timestamp);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
}
