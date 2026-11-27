// The heist builder (roll, reroll or pick each setup line, then write a journal) and the
// "Heist tables" dialog that chooses which tables it uses.

import { SYSTEM_ID } from "./dice.mjs";
import { resultText } from "./tables.mjs";
import { createHeistJournal, heistTables, rollHeist, rollPick, setHeistTables } from "./heist.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const TEMPLATES = `systems/${SYSTEM_ID}/templates`;

/** Open an app by id, or bring the open one forward. */
function openOnce(AppClass) {
  const open = foundry.applications.instances?.get(AppClass.DEFAULT_OPTIONS.id);
  if (open?.rendered) {
    open.bringToFront?.();
    return open;
  }
  const app = new AppClass();
  app.render({ force: true });
  return app;
}

export const openHeistBuilder = () => openOnce(HeistBuilderApp);

export class HeistBuilderApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "honey-heist-heist-builder",
    classes: ["hh-import", "hh-heist"],
    tag: "form",
    window: { title: "HONEY.Heist.Title", icon: "fa-solid fa-paw", resizable: true },
    position: { width: 560, height: "auto" },
    actions: {
      reroll: HeistBuilderApp.#onReroll,
      rerollAll: HeistBuilderApp.#onRerollAll,
      configure: HeistBuilderApp.#onConfigure,
      create: HeistBuilderApp.#onCreate
    }
  };

  static PARTS = {
    form: { template: `${TEMPLATES}/heist-builder.hbs` }
  };

  /** @type {{tableId: string, picks: (string|null)[]}[]|null} */
  rows = null;
  name = "";

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    if (!this.rows) this.rows = await rollHeist();
    if (!this.name) this.name = game.i18n.localize("HONEY.Heist.DefaultName");
    const reroll = game.i18n.localize("HONEY.Heist.Reroll");

    const rows = this.rows
      .map((row, index) => ({ row, index, table: game.tables.get(row.tableId) }))
      .filter(({ table }) => table)
      .map(({ row, index, table }) => ({
        index,
        tableName: table.name,
        rerollLabel: game.i18n.format("HONEY.Heist.RerollOne", { table: table.name }),
        slots: row.picks.map((pick, slot) => ({
          index: slot,
          picked: [...table.results].some(r => r.id === pick),
          options: [...table.results].map(r => ({ id: r.id, text: resultText(r), selected: r.id === pick }))
        }))
      }));
    return Object.assign(context, { name: this.name, rows, hasRows: rows.length > 0, reroll });
  }

  /** Picking from a dropdown, or renaming, updates the plan without a re-render. */
  _onChangeForm(formConfig, event) {
    super._onChangeForm?.(formConfig, event);
    const el = event.target;
    if (el?.name === "heistName") this.name = el.value;
    else if (el?.dataset?.row !== undefined) {
      const row = this.rows?.[Number(el.dataset.row)];
      if (row) row.picks[Number(el.dataset.slot)] = el.value || null;
    }
  }

  static async #onReroll(event, target) {
    if (!game.user.isGM) return;
    const row = this.rows?.[Number(target.dataset.row)];
    const table = row && game.tables.get(row.tableId);
    if (!table) return;
    row.picks[Number(target.dataset.slot)] = await rollPick(table);
    await this.render();
  }

  static async #onRerollAll() {
    if (!game.user.isGM) return;
    this.rows = await rollHeist();
    await this.render();
  }

  static #onConfigure() {
    if (!game.user.isGM) return;
    openOnce(HeistTablesApp);
  }

  static async #onCreate() {
    if (!game.user.isGM || !this.rows?.length) return;
    const name = this.name.trim() || game.i18n.localize("HONEY.Heist.DefaultName");
    const journal = await createHeistJournal(name, this.rows);
    ui.notifications.info(game.i18n.format("HONEY.Heist.Created", { name }));
    await this.close();
    journal.sheet?.render({ force: true });
  }
}

/* -------------------------------------------- */

export class HeistTablesApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "honey-heist-heist-tables",
    classes: ["hh-import", "hh-heist"],
    tag: "form",
    window: { title: "HONEY.Heist.Tables.Title", icon: "fa-solid fa-list-check" },
    position: { width: 440, height: "auto" },
    actions: {
      save: HeistTablesApp.#onSave,
      reset: HeistTablesApp.#onReset
    }
  };

  static PARTS = {
    form: { template: `${TEMPLATES}/heist-tables.hbs` }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const chosen = heistTables();
    const counts = new Map(chosen.map(c => [c.id, c.count]));
    const order = [
      ...chosen.map(c => game.tables.get(c.id)),
      ...[...game.tables].filter(t => !counts.has(t.id)).sort((a, b) => a.name.localeCompare(b.name))
    ];
    return Object.assign(context, {
      hasTables: order.length > 0,
      tables: order.map(t => ({ id: t.id, name: t.name, checked: counts.has(t.id), count: counts.get(t.id) ?? 1 }))
    });
  }

  static async #onSave() {
    if (!game.user.isGM) return;
    const list = [];
    for (const row of this.element.querySelectorAll("[data-table]")) {
      if (!row.querySelector("input[type=checkbox]")?.checked) continue;
      list.push({ id: row.dataset.table, count: row.querySelector("input[type=number]")?.value });
    }
    await setHeistTables(list);
    ui.notifications.info("HONEY.Heist.Tables.Saved", { localize: true });
    await this.close();
    rerollOpenBuilder();
  }

  static async #onReset() {
    if (!game.user.isGM) return;
    await setHeistTables([]);
    await this.render();
    rerollOpenBuilder();
  }
}

/** After the table list changes, an open builder starts a fresh plan. */
function rerollOpenBuilder() {
  const builder = foundry.applications.instances?.get(HeistBuilderApp.DEFAULT_OPTIONS.id);
  if (builder?.rendered) {
    builder.rows = null;
    builder.render();
  }
}
