import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CoreActorSheet, MockActor, SYSTEM_DIR, flush, i18n, lastMessage, loadSystem, makeBear, makeNpc,
  queueDice, renderTemplate, sheetActions, state, unescapeHtml
} from "./helpers/foundry-mock.mjs";

const { data, sheets, dice } = await loadSystem();
const { BearData, NpcData } = data;
const { BearSheet, NpcSheet } = sheets;
const actions = sheetActions(BearSheet);
const manifest = JSON.parse(fs.readFileSync(path.join(SYSTEM_DIR, "system.json"), "utf8"));
const readSystemFile = file => fs.readFileSync(path.join(SYSTEM_DIR, file), "utf8");

async function renderBear(actor) {
  const sheet = new BearSheet({ document: actor });
  const context = await sheet._prepareContext({});
  const html = await renderTemplate(BearSheet.PARTS.dossier.template, context);
  return { sheet, context, html };
}

const click = (sheet, action, dataset) => actions[action].call(sheet, {}, { dataset });

beforeEach(() => {
  state.queuedDice.length = 0;
  for (const key of Object.keys(state.settingValues)) delete state.settingValues[key];
});

describe("manifest and files", () => {
  it("points at files that exist", () => {
    const files = [...manifest.esmodules, ...manifest.styles, ...manifest.languages.map(l => l.path)];
    for (const file of files) assert.ok(fs.existsSync(path.join(SYSTEM_DIR, file)), `missing ${file}`);
  });

  it("targets v14 with a v13 minimum", () => {
    assert.deepEqual(manifest.compatibility, { minimum: "13", verified: "14" });
  });

  it("declares bear and npc actors with Bear and Criminal token bars", () => {
    assert.deepEqual(Object.keys(manifest.documentTypes.Actor), ["bear", "npc"]);
    assert.equal(manifest.primaryTokenAttribute, "bear");
    assert.equal(manifest.secondaryTokenAttribute, "criminal");
  });

  it("only links CSS to assets and fonts that exist", () => {
    for (const css of manifest.styles) {
      for (const [, ref] of readSystemFile(css).matchAll(/url\("?([^")]+)"?\)/g)) {
        if (/^(data|https?):/.test(ref)) continue;
        assert.ok(fs.existsSync(path.resolve(SYSTEM_DIR, path.dirname(css), ref)), `${css} → ${ref}`);
      }
    }
  });

  it("ships every template and asset the code refers to", () => {
    const code = ["honey-heist.mjs", "module/data.mjs", "module/dice.mjs", "module/sheets.mjs"].map(readSystemFile).join("\n");
    const templates = [...code.matchAll(/\$\{TEMPLATES\}\/([\w-]+\.hbs)/g)].map(m => m[1]);
    assert.ok(templates.length >= 4);
    for (const t of templates) assert.ok(fs.existsSync(path.join(SYSTEM_DIR, "templates", t)), `missing template ${t}`);
    for (const [, asset] of code.matchAll(/\/(assets\/[\w-]+\.\w+)/g)) {
      assert.ok(fs.existsSync(path.join(SYSTEM_DIR, asset)), `missing ${asset}`);
    }
  });

  it("uses no deprecated global APIs", () => {
    const code = ["honey-heist.mjs", "module/data.mjs", "module/dice.mjs", "module/sheets.mjs"].map(readSystemFile).join("\n");
    assert.doesNotMatch(code, /globalThis\./);
    // The mock leaves these undefined, so every test that runs system code would throw if it used one.
    for (const name of ["Roll", "ChatMessage", "Actor", "renderTemplate", "FilePicker", "DocumentSheetConfig", "ActorSheet"]) {
      assert.equal(globalThis[name], undefined, `${name} must not be a global in the mock`);
    }
  });
});

describe("registration", () => {
  it("registers data models and token bars", () => {
    assert.equal(CONFIG.Actor.dataModels.bear, BearData);
    assert.equal(CONFIG.Actor.dataModels.npc, NpcData);
    assert.deepEqual(CONFIG.Actor.trackableAttributes.bear.bar, ["bear", "criminal"]);
  });

  it("registers both sheets as defaults on the configured Actor class", () => {
    const registered = state.sheetCalls.filter(c => c[0] === "register");
    assert.deepEqual(registered.map(c => [c[1], c[2], c[3], c[4].types, c[4].makeDefault]), [
      [MockActor, "honey-heist", BearSheet, ["bear"], true],
      [MockActor, "honey-heist", NpcSheet, ["npc"], true]
    ]);
    for (const c of registered) i18n.localize(c[4].label);
  });

  it("removes the core actor sheet", () => {
    const unregister = state.sheetCalls.find(c => c[0] === "unregister");
    assert.deepEqual(unregister.slice(1), [MockActor, "core", CoreActorSheet]);
  });

  it("adds a world setting for the success rule", () => {
    const setting = state.settings["honey-heist.rollRule"];
    assert.equal(setting.scope, "world");
    assert.equal(setting.default, "lte");
    for (const label of [setting.name, setting.hint, ...Object.values(setting.choices)]) i18n.localize(label);
  });

  it("exposes a macro API", () => {
    assert.equal(game.honeyHeist.rollStat, dice.rollStat);
    assert.equal(game.honeyHeist.shiftStat, dice.shiftStat);
  });
});

describe("data model", () => {
  it("stores identity fields, both stats and notes", () => {
    const schema = BearData.defineSchema();
    assert.deepEqual(Object.keys(schema), ["descriptor", "bearType", "skill", "role", "hat", "bear", "criminal", "stuff", "notes"]);
    assert.equal(schema.bear.fields.value.options.initial, 3);
    assert.equal(schema.criminal.fields.value.options.initial, 3);
    assert.equal(schema.bear.fields.value.options.max, 6);
    assert.equal(schema.bear.fields.max.options.initial, 6);
  });

  it("gives NPCs notes only", () => {
    assert.deepEqual(Object.keys(NpcData.defineSchema()), ["notes"]);
  });
});

describe("bear sheet", () => {
  it("has roll, shift and portrait actions", () => {
    assert.deepEqual(Object.keys(actions).sort(), ["editImage", "roll", "rollAllFields", "rollField", "shift", "toggleLock", "usePortrait"]);
  });

  it("renders a fresh bear at 3/3", async () => {
    const { context, html } = await renderBear(makeBear());
    assert.deepEqual(context.track, ["bear", "bear", "bear", "criminal", "criminal", "criminal"]);
    assert.equal(context.balance, 0.5);
    assert.equal(context.caseNumber, "HH-KQZX");
    assert.equal(context.maxed, null);
    assert.ok(context.canShiftToBear && context.canShiftToCriminal);
    assert.equal(context.profileFields.length, 5);
    assert.equal((html.match(/data-action="roll"/g) ?? []).length, 4);
    assert.doesNotMatch(html, /hh-banner/);
    assert.doesNotMatch(html, /<button(?![^>]*type="button")/, "every button needs type=button inside the sheet's form");
  });

  it("offers only the rules' two rolls per stat: one die, or two for skill or role", async () => {
    const { context, html } = await renderBear(makeBear());
    for (const stat of ["bear", "criminal"]) {
      assert.deepEqual(context.stats[stat].rolls.map(r => [r.count, r.label]), [[1, "Roll"], [2, "Skill or role"]]);
      assert.match(html, new RegExp(`data-stat="${stat}" data-count="1"`));
      assert.match(html, new RegExp(`data-stat="${stat}" data-count="2"`));
    }
    assert.doesNotMatch(html, /data-count="[3-9]"/);
    assert.match(context.stats.bear.rolls[1].tooltip, /two dice, keep the lowest/);
  });

  it("shows a gap when the stats don't add up to 6", async () => {
    const { context } = await renderBear(makeBear({ stats: [2, 3] }));
    assert.deepEqual(context.track, ["bear", "bear", "empty", "criminal", "criminal", "criminal"]);
  });

  it("stamps the sheet and blocks the arrow when a stat is at 6", async () => {
    const { context, html } = await renderBear(makeBear({ stats: [6, 0] }));
    assert.equal(context.maxed, "bear");
    assert.ok(!context.canShiftToBear && context.canShiftToCriminal);
    assert.match(html, /All bear, no crime\./);
    assert.match(html, /Bear has hit 6\./);
    assert.match(html, /hh-shift__btn is-disabled[^>]*data-from="criminal"/);
  });

  it("renders the NPC file", async () => {
    const sheet = new NpcSheet({ document: makeNpc({ notes: "Night guard." }) });
    const html = await renderTemplate(NpcSheet.PARTS.dossier.template, await sheet._prepareContext({}));
    assert.match(html, /Night guard\./);
    assert.match(html, /HH-RQ5P/);
  });

  // Foundry's FormDataExtended submits every [data-edit] element: an <img> sends its src, anything
  // else sends its innerHTML. A data-edit on the portrait button sent "<img ...>" as the actor's img,
  // which failed validation and threw away every edit on the sheet.
  it("only puts data-edit on images, so form submits stay valid", async () => {
    const { html: bearHtml } = await renderBear(makeBear());
    const npcSheet = new NpcSheet({ document: makeNpc() });
    const npcHtml = await renderTemplate(NpcSheet.PARTS.dossier.template, await npcSheet._prepareContext({}));
    for (const html of [bearHtml, npcHtml]) {
      const tags = [...html.matchAll(/<(\w+)[^>]*\sdata-edit=/g)].map(m => m[1].toLowerCase());
      assert.ok(tags.every(tag => tag === "img"), `data-edit found on <${tags.join(">, <")}>`);
    }
  });
});

describe("rolling", () => {
  it("succeeds when any die is at or under the stat", async () => {
    const { sheet } = await renderBear(makeBear({ name: "Bartholomew Bruin", stats: [5, 1] }));
    queueDice(6, 2, 6);
    await click(sheet, "roll", { stat: "bear", count: "3" });
    const msg = lastMessage();
    assert.equal(msg.rolls[0].formula, "3d6");
    assert.deepEqual(msg.flags["honey-heist"], { stat: "bear", value: 5, threshold: 5, success: true });
    assert.equal(msg.options.rollMode, "publicroll", "visibility comes from Roll#toMessage");
    assert.equal(msg.sound, "sounds/dice.wav");
    assert.deepEqual(msg.speaker, { alias: "Bartholomew Bruin" });
    assert.match(msg.content, /Success/);
    assert.match(msg.content, /Needs 5 or under on any die/);
  });

  it("fails when every die is over the stat", async () => {
    const { sheet } = await renderBear(makeBear({ stats: [5, 1] }));
    queueDice(4, 3);
    await click(sheet, "roll", { stat: "criminal", count: "2" });
    assert.equal(lastMessage().flags["honey-heist"].success, false);
    assert.match(lastMessage().content, /Failure/);
  });

  it("can't succeed at 0 or fail at 6", async () => {
    queueDice(1);
    await dice.rollStat(makeBear({ stats: [6, 0] }), "criminal", 1);
    assert.equal(lastMessage().flags["honey-heist"].success, false);
    assert.match(unescapeHtml(lastMessage().content), /Can't succeed with Criminal at 0/);
    queueDice(6);
    await dice.rollStat(makeBear({ stats: [6, 0] }), "bear", 1);
    assert.equal(lastMessage().flags["honey-heist"].success, true);
    assert.match(unescapeHtml(lastMessage().content), /Can't fail with Bear at 6/);
  });

  it("follows the strictly-under setting", async () => {
    state.settingValues["honey-heist.rollRule"] = "lt";
    queueDice(3);
    await dice.rollStat(makeBear(), "bear", 1);
    assert.equal(lastMessage().flags["honey-heist"].success, false, "3 is not under 3");
    queueDice(2);
    await dice.rollStat(makeBear(), "bear", 1);
    assert.equal(lastMessage().flags["honey-heist"].success, true);
  });

  it("clamps the dice count and rejects bad stats", async () => {
    await dice.rollStat(makeBear(), "bear", 99);
    assert.equal(lastMessage().rolls[0].formula, "10d6");
    await dice.rollStat(makeBear(), "bear", 0);
    assert.equal(lastMessage().rolls[0].formula, "1d6");
    await assert.rejects(() => dice.rollStat(makeBear(), "honey", 1));
    await assert.rejects(() => dice.rollStat(makeNpc(), "bear", 1));
  });

  it("does nothing for players who can't edit the bear", async () => {
    const locked = makeBear({ editable: false });
    const sheet = new BearSheet({ document: locked });
    const before = state.messages.length;
    await click(sheet, "roll", { stat: "bear", count: "1" });
    await click(sheet, "shift", { from: "bear", to: "criminal" });
    assert.equal(state.messages.length, before);
    assert.equal(locked.updates.length, 0);
  });
});

describe("moving points", () => {
  it("moves one point each way", async () => {
    const bear = makeBear();
    const sheet = new BearSheet({ document: bear });
    await click(sheet, "shift", { from: "criminal", to: "bear" });
    assert.deepEqual(bear.updates.at(-1), { "system.criminal.value": 2, "system.bear.value": 4 });
    await click(sheet, "shift", { from: "bear", to: "criminal" });
    assert.deepEqual(bear.updates.at(-1), { "system.bear.value": 3, "system.criminal.value": 3 });
  });

  it("won't go past 6 or below 0, or accept bad stat names", async () => {
    const bear = makeBear({ stats: [6, 0] });
    await dice.shiftStat(bear, "criminal", "bear");
    await dice.shiftStat(bear, "bear", "bear");
    await dice.shiftStat(bear, "bear", "honey");
    assert.equal(bear.updates.length, 0);
  });
});

describe("hooks", () => {
  const created = type => ({ type, sourceUpdates: null, updateSource(u) { this.sourceUpdates = u; } });

  it("gives new bears a drawn portrait and a linked, friendly token", () => {
    const actor = created("bear");
    state.hooks.on.preCreateActor[0](actor, { name: "New bear", type: "bear", system: { bearType: "Polar" } });
    const { img, ...rest } = actor.sourceUpdates;
    assert.ok(img.startsWith("data:image/svg+xml;base64,"));
    assert.deepEqual(rest, {
      "prototypeToken.actorLink": true,
      "prototypeToken.disposition": 1,
      "flags.honey-heist.portrait": { auto: true, key: "polar|neutral|none|none" },
      "prototypeToken.texture.src": img
    });
  });

  it("keeps art and token settings that come with the bear", () => {
    const actor = created("bear");
    state.hooks.on.preCreateActor[0](actor, { type: "bear", img: "my/art.webp", prototypeToken: { actorLink: false, disposition: -1 } });
    assert.deepEqual(actor.sourceUpdates, {});
  });

  it("leaves new NPCs alone", () => {
    const actor = created("npc");
    state.hooks.on.preCreateActor[0](actor, { type: "npc" });
    assert.equal(actor.sourceUpdates, null);
  });

  it("posts one card when a stat reaches 6, from the user who changed it", async () => {
    const [onUpdate] = state.hooks.on.updateActor;
    const bear = makeBear({ name: "Mabel", stats: [6, 0] });
    const before = state.messages.length;
    onUpdate(bear, { system: { bear: { value: 6 }, criminal: { value: 0 } } }, {}, "user1");
    await flush();
    assert.equal(state.messages.length, before + 1);
    assert.match(lastMessage().content, /All bear, no crime\./);

    onUpdate(bear, { system: { bear: { value: 6 } } }, {}, "another-user");
    onUpdate(bear, { system: { bear: { value: 5 } } }, {}, "user1");
    onUpdate(makeNpc(), { system: { notes: "x" } }, {}, "user1");
    await flush();
    assert.equal(state.messages.length, before + 1);
  });
});
