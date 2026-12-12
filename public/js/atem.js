import { STAGE, ZONES, INSET, innerZone, atemBox, patternBox } from "./shared/studio.js";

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
  const zone = innerZone(ZONES[zoneKey]);
  const box = atemBox(zone, mode, stage);
  const scale = (v, axis) => Math.round((v / STAGE[axis]) * stage[axis]);
  const rows = [
    ["Type de key", "DVE"],
    ["Source (Fill)", "PC Diapo"],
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
  rows.push(
    ["Bordure (Border)", "désactivée"],
    ["Rotation / Ombre", "aucune"],
    [
      "Image à l'écran",
      `${scale(box.visiblePx.w, "w")} × ${scale(box.visiblePx.h, "h")} px, centrée dans le cadre vert`,
    ],
  );
  return rows;
}

function patternRows(zoneKey, stage) {
  const p = patternBox(ZONES[zoneKey], stage);
  const scale = (v, axis) => Math.round((v / STAGE[axis]) * stage[axis]);
  return [
    ["Type de key", "Pattern"],
    ["Source (Fill)", "Caméra, plein cadre, sans réduction"],
    ["Motif (Pattern)", "rectangle (Box)"],
    ["Position horizontale", `${p.centerX.toFixed(3).replace(".", ",")}  (0 = gauche, 1 = droite)`],
    ["Position verticale", `${p.centerYFromTop.toFixed(3).replace(".", ",")} depuis le haut  (${p.centerYFromBottom.toFixed(3).replace(".", ",")} si votre ATEM compte depuis le bas)`],
    ["Size (départ)", `${fmt(p.sizePct)} %`],
    ["Symmetry (départ)", `${fmt(p.symmetryPct)} %`],
    ["Softness", "0 %"],
    ["Invert", "désactivé"],
    ["Bordure", "désactivée"],
    ["Fenêtre visée", `${fmt(p.widthPct)} % × ${fmt(p.heightPct)} % de l'écran = ${scale(p.px.w, "w")} × ${scale(p.px.h, "h")} px`],
  ];
}
function drawPreview() {
  const preview = $("preview");
  const pct = (v, total) => `${(v / total) * 100}%`;
  const labels = {
    diapo: ["PC Diapo", "DVE"],
    camera: ["Caméra", "key Pattern"],
    traduction: ["PC Traduction", "source de fond"],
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

  drawPreview();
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
    "Source de fond (Preview, puis Program)",
    "Ce PC affiche la page Studio : fond noir, cadres verts, textes. C'est l'image de départ : la diapo et la caméra viennent s'incruster dans les cadres vides.",
    list([
      "Sur le PC : ouvrir http://<adresse-du-PC>:3000/prompteur.html?layout=studio, plein écran (F11), sortie 1920×1080.",
      "Le mode Studio est aussi activable par ⚙ → Mise en page → Studio.",
    ]),
    table([
      ["Rôle sur l'ATEM", "source en Preview, puis Program (bus Program/Preview)"],
      ["Key", "aucune : pas de Luma, pas de DVE"],
    ]),
  );

  card(
    $("cardDiapo"),
    "PC Diapo",
    "Diapositives : key DVE",
    "Le PC Diapo sort ses diapos en plein écran 16:9 ; le DVE les réduit dans le cadre du haut à gauche.",
    table(dveRows("diapo", diapoMode, stage)),
  );

  card(
    $("cardCamera"),
    "Caméra",
    "Image de l'orateur : key Pattern",
    "La key Pattern découpe une fenêtre rectangulaire dans l'image de la caméra, sans la réduire (le DVE est déjà pris par la diapo). La caméra doit donc être cadrée pour que l'orateur se trouve dans la partie droite de l'image.",
    table(patternRows("camera", stage)),
    el("p", {
      className: "muted",
      textContent:
        "Size et Symmetry dépendent de la façon dont l'ATEM dessine le motif : ce sont des valeurs de départ. Réglez-les en visant le cadre vert de la zone Caméra visible dans la Preview : la fenêtre doit toucher le cadre sans le recouvrir (marge de " + INSET + " px).",
    }),
  );

  card(
    $("cardOrder"),
    "Couches",
    "Montage",
    null,
    list(
      [
        "Preview, puis Program : PC Traduction (fond).",
        "Upstream key (DVE) : PC Diapo.",
        "Upstream key (Pattern) : Caméra. Elle est indépendante du DVE ; la diapo et la caméra ne se chevauchent pas, leur ordre n'importe pas.",
        "Allumer les deux keys « On Air » (ou les mettre dans la transition) pour qu'elles apparaissent au Program.",
        "Il faut deux upstream keyers (un DVE, un Pattern) : vérifiez ce que propose votre ATEM.",
        "Les étiquettes « Diapo » et « Caméra » du PC Traduction sont recouvertes par les images incrustées ; le cadre vert reste visible.",
        "Enregistrer le résultat comme Macro pour le retrouver d'un événement à l'autre.",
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
["formatSelect", "diapoMode"].forEach((id) => $(id).addEventListener("change", render));

fillFormats();
$("diapoMode").value = ZONES.diapo.mode;
render();
