// Dice beside Descriptor, Type of bear, Role and Hat that roll on a linked RollTable.
// Tables here are made up; real ones come from the GM's world.

import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  MockRollTable, SYSTEM_DIR, loadSystem, makeBear, renderTemplate, resetDocuments, sheetActions, state
} from "./helpers/foundry-mock.mjs";

const { sheets } = await loadSystem();
const { BearSheet } = sheets;
const load = file => import(pathToFileURL(path.join(SYSTEM_DIR, file)).href);
const tables = await load("module/tables.mjs");
const { FieldTablesApp } = await load("module/field-tables-app.mjs");
const actions = sheetActions(BearSheet);
const SETTING = "honey-heist.fieldTables";

const makeTable = (name, results) => MockRollTable.create({
  name,
  ownership: { default: 0 },
  results: results.map((text, i) => ({ type: "text", name: text, range: [i + 1, i + 1] }))
});

async function renderBear(actor) {
  const sheet = new BearSheet({ document: actor });
  const context = await sheet._prepareContext({});
  return { sheet, context, html: await renderTemplate(BearSheet.PARTS.dossier.template, context) };
}

let mood, beast, gig, lid, other;
beforeEach(async () => {
  resetDocuments();
  delete state.settingValues[SETTING];
  state.notifications.length = 0;
  mood = await makeTable("Mood", ["Grumpy", "Sleepy"]);
  beast = await makeTable("Bear type/skill", ["Wolf (Howl)", "Owl (See in the dark.)", "Plain"]);
  gig = await makeTable("Role", ["Lookout"]);
  lid = await makeTable("Bonus hat table", ["Beret"]);
  other = await makeTable("Weather", ["Rain"]);
});

describe("linking tables to fields", () => {
  it("is a world setting with a GM-only menu", () => {
    assert.equal(state.settings[SETTING].scope, "world");
    assert.equal(state.settings[SETTING].config, false);
    assert.equal(state.menus["honey-heist.fieldTables"].type, FieldTablesApp);
    assert.equal(state.menus["honey-heist.fieldTables"].restricted, true);
  });

  it("guesses links from table names, leaving set fields alone", async () => {
    await tables.setFieldTables({ descriptor: mood.id });
    const linked = await tables.guessFieldTables([mood, beast, gig, lid, other]);
    assert.deepEqual(linked, ["bearType", "role", "hat"]);
    assert.deepEqual(tables.fieldTables(), { descriptor: mood.id, bearType: beast.id, role: gig.id, hat: lid.id });
  });

  it("lets players see linked tables so they can roll them", async () => {
    await tables.setFieldTables({ role: gig.id });
    assert.equal(gig.ownership.default, 2);
    assert.equal(other.ownership.default, 0);
  });

  it("drops links to tables that don't exist", async () => {
    await tables.setFieldTables({ role: "gone", hat: lid.id, notAField: mood.id });
    assert.deepEqual(tables.fieldTables(), { hat: lid.id });
  });
});

describe("dice on the bear sheet", () => {
  it("shows a die only beside linked fields", async () => {
    await tables.setFieldTables({ bearType: beast.id, hat: lid.id });
    const { context, html } = await renderBear(makeBear());
    const rolls = Object.fromEntries(context.profileFields.map(f => [f.key, f.roll]));
    assert.deepEqual(rolls, {
      descriptor: null, bearType: { tooltip: "Roll on Bear type/skill" }, skill: null, role: null,
      hat: { tooltip: "Roll on Bonus hat table" }
    });
    assert.equal((html.match(/data-action="rollField"/g) ?? []).length, 2);
    assert.match(html, /data-action="rollField" data-field="hat"/);
    assert.doesNotMatch(html, /<button(?![^>]*type="button")/);
  });

  it("hides dice from people who can't edit the bear, or can't see the table", async () => {
    await tables.setFieldTables({ hat: lid.id });
    assert.doesNotMatch((await renderBear(makeBear({ editable: false }))).html, /rollField/);
    lid.visible = false;
    assert.doesNotMatch((await renderBear(makeBear())).html, /rollField/);
  });

  it("rolls the table quietly and fills in the field", async () => {
    await tables.setFieldTables({ descriptor: mood.id });
    const bear = makeBear();
    state.rollQueue.push(1);
    await actions.rollField.call(new BearSheet({ document: bear }), {}, { dataset: { field: "descriptor" } });
    assert.deepEqual(state.rolls, [mood]);
    assert.equal(state.draws.length, 0, "nothing posted to chat or marked drawn");
    assert.equal(bear.system.descriptor, "Sleepy");
  });

  it("splits a bear type's skill in brackets into Bear skill", async () => {
    await tables.setFieldTables({ bearType: beast.id });
    const bear = makeBear();
    await tables.rollField(bear, "bearType");
    assert.deepEqual([bear.system.bearType, bear.system.skill], ["Wolf", "Howl"]);
    state.rollQueue.push(1);
    await tables.rollField(bear, "bearType");
    assert.deepEqual([bear.system.bearType, bear.system.skill], ["Owl", "See in the dark"]);
    state.rollQueue.push(2);
    await tables.rollField(bear, "bearType");
    assert.deepEqual([bear.system.bearType, bear.system.skill], ["Plain", "See in the dark"]);
  });

  it("does nothing for players who can't edit the bear", async () => {
    await tables.setFieldTables({ hat: lid.id });
    const bear = makeBear({ editable: false });
    await actions.rollField.call(new BearSheet({ document: bear }), {}, { dataset: { field: "hat" } });
    assert.equal(state.rolls.length, 0);
    assert.equal(bear.updates.length, 0);
  });

  it("rolls every linked field in one go, as one update, without chat", async () => {
    await tables.setFieldTables({ descriptor: mood.id, bearType: beast.id, hat: lid.id });
    const bear = makeBear();
    state.rollQueue.push(1, 1, 0);
    await actions.rollAllFields.call(new BearSheet({ document: bear }), {}, {});
    assert.deepEqual(bear.updates, [{
      "system.descriptor": "Sleepy", "system.bearType": "Owl", "system.skill": "See in the dark", "system.hat": "Beret"
    }]);
    assert.equal(state.rolls.length, 3);
    assert.equal(state.draws.length, 0);
  });

  it("offers Roll all only when two or more fields are linked", async () => {
    await tables.setFieldTables({ hat: lid.id });
    assert.equal((await renderBear(makeBear())).context.rollAll, null);
    await tables.setFieldTables({ hat: lid.id, role: gig.id });
    const { context, html } = await renderBear(makeBear());
    assert.deepEqual(context.rollAll, { label: "Roll all", tooltip: "Roll Role, Hat at once" });
    assert.match(html, /<button type="button" class="hh-roll-all" data-action="rollAllFields"/);
    assert.equal((await renderBear(makeBear({ editable: false }))).context.rollAll, null);
  });

  it("explains when nothing is linked", async () => {
    assert.equal(await tables.rollAllFields(makeBear()), null);
    assert.equal(state.notifications.at(-1).level, "warn");
  });

  it("warns when a field has no table, and ignores other fields", async () => {
    const bear = makeBear();
    assert.equal(await tables.rollField(bear, "role"), null);
    assert.equal(state.notifications.at(-1).level, "warn");
    assert.match(state.notifications.at(-1).message, /No roll table is linked to Role/);
    assert.equal(await tables.rollField(bear, "notes"), null);
    assert.equal(state.rolls.length, 0);
  });

  it("redraws open bear sheets when links change", async () => {
    const sheet = new BearSheet({ document: makeBear() });
    let renders = 0;
    sheet.rendered = true;
    sheet.render = () => { renders++; };
    globalThis.foundry.applications.instances = new Map([["sheet", sheet]]);
    await tables.setFieldTables({ hat: lid.id });
    assert.equal(renders, 1);
    delete globalThis.foundry.applications.instances;
  });
});

describe("the link dialog", () => {
  it("lists the world's tables with the current choice selected", async () => {
    await tables.setFieldTables({ role: gig.id });
    const context = await new FieldTablesApp()._prepareContext({});
    const role = context.fields.find(f => f.field === "role");
    assert.deepEqual(role.options.map(o => o.name), ["Bear type/skill", "Bonus hat table", "Mood", "Role", "Weather"]);
    assert.deepEqual(role.options.filter(o => o.selected).map(o => o.id), [gig.id]);
    const html = await renderTemplate(FieldTablesApp.PARTS.form.template, context);
    assert.match(html, new RegExp(`<option value="${gig.id}" selected>Role</option>`));
    assert.equal((html.match(/<select data-field=/g) ?? []).length, 4);
    assert.doesNotMatch(html, /<button(?![^>]*type="button")/);
  });

  it("says when the world has no tables yet", async () => {
    resetDocuments();
    const context = await new FieldTablesApp()._prepareContext({});
    assert.match(await renderTemplate(FieldTablesApp.PARTS.form.template, context), /no roll tables yet/);
  });
});
