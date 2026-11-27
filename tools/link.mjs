// Links honey-heist/ into Foundry's Data/systems so Foundry runs this working copy.
//   npm run link -- "<Foundry user data folder>"   (the folder that contains Data/)
// Or set FOUNDRY_DATA. With neither, the usual location for this OS is tried.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SYSTEM_DIR } from "../tests/helpers/foundry-mock.mjs";

const defaults = {
  win32: path.join(process.env.LOCALAPPDATA ?? "", "FoundryVTT"),
  darwin: path.join(os.homedir(), "Library", "Application Support", "FoundryVTT"),
  linux: path.join(os.homedir(), ".local", "share", "FoundryVTT")
};
const userData = process.argv[2] ?? process.env.FOUNDRY_DATA ?? defaults[process.platform];
const systems = path.join(userData ?? "", "Data", "systems");

if (!userData || !fs.existsSync(systems)) {
  console.error(`Couldn't find ${systems}.\nPass your Foundry user data folder: npm run link -- "/path/to/FoundryVTT"`);
  process.exit(1);
}

const target = path.join(systems, "honey-heist");
if (fs.existsSync(target) || fs.lstatSync(target, { throwIfNoEntry: false })) {
  const sameFolder = fs.existsSync(target) && fs.realpathSync(target) === fs.realpathSync(SYSTEM_DIR);
  if (sameFolder) {
    console.log(`Already linked: ${target}`);
    process.exit(0);
  }
  console.error(`${target} already exists, probably the copy you unzipped.\nMove or delete it, then run this again.`);
  process.exit(1);
}

fs.symlinkSync(SYSTEM_DIR, target, process.platform === "win32" ? "junction" : "dir");
console.log(`Linked ${target} -> ${SYSTEM_DIR}`);
console.log("Restart Foundry once. After that, reload the world (F5) to pick up edits; system.json edits need a restart.");
