export const SYSTEM_ID = "honey-heist";
export const STATS = ["bear", "criminal"];
export const STAT_MAX = 6;

const TEMPLATES = `systems/${SYSTEM_ID}/templates`;

const render = (path, data) => foundry.applications.handlebars.renderTemplate(path, data);
const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);

export function statLabel(stat) {
  return game.i18n.localize(`HONEY.Stat.${stat}`);
}

/** The highest die face that still counts as a success for a stat value. */
export function successThreshold(value) {
  return game.settings.get(SYSTEM_ID, "rollRule") === "lt" ? value - 1 : value;
}

/**
 * Roll a pool of d6 against Bear or Criminal and post the result to chat.
 * Any die at or under the stat (or strictly under, per the world setting) is a success.
 */
export async function rollStat(actor, stat, count = 1) {
  const value = actor?.system?.[stat]?.value;
  if (!STATS.includes(stat) || value === undefined) {
    throw new Error(`Honey Heist | Can't roll "${stat}" for ${actor?.name ?? "this actor"}`);
  }
  count = clamp(Math.floor(Number(count)) || 1, 1, 10);

  const threshold = successThreshold(value);
  const roll = await new foundry.dice.Roll(`${count}d6`).evaluate();
  const dice = roll.dice[0].results.map(r => ({ result: r.result, hit: r.result <= threshold }));
  const success = dice.some(d => d.hit);
  const label = statLabel(stat);

  let target;
  if (threshold < 1) target = game.i18n.format("HONEY.Roll.Impossible", { stat: label, value });
  else if (threshold >= STAT_MAX) target = game.i18n.format("HONEY.Roll.Certain", { stat: label, value });
  else target = game.i18n.format("HONEY.Roll.Target", { threshold });

  const content = await render(`${TEMPLATES}/roll-card.hbs`, {
    stat,
    heading: game.i18n.format("HONEY.Roll.Heading", { stat: label }),
    target,
    dice,
    success,
    outcome: game.i18n.localize(success ? "HONEY.Roll.Success" : "HONEY.Roll.Failure"),
    flavor: game.i18n.localize(`HONEY.Roll.Flavor.${stat}.${success ? "success" : "failure"}`)
  });

  // Foundry's own roll-to-chat call applies the player's roll visibility
  // (public, GM only, blind, self) the way the running version expects.
  return roll.toMessage({
    speaker: CONFIG.ChatMessage.documentClass.getSpeaker({ actor }),
    content,
    flags: { [SYSTEM_ID]: { stat, value, threshold, success } }
  });
}

/** Move one point from one stat to the other. Does nothing if the move isn't possible. */
export async function shiftStat(actor, from, to) {
  if (!STATS.includes(from) || !STATS.includes(to) || from === to) return;
  const source = actor.system[from].value;
  const target = actor.system[to].value;
  if (source <= 0 || target >= STAT_MAX) return;
  return actor.update({
    [`system.${from}.value`]: source - 1,
    [`system.${to}.value`]: target + 1
  });
}

/** Post a stamped card when a stat reaches 6. */
export async function announceMaxed(actor, stat) {
  const content = await render(`${TEMPLATES}/maxed-card.hbs`, {
    stat,
    headline: game.i18n.localize(`HONEY.Maxed.${stat}`),
    detail: game.i18n.format("HONEY.Maxed.Detail", { stat: statLabel(stat) })
  });
  const Message = CONFIG.ChatMessage.documentClass;
  return Message.create({ speaker: Message.getSpeaker({ actor }), content });
}
