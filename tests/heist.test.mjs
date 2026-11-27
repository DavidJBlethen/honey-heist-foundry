// The heist planner: roll the world's setup tables, reroll or pick lines, write a GM-only journal.
// Tables here are made up; real ones come from the GM's world.

import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MockRollTable, SYSTEM_DIR, loadSystem, renderTemplate, resetDocuments, state } from "./helpers/foundry-mock.mjs";

await loadSystem();
const load = file => import(pathToFileURL(path.join(SYSTEM_DIR, file)).href);
const heist = await load("module/heist.mjs");
const { HeistBuilderApp, HeistTablesApp } = await load("module/heist-app.mjs");
const { setFieldTables } = await load("module/tables.mjs");
const SETTING = "honey-heist.heistTables";

const imported = (key, extra = {}) => ({ "honey-heist": { import: { key, ...extra } } });
const makeTable = (name, results, { flags, description = "" } = {}) => MockRollTable.create({
  name, description, flags, ownership: { default: 0 },
  results: results.map((text, i) => ({ type: "text", name: text, range: [i + 1, i + 1] }))
});

let boss, mood, place, alarm, role, homemade;
beforeEach(async () => {
  resetDocuments();
  delete state.settingValues[SETTING];
  delete state.settingValues["honey-heist.fieldTables"];
  state.notifications.length = 0;
  boss = await makeTable("Boss", ["Sly", "Greedy"], { flags: imported("boss") });
  mood = await makeTable("Venue (1)", ["Damp", "Loud"], { flags: imported("venue-1", { heading: "Venue", part: 1 }) });
  place = await makeTable("Venue (2)", ["Barn", "Ferry"], { flags: imported("venue-2", { heading: "Venue", part: 2 }) });
  alarm = await makeTable("Alarms", ["Bells", "Geese", "<Lasers> & co"], { flags: imported("alarms"), description: "<p>roll twice</p>" });
  role = await makeTable("Role", ["Lookout"], { flags: imported("role") });
  homemade = await makeTable("Weather", ["Rain"]);
  await setFieldTables({ role: role.id });
});

describe("choosing tables", () => {
  it("defaults to imported tables that aren't on the bear sheet, twice when they say so", () => {
    assert.deepEqual(heist.heistTables(), [
      { id: boss.id, count: 1 }, { id: mood.id, count: 1 }, { id: place.id, count: 1 }, { id: alarm.id, count: 2 }
    ]);
  });

  it("uses the GM's saved list, dropping deleted tables and keeping counts sensible", async () => {
    await heist.setHeistTables([{ id: homemade.id, count: 9 }, { id: "gone", count: 1 }, { id: boss.id, count: "0" }]);
    assert.deepEqual(heist.heistTables(), [{ id: homemade.id, count: 4 }, { id: boss.id, count: 1 }]);
  });

  it("is a world setting with a GM-only menu", () => {
    assert.equal(state.settings[SETTING].scope, "world");
    assert.equal(state.menus["honey-heist.heistTables"].type, HeistTablesApp);
    assert.equal(state.menus["honey-heist.heistTables"].restricted, true);
  });
});

describe("rolling a plan", () => {
  it("rolls each table as often as set, privately", async () => {
    state.rollQueue.push(1, 0, 1, 2, 0);
    const rows = await heist.rollHeist();
    assert.deepEqual(rows.map(r => r.picks.length), [1, 1, 1, 2]);
    assert.equal(rows[0].picks[0], boss.results[1].id);
    assert.equal(rows[3].picks[0], alarm.results[2].id);
    assert.equal(state.rolls.length, 5);
    assert.equal(state.draws.length, 0, "nothing drawn or posted to chat");
  });

  it("reads parts of one heading as one line", async () => {
    state.rollQueue.push(1, 0, 1, 1, 2);
    const lines = heist.planLines(await heist.rollHeist());
    assert.deepEqual(lines, [
      { heading: "Boss", values: ["Greedy"] },
      { heading: "Venue", values: ["Damp Ferry"] },
      { heading: "Alarms", values: ["Geese", "<Lasers> & co"] }
    ]);
  });

  it("finds parts by name for tables imported before parts were recorded", async () => {
    const a = await makeTable("Lair (1)", ["Cold"]);
    const b = await makeTable("Lair (2)", ["Cave"]);
    const lines = heist.planLines([{ tableId: a.id, picks: [a.results[0].id] }, { tableId: b.id, picks: [b.results[0].id] }]);
    assert.deepEqual(lines, [{ heading: "Lair", values: ["Cold Cave"] }]);
  });

  it("writes a case file: a stamp, then a label over each value, a list when rolled more than once", () => {
    const html = heist.planHtml([{ heading: "Boss", values: ["Sly"] }, { heading: "Alarms", values: ["Bells", "<Lasers> & co"] }]);
    assert.equal(html, [
      `<div class="hh-plan">`,
      `<p class="hh-plan__stamp">Case file</p>`,
      `<div class="hh-plan__item"><h3 class="hh-plan__label">Boss</h3><p class="hh-plan__value">Sly</p></div>`,
      `<div class="hh-plan__item"><h3 class="hh-plan__label">Alarms</h3><ul class="hh-plan__value"><li>Bells</li><li>&lt;Lasers&gt; &amp; co</li></ul></div>`,
      `</div>`
    ].join("\n"));
  });

  it("creates a GM-only journal entry with the plan", async () => {
    const rows = await heist.rollHeist();
    const journal = await heist.createHeistJournal("Night at the fair", rows);
    assert.equal(journal.name, "Night at the fair");
    assert.equal(journal.ownership.default, 0);
    assert.equal(journal.pages.length, 1);
    assert.equal(journal.pages[0].text.format, 1);
    assert.match(journal.pages[0].text.content, /<h3 class="hh-plan__label">Venue<\/h3><p class="hh-plan__value">Damp Barn<\/p>/);
    assert.equal(journal.flags["honey-heist"].heist, true);
  });
});

describe("the planner window", () => {
  const app = async () => {
    const builder = new HeistBuilderApp();
    builder.element = { querySelectorAll: () => [] };
    const context = await builder._prepareContext({});
    return { builder, context };
  };

  it("rolls a plan when it opens and shows a dropdown per roll", async () => {
    state.rollQueue.push(1);
    const { context } = await app();
    assert.equal(context.name, "The heist");
    assert.deepEqual(context.rows.map(r => [r.tableName, r.slots.length]),
      [["Boss", 1], ["Venue (1)", 1], ["Venue (2)", 1], ["Alarms", 2]]);
    assert.deepEqual(context.rows[0].slots[0].options.map(o => [o.text, o.selected]), [["Sly", false], ["Greedy", true]]);

    const html = await renderTemplate(HeistBuilderApp.PARTS.form.template, context);
    assert.equal((html.match(/<select data-row=/g) ?? []).length, 5);
    assert.match(html, /data-action="reroll" data-row="3" data-slot="1"/);
    assert.doesNotMatch(html, /<button(?![^>]*type="button")/);
    assert.doesNotMatch(html, /<option value="" selected>/);
  });

  it("follows picks from the dropdowns and the journal name", async () => {
    const { builder } = await app();
    builder._onChangeForm({}, { target: { dataset: { row: "0", slot: "0" }, value: boss.results[1].id } });
    builder._onChangeForm({}, { target: { name: "heistName", dataset: {}, value: "Big score" } });
    assert.equal(builder.rows[0].picks[0], boss.results[1].id);
    assert.equal(builder.name, "Big score");
  });

  it("rerolls one line, or everything", async () => {
    const { builder } = await app();
    const actions = HeistBuilderApp.DEFAULT_OPTIONS.actions;
    const before = structuredClone(builder.rows);
    state.rollQueue.push(1);
    await actions.reroll.call(builder, {}, { dataset: { row: "3", slot: "1" } });
    assert.equal(builder.rows[3].picks[1], alarm.results[1].id);
    assert.deepEqual(builder.rows.slice(0, 3), before.slice(0, 3));

    state.rollQueue.push(1, 1, 1, 2, 2);
    await actions.rerollAll.call(builder);
    assert.deepEqual(builder.rows.map(r => r.picks.length), [1, 1, 1, 2]);
    assert.equal(builder.rows[0].picks[0], boss.results[1].id);
  });

  it("writes the journal and closes", async () => {
    const { builder } = await app();
    builder.name = "  ";
    await HeistBuilderApp.DEFAULT_OPTIONS.actions.create.call(builder);
    assert.equal(state.documents.journal.length, 1);
    assert.equal(state.documents.journal[0].name, "The heist");
    assert.equal(builder.rendered, false);
  });

  it("shows a blank choice when a table couldn't roll", async () => {
    const empty = await makeTable("Empty", [], { flags: imported("empty") });
    await heist.setHeistTables([{ id: empty.id, count: 1 }]);
    const { context } = await app();
    const html = await renderTemplate(HeistBuilderApp.PARTS.form.template, context);
    assert.match(html, /<option value="" selected>—<\/option>/);
  });

  it("explains what to do when there are no setup tables", async () => {
    resetDocuments();
    const { context } = await app();
    assert.equal(context.hasRows, false);
    const html = await renderTemplate(HeistBuilderApp.PARTS.form.template, context);
    assert.match(html, /No setup tables yet/);
    assert.match(html, /class="is-disabled" data-action="create"/);
  });
});

describe("the heist tables window", () => {
  it("lists chosen tables first, in order, then the rest", async () => {
    await heist.setHeistTables([{ id: alarm.id, count: 3 }, { id: boss.id, count: 1 }]);
    const context = await new HeistTablesApp()._prepareContext({});
    assert.deepEqual(context.tables.map(t => [t.name, t.checked, t.count]), [
      ["Alarms", true, 3], ["Boss", true, 1],
      ["Role", false, 1], ["Venue (1)", false, 1], ["Venue (2)", false, 1], ["Weather", false, 1]
    ]);
    const html = await renderTemplate(HeistTablesApp.PARTS.form.template, context);
    assert.equal((html.match(/data-table=/g) ?? []).length, 6);
    assert.doesNotMatch(html, /<button(?![^>]*type="button")/);
  });

  it("saves the ticked tables with their counts", async () => {
    const row = (id, checked, value) => ({
      dataset: { table: id },
      querySelector: sel => (sel.includes("checkbox") ? { checked } : { value })
    });
    const app = new HeistTablesApp();
    app.element = { querySelectorAll: () => [row(homemade.id, true, "2"), row(boss.id, false, "1"), row(mood.id, true, "1")] };
    await HeistTablesApp.DEFAULT_OPTIONS.actions.save.call(app);
    assert.deepEqual(heist.heistTables(), [{ id: homemade.id, count: 2 }, { id: mood.id, count: 1 }]);
  });

  it("can go back to the imported tables", async () => {
    await heist.setHeistTables([{ id: homemade.id, count: 1 }]);
    const app = new HeistTablesApp();
    await HeistTablesApp.DEFAULT_OPTIONS.actions.reset.call(app);
    assert.equal(heist.heistTables().length, 4);
  });
});
