// Heist setup: roll the world's setup tables in one go, let the GM reroll or pick each line, then
// write the result into a GM-only journal entry they can edit. The tables come from the world (the
// PDF importer makes them); none ship with the system.

import { SYSTEM_ID } from "./dice.mjs";
import { fieldTables, resultText } from "./tables.mjs";

export const SETTING = "heistTables";
const MAX_COUNT = 4;

/* -------------------------------------------- */
/*  Which tables                                */
/* -------------------------------------------- */

/**
 * The setup tables, in order: [{ id, count }]. Until the GM saves a list, it's every imported
 * table that isn't behind a bear sheet field, rolled twice if its description says so.
 */
export function heistTables() {
  const saved = game.settings.get(SYSTEM_ID, SETTING);
  const list = Array.isArray(saved) && saved.length ? saved : defaultHeistTables();
  return list
    .filter(entry => game.tables.get(entry.id))
    .map(({ id, count }) => ({ id, count: clampCount(count) }));
}

export function defaultHeistTables() {
  const onSheet = new Set(Object.values(fieldTables()));
  return [...game.tables]
    .filter(t => t.getFlag(SYSTEM_ID, "import")?.key && !onSheet.has(t.id))
    .map(t => ({ id: t.id, count: /\broll\s+(twice|two)\b/i.test(stripHtml(t.description)) ? 2 : 1 }));
}

/** Save the setup list (GM only). */
export async function setHeistTables(list) {
  const clean = list
    .filter(entry => entry && game.tables.get(entry.id))
    .map(({ id, count }) => ({ id, count: clampCount(count) }));
  await game.settings.set(SYSTEM_ID, SETTING, clean);
  return clean;
}

const clampCount = n => Math.min(Math.max(Math.floor(Number(n)) || 1, 1), MAX_COUNT);
const stripHtml = html => String(html ?? "").replace(/<[^>]*>/g, " ");

/**
 * A table's heading and part. Imported tables carry them in their flag; older ones are read from
 * our own "Name (2)" naming.
 */
export function tableHeading(table) {
  const flag = table.getFlag(SYSTEM_ID, "import");
  if (flag?.heading) return { heading: flag.heading, part: flag.part ?? null };
  const match = /^(.*\S)\s+\((\d+)\)$/.exec(table.name);
  return match ? { heading: match[1], part: Number(match[2]) } : { heading: table.name, part: null };
}

/* -------------------------------------------- */
/*  Rolling                                     */
/* -------------------------------------------- */

/**
 * Roll a table without posting or marking anything drawn, so planning stays private.
 * @returns {Promise<string|null>} A result id
 */
export async function rollPick(table) {
  const { results } = await table.roll();
  return results[0]?.id ?? null;
}

/**
 * A fresh plan: each setup table rolled as many times as it's set to.
 * @returns {Promise<{tableId: string, picks: (string|null)[]}[]>}
 */
export async function rollHeist(list = heistTables()) {
  const rows = [];
  for (const { id, count } of list) {
    const table = game.tables.get(id);
    const picks = [];
    for (let i = 0; i < count; i++) picks.push(await rollPick(table));
    rows.push({ tableId: id, picks });
  }
  return rows;
}

/* -------------------------------------------- */
/*  Writing it up                               */
/* -------------------------------------------- */

/**
 * Group a plan into lines for display and the journal. Tables that are parts of one heading
 * ("Venue (1)", "Venue (2)") read as one line: "Damp Barn".
 * @returns {{heading: string, values: string[]}[]}
 */
export function planLines(rows) {
  const lines = [];
  const byHeading = new Map();
  for (const row of rows) {
    const table = game.tables.get(row.tableId);
    if (!table) continue;
    const { heading, part } = tableHeading(table);
    const texts = row.picks.map(id => {
      const result = table.results.get?.(id) ?? table.results.find(r => r.id === id);
      return result ? resultText(result) : "";
    });
    if (part !== null && byHeading.has(heading)) {
      const line = byHeading.get(heading);
      line.values = line.values.map((v, i) => [v, texts[i]].filter(Boolean).join(" "));
      continue;
    }
    const line = { heading, values: texts };
    lines.push(line);
    if (part !== null) byHeading.set(heading, line);
  }
  for (const line of lines) line.values = line.values.filter(Boolean);
  return lines;
}

/**
 * The plan as a manila case file, styled by .hh-plan in honey-heist.css: a stamp, then each line
 * as a small label over a large typed value. Plain elements, so it stays editable in the journal.
 */
export function planHtml(lines) {
  const escape = text => foundry.utils.escapeHTML(text);
  const items = lines.map(({ heading, values }) => {
    const value = values.length > 1
      ? `<ul class="hh-plan__value">${values.map(v => `<li>${escape(v)}</li>`).join("")}</ul>`
      : `<p class="hh-plan__value">${escape(values[0] ?? "")}</p>`;
    return `<div class="hh-plan__item"><h3 class="hh-plan__label">${escape(heading)}</h3>${value}</div>`;
  });
  const stamp = `<p class="hh-plan__stamp">${escape(game.i18n.localize("HONEY.Heist.Stamp"))}</p>`;
  return `<div class="hh-plan">\n${stamp}\n${items.join("\n")}\n</div>`;
}

/**
 * Write the plan into a new journal entry only the GM can see, and return it.
 */
export async function createHeistJournal(name, rows) {
  const content = planHtml(planLines(rows));
  return CONFIG.JournalEntry.documentClass.create({
    name,
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
    pages: [{
      name,
      type: "text",
      text: { content, format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML }
    }],
    flags: { [SYSTEM_ID]: { heist: true } }
  });
}
