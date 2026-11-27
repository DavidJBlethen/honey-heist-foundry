# Honey Heist for Foundry VTT (dev repo)

An unofficial Foundry VTT system for *Honey Heist* by Grant Howitt. The system itself lives in
`honey-heist/`; everything else is for developing it. It doesn't include the game's own text or
tables.

## Quick start

    npm install
    npm test
    npm run link -- "/path/to/FoundryVTT"    # the folder that contains Data/
    npm run build                            # writes dist/honey-heist.zip

To keep history, run `git init` and make a first commit before changing anything.

`CLAUDE.md` explains how the code is organized and the rules for changing it.
