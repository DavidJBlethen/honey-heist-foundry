// The rules-PDF importer, end to end: a made-up two-page PDF with the layout quirks real rulebooks
// have, read by pdf.js, parsed, and turned into (mock) RollTables and a journal.
// The content here is invented; no game text belongs in this repo.

import { before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { REPO_DIR, SYSTEM_DIR, loadSystem, renderTemplate, resetDocuments, state } from "./helpers/foundry-mock.mjs";
import { makePdf, text } from "./helpers/make-pdf.mjs";

await loadSystem();
const load = file => import(pathToFileURL(path.join(SYSTEM_DIR, file)).href);
const { extractPages } = await load("module/pdf/extract.mjs");
const { parseRulebook, cleanTitle } = await load("module/pdf/parse.mjs");
const { PdfImportApp, createDocuments, pageHtml } = await load("module/pdf/importer.mjs");
const pdfjs = await import("pdfjs-dist/build/pdf.mjs");
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(REPO_DIR, "node_modules/pdfjs-dist/build/pdf.worker.mjs")).href;

const HEAD = { font: "F3", size: 22 };
const entries = (x, top, items, step = 14, opts = {}) => items.map((item, i) => text(x, top - i * step, `${i + 1}: ${item}`, opts));

const PAGE_ONE = [
  text(267, 733, "a fan zine 2026", HEAD),
  text(272, 664, "page one: players", HEAD),

  // Left column: two tables side by side, the right one with smaller trailers on each line.
  text(36, 416, "MOOD", { size: 13 }),
  ...entries(36, 402, ["Grumpy", "Sleepy", "Peppy", "Moody", "Shifty"]),
  text(36, 332, "6: Cool and Calm", { tc: 1.5 }),
  text(134, 416, "SNACK/PERK", { size: 13 }),
  ...entries(134, 400, ["Pretzel", "Bagel", "Muffin", "Waffle", "Donut", "Scone"]),
  ...["(Crunch)", "(Chew)", "(Crumb)", "(Grid)", "(Hole)", "(Jam)"].map((t, i) => text(206, 400 - i * 14, t, { size: 9 })),

  // 1-3 down the left, 4-6 down the right.
  text(36, 298, "JOB", { size: 15 }),
  ...entries(36, 281, ["Lookout", "Planner", "Wheelman"], 16),
  ...[4, 5, 6].map((n, i) => text(108, 281 - i * 16, `${n}: ${["Talker", "Lifter", "Techie"][i]}`)),

  // A d8 grid, three entries to a run, with small print between heading and entries.
  text(59, 137, "bonus sock table", { font: "F3", size: 13, tc: 2.5 }),
  text(152, 111, "(1D8)", { size: 7.2 }),
  text(88, 91, "1: Wool 2: Silk 3: Argyle"),
  text(80, 75, "4: Cotton 5: Fuzzy 6: Striped"),
  text(101, 59, "7: Holey 8: Roll Twice"),

  // Right column: justified lines written as separate runs, a lead-in, inline emphasis.
  text(305, 518, "2 : rules", { font: "F3", size: 16, tc: 1 }),
  text(305, 499, "When"), text(345, 499, "the"), text(370, 499, "plan"), text(400, 499, "goes"),
  text(305, 487, "sideways, everyone takes"),
  text(305, 475, "a breath and tries again."),
  text(305, 450, "grumble", { font: "F3", size: 9, tc: 1 }),
  text(362, 450, ": When things go wrong, say so loudly."),
  text(305, 438, "Then carry on."),
  text(305, 410, "If your"), text(343, 411, "Bear", { font: "F3", size: 9 }), text(370, 410, "stat hits six, stop.")
];

const PAGE_TWO = [
  text(267, 733, "a fan zine 2026", HEAD),
  text(275, 664, "page two: for the gm", HEAD),

  // One heading over two lists that are rolled together.
  text(38, 366, "the venue is a:", { font: "F3", size: 11, tc: 2 }),
  ...entries(37, 343, ["Damp", "Loud", "Tiny", "Grand", "Haunted", "Sticky"]),
  ...entries(129, 343, ["Barn", "Ferry", "Library", "Arcade", "Bakery", "Bus Depot"]),

  // 1-3 then 4-6 in a second column far to the right.
  text(36, 97, "But wait...", { font: "F3", size: 11, tc: 1 }),
  ...entries(36, 76, ["The floor is lava!", "The lights go out!", "A goose appears!"]),
  ...[4, 5, 6].map((n, i) => text(216, 76 - i * 14, `${n}: ${["It was a dream!", "The vault is empty!", "Grandma knows!"][i]}`)),

  // A note under the heading, and an entry kerned apart inside one TJ.
  text(386, 149, "Alarm types", { font: "F3", size: 11, tc: 1 }),
  text(393, 135, "roll twice", { font: "F3", size: 10 }),
  text(386, 115, "1: Bells."),
  text(386, 101, ["2:", -300, " Sirens."]),
  ...[3, 4, 5, 6].map((n, i) => text(386, 87 - i * 14, `${n}: ${["Lasers.", "Geese.", "Mimes.", "Silence."][i]}`))
];

async function readFixture() {
  const pdf = await pdfjs.getDocument({
    data: makePdf([PAGE_ONE, PAGE_TWO]),
    isEvalSupported: false,
    standardFontDataUrl: path.join(REPO_DIR, "node_modules/pdfjs-dist/standard_fonts/"),
    verbosity: 0
  }).promise;
  try {
    return await extractPages(pdf, pdfjs.OPS);
  } finally {
    await pdf.destroy();
  }
}

let pages;
let book;
before(async () => {
  pages = await readFixture();
  book = parseRulebook(pages);
});

const table = name => book.tables.find(t => t.name === name);
const allText = page => page.blocks.map(b => b.text ?? b.parts?.map(p => p.text).join("") ?? "").join("\n");

describe("reading the PDF", () => {
  it("keeps real word breaks in letter-spaced text", () => {
    const runs = pages.flatMap(p => p.runs.map(r => r.text));
    assert.ok(runs.includes("6: Cool and Calm"), "body text with Tc letter-spacing");
    assert.ok(runs.includes("bonus sock table"), "a letter-spaced heading");
  });

  it("places runs where they are drawn", () => {
    const run = pages[0].runs.find(r => r.text === "MOOD");
    assert.equal(run.x0, 36);
    assert.equal(run.y, 416);
    assert.equal(run.size, 13);
    assert.ok(run.x1 > 36 + 30 && run.x1 < 36 + 45, `MOOD ends at ${run.x1}`);
  });

  it("treats a wide kerning gap as part of the same entry", () => {
    assert.deepEqual(table("Alarm types").results.slice(0, 2), ["Bells.", "Sirens."]);
  });
});

describe("finding tables", () => {
  it("finds every table, with a die that fits its entries", () => {
    assert.deepEqual(book.tables.map(t => [t.name, t.part, t.formula]), [
      ["Mood", null, "1d6"],
      ["Snack/perk", null, "1d6"],
      ["Job", null, "1d6"],
      ["Bonus sock table", null, "1d8"],
      ["The venue is a", 1, "1d6"],
      ["The venue is a", 2, "1d6"],
      ["Alarm types", null, "1d6"],
      ["But wait...", null, "1d6"]
    ]);
  });

  it("reads columns, rows and next-column runs in number order", () => {
    assert.deepEqual(table("Mood").results, ["Grumpy", "Sleepy", "Peppy", "Moody", "Shifty", "Cool and Calm"]);
    assert.deepEqual(table("Job").results, ["Lookout", "Planner", "Wheelman", "Talker", "Lifter", "Techie"]);
    assert.deepEqual(table("But wait...").results.slice(2, 4), ["A goose appears!", "It was a dream!"]);
  });

  it("splits entries that share one run", () => {
    assert.deepEqual(table("Bonus sock table").results,
      ["Wool", "Silk", "Argyle", "Cotton", "Fuzzy", "Striped", "Holey", "Roll Twice"]);
  });

  it("keeps small text beside an entry with that entry", () => {
    assert.deepEqual(table("Snack/perk").results.slice(0, 2), ["Pretzel (Crunch)", "Bagel (Chew)"]);
  });

  it("keeps small print under a heading as the table's description", () => {
    assert.equal(table("Bonus sock table").description, "(1D8)");
    assert.equal(table("Alarm types").description, "roll twice");
  });

  it("keeps two lists under one heading as separate tables", () => {
    const [first, second] = book.tables.filter(t => t.name === "The venue is a");
    assert.equal(first.results[0], "Damp");
    assert.equal(second.results[5], "Bus Depot");
    assert.notEqual(first.key, second.key);
  });

  it("gives each table a stable key for re-imports", () => {
    assert.equal(table("Snack/perk").key, "snack-perk");
    assert.equal(new Set(book.tables.map(t => t.key)).size, book.tables.length);
  });
});

describe("journal pages", () => {
  it("names each page from its own title, not the shared header", () => {
    assert.deepEqual(book.pages.map(p => p.name), ["Page one: players", "Page two: for the gm"]);
  });

  it("drops the running header the second time it appears", () => {
    assert.match(allText(book.pages[0]), /A fan zine 2026/);
    assert.doesNotMatch(allText(book.pages[1]), /fan zine/);
  });

  it("joins justified lines into one paragraph", () => {
    const text = allText(book.pages[0]);
    assert.match(text, /When the plan goes sideways, everyone takes a breath and tries again\./);
  });

  it("starts a paragraph at a lead-in and keeps its emphasis", () => {
    const paragraph = book.pages[0].blocks.find(b => b.type === "paragraph" && b.parts[0].text === "grumble");
    assert.ok(paragraph, "lead-in paragraph");
    assert.equal(paragraph.parts[0].strong, true);
    assert.equal(paragraph.parts.map(p => p.text).join(""), "grumble: When things go wrong, say so loudly. Then carry on.");
    const emphasis = book.pages[0].blocks.find(b => b.parts?.some(p => p.text === "Bear"));
    assert.deepEqual(emphasis.parts.map(p => [p.text, p.strong]), [["If your ", false], ["Bear", true], [" stat hits six, stop.", false]]);
  });

  it("places each table once, reading the left column before the right", () => {
    const keys = book.pages.flatMap(p => p.blocks.filter(b => b.type === "table").map(b => b.key));
    assert.deepEqual([...keys].sort(), book.tables.map(t => t.key).sort());
    assert.deepEqual(keys.slice(0, 4), ["mood", "snack-perk", "job", "bonus-sock-table"]);
    assert.deepEqual(keys.slice(4), ["the-venue-is-a-1", "the-venue-is-a-2", "but-wait", "alarm-types"]);
    assert.ok(book.pages[0].blocks.some(b => b.type === "heading" && b.text === "2: rules"));
  });

  it("tidies headings", () => {
    assert.equal(cleanTitle("1 : CHARACTER  BITS:"), "1: character bits");
    assert.equal(cleanTitle("the venue is a:"), "The venue is a");
    assert.equal(cleanTitle("Meanwhile, The Plan,"), "Meanwhile, The Plan");
  });
});

describe("creating documents", () => {
  beforeEach(resetDocuments);

  it("creates folders, roll tables and a journal with embedded tables", async () => {
    const { journal, tables } = await createDocuments(book, { title: "Fan Zine" });
    const { folders } = state.documents;
    assert.deepEqual(folders.map(f => [f.type, f.name]), [["RollTable", "Fan Zine"], ["JournalEntry", "Fan Zine"]]);

    assert.equal(tables.length, book.tables.length);
    const venue = tables.find(t => t.name === "The venue is a (2)");
    assert.equal(venue.formula, "1d6");
    assert.deepEqual(venue.results.map(r => [r.type, r.name, r.range]).slice(0, 2),
      [["text", "Barn", [1, 1]], ["text", "Ferry", [2, 2]]]);
    assert.equal(tables.find(t => t.name === "Alarm types").description, "<p>roll twice</p>");
    assert.ok(tables.every(t => t.folder === folders[0].id));

    assert.equal(journal.name, "Fan Zine");
    assert.equal(journal.folder, folders[1].id);
    assert.deepEqual(journal.pages.map(p => p.name), ["Page one: players", "Page two: for the gm"]);
    const html = journal.pages[0].text.content;
    assert.match(html, new RegExp(`<p>@Embed\\[${tables[0].uuid}\\]</p>`));
    assert.match(html, /<p><strong>grumble<\/strong>: When things/);
    assert.equal(journal.pages[0].text.format, 1);
  });

  it("updates the same documents when imported again", async () => {
    const first = await createDocuments(book, { title: "Fan Zine" });
    const edited = structuredClone(book);
    edited.tables[0].results[0] = "Grouchy";
    const second = await createDocuments(edited, { title: "Fan Zine v2" });

    assert.equal(state.documents.tables.length, book.tables.length);
    assert.equal(state.documents.journal.length, 1);
    assert.equal(state.documents.folders.length, 2);
    assert.equal(second.tables[0], first.tables[0]);
    assert.equal(second.tables[0].results[0].name, "Grouchy");
    assert.equal(second.tables[0].results.length, 6);
    assert.equal(second.journal.name, "Fan Zine v2");
    assert.equal(second.journal.pages.length, 2);
  });

  it("escapes text that looks like HTML", () => {
    const html = pageHtml([{ type: "paragraph", parts: [{ text: "<b>x</b> & y", strong: false }] }], new Map());
    assert.equal(html, "<p>&lt;b&gt;x&lt;/b&gt; &amp; y</p>");
  });
});

describe("import dialog", () => {
  it("is a GM-only button in the system settings", () => {
    const menu = state.menus["honey-heist.importPdf"];
    assert.equal(menu.type, PdfImportApp);
    assert.equal(menu.restricted, true);
    assert.equal(menu.label, "HONEY.Import.Menu.Label");
  });

  it("renders, idle and busy", async () => {
    for (const busy of [false, true]) {
      const html = await renderTemplate(PdfImportApp.PARTS.form.template, { busy });
      assert.match(html, /<input type="file" name="pdf"/);
      assert.doesNotMatch(html, /<button(?![^>]*type="button")/);
      assert.doesNotMatch(html, /\sdisabled/);
      assert.equal(/is-disabled/.test(html), busy);
    }
  });

  it("has an import action", () => {
    assert.equal(typeof PdfImportApp.DEFAULT_OPTIONS.actions.import, "function");
  });
});
