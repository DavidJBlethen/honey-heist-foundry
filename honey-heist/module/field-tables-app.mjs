// "Sheet roll tables": the GM picks which RollTable each bear sheet field rolls on.

import { SYSTEM_ID } from "./dice.mjs";
import { FIELD_LABELS, ROLLABLE_FIELDS, fieldTables, setFieldTables } from "./tables.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class FieldTablesApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "honey-heist-field-tables",
    classes: ["hh-import"],
    tag: "form",
    window: { title: "HONEY.TableRoll.Config.Title", icon: "fa-solid fa-dice" },
    position: { width: 420, height: "auto" },
    actions: {
      save: FieldTablesApp.#onSave
    }
  };

  static PARTS = {
    form: { template: `systems/${SYSTEM_ID}/templates/field-tables.hbs` }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const links = fieldTables();
    const tables = [...game.tables].sort((a, b) => a.name.localeCompare(b.name));
    return Object.assign(context, {
      hasTables: tables.length > 0,
      fields: ROLLABLE_FIELDS.map(field => ({
        field,
        label: game.i18n.localize(FIELD_LABELS[field]),
        options: tables.map(t => ({ id: t.id, name: t.name, selected: t.id === links[field] }))
      }))
    });
  }

  static async #onSave() {
    if (!game.user.isGM) return;
    const links = {};
    for (const select of this.element.querySelectorAll("select[data-field]")) links[select.dataset.field] = select.value;
    await setFieldTables(links);
    ui.notifications.info("HONEY.TableRoll.Config.Saved", { localize: true });
    await this.close();
  }
}
