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
    brow: "#d9d4ca", eyeRing: "#efe9dd", hatDrop: 18, shape: "badger"
  },
  {
    key: "panda",
    words: /\bpandas?\b|\bgiant\s+panda/i,
    fur: "#f6f2ea", line: "#2b2826", ear: "#25221f", earOuter: "#25221f", muzzle: "#fbf9f4",
    ink: "#1f1d1b", brow: "none", eyeRing: "#f6f2ea", lid: "#25221f",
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
/*  Faces (Descriptor)                          */
/* -------------------------------------------- */

const L = 101;
const R = 155;
const NOSE = `<path d="M112 168Q128 159 144 168Q142 179 128 183Q114 179 112 168Z" fill="INK"/>
  <ellipse cx="121" cy="168" rx="4.5" ry="2.2" fill="#fff" fill-opacity=".45"/>`;

const stroke = (d, color, width = 5) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const pupil = (cx, y, r, ink, glint = 2.6) =>
  `<circle cx="${cx}" cy="${y}" r="${r}" fill="${ink}"/>`
  + (glint ? `<circle cx="${(cx + r * 0.38).toFixed(1)}" cy="${(y - r * 0.38).toFixed(1)}" r="${glint}" fill="#fff"/>` : "");
const white = (cx, y, r) => `<circle cx="${cx}" cy="${y}" r="${r}" fill="#fbf7ee" stroke="INK" stroke-width="1.5"/>`;
const brows = (y, left, right, color, width = 5) =>
  stroke(`M88 ${y + left[0]}Q100 ${y + left[1]} 113 ${y + left[2]}`, color, width)
  + stroke(`M143 ${y + right[0]}Q155 ${y + right[1]} 168 ${y + right[2]}`, color, width);
/** A lid closing over the top half of an eye. */
const lid = (cx, y, b, r = 10) =>
  `<path d="M${cx - r} ${y}A${r} ${r} 0 0 1 ${cx + r} ${y}Z" fill="${b.lid ?? b.eyeRing ?? b.fur}"/>`
  + stroke(`M${cx - r} ${y}H${cx + r}`, b.ink, 3);

const SMILE = "M128 183V192M112 194Q120 202 128 193Q136 202 144 194";

/**
 * Faces: brows, eyes and mouth around the eye line `y`. `ring` puts the bear's pale eye rings behind
 * the eyes on dark fur; `under` draws on the muzzle first.
 */
export const FACES = [
  {
    key: "nervous",
    words: /\b(jittery|nervous|anxious|twitchy|jumpy|scared|panicky|paranoid|shaky)\b/i,
    draw: (b, y) => white(L, y, 11) + white(R, y, 11) + pupil(L, y + 1, 4.5, b.ink, 1.4) + pupil(R, y + 1, 4.5, b.ink, 1.4)
      + brows(y, [-14, -22, -27], [-27, -22, -14], b.brow)
      + stroke("M110 197q4.5 -5 9 0t9 0t9 0t9 0", b.ink, 4)
      + `<path d="M186 108q7 11 0 16q-7 -5 0 -16z" fill="#9fd6f2" stroke="#3d7591" stroke-width="2"/>`
  },
  {
    key: "rookie",
    words: /\b(rookie|new|newbie|young|green|eager|fresh|cub|keen|novice|trainee)\b/i,
    draw: (b, y) => pupil(L, y, 10.5, b.ink, 3.6) + pupil(R, y, 10.5, b.ink, 3.6)
      + `<circle cx="${L - 3}" cy="${y + 4}" r="1.6" fill="#fff"/><circle cx="${R - 3}" cy="${y + 4}" r="1.6" fill="#fff"/>`
      + brows(y, [-26, -35, -29], [-29, -35, -26], b.brow)
      + stroke("M128 183V189", b.ink, 4.5)
      + `<path d="M113 192Q128 214 143 192Z" fill="${b.ink}"/><path d="M121 203Q128 210 135 203Q128 199 121 203Z" fill="#e2788a"/>`,
    ring: true
  },
  {
    key: "washedup",
    words: /\b(washed[\s-]?up|tired|weary|burn(ed|t)[\s-]?out|has[\s-]?been|jaded|sleepy|exhausted)\b/i,
    draw: (b, y) => pupil(L, y + 2, 8, b.ink, 0) + pupil(R, y + 2, 8, b.ink, 0) + lid(L, y + 2, b) + lid(R, y + 2, b)
      + brows(y, [-13, -21, -19], [-19, -21, -13], b.brow)
      + stroke(`M92 ${y + 14}Q101 ${y + 19} 110 ${y + 14}M146 ${y + 14}Q155 ${y + 19} 164 ${y + 14}`, b.ink, 2.5)
      + stroke("M128 183V193M114 199H142", b.ink, 4.5),
    ring: true
  },
  {
    key: "retired",
    words: /\b(retired|old|elderly|aged|veteran|grand(pa|ma|father|mother)|senior|ancient|pensioner)\b/i,
    under: b => `<ellipse cx="128" cy="${b.shape === "badger" ? 194 : 190}" rx="34" ry="22" fill="#e9e4da" fill-opacity=".7"/>`,
    draw: (b, y) => pupil(L, y + 1, 7, b.ink) + pupil(R, y + 1, 7, b.ink)
      + brows(y, [-16, -25, -19], [-19, -25, -16], "#f3eee4", 9)
      + brows(y, [-16, -25, -19], [-19, -25, -16], "#cfc6b6", 2)
      + stroke(SMILE, b.ink, 4.5),
    ring: true
  },
  {
    key: "unhinged",
    words: /\b(unhinged|crazy|mad|wild|feral|manic|deranged|unstable|chaotic|berserk)\b/i,
    draw: (b, y) => white(L, y - 1, 13) + white(R, y + 2, 8) + pupil(L, y - 1, 4, b.ink, 1.3) + pupil(R, y + 3, 5, b.ink, 1.5)
      + stroke(`M86 ${y - 30}Q99 ${y - 25} 113 ${y - 17}`, b.brow) + stroke(`M143 ${y - 31}Q156 ${y - 39} 170 ${y - 26}`, b.brow)
      + stroke("M128 183V188", b.ink, 4.5)
      + `<path d="M104 190Q128 220 152 190Q128 198 104 190Z" fill="${b.ink}"/>`
      + `<path d="M110 192L114 199L118 194L122 201L126 195L130 201L134 195L138 201L142 194L146 199L149 192Q128 198 110 192Z" fill="#fbf7ee"/>`
  },
  {
    key: "slick",
    words: /\b(slick|smooth|suave|cool|charming|sly|dapper|slippery|cunning|confident)\b/i,
    draw: (b, y) => stroke(`M${L - 9} ${y}Q${L} ${y - 7} ${L + 9} ${y}`, b.ink, 4)
      + pupil(R, y + 1, 8, b.ink, 0) + lid(R, y + 1, b)
      + stroke(`M88 ${y - 16}Q100 ${y - 19} 113 ${y - 16}`, b.brow) + stroke(`M143 ${y - 24}Q155 ${y - 35} 168 ${y - 27}`, b.brow)
      + stroke("M128 183V192M114 197Q132 203 147 189", b.ink, 4.5),
    ring: true
  },
  {
    key: "incompetent",
    words: /\b(incompetent|clumsy|dopey|bumbling|hapless|confused|dim|dumb|goofy|dizzy|oblivious|useless)\b/i,
    draw: (b, y) => white(L, y, 11) + white(R, y, 11) + pupil(L + 5, y + 2, 6, b.ink, 1.6) + pupil(R - 5, y - 2, 6, b.ink, 1.6)
      + stroke(`M88 ${y - 24}Q100 ${y - 31} 113 ${y - 25}`, b.brow) + stroke(`M143 ${y - 16}Q155 ${y - 20} 168 ${y - 14}`, b.brow)
      + stroke(SMILE, b.ink, 4.5)
      + `<path d="M123 197Q122 212 130 213Q137 212 135 197Z" fill="#e2788a" stroke="${b.ink}" stroke-width="2"/>`
  },
  {
    key: "grumpy",
    words: /\b(grumpy|angry|mean|furious|surly|cranky|grouchy|hostile|bitter|scowling)\b/i,
    draw: (b, y) => pupil(L, y + 1, 8, b.ink) + pupil(R, y + 1, 8, b.ink)
      + brows(y, [-27, -22, -13], [-13, -22, -27], b.brow, 6)
      + stroke("M128 183V192M112 200Q128 189 144 200", b.ink, 4.5),
    ring: true
  },
  {
    key: "neutral",
    draw: (b, y) => pupil(L, y, 8, b.ink) + pupil(R, y, 8, b.ink)
      + brows(y, [-17, -27, -19], [-14, -18, -14], b.brow)
      + stroke(SMILE, b.ink, 4.5),
    ring: true
  }
];

const DEFAULT_FACE = FACES.at(-1);

/* -------------------------------------------- */
/*  Props (Role)                                */
/* -------------------------------------------- */

const headClipped = inner => `<g clip-path="url(#hh-head)">${inner}</g>`;

/**
 * Props worn on the face or head. `under` draws before the eyes (a mask has eye holes), `over`
 * after them. `edge` adds shapes to the sticker outline when a prop pokes out past the head.
 */
export const PROPS = [
  {
    key: "thief",
    words: /\b(thief|thieves|burglar|cat[\s-]?burglar|robber|pickpocket|crook|rogue|safe[\s-]?cracker|bandit|sneak)\b/i,
    under: (b, y) => `<path clip-path="url(#hh-head)" d="M40 ${y - 15}Q128 ${y - 26} 216 ${y - 15}L216 ${y + 13}Q128 ${y + 4} 40 ${y + 13}Z" fill="#1b1b20" stroke="#fff4dc" stroke-width="1.5"/>`
      + `<ellipse cx="${L}" cy="${y}" rx="13" ry="11" fill="#fbf7ee"/><ellipse cx="${R}" cy="${y}" rx="13" ry="11" fill="#fbf7ee"/>`
  },
  {
    key: "brains",
    words: /\b(brains?|mastermind|planner|genius|scientist|professor|smart|egghead|strategist|boffin|nerd)\b/i,
    over: (b, y) => `<g fill="#d6eef9" fill-opacity=".28" stroke="#c9a227" stroke-width="3.5"><circle cx="${L}" cy="${y}" r="16"/><circle cx="${R}" cy="${y}" r="16"/></g>`
      + stroke(`M117 ${y - 2}Q128 ${y - 8} 139 ${y - 2}M85 ${y - 4}L54 ${y - 12}M171 ${y - 4}L202 ${y - 12}`, "#c9a227", 3.5)
  },
  {
    key: "driver",
    words: /\b(driver|wheel[\s-]?man|getaway|pilot|racer|chauffeur|wheels)\b/i,
    over: (b, y) => headClipped(`<rect x="40" y="${y - 47}" width="176" height="9" fill="#5a3b22"/>`)
      + `<g stroke="#7d838c" stroke-width="5"><circle cx="106" cy="${y - 43}" r="13" fill="#a7dbe9"/><circle cx="150" cy="${y - 43}" r="13" fill="#a7dbe9"/></g>`
      + stroke(`M100 ${y - 48}Q104 ${y - 51} 109 ${y - 49}M144 ${y - 48}Q148 ${y - 51} 153 ${y - 49}`, "#fff", 2.5)
      + `<rect x="119" y="${y - 46}" width="18" height="6" rx="2" fill="#7d838c"/>`
  },
  {
    key: "hacker",
    words: /\b(hacker|techie|technician|tech|computers?|coder|programmer|netrunner|cyber\w*|geek)\b/i,
    over: (b, y) => `<g transform="translate(0 ${y - 142})">`
      + stroke("M52 146Q50 66 128 62Q206 66 204 146", "#2d2f36", 8)
      + `<rect x="36" y="128" width="24" height="40" rx="8" fill="#2d2f36"/><rect x="196" y="128" width="24" height="40" rx="8" fill="#2d2f36"/>`
      + `<rect x="40" y="136" width="8" height="24" rx="3" fill="#e59a10"/>`
      + stroke("M50 166Q66 206 102 202", "#2d2f36", 4) + `<circle cx="105" cy="202" r="5.5" fill="#2d2f36"/></g>`,
    edge: (b, y) => `<g transform="translate(0 ${y - 142})"><rect x="36" y="128" width="24" height="40" rx="8"/><rect x="196" y="128" width="24" height="40" rx="8"/></g>`
  },
  {
    key: "muscle",
    words: /\b(muscle|brawler|enforcer|heavy|strongman|strong|tough|bruiser|bouncer|goon|fighter)\b/i,
    over: (b, y) => headClipped(`<rect x="40" y="${y - 48}" width="176" height="17" fill="#c0392b"/><rect x="40" y="${y - 42}" width="176" height="4" fill="#fff4dc"/>`)
  },
  {
    key: "face",
    words: /\b(face|talker|con[\s-]?man|con[\s-]?artist|charmer|grifter|front[\s-]?man|front|diplomat|negotiator|socialite)\b/i,
    over: () => `<path d="M128 236L103 223V249Z M128 236L153 223V249Z" fill="#b33a2b" stroke="#5a1a12" stroke-width="2.5" stroke-linejoin="round"/>`
      + `<circle cx="128" cy="236" r="6.5" fill="#8e2a1f" stroke="#5a1a12" stroke-width="2"/>`,
    edge: () => `<path d="M103 223L153 249V223L103 249Z"/>`
  },
  { key: "none" }
];

const DEFAULT_PROP = PROPS.at(-1);

/* -------------------------------------------- */
/*  Hats (Hat)                                  */
/* -------------------------------------------- */

/**
 * Hats sit on top of the head, tilted a little. `shape` is the outline for the sticker edge; `art`
 * is the drawing. Coordinates are for a bear's head; the badger's sits lower (`hatDrop`).
 */
export const HATS = [
  {
    key: "baseball",
    words: /\b(baseball|ball[\s-]?cap|trucker|snapback)\b/i,
    shape: `<path d="M76 84C76 50 100 40 128 40C156 40 180 50 180 84Z"/><path d="M150 80C178 78 208 84 216 94C200 102 160 98 140 92Z"/>`,
    art: `<g stroke="#183450" stroke-width="3" stroke-linejoin="round"><path d="M150 80C178 78 208 84 216 94C200 102 160 98 140 92Z" fill="#234a70"/>`
      + `<path d="M76 84C76 50 100 40 128 40C156 40 180 50 180 84Z" fill="#2f5d8a"/></g>`
      + `<path d="M128 41V83M101 49Q108 66 106 84M155 49Q148 66 150 84" stroke="#183450" stroke-width="2" fill="none"/>`
      + `<circle cx="128" cy="40" r="5" fill="#2f5d8a" stroke="#183450" stroke-width="2.5"/>`
  },
  {
    key: "top",
    words: /\btop[\s-]?hat\b|\btop\b|\bstove[\s-]?pipe\b|\btopper\b/i,
    shape: `<ellipse cx="128" cy="80" rx="50" ry="10"/><rect x="98" y="16" width="60" height="64"/>`,
    art: `<g stroke="#121317" stroke-width="3" stroke-linejoin="round"><ellipse cx="128" cy="80" rx="50" ry="10" fill="#1f2026"/>`
      + `<path d="M98 78V16H158V78Q128 84 98 78Z" fill="#2a2b31"/><path d="M98 60H158V72Q128 77 98 72Z" fill="#b33a2b"/>`
      + `<ellipse cx="128" cy="16" rx="30" ry="5" fill="#34363d"/></g>`
  },
  {
    key: "bowler",
    words: /\b(bowler|derby)\b/i,
    shape: `<ellipse cx="128" cy="80" rx="54" ry="10"/><path d="M90 80C90 44 104 32 128 32C152 32 166 44 166 80Z"/>`,
    art: `<g stroke="#15110e" stroke-width="3" stroke-linejoin="round"><ellipse cx="128" cy="80" rx="54" ry="10" fill="#2b2420"/>`
      + `<path d="M90 80C90 44 104 32 128 32C152 32 166 44 166 80Q128 86 90 80Z" fill="#3b312b"/>`
      + `<path d="M90 68Q128 74 166 68V78Q128 84 90 78Z" fill="#1c1714"/></g>`
      + stroke("M104 50Q112 40 126 38", "#6b5d53", 3)
  },
  {
    key: "flatcap",
    words: /\b(flat[\s-]?cap|newsboy|cabbie|ivy\s+cap|cap)\b/i,
    shape: `<path d="M72 84C72 60 98 50 128 50C158 50 184 60 184 84Z"/><path d="M84 80C100 99 156 99 172 80Z"/>`,
    art: `<clipPath id="hh-cap"><path d="M72 84C72 60 98 50 128 50C158 50 184 60 184 84Q128 92 72 84Z"/></clipPath>`
      + `<path d="M72 84C72 60 98 50 128 50C158 50 184 60 184 84Q128 92 72 84Z" fill="#7d6a55"/>`
      + `<path clip-path="url(#hh-cap)" d="M70 46L50 92M84 46L64 92M98 46L78 92M112 46L92 92M126 46L106 92M140 46L120 92M154 46L134 92M168 46L148 92M182 46L162 92M196 46L176 92" stroke="#6a5a48" stroke-width="2" fill="none"/>`
      + `<path d="M72 84C72 60 98 50 128 50C158 50 184 60 184 84Q128 92 72 84Z" fill="none" stroke="#3f342a" stroke-width="3" stroke-linejoin="round"/>`
      + stroke("M82 70Q128 58 174 70", "#5f5040", 2.5)
      + `<path d="M84 82C100 99 156 99 172 82C156 90 100 90 84 82Z" fill="#5f5040" stroke="#3f342a" stroke-width="3" stroke-linejoin="round"/>`
      + `<circle cx="128" cy="53" r="4" fill="#5f5040" stroke="#3f342a" stroke-width="1.5"/>`
  },
  {
    key: "cowboy",
    words: /\b(cowboy|cowgirl|stetson|ten[\s-]?gallon|ranger|sheriff|western)\b/i,
    shape: `<path d="M48 76C58 92 198 92 208 76C216 66 210 60 200 64C186 72 70 72 56 64C46 60 40 66 48 76Z"/><path d="M90 74C90 44 100 30 116 34Q128 42 140 34C156 30 166 44 166 74Z"/>`,
    art: `<g stroke="#4a2f15" stroke-width="3" stroke-linejoin="round"><path d="M90 76C90 44 100 30 116 34Q128 42 140 34C156 30 166 44 166 76Z" fill="#a0703c"/>`
      + `<path d="M90 64Q128 70 166 64V74Q128 80 90 74Z" fill="#5a3b22"/>`
      + `<path d="M48 76C58 92 198 92 208 76C216 66 210 60 200 64C186 72 70 72 56 64C46 60 40 66 48 76Z" fill="#8a5c2e"/></g>`
      + stroke("M128 40V58", "#7c5329", 2.5)
  },
  {
    key: "fez",
    words: /\bfez\b/i,
    shape: `<path d="M100 80L108 32H148L156 80Z"/><circle cx="160" cy="62" r="7"/>`,
    art: `<path d="M100 80L108 32H148L156 80Q128 85 100 80Z" fill="#b3262a" stroke="#6e1518" stroke-width="3" stroke-linejoin="round"/>`
      + `<ellipse cx="128" cy="32" rx="20" ry="4" fill="#8e1d21" stroke="#6e1518" stroke-width="2.5"/>`
      + `<path d="M128 31Q152 33 158 56" stroke="#e5b62f" stroke-width="3" fill="none"/>`
      + `<path d="M154 55L162 55L164 68L152 68Z" fill="#e5b62f" stroke="#a37c12" stroke-width="2"/>`
  },
  {
    key: "crown",
    words: /\b(crown|tiara|diadem|king|queen|royal|regal|coronet)\b/i,
    shape: `<path d="M86 82L80 34L104 56L128 22L152 56L176 34L170 82Z"/>`,
    art: `<path d="M86 82L80 34L104 56L128 22L152 56L176 34L170 82Q128 88 86 82Z" fill="#e5b62f" stroke="#8a6510" stroke-width="3" stroke-linejoin="round"/>`
      + `<path d="M85 70Q128 76 171 70V81Q128 87 85 81Z" fill="#cf9b1c" stroke="#8a6510" stroke-width="2"/>`
      + `<circle cx="105" cy="76" r="4.5" fill="#c0392b"/><circle cx="128" cy="78" r="5" fill="#2e6fb5"/><circle cx="151" cy="76" r="4.5" fill="#2e9b57"/>`
      + `<g fill="#f4d46b" stroke="#8a6510" stroke-width="2"><circle cx="80" cy="34" r="4.5"/><circle cx="128" cy="22" r="5"/><circle cx="176" cy="34" r="4.5"/></g>`
  },
  {
    key: "beret",
    words: /\b(beret|tam)\b/i,
    shape: `<ellipse cx="122" cy="72" rx="58" ry="20" transform="rotate(-6 122 72)"/><rect x="118" y="42" width="8" height="12"/>`,
    art: `<g transform="rotate(-6 122 72)"><ellipse cx="122" cy="72" rx="58" ry="20" fill="#b33a2b" stroke="#6e1d15" stroke-width="3"/>`
      + `<path d="M72 76Q122 90 172 76" stroke="#8e2a1f" stroke-width="3" fill="none"/></g>`
      + stroke("M122 54V43", "#6e1d15", 5)
  },
  {
    key: "beanie",
    words: /\b(beanie|toque|tuque|bobble|knit|knitted|woolly|pom[\s-]?pom)\b/i,
    tilt: 0,
    shape: `<path d="M72 92C72 42 100 30 128 30C156 30 184 42 184 92Z"/><circle cx="128" cy="26" r="13"/>`,
    art: `<g stroke="#8a4214" stroke-width="3" stroke-linejoin="round"><path d="M74 80C74 42 100 30 128 30C156 30 182 42 182 80Z" fill="#e07a2c"/>`
      + `<rect x="70" y="72" width="116" height="20" rx="7" fill="#c9641c"/></g>`
      + `<path d="M90 74V44M106 74V35M122 74V31M138 74V31M154 74V35M170 74V46" stroke="#c9641c" stroke-width="3" fill="none"/>`
      + `<path d="M84 76V90M98 76V90M112 76V90M126 76V90M140 76V90M154 76V90M168 76V90" stroke="#a9541a" stroke-width="2.5" fill="none"/>`
      + `<circle cx="128" cy="26" r="13" fill="#f3ead8" stroke="#b8ab92" stroke-width="2.5"/>`
  },
  {
    key: "fedora",
    words: /\b(fedora|trilby|homburg|panama|detective|gangster|noir|porkpie|pork[\s-]?pie)\b/i,
    shape: `<ellipse cx="128" cy="80" rx="60" ry="12"/><path d="M92 80C92 56 102 42 128 42C154 42 164 56 164 80Z"/>`,
    art: `<g stroke="#1f222a" stroke-width="3" stroke-linejoin="round"><ellipse cx="128" cy="80" rx="60" ry="12" fill="#2f333d"/>`
      + `<path d="M92 80C92 56 102 42 128 42C154 42 164 56 164 80Z" fill="#3c414d"/>`
      + `<path d="M92.6 67H163.4V79H92.6Z" fill="#e59a10"/><path d="M113 48Q128 57 143 48" fill="none"/></g>`
  },
  { key: "none" }
];

const DEFAULT_HAT = HATS.at(-1);

/* -------------------------------------------- */
/*  Matching                                    */
/* -------------------------------------------- */

const pick = (list, text, fallback) => list.find(item => item.words?.test(text ?? "")) ?? fallback;

/** The layer keys a bear's fields choose. */
export function portraitKeys(system = {}) {
  return {
    bear: pick(BEARS, system.bearType, DEFAULT_BEAR).key,
    face: pick(FACES, system.descriptor, DEFAULT_FACE).key,
    prop: pick(PROPS, system.role, DEFAULT_PROP).key,
    hat: pick(HATS, system.hat, DEFAULT_HAT).key
  };
}

/** One string per combination, to tell whether a portrait needs redrawing. */
export const portraitKey = keys =>
  [keys.bear ?? "brown", keys.face ?? "neutral", keys.prop ?? "none", keys.hat ?? "none"].join("|");

/* -------------------------------------------- */
/*  Drawing                                     */
/* -------------------------------------------- */

function bearHead(b) {
  if (b.shape === "badger") {
    return `<g stroke="${b.line}" stroke-width="4"><circle cx="58" cy="122" r="15" fill="${b.fur}"/><circle cx="198" cy="122" r="15" fill="${b.fur}"/></g>`
      + `<clipPath id="hh-head"><ellipse cx="128" cy="160" rx="82" ry="68"/></clipPath>`
      + `<ellipse cx="128" cy="160" rx="84" ry="70" fill="${b.fur}" stroke="${b.line}" stroke-width="4"/>`
      + `<path clip-path="url(#hh-head)" fill="#dcd7cc" d="M30 168Q64 132 128 130Q192 132 226 168L226 70L30 70Z"/>`
      + `<path clip-path="url(#hh-head)" fill="none" stroke="#b9b3a7" stroke-width="3" d="M30 168Q64 132 128 130Q192 132 226 168"/>`;
  }
  return `<g stroke="${b.line}" stroke-width="4" stroke-linejoin="round"><circle cx="60" cy="92" r="26" fill="${b.earOuter ?? b.fur}"/>`
    + `<circle cx="196" cy="92" r="26" fill="${b.earOuter ?? b.fur}"/></g>`
    + `<circle cx="61" cy="95" r="13" fill="${b.ear}"/><circle cx="195" cy="95" r="13" fill="${b.ear}"/>`
    + HEAD_CLIP + `<circle cx="128" cy="152" r="80" fill="${b.fur}" stroke="${b.line}" stroke-width="4"/>`;
}

function muzzle(b) {
  if (b.shape === "badger") return `<ellipse cx="128" cy="192" rx="38" ry="26" fill="${b.muzzle}"/>`;
  if (b.muzzleShape === "long") return `<ellipse cx="128" cy="190" rx="38" ry="36" fill="${b.muzzle}"/>`;
  return `<ellipse cx="128" cy="186" rx="43" ry="31" fill="${b.muzzle}"/>`;
}

const eyeLine = b => (b.shape === "badger" ? 150 : 142);

function eyeRings(b, y) {
  if (!b.eyeRing) return "";
  return `<circle cx="${L}" cy="${y}" r="11.5" fill="${b.eyeRing}"/><circle cx="${R}" cy="${y}" r="11.5" fill="${b.eyeRing}"/>`;
}

function hatLayer(b, hat, outline) {
  if (!hat.shape) return "";
  const place = `translate(0 ${b.hatDrop ?? 0}) rotate(${hat.tilt ?? -8} 128 80)`;
  return `<g transform="${place}">${outline ? hat.shape : hat.art}</g>`;
}

/** The pale sticker edge that keeps the token readable on any map. */
function sticker(b, prop, hat) {
  const head = b.shape === "badger"
    ? `<circle cx="58" cy="122" r="15"/><circle cx="198" cy="122" r="15"/><ellipse cx="128" cy="160" rx="84" ry="70"/>`
    : `<circle cx="60" cy="92" r="26"/><circle cx="196" cy="92" r="26"/><circle cx="128" cy="152" r="80"/>`;
  return `<g fill="#fff4dc" stroke="#fff4dc" stroke-width="16" stroke-linejoin="round">${head}`
    + (prop.edge?.(b, eyeLine(b)) ?? "") + hatLayer(b, hat, true) + `</g>`;
}

/** The full SVG for a set of layer keys. */
export function portraitSvg(keys) {
  const b = BEARS.find(x => x.key === keys.bear) ?? DEFAULT_BEAR;
  const face = FACES.find(x => x.key === keys.face) ?? DEFAULT_FACE;
  const prop = PROPS.find(x => x.key === keys.prop) ?? DEFAULT_PROP;
  const hat = HATS.find(x => x.key === keys.hat) ?? DEFAULT_HAT;
  const y = eyeLine(b);
  return (`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 ${SIZE} ${SIZE}">`
    + sticker(b, prop, hat) + bearHead(b) + (b.markings ?? "") + muzzle(b) + (face.under?.(b) ?? "")
    + (face.ring ? eyeRings(b, y) : "") + (prop.under?.(b, y) ?? "")
    + NOSE + face.draw(b, y) + (prop.over?.(b, y) ?? "") + hatLayer(b, hat, false)
    + `</svg>`).replaceAll("INK", b.ink);
}

/** Image data for an actor's img or a token texture. */
export function portraitData(keys) {
  const svg = portraitSvg(keys).replace(/\s*\n\s*/g, " ");
  return DATA_PREFIX + btoa(svg);
}

/** Is this image one of ours? */
export const isGeneratedPortrait = img => typeof img === "string" && img.startsWith(DATA_PREFIX);
