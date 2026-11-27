# Honey Heist for Foundry VTT

An unofficial, fan-made Foundry VTT system for *Honey Heist*, the one-page RPG by Grant Howitt. It
doesn't include the game's own text or tables: GMs can import them from their own copy of the rules.

Bear dossiers with drawn portraits, Bear and Criminal rolls, moving points between the two, roll
tables for character traits, and a heist planner. Built for Foundry v14 (also runs on v13).

## Install

In Foundry's setup screen, go to **Game Systems** > **Install System**, and paste this as the
**Manifest URL**:

    https://github.com/DavidJBlethen/honey-heist-foundry/releases/latest/download/system.json

[`honey-heist/README.md`](honey-heist/README.md) explains how to play with it.

## Developing

The system itself lives in `honey-heist/`; everything else is for developing it.

### Quick start

    npm install
    npm test
    npm run link -- "/path/to/FoundryVTT"    # the folder that contains Data/
    npm run build                            # writes dist/honey-heist.zip

`CLAUDE.md` explains how the code is organized and the rules for changing it.

## License

MIT for this package's code and original art (see `LICENSE`). Honey Heist belongs to Grant Howitt.
The fonts keep their own licenses, in `honey-heist/fonts/`.
