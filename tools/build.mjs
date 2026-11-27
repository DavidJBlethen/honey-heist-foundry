// Zips honey-heist/ into dist/honey-heist.zip, with a top-level honey-heist/ folder
// so it can be unzipped straight into Foundry's Data/systems.
import fs from "node:fs";
import path from "node:path";
import { zipSync } from "fflate";
import { REPO_DIR, SYSTEM_DIR } from "../tests/helpers/foundry-mock.mjs";

const manifest = JSON.parse(fs.readFileSync(path.join(SYSTEM_DIR, "system.json"), "utf8"));
const files = {};

(function collect(dir, prefix) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    const name = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) collect(full, name);
    else files[name] = fs.readFileSync(full);
  }
})(SYSTEM_DIR, manifest.id);

const dist = path.join(REPO_DIR, "dist");
fs.mkdirSync(dist, { recursive: true });
const out = path.join(dist, `${manifest.id}.zip`);
fs.writeFileSync(out, zipSync(files, { level: 9 }));
console.log(`Built ${path.relative(REPO_DIR, out)}: v${manifest.version}, ${Object.keys(files).length} files`);
