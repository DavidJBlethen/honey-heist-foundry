// Which RollTable each bear sheet field rolls on. The GM picks them in "Sheet roll tables"
// (Configure Settings), and the PDF importer fills in any that are still unset by matching table
// names against this system's own field labels. Tables come from the world; none ship with the system.

import { SYSTEM_ID } from "./dice.mjs";

export const SETTING = "fieldTables";
export const ROLLABLE_FIELDS = ["descriptor", "bearType", "role", "hat"];

/** Field label in lang/en.json for each rollable field. */
export const FIELD_LABELS = {
  descriptor: "HONEY.Field.Descriptor",
  bearType: "HONEY.Field.BearType",
  role: "HONEY.Field.Role",
  hat: "HONEY.Field.Hat"
};

/** How a table's name is matched to a field when guessing. These describe our fields, not a game. */
const NAME_HINTS = {
  descriptor: /\bdescriptors?\b/i,
  bearType: /\bbear\s*types?\b|\btypes?\s+of\s+bears?\b/i,
  role: /\broles?\b/i,
  hat: /\bhats?\b/i
};

/** { field: tableId } */
export function fieldTables() {
  return { ...(game.settings.get(SYSTEM_ID, SETTING) ?? {}) };
}

/** The world RollTable linked to a field, or null. */
export function tableFor(field) {
  const id = fieldTables()[field];
  return id ? game.tables.get(id) ?? null : null;
}

/**
 * Save field links (GM only). Linked tables become visible to players so they can roll from
 * their own sheets.
 * @param {Record<string, string>} links   { field: tableId or "" }
 */
export async function setFieldTables(links) {
  const clean = {};
  for (const field of ROLLABLE_FIELDS) {
    const id = links[field];
    if (id && game.tables.get(id)) clean[field] = id;
  }
  await game.settings.set(SYSTEM_ID, SETTING, clean);
  const observer = CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
  for (const id of new Set(Object.values(clean))) {
    const table = game.tables.get(id);
    if ((table.ownership?.default ?? 0) < observer) await table.update({ "ownership.default": observer });
  }
  return clean;
}

/**
 * Link unset fields to tables whose names match them. Returns the fields it linked.
 * @param {RollTable[]} tables   Candidates, e.g. the ones an import just made
 */
export async function guessFieldTables(tables) {
  const links = fieldTables();
  const linked = [];
  for (const field of ROLLABLE_FIELDS) {
    if (links[field] && game.tables.get(links[field])) continue;
    const match = tables.find(t => NAME_HINTS[field].test(t.name));
    if (match) {
      links[field] = match.id;
      linked.push(field);
    }
  }
  if (linked.length) await setFieldTables(links);
  return linked;
}

/**
 * Roll one field's table quietly (nothing goes to chat) and return the changes it makes.
 * For Type of bear, a trailing "(...)" goes into Bear skill: "Wolf (Howl)" -> Wolf / Howl.
 */
async function rolledChanges(table, field) {
  const { results } = await table.roll();
  const text = results.map(resultText).filter(Boolean).join(", ");
  if (!text) return {};
  const changes = { [`system.${field}`]: text };
  const withSkill = field === "bearType" ? /^(.*\S)\s*\(([^()]+)\)\s*$/.exec(text) : null;
  if (withSkill) {
    changes["system.bearType"] = withSkill[1].trim();
    changes["system.skill"] = withSkill[2].trim().replace(/\.$/, "");
  }
  return changes;
}

/**
 * Roll a field's table and write the result into the field. Nothing is posted to chat.
 * @returns {Promise<object|null>} The actor changes made
 */
export async function rollField(actor, field) {
  if (!ROLLABLE_FIELDS.includes(field)) return null;
  const table = tableFor(field);
  if (!table) {
    ui.notifications.warn(game.i18n.format("HONEY.TableRoll.NoTable", { field: game.i18n.localize(FIELD_LABELS[field]) }));
    return null;
  }
  const changes = await rolledChanges(table, field);
  if (!Object.keys(changes).length) return null;
  await actor.update(changes);
  return changes;
}

/** Fields that have a table linked, in sheet order. */
export const linkedFields = () => ROLLABLE_FIELDS.filter(field => tableFor(field));

/**
 * Roll every linked field at once and save them in one update, so the portrait redraws once.
 * Nothing is posted to chat.
 * @returns {Promise<object|null>} The actor changes made
 */
export async function rollAllFields(actor) {
  const fields = linkedFields();
  if (!fields.length) {
    ui.notifications.warn("HONEY.TableRoll.NoneLinked", { localize: true });
    return null;
  }
  const changes = {};
  for (const field of fields) Object.assign(changes, await rolledChanges(tableFor(field), field));
  if (!Object.keys(changes).length) return null;
  await actor.update(changes);
  return changes;
}

export function resultText(result) {
  const name = result.name?.trim();
  if (name) return name;
  return (result.description ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
