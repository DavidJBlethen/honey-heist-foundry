// Drawn portraits: picked from the bear's sheet fields, stored on the actor as image data, kept in
// step while the bear uses one, and left alone once someone picks their own image.

import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { SYSTEM_DIR, loadSystem, makeBear, renderTemplate, sheetActions, state } from "./helpers/foundry-mock.mjs";

const { sheets } = await loadSystem();
const { BearSheet } = sheets;
const load = file => import(pathToFileURL(path.join(SYSTEM_DIR, file)).href);
const portrait = await load("module/portrait.mjs");
const sync = await load("module/portrait-sync.mjs");
const preUpdate = state.hooks.on.preUpdateActor[0];
const DATA = "data:image/svg+xml;base64,";
const decode = img => atob(img.slice(DATA.length));

const drawnBear = (bearType = "") => {
  const system = { bearType };
  return makeBear({
    system,
    img: portrait.portraitData(portrait.portraitKeys(system)),
    flags: { "honey-heist": { portrait: { auto: true, key: portrait.portraitKey(portrait.portraitKeys(system)) } } }
  });
};

describe("choosing the bear", () => {
  it("reads ordinary words in Type of bear", () => {
    const bear = text => portrait.portraitKeys({ bearType: text }).bear;
    assert.equal(bear("Polar"), "polar");
    assert.equal(bear("a very cold polar bear"), "polar");
    assert.equal(bear("Panda"), "panda");
    assert.equal(bear("Sun"), "sun");
    assert.equal(bear("Sloth bear"), "sloth");
    assert.equal(bear("Honey Badger"), "honeybadger");
    assert.equal(bear("Grizzly"), "grizzly");
    assert.equal(bear("Black"), "black");
    assert.equal(bear("Spectacled bear"), "spectacled");
  });

  it("falls back to a plain brown bear", () => {
    assert.equal(portrait.portraitKeys({ bearType: "" }).bear, "brown");
    assert.equal(portrait.portraitKeys({ bearType: "Mysterious" }).bear, "brown");
    assert.equal(portrait.portraitKeys({}).bear, "brown");
  });
});

describe("choosing the face, prop and hat", () => {
  const keys = system => portrait.portraitKeys(system);

  it("reads Descriptor, Role and Hat", () => {
    assert.deepEqual(keys({ bearType: "Panda", descriptor: "Washed-Up", role: "Brains", hat: "Fez" }),
      { bear: "panda", face: "washedup", prop: "brains", hat: "fez" });
    assert.equal(keys({ descriptor: "Rookie" }).face, "rookie");
    assert.equal(keys({ descriptor: "Unhinged" }).face, "unhinged");
    assert.equal(keys({ descriptor: "Incompetent" }).face, "incompetent");
    assert.equal(keys({ descriptor: "Jittery" }).face, "nervous");
    assert.equal(keys({ role: "Getaway driver" }).prop, "driver");
    assert.equal(keys({ role: "Cat burglar" }).prop, "thief");
    assert.equal(keys({ role: "Muscle" }).prop, "muscle");
    assert.equal(keys({ role: "Face" }).prop, "face");
    assert.equal(keys({ role: "Hacker" }).prop, "hacker");
    assert.equal(keys({ hat: "A very small top hat" }).hat, "top");
    assert.equal(keys({ hat: "Flat-Cap" }).hat, "flatcap");
    assert.equal(keys({ hat: "baseball cap" }).hat, "baseball");
    assert.equal(keys({ hat: "Trilby" }).hat, "fedora");
    assert.equal(keys({ hat: "Cowboy" }).hat, "cowboy");
  });

  it("falls back to a plain face, no prop and no hat", () => {
    assert.deepEqual(keys({ descriptor: "Mysterious", role: "Inside man", hat: "Roll Twice" }),
      { bear: "brown", face: "neutral", prop: "none", hat: "none" });
  });

  it("keys every combination by all four layers", () => {
    assert.equal(portrait.portraitKey({ bear: "sun", face: "slick", prop: "face", hat: "crown" }), "sun|slick|face|crown");
    assert.equal(portrait.portraitKey({ bear: "sun" }), "sun|neutral|none|none");
  });
});

describe("drawing", () => {
  it("draws every face, prop and hat on every bear as a complete image", () => {
    const seen = new Set();
    for (const bear of portrait.BEARS) {
      for (const [layer, list] of [["face", portrait.FACES], ["prop", portrait.PROPS], ["hat", portrait.HATS]]) {
        for (const item of list) {
          const svg = portrait.portraitSvg({ bear: bear.key, [layer]: item.key });
          assert.ok(svg.endsWith("</svg>"));
          assert.doesNotMatch(svg, /undefined|null|NaN|INK/, `${bear.key} ${layer} ${item.key}`);
          assert.equal((svg.match(/</g) ?? []).length, (svg.match(/>/g) ?? []).length);
          seen.add(svg);
        }
      }
    }
    const perBear = portrait.FACES.length + portrait.PROPS.length + portrait.HATS.length - 2;
    assert.equal(seen.size, portrait.BEARS.length * perBear, "each layer changes the picture");
  });

  it("keeps a fully dressed portrait small", () => {
    const img = portrait.portraitData({ bear: "honeybadger", face: "unhinged", prop: "hacker", hat: "crown" });
    assert.ok(img.length < 16000, String(img.length));
  });

  it("draws every bear as a distinct, complete image", () => {
    const images = portrait.BEARS.map(b => portrait.portraitData({ bear: b.key }));
    assert.equal(new Set(images).size, portrait.BEARS.length);
    for (const img of images) {
      assert.ok(img.startsWith(DATA));
      const svg = decode(img);
      assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*viewBox="0 0 256 256">/);
      assert.ok(svg.endsWith("</svg>"));
      assert.doesNotMatch(svg, /undefined|null|NaN/);
      assert.ok(img.length < 16000, `small enough to store on an actor (${img.length})`);
    }
  });

  it("knows its own images", () => {
    assert.equal(portrait.isGeneratedPortrait(portrait.portraitData({ bear: "panda" })), true);
    assert.equal(portrait.isGeneratedPortrait("worlds/x/bear.webp"), false);
    assert.equal(portrait.isGeneratedPortrait(null), false);
  });
});

describe("keeping portraits in step", () => {
  it("redraws when Descriptor, Role or Hat change too", () => {
    const bear = drawnBear("Polar");
    const changes = { system: { descriptor: "Slick", hat: "Fez" } };
    preUpdate(bear, changes);
    assert.equal(changes.img, portrait.portraitData({ bear: "polar", face: "slick", prop: "none", hat: "fez" }));
    assert.equal(changes.flags["honey-heist"].portrait.key, "polar|slick|none|fez");
  });

  it("redraws the portrait and token when Type of bear changes", () => {
    const bear = drawnBear("Brown");
    const changes = { system: { bearType: "Polar" } };
    preUpdate(bear, changes);
    assert.equal(changes.img, portrait.portraitData({ bear: "polar" }));
    assert.equal(changes.prototypeToken.texture.src, changes.img);
    assert.deepEqual(changes.flags["honey-heist"].portrait, { auto: true, key: "polar|neutral|none|none" });
  });

  it("brings bears with the old stock art along on their next change", () => {
    const bear = makeBear({ system: { bearType: "" } });
    const changes = { system: { bearType: "Panda" } };
    preUpdate(bear, changes);
    assert.equal(changes.img, portrait.portraitData({ bear: "panda" }));
  });

  it("leaves things alone when the look wouldn't change", () => {
    const bear = drawnBear("Polar");
    for (const changes of [{ system: { bearType: "polar bear" } }, { system: { notes: "x" } }, { name: "Bob" }]) {
      const before = structuredClone(changes);
      preUpdate(bear, changes);
      assert.deepEqual(changes, before);
    }
  });

  it("stops following the sheet once someone picks their own image", () => {
    const bear = drawnBear("Polar");
    const pick = { img: "worlds/me/my-bear.webp" };
    preUpdate(bear, pick);
    assert.equal(pick.flags["honey-heist"].portrait.auto, false);

    bear.img = "worlds/me/my-bear.webp";
    bear.flags["honey-heist"].portrait.auto = false;
    const later = { system: { bearType: "Panda" } };
    preUpdate(bear, later);
    assert.equal(later.img, undefined);
  });

  it("doesn't touch a token with its own art", () => {
    const bear = drawnBear("Brown");
    bear.prototypeToken.texture.src = "tokens/custom.webp";
    const changes = { system: { bearType: "Black" } };
    preUpdate(bear, changes);
    assert.ok(changes.img);
    assert.equal(changes.prototypeToken, undefined);
  });

  it("ignores NPCs", () => {
    const changes = { system: { bearType: "Polar" } };
    preUpdate({ type: "npc", img: null, getFlag: () => undefined, system: {} }, changes);
    assert.equal(changes.img, undefined);
  });

  it("moves placed tokens with stock art to the new portrait", async () => {
    const img = portrait.portraitData({ bear: "polar" });
    const updated = [];
    const token = src => ({ texture: { src }, update: async c => updated.push([src, c]) });
    const bear = makeBear({ getActiveTokens: () => [token("systems/honey-heist/assets/bear.svg"), token("tokens/custom.webp"), token(img)] });
    await sync.syncPlacedTokens(bear, { img });
    assert.deepEqual(updated, [["systems/honey-heist/assets/bear.svg", { "texture.src": img }]]);
  });
});

describe("the sheet", () => {
  const actions = sheetActions(BearSheet);
  const render = async actor => {
    const context = await new BearSheet({ document: actor })._prepareContext({});
    return { context, html: await renderTemplate(BearSheet.PARTS.dossier.template, context) };
  };

  it("offers the drawn portrait only when the bear isn't wearing it", async () => {
    assert.equal((await render(makeBear({ img: "worlds/me/art.webp" }))).context.canDrawPortrait, true);
    assert.equal((await render(drawnBear("Polar"))).context.canDrawPortrait, false);
    assert.equal((await render(makeBear({ img: "worlds/me/art.webp", editable: false }))).context.canDrawPortrait, false);
    const { html } = await render(makeBear({ img: "worlds/me/art.webp" }));
    assert.match(html, /<button type="button" class="hh-mugshot__redraw" data-action="usePortrait"/);
  });

  it("switches back to the drawn portrait", async () => {
    const bear = makeBear({ img: "worlds/me/art.webp", system: { bearType: "Panda" } });
    bear.prototypeToken.texture.src = "worlds/me/art.webp";
    await actions.usePortrait.call(new BearSheet({ document: bear }), {}, {});
    assert.equal(bear.img, portrait.portraitData({ bear: "panda" }));
    assert.equal(bear.prototypeToken.texture.src, bear.img);
    assert.deepEqual(bear.flags["honey-heist"].portrait, { auto: true, key: "panda|neutral|none|none" });
  });

  it("does nothing for players who can't edit the bear", async () => {
    const bear = makeBear({ img: "worlds/me/art.webp", editable: false });
    await actions.usePortrait.call(new BearSheet({ document: bear }), {}, {});
    assert.equal(bear.updates.length, 0);
  });
});
