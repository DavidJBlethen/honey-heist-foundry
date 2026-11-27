// A small stand-in for the parts of Foundry VTT this system touches, so the system's real code
// runs in Node. Deprecated globals (Roll, ChatMessage, Actor, renderTemplate, FilePicker,
// DocumentSheetConfig, ActorSheet) are deliberately left undefined: code that reaches for one
// fails here with a ReferenceError instead of in someone's game.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import Handlebars from "handlebars";

export const REPO_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SYSTEM_DIR = path.join(REPO_DIR, "honey-heist");
const SYSTEM_PREFIX = "systems/honey-heist/";

/* ---------- i18n, read from the real language file ---------- */

const strings = {};
(function flatten(obj, prefix) {
  for (const [key, value] of Object.entries(obj)) {
    const id = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") flatten(value, id);
    else strings[id] = value;
  }
})(JSON.parse(fs.readFileSync(path.join(SYSTEM_DIR, "lang", "en.json"), "utf8")), "");

export const i18n = {
  localize(key) {
    if (!(key in strings)) throw new Error(`Missing i18n key: ${key}`);
    return strings[key];
  },
  format(key, data = {}) {
    return i18n.localize(key).replace(/{(\w+)}/g, (_, name) => {
      if (!(name in data)) throw new Error(`Missing "${name}" when formatting ${key}`);
      return data[name];
    });
  }
};

/* ---------- Handlebars in strict mode: a template can't use a key its context lacks ---------- */

const hbs = Handlebars.create();
hbs.registerHelper("localize", (key, options) => {
  const hash = options?.hash ?? {};
  return Object.keys(hash).length ? i18n.format(key, hash) : i18n.localize(key);
});

const compiled = new Map();
export async function renderTemplate(templatePath, data) {
  if (!templatePath.startsWith(SYSTEM_PREFIX)) throw new Error(`Unexpected template path ${templatePath}`);
  const file = path.join(SYSTEM_DIR, templatePath.slice(SYSTEM_PREFIX.length));
  if (!compiled.has(file)) compiled.set(file, hbs.compile(fs.readFileSync(file, "utf8"), { strict: true }));
  return compiled.get(file)(data);
}

/* ---------- Everything the system does, recorded ---------- */

/** A world collection: an array with Foundry's get(id) and size. */
class WorldList extends Array {
  static get [Symbol.species]() { return Array; }
  get(id) { return this.find(doc => doc.id === id); }
  get size() { return this.length; }
}

export const state = {
  hooks: { once: {}, on: {} },
  sheetCalls: [],
  settings: {},
  settingValues: {},
  messages: [],
  queuedDice: [],
  menus: {},
  notifications: [],
  documents: { folders: new WorldList(), tables: new WorldList(), journal: new WorldList() },
  draws: [],
  drawIndex: 0,
  rolls: [],
  rollQueue: []
};

/** Faces the next d6 rolls will show, in order. Unqueued dice show 4. */
export const queueDice = (...faces) => state.queuedDice.push(...faces);
export const lastMessage = () => state.messages.at(-1);
export const unescapeHtml = html =>
  html.replaceAll("&#x27;", "'").replaceAll("&quot;", "\"").replaceAll("&amp;", "&");
export const flush = () => new Promise(resolve => setTimeout(resolve, 5));

/* ---------- Foundry classes ---------- */

class Field { constructor(options) { this.options = options; } }
class SchemaField extends Field {
  constructor(fields, options) { super(options); this.fields = fields; }
}

class MockActorSheetV2 {
  constructor({ document }) { this.document = document; }
  get isEditable() { return this.document.editable ?? true; }
  async _prepareContext() { return { document: this.document, fields: {} }; }
}

export class MockRoll {
  constructor(formula) {
    const match = /^(\d+)d6$/.exec(formula);
    if (!match) throw new Error(`The mock only rolls Nd6, got "${formula}"`);
    this.formula = formula;
    this.count = Number(match[1]);
  }

  async evaluate() {
    const results = Array.from({ length: this.count }, () => ({ result: state.queuedDice.shift() ?? 4, active: true }));
    this.dice = [{ results }];
    this.total = results.reduce((sum, r) => sum + r.result, 0);
    this._evaluated = true;
    return this;
  }

  // Mirrors core Roll#toMessage: defaults first, caller data on top, the roll attached,
  // and visibility passed to ChatMessage creation.
  async toMessage(messageData = {}, { rollMode, create = true } = {}) {
    if (!this._evaluated) await this.evaluate();
    rollMode ||= globalThis.game.settings.get("core", "rollMode");
    const data = {
      author: globalThis.game.user.id,
      content: String(this.total),
      sound: globalThis.CONFIG.sounds.dice,
      ...messageData,
      rolls: [this]
    };
    return create ? globalThis.CONFIG.ChatMessage.documentClass.create(data, { rollMode }) : data;
  }
}

export class MockChatMessage {
  static getSpeaker({ actor }) { return { alias: actor.name }; }
  static async create(data, options = {}) {
    const message = { ...data, options };
    state.messages.push(message);
    return message;
  }
}

export class MockActor { static documentName = "Actor"; }
export class CoreActorSheet {}

class MockApplicationV2 {
  constructor(options = {}) { this.options = options; }
  async _prepareContext() { return {}; }
  async render() { this.rendered = true; return this; }
  async close() { this.rendered = false; return this; }
}

/* ---------- World documents the importer creates, kept in state.documents ---------- */

let nextId = 0;
const newId = () => `mock${String(++nextId).padStart(12, "0")}`;

/** An embedded collection: an array that also answers `.size` like Foundry's Collection. */
class EmbeddedList extends Array {
  static get [Symbol.species]() { return Array; }
  get size() { return this.length; }
}

function mockDocumentClass(documentName, collection, embedded = {}) {
  return class MockDocument {
    static documentName = documentName;

    static async create(data) {
      const doc = new this(data);
      state.documents[collection].push(doc);
      return doc;
    }

    constructor(data) {
      Object.assign(this, structuredClone(data));
      this.id = newId();
      this.uuid = `${documentName}.${this.id}`;
      this.updates = [];
      for (const field of Object.values(embedded)) {
        this[field] = EmbeddedList.from(data[field] ?? [], child => ({ ...structuredClone(child), id: newId() }));
      }
    }

    getFlag(scope, key) { return this.flags?.[scope]?.[key]; }

    async update(changes) {
      this.updates.push(changes);
      for (const [key, value] of Object.entries(structuredClone(changes))) {
        const parts = key.split(".");
        const last = parts.pop();
        parts.reduce((o, k) => (o[k] ??= {}), this)[last] = value;
      }
      return this;
    }

    /** Players can see it unless a test sets `visible = false`. */
    get visible() { return this._visible ?? true; }
    set visible(value) { this._visible = value; }

    /** RollTable#roll: private, no chat. Lands on the next index in state.rollQueue, else the first. */
    async roll() {
      state.rolls.push(this);
      const result = this.results?.[state.rollQueue.shift() ?? 0];
      return { roll: null, results: result ? [result] : [] };
    }

    /** RollTable#draw: returns the result at state.drawIndex (default the first) and counts the draw. */
    async draw(options) {
      state.draws.push({ table: this, options });
      const result = this.results?.[state.drawIndex ?? 0];
      return { roll: null, results: result ? [result] : [] };
    }

    async deleteEmbeddedDocuments(type, ids) {
      const field = embedded[type];
      this[field] = EmbeddedList.from(this[field].filter(child => !ids.includes(child.id)));
    }

    async createEmbeddedDocuments(type, list) {
      const field = embedded[type];
      this[field].push(...list.map(child => ({ ...structuredClone(child), id: newId() })));
    }
  };
}

export const MockFolder = mockDocumentClass("Folder", "folders");
export const MockRollTable = mockDocumentClass("RollTable", "tables", { TableResult: "results" });
export const MockJournalEntry = mockDocumentClass("JournalEntry", "journal", { JournalEntryPage: "pages" });

export function resetDocuments() {
  for (const list of Object.values(state.documents)) list.length = 0;
  state.draws.length = 0;
  state.drawIndex = 0;
  state.rolls.length = 0;
  state.rollQueue.length = 0;
}

export function installFoundry() {
  globalThis.foundry = {
    abstract: { TypeDataModel: class TypeDataModel {} },
    data: { fields: { NumberField: Field, StringField: Field, SchemaField } },
    dice: { Roll: MockRoll },
    utils: {
      getProperty: (obj, key) => key.split(".").reduce((o, k) => o?.[k], obj),
      setProperty: (obj, key, value) => {
        const parts = key.split(".");
        const last = parts.pop();
        parts.reduce((o, k) => (o[k] ??= {}), obj)[last] = value;
        return true;
      },
      getRoute: path => `/${path.replace(/^\//, "")}`,
      escapeHTML: text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
        .replaceAll("\"", "&quot;").replaceAll("'", "&#x27;")
    },
    applications: {
      api: { ApplicationV2: MockApplicationV2, HandlebarsApplicationMixin: Base => class extends Base {} },
      sheets: { ActorSheetV2: MockActorSheetV2 },
      apps: {
        DocumentSheetConfig: {
          registerSheet: (...args) => state.sheetCalls.push(["register", ...args]),
          unregisterSheet: (...args) => state.sheetCalls.push(["unregister", ...args])
        },
        FilePicker: class FilePicker {}
      },
      handlebars: { renderTemplate }
    },
    appv1: { sheets: { ActorSheet: CoreActorSheet } }
  };
  globalThis.Hooks = {
    once: (name, fn) => { state.hooks.once[name] = fn; },
    on: (name, fn) => { (state.hooks.on[name] ??= []).push(fn); }
  };
  globalThis.CONFIG = {
    Actor: { dataModels: {}, documentClass: MockActor },
    ChatMessage: { documentClass: MockChatMessage },
    Folder: { documentClass: MockFolder },
    RollTable: { documentClass: MockRollTable },
    JournalEntry: { documentClass: MockJournalEntry },
    sounds: { dice: "sounds/dice.wav" }
  };
  globalThis.CONST = {
    TOKEN_DISPOSITIONS: { FRIENDLY: 1 },
    JOURNAL_ENTRY_PAGE_FORMATS: { HTML: 1 },
    DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 }
  };
  globalThis.ui = {
    notifications: Object.fromEntries(["info", "warn", "error"].map(level =>
      [level, (message, options) => state.notifications.push({ level, message, options })]))
  };
  globalThis.game = {
    i18n,
    user: { id: "user1", isGM: true },
    folders: state.documents.folders,
    tables: state.documents.tables,
    journal: state.documents.journal,
    settings: {
      register: (scope, key, config) => { state.settings[`${scope}.${key}`] = config; },
      registerMenu: (scope, key, config) => { state.menus[`${scope}.${key}`] = config; },
      set: async (scope, key, value) => {
        const id = `${scope}.${key}`;
        if (!(id in state.settings)) throw new Error(`Setting ${id} is not registered`);
        state.settingValues[id] = value;
        state.settings[id].onChange?.(value);
        return value;
      },
      get: (scope, key) => {
        if (scope === "core" && key === "rollMode") return "publicroll";
        const id = `${scope}.${key}`;
        if (!(id in state.settings)) throw new Error(`Setting ${id} is not registered`);
        return id in state.settingValues ? state.settingValues[id] : state.settings[id].default;
      }
    }
  };
}

/** Install the mock, import the system's modules, and run its init hook. Call once per process. */
export async function loadSystem() {
  installFoundry();
  const load = file => import(pathToFileURL(path.join(SYSTEM_DIR, file)).href);
  await load("honey-heist.mjs");
  const [data, sheets, dice] = await Promise.all([
    load("module/data.mjs"), load("module/sheets.mjs"), load("module/dice.mjs")
  ]);
  state.hooks.once.init();
  return { data, sheets, dice };
}

/** A sheet class's actions, merged up the class chain the way ApplicationV2 merges DEFAULT_OPTIONS. */
export function sheetActions(SheetClass) {
  const chain = [];
  for (let cls = SheetClass; cls; cls = Object.getPrototypeOf(cls)) {
    if (Object.hasOwn(cls, "DEFAULT_OPTIONS")) chain.unshift(cls.DEFAULT_OPTIONS.actions ?? {});
  }
  return Object.assign({}, ...chain);
}

/** A bear actor. `stats` is [Bear, Criminal]. Updates are applied and recorded in `updates`. */
export function makeBear({ name = "", stats = [3, 3], system = {}, ...extra } = {}) {
  return {
    id: "aB3dE5fG7hJ9kQzX",
    name,
    type: "bear",
    img: "systems/honey-heist/assets/bear.svg",
    flags: {},
    prototypeToken: { texture: { src: "systems/honey-heist/assets/bear.svg" } },
    updates: [],
    getFlag(scope, key) { return this.flags?.[scope]?.[key]; },
    system: {
      descriptor: "", bearType: "", skill: "", role: "", hat: "", stuff: "", notes: "",
      bear: { value: stats[0], max: 6 },
      criminal: { value: stats[1], max: 6 },
      ...system
    },
    async update(changes) {
      this.updates.push(changes);
      for (const [key, value] of Object.entries(changes)) {
        const parts = key.split(".");
        const last = parts.pop();
        parts.reduce((o, k) => (o[k] ??= {}), this)[last] = value;
      }
      return this;
    },
    ...extra
  };
}

export function makeNpc({ name = "Officer Dale Pembrook", notes = "", ...extra } = {}) {
  return { id: "zY1xW2vU3tS4rQ5p", name, type: "npc", img: "icons/svg/mystery-man.svg", system: { notes }, ...extra };
}
