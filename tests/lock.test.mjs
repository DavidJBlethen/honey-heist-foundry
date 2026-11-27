// "Lock in" / "Edit" on the bear sheet: a locked file keeps its name, profile and portrait safe from
// misclicks, while rolls, point moves and notes stay open.

import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MockRollTable, SYSTEM_DIR, loadSystem, makeBear, renderTemplate, resetDocuments, sheetActions, state } from "./helpers/foundry-mock.mjs";

const { sheets } = await loadSystem();
const { BearSheet } = sheets;
const actions = sheetActions(BearSheet);
const { setFieldTables } = await import(pathToFileURL(path.join(SYSTEM_DIR, "module/tables.mjs")).href);

const lockedBear = (extra = {}) => makeBear({ img: "worlds/me/art.webp", flags: { "honey-heist": { locked: true } }, ...extra });
async function render(actor) {
  const sheet = new BearSheet({ document: actor });
  const context = await sheet._prepareContext({});
  return { sheet, context, html: await renderTemplate(BearSheet.PARTS.dossier.template, context) };
}

beforeEach(async () => {
  resetDocuments();
  delete state.settingValues["honey-heist.fieldTables"];
  const table = name => MockRollTable.create({ name, ownership: { default: 2 }, results: [{ type: "text", name: "X", range: [1, 1] }] });
  await setFieldTables({ descriptor: (await table("Mood")).id, hat: (await table("Hats")).id });
});

describe("an unlocked file", () => {
  it("can be edited, and offers Lock in", async () => {
    const { context, html } = await render(makeBear({ img: "worlds/me/art.webp" }));
    assert.equal(context.locked, false);
    assert.doesNotMatch(html, /readonly/);
    assert.match(html, /class="hh-lock" data-action="toggleLock"\s+aria-pressed="false"/);
    assert.match(html, /fa-lock-open"><\/i> Lock in/);
    assert.match(html, /data-action="rollField"/);
    assert.match(html, /data-action="rollAllFields"/);
    assert.match(html, /data-action="usePortrait"/);
  });
});

describe("a locked file", () => {
  it("makes the name and profile read-only, without placeholders", async () => {
    const { html } = await render(lockedBear());
    assert.match(html, /<input class="hh-name"[^>]*\sreadonly/);
    assert.equal((html.match(/<input type="text" name="system\.\w+" value="[^"]*" readonly>/g) ?? []).length, 5);
    assert.doesNotMatch(html, /<input[^>]*placeholder="[^"]+"/, "no prompts in locked fields");
    assert.match(html, /<textarea[^>]*placeholder="[^"]+"/, "notes keep theirs");
  });

  it("hides the field dice, Roll all and the portrait switch, and quiets the portrait", async () => {
    const { context, html } = await render(lockedBear());
    assert.equal(context.rollAll, null);
    assert.ok(context.profileFields.every(f => f.roll === null));
    assert.equal(context.canDrawPortrait, false);
    assert.doesNotMatch(html, /rollField|rollAllFields|usePortrait/);
    assert.match(html, /data-action="editImage" aria-disabled="true"/);
  });

  it("keeps rolls, point moves and notes open", async () => {
    const { html } = await render(lockedBear());
    assert.equal((html.match(/data-action="roll"/g) ?? []).length, 4);
    assert.equal((html.match(/data-action="shift"/g) ?? []).length, 2);
    assert.doesNotMatch(html, /<textarea[^>]*readonly/);
  });

  it("offers Edit", async () => {
    const { html } = await render(lockedBear());
    assert.match(html, /class="hh-lock is-locked" data-action="toggleLock"\s+aria-pressed="true"/);
    assert.match(html, /fa-lock"><\/i> Edit/);
  });

  it("ignores identity actions even if one is triggered", async () => {
    const bear = lockedBear();
    const sheet = new BearSheet({ document: bear });
    await actions.rollField.call(sheet, {}, { dataset: { field: "descriptor" } });
    await actions.rollAllFields.call(sheet, {}, {});
    await actions.usePortrait.call(sheet, {}, {});
    await actions.editImage.call(sheet, {}, {});
    assert.equal(bear.updates.length, 0);
    assert.equal(state.rolls.length, 0);
  });
});

describe("the toggle", () => {
  it("locks and unlocks", async () => {
    const bear = makeBear();
    const sheet = new BearSheet({ document: bear });
    await actions.toggleLock.call(sheet, {}, {});
    assert.equal(bear.flags["honey-heist"].locked, true);
    await actions.toggleLock.call(sheet, {}, {});
    assert.equal(bear.flags["honey-heist"].locked, false);
  });

  it("isn't there for people who can't edit the bear", async () => {
    const bear = makeBear({ editable: false });
    assert.doesNotMatch((await render(bear)).html, /toggleLock/);
    await actions.toggleLock.call(new BearSheet({ document: bear }), {}, {});
    assert.equal(bear.updates.length, 0);
  });
});
