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
  - `templates/`: sheets and chat cards (`.hbs`)
  - `styles/`: `honey-heist.css` (sheets and cards), `fonts.css`
  - `lang/en.json`: every user-facing string
  - `assets/`: original art (`bear.svg` default portrait, `drip.svg`). `fonts/` holds the fonts and their licenses.
- `tests/`: Node tests that run the system's real code against `tests/helpers/foundry-mock.mjs`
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
- Roll: the sheet offers 1 to 5 d6 per stat. A roll succeeds if any die is at or under the stat. The
  world setting `honey-heist.rollRule` switches this to strictly under (`lt`).
- Moving a point: arrow buttons on the bar move one point between the stats (`shiftStat`). Points
  never move automatically; the table decides when.
- When either stat reaches 6, the sheet shows a stamp. The user who made the change posts one chat
  card (`updateActor` hook).
- New bears get `assets/bear.svg` and a linked, friendly token (`preCreateActor` hook). Art or token
  settings that arrive with the data are kept.
- Macro API: `game.honeyHeist.rollStat(actor, stat, count)`, `game.honeyHeist.shiftStat(actor, from, to)`.

## Rules for changes

- **Keep the game's own content out of the package.** Don't add Honey Heist's text or tables: the
  descriptor, bear type, skill, role and hat lists, the heist tables, or rules wording. Those fields
  stay free text. If the user wants pick-lists, load entries they supply, such as a RollTable or JSON
  they create. Art stays original; draw no recognizable existing characters.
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

## Not verified yet

The package has never run inside a real Foundry. First, load it in v14 and read the console (F12)
for errors and deprecation warnings. The likeliest trouble spots:

- sheet registration (`DocumentSheetConfig`, and unregistering the core sheet via `foundry.appv1`)
- `FilePicker.implementation` in the portrait picker
- roll visibility through `roll.toMessage`
- token bars from `CONFIG.Actor.trackableAttributes`

## Releasing

Bump `version` in `honey-heist/system.json` and `package.json`, then run `npm run build`. The user
installs by replacing `Data/systems/honey-heist` with the folder from the zip; worlds keep their data.
