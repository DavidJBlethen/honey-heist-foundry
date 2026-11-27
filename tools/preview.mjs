// Renders the sheets and chat cards from the system's real code and templates, inside a mock
// Foundry window, and saves PNGs to preview/. The fake core styles sit in CSS cascade layers
// (as in Foundry v13+) and are deliberately loud, so anything that leaks into the sheet shows up.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import {
  MockRollTable, REPO_DIR, SYSTEM_DIR, i18n, loadSystem, makeBear, makeNpc, queueDice, renderTemplate, state
} from "../tests/helpers/foundry-mock.mjs";

const OUT = path.join(REPO_DIR, "preview");
fs.mkdirSync(OUT, { recursive: true });

const { sheets, dice } = await loadSystem();
const { BearSheet, NpcSheet } = sheets;
const portrait = await import(pathToFileURL(path.join(SYSTEM_DIR, "module/portrait.mjs")).href);
const drawn = system => portrait.portraitData(portrait.portraitKeys(system));

const sample = makeBear({
  name: "Bartholomew Bruin",
  stats: [5, 1],
  system: {
    descriptor: "Jittery", bearType: "Sloth bear", skill: "Opening any jar, instantly",
    role: "Inside man", hat: "A very small top hat",
    stuff: "Two jars of clover honey\nA stolen lanyard\nOne (1) fake moustache",
    notes: "Owes the badger a favor.\nAllergic to bees, somehow."
  }
});
const maxed = makeBear({ name: "Mabel", stats: [6, 0], system: { bearType: "Spectacled bear", role: "Getaway driver" } });

sample.img = drawn(sample.system);
maxed.img = drawn(maxed.system);

const renderSheet = async (Sheet, actor) =>
  renderTemplate(Sheet.PARTS.dossier.template, await new Sheet({ document: actor })._prepareContext({}));

// The blank bear shows the sheet with no tables linked; the rest show the dice beside each field.
const blankSheet = await renderSheet(BearSheet, makeBear());
const { setFieldTables } = await import(pathToFileURL(path.join(SYSTEM_DIR, "module/tables.mjs")).href);
const links = {};
for (const field of ["descriptor", "bearType", "role", "hat"]) {
  links[field] = (await MockRollTable.create({ name: field, ownership: { default: 0 }, results: [] })).id;
}
await setFieldTables(links);

// Made-up setup tables for the heist planner shot.
const setup = async (name, key, results, extra = {}) => MockRollTable.create({
  name, ownership: { default: 0 }, description: extra.description ?? "",
  flags: { "honey-heist": { import: { key, heading: extra.heading ?? null, part: extra.part ?? null } } },
  results: results.map((text, i) => ({ type: "text", name: text, range: [i + 1, i + 1] }))
});
await setup("Who runs it", "boss", ["A nervous raccoon", "Twin otters", "The mayor's cat"]);
await setup("Venue (1)", "venue-1", ["Damp", "Glittering", "Haunted"], { heading: "Venue", part: 1 });
await setup("Venue (2)", "venue-2", ["Roller rink", "Ferry", "Garden centre"], { heading: "Venue", part: 2 });
await setup("Security", "security", ["Motion sensors", "Two very alert geese", "A locked jar"], { description: "<p>roll twice</p>" });
const { HeistBuilderApp } = await import(pathToFileURL(path.join(SYSTEM_DIR, "module/heist-app.mjs")).href);

state.rollQueue.push(1, 2, 0, 0, 1);
const builder = new HeistBuilderApp();
const heistHtml = await renderTemplate(HeistBuilderApp.PARTS.form.template, await builder._prepareContext({}));
const heistModule = await import(pathToFileURL(path.join(SYSTEM_DIR, "module/heist.mjs")).href);
const planHtml = heistModule.planHtml(heistModule.planLines(builder.rows));

queueDice(6, 2, 6);
await dice.rollStat(sample, "bear", 3);
queueDice(4, 3);
await dice.rollStat(sample, "criminal", 2);
await dice.announceMaxed(maxed, "bear");
const [bearCard, criminalCard, maxedCard] = state.messages.slice(-3).map(m => m.content);

const fakeCore = `
@layer elements, applications;
@layer elements {
  button { display:flex; align-items:center; justify-content:center; height:36px; padding:0 16px;
    background:#3a3540; color:#eee; border:1px solid #777; border-radius:4px; font:14px sans-serif; box-shadow:0 0 4px #000; }
  button:hover { background:#ff6400; }
  input[type=text], textarea { height:32px; background:#222; color:#fff; border:1px solid #666; border-radius:4px; padding:4px 8px; font:14px sans-serif; }
  label { color:#ccc; } figure { margin:2em; } p { margin:1em 0; }
}
@layer applications {
  body { margin:0; padding:24px; background:#2b2d33; font-family:sans-serif; }
  .application { display:flex; flex-direction:column; background:#0b0a13; color:#e7d1b1; border-radius:6px; box-shadow:0 0 20px #000; overflow:hidden; }
  .application .window-header { display:flex; align-items:center; gap:8px; height:34px; padding:0 12px; background:#1b1820; color:#eee; font-size:14px; }
  .application .window-header h1 { margin:0; font-size:14px; font-weight:normal; }
  .application .window-content { display:flex; flex-direction:column; padding:1rem; gap:1rem; background:#0b0a13; }
  #chat-log { width:300px; display:flex; flex-direction:column; gap:8px; margin:0; padding:8px; list-style:none; background:#15131a; }
  .chat-message { background:#24212b; border:1px solid #444; border-radius:6px; padding:6px; color:#ddd; }
  .chat-message .message-header { display:flex; justify-content:space-between; margin-bottom:6px; font-size:13px; color:#ccc; }
  .chat-message ol { list-style:decimal; margin-left:2em; } .chat-message li { margin:4px 0; }
}`;

// Foundry's own default NPC icon isn't available outside Foundry; stand in a plain silhouette.
const silhouette = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="38" r="18" fill="#7a7f87"/>' +
  '<path d="M18 92c0-20 14-32 32-32s32 12 32 32z" fill="#7a7f87"/></svg>');

const page = body => `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${pathToFileURL(path.join(REPO_DIR, "node_modules/@fortawesome/fontawesome-free/css/all.min.css")).href}">
<style>${fakeCore}</style>
<link rel="stylesheet" href="${pathToFileURL(path.join(SYSTEM_DIR, "styles/fonts.css")).href}">
<link rel="stylesheet" href="${pathToFileURL(path.join(SYSTEM_DIR, "styles/honey-heist.css")).href}">
</head><body>${body
  .replaceAll("systems/honey-heist/", pathToFileURL(SYSTEM_DIR).href + "/")
  .replaceAll("icons/svg/mystery-man.svg", silhouette)}</body></html>`;

const windowFor = (html, kind, width, title, icon) =>
  `<form class="application sheet actor honey-heist ${kind} themed theme-dark" style="width:${width}px">
  <header class="window-header"><i class="fa-solid ${icon}"></i><h1>${title}</h1></header>
  <section class="window-content">${html}</section></form>`;

const chatEntry = (speaker, content) =>
  `<li class="chat-message"><header class="message-header"><b>${speaker}</b><span>just now</span></header>
  <div class="message-content">${content}</div></li>`;

const shots = {
  "bear-blank": windowFor(blankSheet, "bear-sheet", 600, "New bear", "fa-paw"),
  "bear-filled": windowFor(await renderSheet(BearSheet, sample), "bear-sheet", 600, sample.name, "fa-paw"),
  "bear-maxed": windowFor(await renderSheet(BearSheet, maxed), "bear-sheet", 600, maxed.name, "fa-paw"),
  "bear-locked": windowFor(await renderSheet(BearSheet, { ...sample, flags: { "honey-heist": { locked: true } } }),
    "bear-sheet", 600, sample.name, "fa-paw"),
  "heist-journal": `<div class="application journal-sheet themed theme-dark" style="width:560px">
    <header class="window-header"><i class="fa-solid fa-book-open"></i><h1>The heist</h1></header>
    <section class="window-content"><article class="journal-page-content"><h1>The heist</h1>${planHtml}</article></section></div>`,
  "bear-narrow": windowFor(await renderSheet(BearSheet, sample), "bear-sheet", 440, sample.name, "fa-paw"),
  "npc": windowFor(await renderSheet(NpcSheet, makeNpc({ notes: "Night guard. Loves crosswords. Hates loud noises." })),
    "npc-sheet", 560, "Officer Dale Pembrook", "fa-user-secret"),
  "chat": `<ol id="chat-log">${chatEntry(sample.name, bearCard)}${chatEntry(sample.name, criminalCard)}${chatEntry(maxed.name, maxedCard)}</ol>`,
  "portraits": `<div class="hh-portraits" style="display:grid;grid-template-columns:repeat(5,120px);gap:10px;padding:14px;background:#ecd5a3;font:12px sans-serif;color:#36230f;text-align:center">${
    [...portrait.BEARS.map(b => ({ bear: b.key })),
      { bear: "honeybadger", face: "unhinged", prop: "thief", hat: "beanie" },
      { bear: "panda", face: "slick", prop: "face", hat: "top" },
      { bear: "sun", face: "washedup", prop: "hacker", hat: "baseball" },
      { bear: "polar", face: "retired", prop: "brains", hat: "bowler" },
      { bear: "black", face: "rookie", prop: "driver", hat: "fez" }]
      .map(k => `<figure style="margin:0"><img src="${portrait.portraitData(k)}" style="width:110px"><figcaption>${Object.values(k).join(" · ")}</figcaption></figure>`).join("")}</div>`,
  "heist": `<form class="application hh-import hh-heist themed theme-dark" style="width:560px">
    <header class="window-header"><i class="fa-solid fa-paw"></i><h1>${i18n.localize("HONEY.Heist.Title")}</h1></header>
    <section class="window-content">${heistHtml}</section></form>`,
  "pdf-import": `<form class="application hh-import themed theme-dark" style="width:460px">
    <header class="window-header"><i class="fa-solid fa-file-pdf"></i><h1>${i18n.localize("HONEY.Import.Title")}</h1></header>
    <section class="window-content">${await renderTemplate("systems/honey-heist/templates/pdf-import.hbs", { busy: false })}</section></form>`
};

async function launchBrowser() {
  const attempts = [
    process.env.CHROMIUM_PATH && { executablePath: process.env.CHROMIUM_PATH },
    {},
    { channel: "chrome" }
  ].filter(Boolean);
  for (const options of attempts) {
    try { return await chromium.launch(options); } catch {}
  }
  console.error("Couldn't start a browser. Run `npx playwright install chromium` once,\n" +
    "or set CHROMIUM_PATH to a Chrome or Chromium executable.");
  process.exit(1);
}

const browser = await launchBrowser();
const tab = await browser.newPage({ viewport: { width: 700, height: 1000 }, deviceScaleFactor: 2 });
for (const [name, body] of Object.entries(shots)) {
  const file = path.join(OUT, `${name}.html`);
  fs.writeFileSync(file, page(body));
  await tab.goto(pathToFileURL(file).href);
  await tab.evaluate(() => document.fonts.ready);
  await tab.locator(name === "chat" ? "#chat-log" : name === "portraits" ? ".hh-portraits" : ".application").screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log(`preview/${name}.png`);
}
await browser.close();
