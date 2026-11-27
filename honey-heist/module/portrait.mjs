// Portraits built from layers: a bear (from Type of bear), a face (Descriptor), a prop (Role) and a
// hat (Hat). The layers are drawn here as SVG and stacked into one image, stored on the actor as
// image data, so no file exists per combination and players need no upload rights.
//
// Fields are free text. Each layer matches ordinary words (polar, panda, fez...) and falls back to a
// plain version when nothing matches. All art is original.

const SIZE = 256;
const DATA_PREFIX = "data:image/svg+xml;base64,";

/* -------------------------------------------- */
/*  Bears                                       */
/* -------------------------------------------- */

const BROWN = {
  fur: "#8c4f1e", line: "#3a2414", ear: "#c98a52", muzzle: "#e6b77d",
  ink: "#2a1a0e", brow: "#3a2414", eyeRing: null, hatDrop: 0, markings: ""
};

const HEAD_CLIP = `<clipPath id="hh-head"><circle cx="128" cy="152" r="78"/></clipPath>`;

/**
 * Each bear: words that pick it, its colours, and markings drawn over the head.
 * Order matters: the first match wins.
 */
export const BEARS = [
  {
    key: "honeybadger",
    words: /\bhoney\s*badgers?\b|\bbadgers?\b/i,
    fur: "#1f1c1a", line: "#0e0d0c", ear: "#3a3532", muzzle: "#57504a", ink: "#0e0d0c",
    brow: "#d9d4ca", eyeRing: "#efe9dd", hatDrop: 14, shape: "badger"
  },
  {
    key: "panda",
    words: /\bpandas?\b|\bgiant\s+panda/i,
    fur: "#f6f2ea", line: "#2b2826", ear: "#25221f", earOuter: "#25221f", muzzle: "#fbf9f4",
    ink: "#1f1d1b", brow: "none", eyeRing: "#f6f2ea",
    markings: `<g fill="#25221f">
      <ellipse cx="98" cy="146" rx="25" ry="19" transform="rotate(-32 98 146)"/>
      <ellipse cx="158" cy="146" rx="25" ry="19" transform="rotate(32 158 146)"/></g>`
  },
  {
    key: "polar",
    words: /\bpolar\b|\bice\s*bears?\b|\bwhite\s+bears?\b/i,
    fur: "#f3eee2", line: "#8f8472", ear: "#e2d5bd", muzzle: "#fbf8f0", ink: "#24201c", brow: "#8f8472"
  },
  {
    key: "spectacled",
    words: /\bspectacled\b|\bandean\b/i,
    fur: "#2b2521", line: "#120f0d", ear: "#4a3f37", muzzle: "#ead4a6", ink: "#120f0d",
    brow: "#ead4a6", eyeRing: "#ead4a6",
    markings: `<g fill="none" stroke="#ead4a6" stroke-width="7">
      <ellipse cx="101" cy="142" rx="17" ry="15"/><ellipse cx="155" cy="142" rx="17" ry="15"/>
      <path d="M118 140Q128 134 138 140"/></g>`
  },
  {
    key: "sun",
    words: /\bsun\b|\bhoney\s*bears?\b|\bmalayan\b/i,
    fur: "#26201c", line: "#100d0b", ear: "#3d342e", muzzle: "#e4b26e", ink: "#100d0b",
    brow: "#e4b26e", eyeRing: "#e4b26e",
    markings: `<path clip-path="url(#hh-head)" d="M84 224Q128 250 172 224Q128 238 84 224Z" fill="#f0c36d"/>`
  },
  {
    key: "sloth",
    words: /\bsloth\s*bears?\b|\bshaggy\b/i,
    fur: "#3b3029", line: "#16110e", ear: "#4c3f36", muzzle: "#d8c5ab", ink: "#16110e",
    brow: "#d8c5ab", eyeRing: "#d8c5ab", muzzleShape: "long",
    markings: `<path clip-path="url(#hh-head)" fill="#2a221d"
      d="M48 150L58 112L70 128L78 92L92 116L102 80L114 108L128 76L142 108L154 80L164 116L178 92L186 128L198 112L208 150L208 60L48 60Z"/>`
  },
  {
    key: "grizzly",
    words: /\bgrizzl(y|ies)\b|\bkodiak\b/i,
    fur: "#7a5636", line: "#33220f", ear: "#b58f63", muzzle: "#dcb684", ink: "#2a1a0e", brow: "#33220f",
    markings: `<path clip-path="url(#hh-head)" fill="#c4a273" fill-opacity=".55"
      d="M44 140Q128 48 212 140Q170 104 128 104Q86 104 44 140Z"/>`
  },
  {
    key: "black",
    words: /\bblack\b|\bamerican\s+black\b/i,
    fur: "#24201d", line: "#0f0d0c", ear: "#3c342f", muzzle: "#b9895a", ink: "#0f0d0c",
    brow: "#b9895a", eyeRing: "#b9895a"
  },
  {
    key: "cinnamon",
    words: /\bcinnamon\b/i,
    fur: "#a5652c", line: "#43260f", ear: "#d49b62", muzzle: "#ecc58f", ink: "#2a1a0e", brow: "#43260f"
  },
  { key: "brown", words: /\bbrown\b|\bbears?\b/i }
].map(bear => ({ ...BROWN, ...bear }));

const DEFAULT_BEAR = BEARS.find(b => b.key === "brown");

/* -------------------------------------------- */
/*  Matching                                    */
/* -------------------------------------------- */

const pick = (list, text, fallback) => list.find(item => item.words?.test(text ?? "")) ?? fallback;

/** The layer keys a bear's fields choose. */
export function portraitKeys(system = {}) {
  return {
    bear: pick(BEARS, system.bearType, DEFAULT_BEAR).key
  };
}

/** One string per combination, to tell whether a portrait needs redrawing. */
export const portraitKey = keys => [keys.bear].join("|");

/* -------------------------------------------- */
/*  Drawing                                     */
/* -------------------------------------------- */

function bearHead(b) {
  if (b.shape === "badger") {
    return `
  <g stroke="${b.line}" stroke-width="4"><circle cx="58" cy="122" r="15" fill="${b.fur}"/>
    <circle cx="198" cy="122" r="15" fill="${b.fur}"/></g>
  <clipPath id="hh-head"><ellipse cx="128" cy="160" rx="82" ry="68"/></clipPath>
  <ellipse cx="128" cy="160" rx="84" ry="70" fill="${b.fur}" stroke="${b.line}" stroke-width="4"/>
  <path clip-path="url(#hh-head)" fill="#dcd7cc" d="M30 168Q64 132 128 130Q192 132 226 168L226 70L30 70Z"/>
  <path clip-path="url(#hh-head)" fill="none" stroke="#b9b3a7" stroke-width="3" d="M30 168Q64 132 128 130Q192 132 226 168"/>`;
  }
  return `
  <g stroke="${b.line}" stroke-width="4" stroke-linejoin="round">
    <circle cx="60" cy="92" r="26" fill="${b.earOuter ?? b.fur}"/>
    <circle cx="196" cy="92" r="26" fill="${b.earOuter ?? b.fur}"/>
  </g>
  <circle cx="61" cy="95" r="13" fill="${b.ear}"/>
  <circle cx="195" cy="95" r="13" fill="${b.ear}"/>
  ${HEAD_CLIP}
  <circle cx="128" cy="152" r="80" fill="${b.fur}" stroke="${b.line}" stroke-width="4"/>`;
}

function muzzle(b) {
  if (b.shape === "badger") return `<ellipse cx="128" cy="192" rx="38" ry="26" fill="${b.muzzle}"/>`;
  if (b.muzzleShape === "long") return `<ellipse cx="128" cy="190" rx="38" ry="36" fill="${b.muzzle}"/>`;
  return `<ellipse cx="128" cy="186" rx="43" ry="31" fill="${b.muzzle}"/>`;
}

/** The default face: steady eyes, a small smile. */
function face(b) {
  const eyeY = b.shape === "badger" ? 150 : 142;
  const ring = b.eyeRing
    ? `<circle cx="101" cy="${eyeY}" r="11.5" fill="${b.eyeRing}"/><circle cx="155" cy="${eyeY}" r="11.5" fill="${b.eyeRing}"/>`
    : "";
  return `
  ${ring}
  <path d="M88 ${eyeY - 17}Q100 ${eyeY - 27} 113 ${eyeY - 19}" fill="none" stroke="${b.brow}" stroke-width="5" stroke-linecap="round"/>
  <path d="M143 ${eyeY - 14}Q155 ${eyeY - 18} 168 ${eyeY - 14}" fill="none" stroke="${b.brow}" stroke-width="5" stroke-linecap="round"/>
  <circle cx="101" cy="${eyeY}" r="8" fill="${b.ink}"/>
  <circle cx="155" cy="${eyeY}" r="8" fill="${b.ink}"/>
  <circle cx="104" cy="${eyeY - 3}" r="2.6" fill="#fff"/>
  <circle cx="158" cy="${eyeY - 3}" r="2.6" fill="#fff"/>
  <path d="M112 168Q128 159 144 168Q142 179 128 183Q114 179 112 168Z" fill="${b.ink}"/>
  <ellipse cx="121" cy="168" rx="4.5" ry="2.2" fill="#fff" fill-opacity=".45"/>
  <path d="M128 183V192M112 194Q120 202 128 193Q136 202 144 194" fill="none" stroke="${b.ink}" stroke-width="4.5"
        stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** The pale sticker edge that keeps the token readable on any map. */
function sticker(b) {
  const head = b.shape === "badger"
    ? `<circle cx="58" cy="122" r="15"/><circle cx="198" cy="122" r="15"/><ellipse cx="128" cy="160" rx="84" ry="70"/>`
    : `<circle cx="60" cy="92" r="26"/><circle cx="196" cy="92" r="26"/><circle cx="128" cy="152" r="80"/>`;
  return `<g fill="#fff4dc" stroke="#fff4dc" stroke-width="16" stroke-linejoin="round">${head}</g>`;
}

/** The full SVG for a set of layer keys. */
export function portraitSvg(keys) {
  const b = BEARS.find(bear => bear.key === keys.bear) ?? DEFAULT_BEAR;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 ${SIZE} ${SIZE}">`
    + sticker(b) + bearHead(b) + (b.markings ?? "") + muzzle(b) + face(b)
    + `</svg>`;
}

/** Image data for an actor's img or a token texture. */
export function portraitData(keys) {
  const svg = portraitSvg(keys).replace(/\s*\n\s*/g, " ");
  return DATA_PREFIX + btoa(svg);
}

/** Is this image one of ours? */
export const isGeneratedPortrait = img => typeof img === "string" && img.startsWith(DATA_PREFIX);
