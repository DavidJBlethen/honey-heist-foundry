// Keeps a bear's drawn portrait in step with its sheet. A bear uses a drawn portrait until someone
// picks their own image; "Use drawn portrait" on the sheet turns it back on.

import { SYSTEM_ID } from "./dice.mjs";
import { isGeneratedPortrait, portraitData, portraitKey, portraitKeys } from "./portrait.mjs";

/** The portrait new bears had before drawn portraits; bears still wearing it count as drawn. */
export const LEGACY_ART = `systems/${SYSTEM_ID}/assets/bear.svg`;
export const PORTRAIT_FIELDS = ["bearType", "descriptor", "role", "hat"];
const FLAG = "portrait";

const isStockArt = img => isGeneratedPortrait(img) || img === LEGACY_ART || !img;

/** Does this bear follow its sheet? */
export function usesDrawnPortrait(actor) {
  return actor.getFlag(SYSTEM_ID, FLAG)?.auto ?? isStockArt(actor.img);
}

/** Changes that give a bear the drawn portrait for these sheet values (and its token, if stock). */
export function drawnPortraitChanges(actor, system) {
  const keys = portraitKeys(system);
  const img = portraitData(keys);
  const changes = { img, [`flags.${SYSTEM_ID}.${FLAG}`]: { auto: true, key: portraitKey(keys) } };
  const tokenSrc = foundry.utils.getProperty(actor, "prototypeToken.texture.src");
  if (isStockArt(tokenSrc) || tokenSrc === actor.img) changes["prototypeToken.texture.src"] = img;
  return changes;
}

/**
 * preUpdateActor: redraw when a portrait field changes, and stop following the sheet when someone
 * sets their own image. Mutates `changes`.
 */
export function onPreUpdate(actor, changes) {
  if (actor.type !== "bear") return;
  const get = path => foundry.utils.getProperty(changes, path) ?? changes[path];

  const newImg = get("img");
  if (newImg !== undefined) {
    if (!isGeneratedPortrait(newImg)) foundry.utils.setProperty(changes, `flags.${SYSTEM_ID}.${FLAG}.auto`, false);
    return;
  }
  if (!usesDrawnPortrait(actor)) return;
  if (!PORTRAIT_FIELDS.some(field => get(`system.${field}`) !== undefined)) return;

  const system = Object.fromEntries(PORTRAIT_FIELDS.map(field => [field, get(`system.${field}`) ?? actor.system[field]]));
  const key = portraitKey(portraitKeys(system));
  if (key === actor.getFlag(SYSTEM_ID, FLAG)?.key && isGeneratedPortrait(actor.img)) return;
  for (const [path, value] of Object.entries(drawnPortraitChanges(actor, system))) {
    foundry.utils.setProperty(changes, path, value);
  }
}

/** preCreateActor data for a new bear with no art of its own. */
export function newBearPortrait(data) {
  if (data.img) return {};
  const system = Object.fromEntries(PORTRAIT_FIELDS.map(field => [field, foundry.utils.getProperty(data, `system.${field}`) ?? ""]));
  const keys = portraitKeys(system);
  const img = portraitData(keys);
  const updates = { img, [`flags.${SYSTEM_ID}.${FLAG}`]: { auto: true, key: portraitKey(keys) } };
  if (foundry.utils.getProperty(data, "prototypeToken.texture.src") === undefined) updates["prototypeToken.texture.src"] = img;
  return updates;
}

/**
 * updateActor, for the user who made the change: placed tokens on the current scene still showing
 * stock art follow the new portrait.
 */
export async function syncPlacedTokens(actor, changes) {
  const img = foundry.utils.getProperty(changes, "img") ?? changes.img;
  if (!isGeneratedPortrait(img)) return;
  const tokens = actor.getActiveTokens?.(false, true) ?? [];
  for (const token of tokens) {
    if (isStockArt(token.texture?.src) && token.texture.src !== img && token.isOwner !== false) {
      await token.update({ "texture.src": img });
    }
  }
}
