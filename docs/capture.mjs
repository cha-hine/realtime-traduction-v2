/**
 * Captures annotées de l'interface pour le README (docs/captures/).
 * Edge ou Chrome sans fenêtre, piloté par le protocole DevTools (WebSocket natif, Node 22+).
 *
 * Usage, serveur lancé (npm start) :
 *   node docs/capture.mjs [url-base] [dossier-sortie]
 *   par défaut : http://localhost:3000 et docs/captures
 * Autre navigateur : variable BROWSER=<chemin vers chrome/msedge>.
 */
import { spawn } from "node:child_process";
import { writeFileSync, mkdirSync, mkdtempSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const [base = "http://localhost:3000", out = join(here, "captures")] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const EDGE = [
  process.env.BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!EDGE) throw new Error("Navigateur introuvable : indiquer son chemin dans BROWSER");
const PORT = 9333;
const profile = mkdtempSync(join(tmpdir(), "edge-cap-"));
const edge = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--hide-scrollbars", "about:blank"]);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
// Le navigateur met un moment à ouvrir son port DevTools.
for (let i = 0; i < 50 && !target; i++) {
  await wait(200);
  try {
    target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === "page");
  } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
// Appels DevTools : chaque requête a un id, la réponse est rendue à la promesse correspondante.
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg), pending.delete(msg.id);
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id;
    pending.set(n, (msg) => (msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const evaluate = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "eval");
  return r.result.value;
};

async function open(width, height, { dark = true } = {}) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `${base}/prompteur.html?debug` });
  await wait(1500);
  await evaluate(`localStorage.clear(); localStorage.setItem('prompteur-width','50'); localStorage.setItem('prompteur-dark', '${dark ? 1 : 0}'); location.reload()`).catch(() => {});
  await wait(2000);
}

async function shot(name, clip) {
  const params = { format: "png" };
  if (clip) params.clip = { ...clip, scale: 1 };
  const { data } = await send("Page.captureScreenshot", params);
  writeFileSync(join(out, name), Buffer.from(data, "base64"));
  console.log("ok", name);
}

// Pose des pastilles numérotées sur les éléments (sélecteur → numéro).
const ANNOTATE = `(marks) => {
  document.querySelectorAll('.cap-mark').forEach(n => n.remove());
  for (const [sel, num, side] of marks) {
    const node = document.querySelector(sel);
    if (!node) throw new Error('introuvable : ' + sel);
    const r0 = node.getBoundingClientRect();
    const zone = side === 'zone';
    const r = zone ? { left: r0.left + 10, top: r0.top + 10, width: r0.width - 20, height: r0.height - 20 } : r0;
    const ring = document.createElement('div');
    ring.className = 'cap-mark';
    Object.assign(ring.style, { position:'fixed', left:(r.left-3)+'px', top:(r.top-3)+'px', width:(r.width+6)+'px',
      height:(r.height+6)+'px', border:(zone ? '3px dashed' : '2px solid') + ' #f43f5e', borderRadius:'8px', zIndex:9998, pointerEvents:'none' });
    const dot = document.createElement('div');
    dot.className = 'cap-mark';
    dot.textContent = num;
    const size = zone ? 30 : 20;
    const x = zone ? r.left + 10 : r.left - 9, y = zone ? r.top + 10 : r.top - 9;
    Object.assign(dot.style, { position:'fixed', left:x+'px', top:y+'px', width:size+'px', height:size+'px',
      borderRadius:'50%', background:'#f43f5e', color:'#fff', font:'bold '+(zone ? 17 : 12)+'px system-ui', display:'flex',
      alignItems:'center', justifyContent:'center', zIndex:9999, boxShadow:'0 1px 4px rgba(0,0,0,.5)' });
    document.body.append(ring, dot);
  }
}`;
const annotate = (marks) => evaluate(`(${ANNOTATE})(${JSON.stringify(marks)})`);

const PHRASES = [
  "Au nom de Dieu, le Clément, le Miséricordieux.",
  "Chers frères et sœurs, bienvenue à ce majlis du dixième jour de Mouharram.",
  "Ce soir, nous parlerons de la patience et de la constance face aux épreuves.",
  "L'Imam a dit : la patience est à la foi ce que la tête est au corps.",
];
const fillSubtitles = async () => {
  await evaluate(`(() => { for (const t of ${JSON.stringify(PHRASES)}) { const id = transcript.begin(); transcript.set(id, t); transcript.finalize(id); }
    const id = transcript.begin(); transcript.set(id, "Celui qui patiente dans l'épreuve…"); })()`);
  await wait(6000); // laisse le prompteur défiler jusqu'aux dernières phrases
};

// 1. Vue prompteur, commandes masquées
await open(1280, 720);
await fillSubtitles();
await annotate([
  ["#showControlsBtn", 1], ["#miniStartStopBtn", 2], ["#miniScrollIndicator", 3], ["#miniAudioIndicator", 4],
  [".prompteur-diapo", 5, "zone"], ["#webcamArea", 6, "zone"], [".prompteur-side-bottom", 7, "zone"],
]);
await shot("1-prompteur.png");

// 2 et 3. Panneau de commandes : fenêtre haute pour tout voir sans faire défiler
await open(1280, 2000);
await fillSubtitles();
await evaluate(`(() => { document.body.classList.remove('controls-hidden');
  const m = document.getElementById('vadMode'); m.value = 'server'; m.dispatchEvent(new Event('change'));
  document.getElementById('applyBtn').hidden = false; document.getElementById('applyHint').textContent = 'modifié'; })()`);
await wait(800);
const rect = await evaluate(`(() => { const p = document.getElementById('controlsPanel').getBoundingClientRect();
  const s = document.getElementById('settingsHost').getBoundingClientRect();
  const h = document.querySelector('.history-panel').getBoundingClientRect();
  return { x: p.left, width: p.width, split: s.top, end: h.bottom }; })()`);

await annotate([
  ["#hideControlsBtn", 1], ["#statusIndicator", 2], ["#startBtn", 3], ["#stopBtn", 4],
  ["#themeToggleBtn", 5], ["#swapLayoutBtn", 6], ["div:has(> #fontDecrBtn)", 7], ["div:has(> .trad-width-btn)", 8],
  ["div:has(> .trad-height-btn)", 9],
]);
await shot("2-commandes.png", { x: rect.x - 14, y: 0, width: rect.width + 14, height: rect.split });

await annotate([
  ["#providerSelect", 1], ["#sourceSelect", 2], ["#applyBtn", 3], [".instructions-block summary", 4],
  ["#vadMode", 5], ["#vadSilence", 6], ["#vadPrefix", 7],
  ["#micSelect", 8], ["#browserProcessing", 9], ["#noiseReduction", 10],
  ["#scrollSpeed", 11], ["#catchUp", 12], [".stats-panel", 13], [".history-panel summary", 14],
]);
await shot("3-reglages.png", { x: rect.x - 14, y: rect.split - 12, width: rect.width + 14, height: rect.end - rect.split + 20 });

// 3b. Réactivité : visible en mode sémantique seulement
await evaluate(`(() => { const m = document.getElementById('vadMode'); m.value = 'semantic'; m.dispatchEvent(new Event('change')); })()`);
await wait(300);
await annotate([["#vadEagerness", "R"]]);
const vad = await evaluate(`(() => { const r = document.getElementById('vadMode').closest('.vad-controls').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; })()`);
await shot("3b-reactivite.png", { x: vad.x - 14, y: vad.y - 12, width: vad.width + 14, height: vad.height + 20 });

// 4. Mode beige, mise en page inversée, traduction pleine hauteur
await open(1280, 720, { dark: false });
await evaluate(`(() => { document.getElementById('swapLayoutBtn').click(); document.querySelector(".trad-height-btn[data-height='100']").click(); })()`);
await fillSubtitles();
await shot("4-variante.png");

ws.close();
edge.kill();
await wait(500);
try {
  rmSync(profile, { recursive: true, force: true });
} catch {} // profil encore verrouillé par le navigateur : laissé dans le dossier temporaire
