import { BearData, NpcData } from "./module/data.mjs";
import { BearSheet, NpcSheet } from "./module/sheets.mjs";
import { STATS, STAT_MAX, SYSTEM_ID, announceMaxed, rollStat, shiftStat } from "./module/dice.mjs";
import { PdfImportApp, importPdf } from "./module/pdf/importer.mjs";
import { FieldTablesApp } from "./module/field-tables-app.mjs";
import { SETTING as FIELD_TABLES, fieldTables, rollAllFields, rollField } from "./module/tables.mjs";
import { SETTING as HEIST_TABLES } from "./module/heist.mjs";
import { HeistTablesApp, openHeistBuilder } from "./module/heist-app.mjs";
import { newBearPortrait, onPreUpdate as portraitPreUpdate, syncPlacedTokens } from "./module/portrait-sync.mjs";

/** Redraw open bear sheets, e.g. when roll tables are linked or unlinked. */
function rerenderBearSheets() {
  for (const app of foundry.applications.instances?.values() ?? []) {
    if (app instanceof BearSheet && app.rendered) app.render();
  }
}


Hooks.once("init", () => {
  CONFIG.Actor.dataModels.bear = BearData;
  CONFIG.Actor.dataModels.npc = NpcData;
  CONFIG.Actor.trackableAttributes = {
    bear: { bar: ["bear", "criminal"], value: [] },
    npc: { bar: [], value: [] }
  };

  const { DocumentSheetConfig } = foundry.applications.apps;
  const ActorClass = CONFIG.Actor.documentClass;
  const CoreActorSheet = foundry.appv1?.sheets?.ActorSheet;
  if (CoreActorSheet) DocumentSheetConfig.unregisterSheet(ActorClass, "core", CoreActorSheet);
  DocumentSheetConfig.registerSheet(ActorClass, SYSTEM_ID, BearSheet, {
    types: ["bear"], makeDefault: true, label: "HONEY.Sheet.Bear"
  });
  DocumentSheetConfig.registerSheet(ActorClass, SYSTEM_ID, NpcSheet, {
    types: ["npc"], makeDefault: true, label: "HONEY.Sheet.NPC"
  });

  game.settings.register(SYSTEM_ID, "rollRule", {
    name: "HONEY.Setting.RollRule.Name",
    hint: "HONEY.Setting.RollRule.Hint",
    scope: "world",
    config: true,
    type: String,
    choices: {
      lte: "HONEY.Setting.RollRule.lte",
      lt: "HONEY.Setting.RollRule.lt"
    },
    default: "lte"
  });

  game.settings.register(SYSTEM_ID, FIELD_TABLES, {
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: rerenderBearSheets
  });

  game.settings.registerMenu(SYSTEM_ID, "fieldTables", {
    name: "HONEY.TableRoll.Menu.Name",
    label: "HONEY.TableRoll.Menu.Label",
    hint: "HONEY.TableRoll.Menu.Hint",
    icon: "fa-solid fa-dice",
    type: FieldTablesApp,
    restricted: true
  });

  game.settings.register(SYSTEM_ID, HEIST_TABLES, {
    scope: "world",
    config: false,
    type: Array,
    default: []
  });

  game.settings.registerMenu(SYSTEM_ID, "heistTables", {
    name: "HONEY.Heist.Menu.Name",
    label: "HONEY.Heist.Menu.Label",
    hint: "HONEY.Heist.Menu.Hint",
    icon: "fa-solid fa-list-check",
    type: HeistTablesApp,
    restricted: true
  });

  game.settings.registerMenu(SYSTEM_ID, "importPdf", {
    name: "HONEY.Import.Menu.Name",
    label: "HONEY.Import.Menu.Label",
    hint: "HONEY.Import.Menu.Hint",
    icon: "fa-solid fa-file-pdf",
    type: PdfImportApp,
    restricted: true
  });

  // For macros: game.honeyHeist.rollStat(actor, "bear", 2)
  game.honeyHeist = {
    rollStat,
    shiftStat,
    rollField,
    rollAllFields,
    planHeist: openHeistBuilder,
    importPdf,
    openPdfImport: () => new PdfImportApp().render({ force: true })
  };
});

// GMs get a "Plan a heist" button across the top of the Journal sidebar.
Hooks.on("renderJournalDirectory", (app, html) => {
  if (!game.user.isGM) return;
  const root = typeof html?.querySelector === "function" ? html : html?.[0];
  const header = root?.querySelector(".directory-header");
  if (!header || header.querySelector(".hh-plan-heist")) return;
  const row = document.createElement("div");
  row.className = "header-actions action-buttons flexrow hh-plan-heist";
  const button = document.createElement("button");
  button.type = "button";
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-paw";
  icon.inert = true;
  const label = document.createElement("span");
  label.textContent = game.i18n.localize("HONEY.Heist.Button");
  button.append(icon, label);
  button.addEventListener("click", () => openHeistBuilder());
  row.append(button);
  const actions = header.querySelector(".header-actions");
  if (actions) actions.after(row);
  else header.prepend(row);
});

// A linked table that's renamed, re-permissioned or deleted changes the sheet's roll buttons.
for (const hook of ["updateRollTable", "deleteRollTable"]) {
  Hooks.on(hook, table => {
    if (Object.values(fieldTables()).includes(table.id)) rerenderBearSheets();
  });
}

// New bears start with a drawn portrait (see portrait.mjs) and a linked, friendly token.
Hooks.on("preCreateActor", (actor, data) => {
  if (actor.type !== "bear") return;
  const has = path => foundry.utils.getProperty(data, path) !== undefined;
  const updates = {};
  if (!has("prototypeToken.actorLink")) updates["prototypeToken.actorLink"] = true;
  if (!has("prototypeToken.disposition")) {
    updates["prototypeToken.disposition"] = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
  }
  Object.assign(updates, newBearPortrait(data));
  actor.updateSource(updates);
});

// Drawn portraits follow Type of bear, Descriptor, Role and Hat; picking your own image stops that.
Hooks.on("preUpdateActor", (actor, changes) => portraitPreUpdate(actor, changes));

// When Bear or Criminal reaches 6, whoever made the change posts a card about it.
Hooks.on("updateActor", (actor, changes, options, userId) => {
  if (userId !== game.user.id || actor.type !== "bear") return;
  syncPlacedTokens(actor, changes);
  for (const stat of STATS) {
    if (foundry.utils.getProperty(changes, `system.${stat}.value`) === STAT_MAX) {
      announceMaxed(actor, stat);
    }
  }
});
