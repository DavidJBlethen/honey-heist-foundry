// Imports a rules PDF the GM picks into this world: one RollTable per numbered table and one
// journal entry with a page per PDF page. Nothing from the PDF ships with the system; it's read in
// the browser with the pdf.js copy Foundry already serves, and lives only in the world.
// Re-importing updates the same documents (matched by flags) instead of making duplicates.

import { SYSTEM_ID } from "../dice.mjs";
import { FIELD_LABELS, guessFieldTables } from "../tables.mjs";
import { extractPages } from "./extract.mjs";
import { parseRulebook } from "./parse.mjs";

const FLAG = "import";
const JOURNAL_KEY = "rules";
const PDFJS = "scripts/pdfjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Load the pdf.js build Foundry serves for its own PDF journal pages. */
export async function loadPdfJs() {
  const route = path => foundry.utils.getRoute(path);
  const pdfjs = await import(route(`${PDFJS}/build/pdf.mjs`));
  pdfjs.GlobalWorkerOptions.workerSrc ||= route(`${PDFJS}/build/pdf.worker.mjs`);
  return pdfjs;
}

/**
 * Read a PDF into a rulebook.
 * @param {Uint8Array} data
 * @param {object} pdfjs   The pdf.js module
 */
export async function readRulebook(data, pdfjs) {
  const route = path => foundry.utils.getRoute(path);
  const pdf = await pdfjs.getDocument({
    data,
    isEvalSupported: false,
    cMapUrl: route(`${PDFJS}/web/cmaps/`),
    cMapPacked: true,
    standardFontDataUrl: route(`${PDFJS}/web/standard_fonts/`)
  }).promise;
  try {
    return parseRulebook(await extractPages(pdf, pdfjs.OPS));
  } finally {
    await pdf.destroy();
  }
}

/**
 * Import a PDF File into the world. GM only.
 * @param {File} file
 * @returns {Promise<{journal: JournalEntry, tables: RollTable[], linked: string[]}>}
 *   `linked`: bear sheet fields that were unset and are now linked to an imported table.
 */
export async function importPdf(file) {
  if (!game.user.isGM) throw new Error(game.i18n.localize("HONEY.Import.NotGM"));
  const data = new Uint8Array(await file.arrayBuffer());
  const book = await readRulebook(data, await loadPdfJs());
  const hasText = book.tables.length || book.pages.some(p => p.blocks.length);
  if (!hasText) throw new Error(game.i18n.localize("HONEY.Import.NoText"));
  const title = file.name.replace(/\.pdf$/i, "").trim() || game.i18n.localize("HONEY.Import.DefaultName");
  const created = await createDocuments(book, { title });
  const linked = await guessFieldTables(created.tables);
  return { ...created, linked };
}

/**
 * Create or update the world documents for a parsed rulebook.
 * @param {import("./parse.mjs").Rulebook} book
 * @param {{title: string}} options
 */
export async function createDocuments(book, { title }) {
  const tableFolder = await ensureFolder("RollTable", title);
  const journalFolder = await ensureFolder("JournalEntry", title);

  const tables = new Map();
  for (const [index, table] of book.tables.entries()) {
    tables.set(table.key, await upsertTable(table, index, tableFolder));
  }
  const journal = await upsertJournal(book, title, tables, journalFolder);
  return { journal, tables: [...tables.values()] };
}

/* -------------------------------------------- */

const importFlag = doc => doc.getFlag(SYSTEM_ID, FLAG);
const flags = data => ({ [SYSTEM_ID]: { [FLAG]: data } });

async function ensureFolder(type, name) {
  const existing = game.folders.find(f => f.type === type && importFlag(f));
  if (existing) return existing;
  return CONFIG.Folder.documentClass.create({ name, type, flags: flags({ folder: true }) });
}

export function tableName(table, index) {
  const i18n = game.i18n;
  if (!table.name) return i18n.format("HONEY.Import.Untitled", { number: index + 1 });
  return table.part ? i18n.format("HONEY.Import.TablePart", { name: table.name, part: table.part }) : table.name;
}

async function upsertTable(table, index, folder) {
  const data = {
    name: tableName(table, index),
    formula: table.formula,
    description: table.description ? `<p>${escape(table.description)}</p>` : "",
    folder: folder.id,
    flags: flags({ key: table.key, heading: table.name ?? null, part: table.part ?? null })
  };
  const results = table.results.map((text, i) => ({ type: "text", name: text, range: [i + 1, i + 1], weight: 1 }));
  const existing = game.tables.find(t => importFlag(t)?.key === table.key);
  if (!existing) return CONFIG.RollTable.documentClass.create({ ...data, results });
  await existing.update(data);
  await existing.deleteEmbeddedDocuments("TableResult", existing.results.map(r => r.id));
  await existing.createEmbeddedDocuments("TableResult", results);
  return existing;
}

async function upsertJournal(book, title, tables, folder) {
  const pages = book.pages
    .map((page, i) => ({
      name: page.name ?? game.i18n.format("HONEY.Import.Page", { number: i + 1 }),
      type: "text",
      text: { content: pageHtml(page.blocks, tables), format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML },
      sort: (i + 1) * 100000
    }))
    .filter(page => page.text.content);
  const existing = game.journal.find(j => importFlag(j)?.key === JOURNAL_KEY);
  if (!existing) {
    return CONFIG.JournalEntry.documentClass.create({
      name: title, folder: folder.id, pages, flags: flags({ key: JOURNAL_KEY })
    });
  }
  await existing.update({ name: title });
  await existing.deleteEmbeddedDocuments("JournalEntryPage", existing.pages.map(p => p.id));
  await existing.createEmbeddedDocuments("JournalEntryPage", pages);
  return existing;
}

/** A journal page's HTML. Tables are embedded so they can be rolled from the page. */
export function pageHtml(blocks, tables) {
  return blocks.map(block => {
    switch (block.type) {
      case "heading": return `<h${block.level}>${escape(block.text)}</h${block.level}>`;
      case "paragraph": {
        const inner = block.parts.map(p => (p.strong ? `<strong>${escape(p.text)}</strong>` : escape(p.text))).join("");
        return `<p>${inner}</p>`;
      }
      case "table": {
        const table = tables.get(block.key);
        return table ? `<p>@Embed[${table.uuid}]</p>` : "";
      }
      default: return "";
    }
  }).filter(Boolean).join("\n");
}

const escape = text => foundry.utils.escapeHTML(text);

/* -------------------------------------------- */
/*  Dialog                                      */
/* -------------------------------------------- */

/** "Import rules from PDF", opened from the system's settings. */
export class PdfImportApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "honey-heist-pdf-import",
    classes: ["hh-import"],
    tag: "form",
    window: { title: "HONEY.Import.Title", icon: "fa-solid fa-file-pdf" },
    position: { width: 460, height: "auto" },
    actions: {
      import: PdfImportApp.#onImport
    }
  };

  static PARTS = {
    form: { template: `systems/${SYSTEM_ID}/templates/pdf-import.hbs` }
  };

  #busy = false;

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    return Object.assign(context, { busy: this.#busy });
  }

  static async #onImport(event, target) {
    if (!game.user.isGM || this.#busy) return;
    const file = this.element.querySelector("input[name=pdf]")?.files?.[0];
    if (!file) {
      ui.notifications.warn("HONEY.Import.NoFile", { localize: true });
      return;
    }
    this.#busy = true;
    await this.render();
    try {
      const { journal, tables, linked } = await importPdf(file);
      ui.notifications.info(game.i18n.format("HONEY.Import.Done", { tables: tables.length, pages: journal.pages.size }));
      if (linked.length) {
        const fields = linked.map(field => game.i18n.localize(FIELD_LABELS[field])).join(", ");
        ui.notifications.info(game.i18n.format("HONEY.TableRoll.Linked", { fields }));
      }
      await this.close();
      journal.sheet.render({ force: true });
    } catch (err) {
      console.error(err);
      ui.notifications.error(game.i18n.format("HONEY.Import.Failed", { error: err.message }));
      this.#busy = false;
      if (this.rendered) await this.render();
    }
  }
}
