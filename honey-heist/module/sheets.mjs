import { STATS, STAT_MAX, SYSTEM_ID, rollStat, shiftStat, statLabel } from "./dice.mjs";
import { FIELD_LABELS, ROLLABLE_FIELDS, linkedFields, rollAllFields, rollField, tableFor } from "./tables.mjs";
import { isGeneratedPortrait } from "./portrait.mjs";
import { drawnPortraitChanges } from "./portrait-sync.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

const TEMPLATES = `systems/${SYSTEM_ID}/templates`;
// The two rolls the rules allow: one die, or two keeping the lowest when your bear skill or role applies.
// (Any die at or under the stat succeeds, which is the same as checking the lowest.)
const ROLLS = [
  { count: 1, kind: "Plain", icon: "fa-dice-one" },
  { count: 2, kind: "Skill", icon: "fa-dice" }
];

/** Shared behaviour: the manila dossier look, autosave, and portrait picking. */
class HoneyActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["honey-heist"],
    form: { submitOnChange: true },
    window: { resizable: true },
    actions: {
      editImage: HoneyActorSheet.#onEditImage,
      toggleLock: HoneyActorSheet.#onToggleLock
    }
  };

  /** A locked file keeps its name, profile and portrait safe from misclicks. Play stays open. */
  get isLocked() {
    return !!this.document.getFlag?.(SYSTEM_ID, "locked");
  }

  /** Can the name, profile and portrait be changed right now? */
  get canEditIdentity() {
    return this.isEditable && !this.isLocked;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.document;
    return Object.assign(context, {
      actor,
      system: actor.system,
      editable: this.isEditable,
      locked: this.isLocked,
      canEditIdentity: this.canEditIdentity,
      lock: {
        label: game.i18n.localize(this.isLocked ? "HONEY.Lock.Edit" : "HONEY.Lock.Lock"),
        hint: game.i18n.localize(this.isLocked ? "HONEY.Lock.EditHint" : "HONEY.Lock.LockHint")
      },
      caseNumber: `HH-${(actor.id ?? "0000").slice(-4).toUpperCase()}`
    });
  }

  static async #onToggleLock() {
    if (!this.isEditable) return;
    return this.document.update({ [`flags.${SYSTEM_ID}.locked`]: !this.isLocked });
  }

  static async #onEditImage() {
    if (!this.canEditIdentity) return;
    const { FilePicker } = foundry.applications.apps;
    const picker = new (FilePicker.implementation ?? FilePicker)({
      type: "image",
      current: this.document.img,
      callback: path => this.document.update({ img: path })
    });
    return picker.browse();
  }
}

export class BearSheet extends HoneyActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["bear-sheet"],
    position: { width: 600, height: "auto" },
    window: { icon: "fa-solid fa-paw" },
    actions: {
      roll: BearSheet.#onRoll,
      rollField: BearSheet.#onRollField,
      rollAllFields: BearSheet.#onRollAllFields,
      usePortrait: BearSheet.#onUsePortrait,
      shift: BearSheet.#onShift
    }
  };

  static PARTS = {
    dossier: { template: `${TEMPLATES}/bear-sheet.hbs` }
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const system = this.document.system;
    const bear = system.bear.value;
    const criminal = system.criminal.value;
    const i18n = game.i18n;

    // A field linked to a RollTable the user can see gets a die that rolls it.
    const rollFor = key => {
      if (!this.canEditIdentity || !ROLLABLE_FIELDS.includes(key)) return null;
      const table = tableFor(key);
      if (!table || table.visible === false) return null;
      return { tooltip: i18n.format("HONEY.TableRoll.Tooltip", { table: table.name }) };
    };

    const field = (key, label, placeholder) => ({
      key,
      name: `system.${key}`,
      value: system[key],
      label: i18n.localize(`HONEY.Field.${label}`),
      placeholder: i18n.localize(`HONEY.Placeholder.${placeholder ?? label}`),
      roll: rollFor(key)
    });

    const stats = Object.fromEntries(STATS.map(key => {
      const label = statLabel(key);
      return [key, {
        label,
        value: system[key].value,
        rollLabel: i18n.format("HONEY.Roll.Group", { stat: label }),
        rolls: ROLLS.map(({ count, kind, icon }) => ({
          count,
          icon,
          label: i18n.localize(`HONEY.Roll.${kind}`),
          tooltip: i18n.format(`HONEY.Roll.${kind}Tooltip`, { stat: label })
        }))
      }];
    }));

    const maxed = bear >= STAT_MAX ? "bear" : criminal >= STAT_MAX ? "criminal" : null;

    // One button that rolls every linked field the user can see.
    const allFields = this.canEditIdentity ? linkedFields().filter(key => tableFor(key)?.visible !== false) : [];
    const rollAll = allFields.length > 1 ? {
      label: i18n.localize("HONEY.TableRoll.All"),
      tooltip: i18n.format("HONEY.TableRoll.AllTooltip", { fields: allFields.map(key => i18n.localize(FIELD_LABELS[key])).join(", ") })
    } : null;

    return Object.assign(context, {
      rollAll,
      canDrawPortrait: this.canEditIdentity && !isGeneratedPortrait(this.document.img),
      profileFields: [
        field("descriptor", "Descriptor"),
        field("bearType", "BearType"),
        field("skill", "Skill"),
        field("role", "Role"),
        field("hat", "Hat")
      ],
      stats,
      // Bear fills from the left, Criminal from the right; any gap shows as empty cells.
      track: Array.from({ length: STAT_MAX }, (_, i) => {
        if (i < bear) return "bear";
        if (i >= STAT_MAX - criminal) return "criminal";
        return "empty";
      }),
      balance: Math.min(Math.max(bear / STAT_MAX, 0), 1),
      canShiftToBear: criminal > 0 && bear < STAT_MAX,
      canShiftToCriminal: bear > 0 && criminal < STAT_MAX,
      maxed,
      maxedHeadline: maxed ? i18n.localize(`HONEY.Maxed.${maxed}`) : "",
      maxedDetail: maxed ? i18n.format("HONEY.Maxed.Detail", { stat: statLabel(maxed) }) : ""
    });
  }

  static async #onRoll(event, target) {
    if (!this.isEditable) return;
    return rollStat(this.document, target.dataset.stat, Number(target.dataset.count));
  }

  static async #onUsePortrait() {
    if (!this.canEditIdentity) return;
    return this.document.update(drawnPortraitChanges(this.document, this.document.system));
  }

  static async #onRollAllFields() {
    if (!this.canEditIdentity) return;
    return rollAllFields(this.document);
  }

  static async #onRollField(event, target) {
    if (!this.canEditIdentity) return;
    return rollField(this.document, target.dataset.field);
  }

  static async #onShift(event, target) {
    if (!this.isEditable) return;
    return shiftStat(this.document, target.dataset.from, target.dataset.to);
  }
}

export class NpcSheet extends HoneyActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["npc-sheet"],
    position: { width: 560, height: "auto" },
    window: { icon: "fa-solid fa-user-secret" }
  };

  static PARTS = {
    dossier: { template: `${TEMPLATES}/npc-sheet.hbs` }
  };
}
