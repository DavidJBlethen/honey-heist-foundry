# Honey Heist: Foundry VTT system

An unofficial, fan-made game system for *Honey Heist* (Grant Howitt's one-page RPG), built for the
user's own table. The user runs **Foundry VTT v14**. The manifest declares minimum 13, verified 14.

## Layout

- `honey-heist/`: the system itself. This folder is exactly what ships; nothing dev-only goes in it.
  - `system.json`: manifest (id `honey-heist`, actor types `bear` and `npc`)
  - `honey-heist.mjs`: entry point with data models, sheet registration, the world setting and hooks
  - `module/data.mjs`: `BearData`, `NpcData` (TypeDataModel)
  - `module/sheets.mjs`: `BearSheet`, `NpcSheet` (ActorSheetV2 + HandlebarsApplicationMixin)
  - `module/dice.mjs`: `rollStat`, `shiftStat`, `announceMaxed`
  - `module/tables.mjs`: which RollTable each sheet field rolls on (`rollField`, `guessFieldTables`);
    `module/field-tables-app.mjs` is the GM dialog for those links
  - `module/portrait.mjs` draws portraits from layers as SVG; `module/portrait-sync.mjs` keeps a bear's
    portrait in step with its sheet
  - `module/heist.mjs` (rolling and writing a heist plan) and `module/heist-app.mjs` (the planner
    and its "Heist tables" dialog)
  - `module/pdf/`: the rules-PDF importer. `extract.mjs` rebuilds positioned text from pdf.js operator
    lists (getTextContent loses word breaks in letter-spaced text), `parse.mjs` turns it into headings,
    paragraphs and numbered tables from layout alone, `importer.mjs` makes the RollTables, journal,
    folders and the import dialog. extract and parse don't touch Foundry.
  - `templates/`: sheets and chat cards (`.hbs`)
  - `styles/`: `honey-heist.css` (sheets and cards), `fonts.css`
  - `lang/en.json`: every user-facing string
  - `assets/`: original art (`bear.svg` default portrait, `drip.svg`). `fonts/` holds the fonts and their licenses.
- `tests/`: Node tests that run the system's real code against `tests/helpers/foundry-mock.mjs`.
  `pdf-import.test.mjs` reads a made-up PDF written by `tests/helpers/make-pdf.mjs` with `pdfjs-dist`.
- `tools/`: `preview.mjs` (screenshots), `build.mjs` (zip), `link.mjs` (dev link into Foundry)

## Commands

- `npm install` once.
- `npm test`: run after every change. Test files must be named `*.test.mjs`.
- `npm run preview`: renders the sheets and chat cards to `preview/*.png` inside a mock Foundry
  window whose fake core styles try to leak in. After any template or CSS change, run it and look at
  the PNGs. It needs a browser: `npx playwright install chromium` once, or it falls back to an
  installed Chrome, or set `CHROMIUM_PATH`.
- `npm run build`: runs the tests, then writes `dist/honey-heist.zip` with a top-level `honey-heist/`
  folder, ready to unzip into `Data/systems`.
- `npm run link -- "<Foundry user data folder>"` (the folder that contains `Data/`): links
  `honey-heist/` into `Data/systems/` so Foundry runs the working copy. It refuses to replace an
  existing folder; the user must move theirs first. Restart Foundry once after linking. Then reloading
  the world (F5) picks up JS, CSS, template and lang edits. `system.json` edits need a restart.

## What the code implements

- Bear and Criminal are integers from 0 to 6 and both start at 3. They live in `system.bear.value`
  and `system.criminal.value`; `max: 6` is stored so token bars can show them.
- Roll: per the rules, each stat has two buttons: Roll (1d6) and Skill or role (2d6, keep the lowest,
  for when the bear's skill or role applies). A roll succeeds if any die is at or under the stat, which
  for two dice is the same as checking the lowest. The macro still takes any count from 1 to 10. The
  world setting `honey-heist.rollRule` switches this to strictly under (`lt`).
- Moving a point: arrow buttons on the bar move one point between the stats (`shiftStat`). Points
  never move automatically; the table decides when.
- When either stat reaches 6, the sheet shows a stamp. The user who made the change posts one chat
  card (`updateActor` hook).
- New bears get a drawn portrait and a linked, friendly token (`preCreateActor` hook). Art or token
  settings that arrive with the data are kept.
- Drawn portraits: `portrait.mjs` stacks four layers picked by ordinary words in the sheet fields
  (bear from Type of bear, face from Descriptor, prop from Role, hat from Hat; unmatched text gets the
  plain brown bear, a neutral face, no prop, no hat) into an SVG stored on the actor as `data:image/svg+xml;base64` (v14's
  FilePathField accepts base64 image data), so there's no file per combination. While a bear uses a
  drawn portrait (`flags.honey-heist.portrait.auto`, or the old `assets/bear.svg`), `preUpdateActor`
  redraws it and its stock-art tokens when those fields change. Setting any other image turns that off;
  "Use drawn portrait" on the sheet turns it back on. Art stays original and generic.
- Macro API: `game.honeyHeist.rollStat(actor, stat, count)`, `game.honeyHeist.shiftStat(actor, from, to)`,
  `game.honeyHeist.rollField(actor, field)`, `game.honeyHeist.openPdfImport()`,
  `game.honeyHeist.importPdf(file)`.
- Field dice: Descriptor, Type of bear, Role and Hat get a die when a RollTable is linked to them
  (world setting `honey-heist.fieldTables`, GM menu "Sheet roll tables"). Rolling uses
  `RollTable#roll` (nothing posted to chat, nothing marked drawn) and writes the result into the field;
  "Roll all" under the fields rolls every linked field in one actor update (one portrait redraw); for Type of
  bear a trailing "(...)" goes into Bear skill. Linking a table raises its default ownership to
  Observer so players can roll from their sheets. An import links unset fields by table name.
- Lock in / Edit (bear sheet, `flags.honey-heist.locked`): a locked file makes the name and profile
  read-only and hides the field dice, Roll all and portrait changes (`canEditIdentity`); stat rolls, point
  moves, Stuff and Notes stay open. Shared by everyone, toggled by anyone who can edit the bear.
- Heist planner (GM, "Plan a heist" at the top of the Journal sidebar, or `game.honeyHeist.planHeist()`):
  rolls the setup tables privately with `RollTable#roll` (nothing posted, nothing marked drawn), lets
  the GM reroll or pick each line, and writes a GM-only journal entry laid out as a case file (`.hh-plan` in the CSS: stamp, then a label
  over each value). The tables are a world setting
  (`honey-heist.heistTables`, "Heist tables" menu); until it's saved they're every imported table not
  behind a sheet field, two rolls if the table's description says "roll twice". Tables that are parts
  of one heading (import flag `heading`/`part`, or a "Name (2)" name) read as one line in the journal.
- Rules PDF import (GM, from Configure Settings > Honey Heist): reads the GM's own PDF in the browser
  with the pdf.js Foundry serves at `scripts/pdfjs/` (always `isEvalSupported: false`). Numbered lists
  become RollTables (die from the entry count), the rest a journal with one page per PDF page and the
  tables embedded. Documents carry `flags.honey-heist.import`, so re-importing updates them in place.
  It needs a PDF with real text; scans have none.

## Rules for changes

- **Keep the game's own content out of the package.** Don't add Honey Heist's text or tables: the
  descriptor, bear type, skill, role and hat lists, the heist tables, or rules wording. Those fields
  stay free text. If the user wants pick-lists, load entries they supply, such as a RollTable or JSON
  they create. Art stays original; draw no recognizable existing characters. The PDF importer reads
  layout only: no game wording in its code, and test fixtures use invented text.
- **Use the v13+ namespaced APIs only.** That means `foundry.applications.*`, `foundry.dice.Roll` and
  `CONFIG.<Document>.documentClass`. Never use the deprecated globals: `renderTemplate`, `FilePicker`,
  `DocumentSheetConfig`, `ActorSheet`, or bare `Roll`, `ChatMessage` and `Actor`. The mock leaves
  these undefined, so tests fail if code reaches for one.
- **Post rolls with `roll.toMessage(...)`** so Foundry applies roll visibility (public, GM only,
  blind, self). Don't set roll modes by hand.
- **Sheets are ApplicationV2.**
  - Declare handlers in `static DEFAULT_OPTIONS.actions` as `static #handler(event, target)`, and
    guard each with `this.isEditable`.
  - Each template part needs a single root element.
  - Every `<button>` needs `type="button"`, because the sheet is a `<form>`.
- **Don't use the `disabled` attribute for changing state.** Foundry sets `disabled` on form
  controls itself based on permissions. Use the `.is-disabled` class with `aria-disabled`, and check
  in the handler.
- **Put all UI text in `lang/en.json`.** The mock throws on missing keys and renders templates in
  Handlebars strict mode, so a missing context key fails the tests.
- **Check v14 signatures** at https://foundryvtt.com/api/ when unsure, instead of guessing.

## Styling

The concept is a bear's police file, typed on manila. The one loud element is the Bear/Criminal
tug-of-war bar; keep everything else quiet.

- Colors are CSS variables on `.honey-heist, .hh-card`:
  - paper `#ecd5a3`
  - ink `#36230f`
  - honey `#e59a10`
  - bear `#8c4f1e`
  - criminal `#263352`
  - stamp red `#b33a2b`
- Type: Special Elite ("HH Typewriter") for everything typed. Black Ops One ("HH Stencil") is only
  for numerals and stamps. Labels are sentence case; only stamps are uppercase.
- Foundry v13+ puts its core CSS in cascade layers. This CSS is unlayered, so it wins. Controls use
  `all: unset` plus explicit styles under `.honey-heist.sheet …`, so core button and input styles
  can't leak in.
- Narrow windows use a container query on `.hh-dossier`.

## Confirmed in Foundry v14

Checked by the user in v14.364 (2026-11-27, version 1.1.1):

- the system loads, and the bear sheet registers and opens in place of the core sheet
- edits on the sheet save (the portrait button once carried `data-edit`, which made every submit fail)
- Roll and Skill or role buttons roll and post to chat
- the rules PDF import makes the roll tables and the journal, with tables embedded
- field dice roll their linked tables and fill the fields, including Type of bear into Bear skill

Checked in v14.364 (2026-11-27, version 1.2.0):

- drawn portraits with all four layers on the sheet, and as token art on the canvas

## Not verified yet

Not checked in a real Foundry. Read the console (F12) for errors and deprecation warnings when you do:

- `FilePicker.implementation` in the portrait picker
- roll visibility other than public (GM only, blind, self) through `roll.toMessage`
- token bars from `CONFIG.Actor.trackableAttributes`
- the chat card when a stat reaches 6
- a player (not GM) rolling field dice on a linked table
- NPC sheets
- the heist planner, its Journal sidebar button, and the case-file journal styling
- Lock in / Edit, and Roll all

## Releasing

Published on GitHub (not the Foundry package store). `package.json` "repository" names the repo; the
build turns it into the manifest's `url`, `manifest` and `download` links.

1. Bump `version` in `honey-heist/system.json` and `package.json` (the build refuses a mismatch).
2. `npm run build`: runs the tests, writes `dist/honey-heist.zip` and `dist/system.json`.
3. Commit, tag `v<version>`, push, and make a GitHub release from the tag with both files attached.

Users install with the manifest URL `https://github.com/<owner>/<repo>/releases/latest/download/system.json`,
which always serves the newest release, so Foundry sees updates. The user's own copy runs through the
dev link instead.
