import { BearData, NpcData } from "./module/data.mjs";
import { BearSheet, NpcSheet } from "./module/sheets.mjs";
import { STATS, STAT_MAX, SYSTEM_ID, announceMaxed, rollStat, shiftStat } from "./module/dice.mjs";
import { PdfImportApp, importPdf } from "./module/pdf/importer.mjs";

const DEFAULT_BEAR_ART = `systems/${SYSTEM_ID}/assets/bear.svg`;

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
    importPdf,
    openPdfImport: () => new PdfImportApp().render({ force: true })
  };
});

// New bears start with the bundled portrait and a linked, friendly token.
Hooks.on("preCreateActor", (actor, data) => {
  if (actor.type !== "bear") return;
  const has = path => foundry.utils.getProperty(data, path) !== undefined;
  const updates = {};
  if (!has("prototypeToken.actorLink")) updates["prototypeToken.actorLink"] = true;
  if (!has("prototypeToken.disposition")) {
    updates["prototypeToken.disposition"] = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
  }
  if (!data.img) {
    updates.img = DEFAULT_BEAR_ART;
    if (!has("prototypeToken.texture.src")) updates["prototypeToken.texture.src"] = DEFAULT_BEAR_ART;
  }
  actor.updateSource(updates);
});

// When Bear or Criminal reaches 6, whoever made the change posts a card about it.
Hooks.on("updateActor", (actor, changes, options, userId) => {
  if (userId !== game.user.id || actor.type !== "bear") return;
  for (const stat of STATS) {
    if (foundry.utils.getProperty(changes, `system.${stat}.value`) === STAT_MAX) {
      announceMaxed(actor, stat);
    }
  }
});
