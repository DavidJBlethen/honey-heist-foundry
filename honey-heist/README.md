# Honey Heist for Foundry VTT (unofficial)

A small fan-made system for *Honey Heist*, the one-page RPG by Grant Howitt.
It handles the mechanics only. The game's own text and tables aren't included,
so fill in each bear's descriptor, type, skill, role and hat from your copy.

Built for Foundry v14 (also runs on v13).

## Install

In Foundry's setup screen, go to **Game Systems**, click **Install System**, paste this into
**Manifest URL** at the bottom, and click **Install**:

    https://github.com/DavidJBlethen/honey-heist-foundry/releases/latest/download/system.json

Then create a world using the Honey Heist system. Foundry will offer updates as new versions come out.
Worlds keep their bears.

To install by hand instead, download `honey-heist.zip` from the
[releases page](https://github.com/DavidJBlethen/honey-heist-foundry/releases) and unzip it so that
`Data/systems/honey-heist/system.json` exists in your Foundry user data folder.

## Play

- **Bear** actors open a dossier sheet; **NPC** actors open a simple file.
- **Roll:** under Bear or Criminal, **Roll** throws one die; **Skill or role** throws two and keeps
  the lowest. A die at or under the stat is a success.
- **Move a point:** the arrows on the bar move one point between Bear and Criminal.
  When either stat reaches 6, the sheet shows a stamp and a card goes to chat.
- **Lock in / Edit:** lock a finished bear so a stray click can't change its name, profile or
  portrait. Rolls, point moves and notes stay open.
- **Portraits:** each bear gets a drawn portrait from its type of bear, descriptor, role and hat,
  redrawn when those change. Pick your own image to stop that; "Use drawn portrait" brings it back.
- **Tokens** can show Bear and Criminal as bars out of 6. New bears get a linked token.
- **World setting** "Success on" switches to strictly-under if your table plays it that way.

## Your rules PDF (GM)

- **Import rules from PDF** (Configure Settings > Honey Heist) reads your copy of the rules: each
  numbered list becomes a roll table and the rest a journal. It needs a PDF with real text, not a
  scan. Importing again updates the same tables and journal.
- **Sheet dice:** Descriptor, Type of bear, Role and Hat get a die (and **Roll all**) once a table is
  linked to them. An import links them; change the links under **Link roll tables**.
- **Plan a heist** (top of the Journal sidebar) rolls the setup tables privately. Reroll or pick
  each line, then write it to a GM-only journal laid out as a case file. Choose the tables under
  **Choose heist tables**.

## Macros

`game.honeyHeist.rollStat(actor, "bear", 2)`, `game.honeyHeist.shiftStat(actor, "criminal", "bear")`,
`game.honeyHeist.rollField(actor, "hat")`, `game.honeyHeist.rollAllFields(actor)`,
`game.honeyHeist.planHeist()`, `game.honeyHeist.openPdfImport()`.

## Credits

Fonts: Special Elite (Apache 2.0) and Black Ops One (SIL OFL 1.1), licenses in `fonts/`.
Bear portraits, faces, props and hats: original art made for this package.
