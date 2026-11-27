# Honey Heist for Foundry VTT (unofficial)

A small fan-made system for *Honey Heist*, the one-page RPG by Grant Howitt.
It handles the mechanics only. The game's own text and tables aren't included,
so fill in each bear's descriptor, type, skill, role and hat from your copy.

Built for Foundry v14 (also runs on v13).

## Install

1. Unzip so that `Data/systems/honey-heist/system.json` exists in your Foundry user data folder.
2. Restart Foundry, then create a world using the Honey Heist system.

To update, replace the whole `honey-heist` folder. Worlds keep their bears.

## Play

- **Bear** actors open a dossier sheet; **NPC** actors open a simple file.
- **Roll:** under Bear or Criminal, click 1–5 to roll that many d6. Any die at or under the stat is a success.
- **Move a point:** the arrows on the bar move one point between Bear and Criminal.
  When either stat reaches 6, the sheet shows a stamp and a card goes to chat.
- **Tokens** can show Bear and Criminal as bars out of 6. New bears get a linked token.
- **World setting** "Success on" switches to strictly-under if your table plays it that way.
- **Macros:** `game.honeyHeist.rollStat(actor, "bear", 2)` and
  `game.honeyHeist.shiftStat(actor, "criminal", "bear")`.

## Credits

Fonts: Special Elite (Apache 2.0) and Black Ops One (SIL OFL 1.1), licenses in `fonts/`.
Default bear portrait: original art made for this package.
