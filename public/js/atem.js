import { STAGE, ZONES, atemBox } from "./shared/studio.js";

/**
 * Particularités de chaque mélangeur. Les valeurs d'incrustation (%, unités du DVE)
 * ne dépendent pas du modèle : seuls le branchement et les formats changent.
 */
const MODELS = {
  ps4k: {
    name: "ATEM Production Studio 4K",
    connect: "Entrées SDI : brancher chaque PC par un convertisseur HDMI → SDI (ex. Blackmagic Mini Converter).",
    formats: ["1080p50", "1080p59.94", "2160p25", "2160p29.97"],
    notes: [
      "En 2160p (UHD), laissez les PC en 1920×1080 : l'ATEM les met à l'échelle, les valeurs restent identiques.",
    ],
  },
  constellation: {
    name: "ATEM Constellation HD",
    connect: "Entrées SDI : brancher chaque PC par un convertisseur HDMI → SDI.",
    formats: ["1080p50", "1080p59.94", "1080i50", "1080i59.94"],
    notes: ["Préférez le progressif (1080p) : le texte défilant est plus net qu'en entrelacé."],
  },
  miniExtremeIso: {
    name: "ATEM Mini Extreme ISO",
    connect: "Entrées HDMI : brancher chaque PC directement (adaptateur USB-C/DisplayPort → HDMI si besoin).",
    formats: ["1080p50", "1080p59.94"],
    notes: [
      "Le format de sortie se règle dans ATEM Setup / Software Control (Output). Gardez le même pour tous les PC.",
    ],
  },
};

const fmt = (n, digits = 2) => n.toFixed(digits).replace(".", ",");
const signed = (n) => (n > 0 ? `+${fmt(n)}` : fmt(n));

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function table(rows) {
  return el("table", {}, ...rows.map(([k, v]) => el("tr", {}, el("td", { textContent: k }), el("td", { textContent: v }))));
}

function list(items, tag = "ul") {
  return el(tag, {}, ...items.map((t) => el("li", { textContent: t })));
}

function card(host, tag, title, intro, ...blocks) {
  host.replaceChildren(
    el("span", { className: "tag", textContent: tag }),
    el("h2", { textContent: title }),
    ...(intro ? [el("p", { className: "muted", textContent: intro })] : []),
    ...blocks,
  );
}

function dveRows(zoneKey, mode, stage) {
  const zone = ZONES[zoneKey];
  const box = atemBox(zone, mode, stage);
  const rows = [
    ["Type de key", "DVE (Picture in Picture)"],
    ["Size", `${fmt(box.sizePct)} %`],
    ["Position X", `${signed(box.x)}`],
    ["Position Y", `${signed(box.y)}  (positif = vers le haut)`],
  ];
  if (box.cropSidePct > 0) {
    rows.push(["Recadrage gauche et droite", `${fmt(box.cropSidePct)} % de l'image, chaque côté`]);
  }
  if (box.cropTopBottomPct > 0) {
    rows.push(["Recadrage haut et bas", `${fmt(box.cropTopBottomPct)} % de l'image, chaque côté`]);
  }
  rows.push(["Bordure", "désactivée (le cadre vert vient du PC Traduction)"]);
  const px = (v) => Math.round((v / STAGE.w) * stage.w);
  rows.push([
    "Zone à l'écran",
    `${Math.round((box.visiblePx.w / STAGE.w) * stage.w)} × ${Math.round((box.visiblePx.h / STAGE.h) * stage.h)} px, à ${px(zone.x)}, ${Math.round((zone.y / STAGE.h) * stage.h)}`,
  ]);
  return { rows, box };
}

function drawPreview(diapoMode, cameraMode) {
  const preview = $("preview");
  const pct = (v, total) => `${(v / total) * 100}%`;
  const labels = {
    diapo: ["PC Diapo", diapoMode === "fit" ? "image entière" : "recadrée"],
    camera: ["Caméra", cameraMode === "fill" ? "recadrée" : "image entière"],
    traduction: ["PC Traduction", "bandeau de texte"],
  };
  preview.replaceChildren(
    ...Object.entries(ZONES).map(([key, z]) =>
      el(
        "div",
        { className: "zone" },
        el("span", {}, labels[key][0], el("small", { textContent: labels[key][1] })),
      ),
    ),
  );
  Object.keys(ZONES).forEach((key, i) => {
    const z = ZONES[key];
    Object.assign(preview.children[i].style, {
      left: pct(z.x, STAGE.w),
      top: pct(z.y, STAGE.h),
      width: pct(z.w, STAGE.w),
      height: pct(z.h, STAGE.h),
    });
  });
}

function render() {
  const model = MODELS[$("modelSelect").value];
  const format = $("formatSelect").value;
  const uhd = format.startsWith("2160");
  const stage = uhd ? { w: 3840, h: 2160 } : { w: 1920, h: 1080 };
  const diapoMode = $("diapoMode").value;
  const cameraMode = $("cameraMode").value;

  drawPreview(diapoMode, cameraMode);
  $("previewNote").textContent = `Sortie ${stage.w}×${stage.h} (${format}). Le cadre vert et les étiquettes sont dessinés par le PC Traduction.`;

  card(
    $("modelCard"),
    "ATEM",
    model.name,
    model.connect,
    list([
      `Format de l'ATEM : ${format} ; réglez les trois PC sur 1920×1080 à la même fréquence (50 ou 59,94 Hz).`,
      "Ordre de montage : voir « Ordre des couches » ci-dessous.",
      ...model.notes,
    ]),
  );

  card(
    $("cardTraduction"),
    "PC Traduction",
    "Bandeau de traduction, cadres et étiquettes",
    "Ce PC affiche la page Studio : fond noir, cadres verts, textes. Le noir devient transparent grâce à une key de luminance.",
    list(
      [
        "Sur le PC : ouvrir http://<adresse-du-PC>:3000/prompteur.html?layout=studio, plein écran (F11), sortie 1920×1080.",
        "Le mode Studio est aussi activable par ⚙ → Mise en page → Studio.",
      ],
    ),
    table([
      ["Type de key", "Luma"],
      ["Source Fill / Key", "la même entrée (PC Traduction)"],
      ["Pre Multiplied Key", "activé"],
      ["Clip", "≈ 5 %"],
      ["Gain", "≈ 100 %"],
      ["Position / taille", "aucune (plein cadre, pas de DVE)"],
    ]),
    el("p", { className: "muted", textContent: "Clip et Gain : à ajuster à l'œil pour que le texte soit plein et le fond totalement transparent (pas de halo gris autour du texte)." }),
  );

  const diapo = dveRows("diapo", diapoMode, stage);
  card(
    $("cardDiapo"),
    "PC Diapo",
    "Diapositives",
    "Le PC Diapo sort ses diapos en plein écran 16:9 ; l'ATEM les réduit dans la zone du haut à gauche.",
    table(diapo.rows),
  );

  const cam = dveRows("camera", cameraMode, stage);
  card(
    $("cardCamera"),
    "Caméra",
    "Image de l'orateur",
    "Caméra plein cadre 16:9 ; l'ATEM la réduit et la recadre dans la colonne de droite.",
    table(cam.rows),
  );

  card(
    $("cardOrder"),
    "Couches",
    "Ordre des couches (du fond vers le dessus)",
    null,
    list(
      [
        "Fond : entrée noire (Black) ou Color Bars désactivées.",
        "Key DVE n°1 : PC Diapo (réglages ci-dessus).",
        "Key DVE n°2 : Caméra (réglages ci-dessus).",
        "Key Luma (downstream ou upstream, au-dessus de tout) : PC Traduction.",
        "Si votre ATEM n'a qu'un seul DVE : mettre la Diapo en DVE et la Caméra dans une boîte SuperSource (mêmes valeurs de Size / X / Y), ou la caméra en DVE et la Diapo en SuperSource.",
        "Enregistrer le résultat comme Macro (ou Snapshot) pour le retrouver d'un événement à l'autre.",
      ],
      "ol",
    ),
  );
}

const modelSelect = $("modelSelect");
modelSelect.replaceChildren(
  ...Object.entries(MODELS).map(([key, m]) => el("option", { value: key, textContent: m.name })),
);

function fillFormats() {
  const model = MODELS[modelSelect.value];
  $("formatSelect").replaceChildren(...model.formats.map((f) => el("option", { value: f, textContent: f })));
}

modelSelect.addEventListener("change", () => {
  fillFormats();
  render();
});
["formatSelect", "diapoMode", "cameraMode"].forEach((id) => $(id).addEventListener("change", render));

fillFormats();
$("diapoMode").value = ZONES.diapo.mode;
$("cameraMode").value = ZONES.camera.mode;
render();
