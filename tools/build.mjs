// Zips honey-heist/ into dist/honey-heist.zip, with a top-level honey-heist/ folder so it can be
// unzipped straight into Foundry's Data/systems, and writes dist/system.json beside it.
//
// If package.json has a GitHub "repository", both copies of system.json get install links:
//   url       the repository
//   manifest  releases/latest/download/system.json  (always the newest release)
//   download  releases/download/v<version>/honey-heist.zip  (this exact version)
// A release is then: tag v<version>, attach dist/system.json and dist/honey-heist.zip.
import fs from "node:fs";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { REPO_DIR, SYSTEM_DIR } from "../tests/helpers/foundry-mock.mjs";

const pkg = JSON.parse(fs.readFileSync(path.join(REPO_DIR, "package.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(SYSTEM_DIR, "system.json"), "utf8"));

if (pkg.version !== manifest.version) {
  console.error(`Version mismatch: package.json ${pkg.version}, system.json ${manifest.version}.`);
  process.exit(1);
}

/** "github:owner/repo", "owner/repo", a URL, or { url } -> "https://github.com/owner/repo". */
export function githubRepo(repository) {
  const raw = typeof repository === "string" ? repository : repository?.url;
  if (!raw) return null;
  const match = /^(?:github:)?([\w.-]+)\/([\w.-]+?)(?:\.git)?$/.exec(raw)
    ?? /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(raw);
  return match ? `https://github.com/${match[1]}/${match[2]}` : null;
}

const repo = githubRepo(pkg.repository);
if (repo) {
  Object.assign(manifest, {
    url: repo,
    manifest: `${repo}/releases/latest/download/system.json`,
    download: `${repo}/releases/download/v${manifest.version}/${manifest.id}.zip`
  });
} else {
  console.warn("No GitHub \"repository\" in package.json, so system.json has no install links.");
}
const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;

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
files[`${manifest.id}/system.json`] = strToU8(manifestText);

const dist = path.join(REPO_DIR, "dist");
fs.mkdirSync(dist, { recursive: true });
const out = path.join(dist, `${manifest.id}.zip`);
fs.writeFileSync(out, zipSync(files, { level: 9 }));
fs.writeFileSync(path.join(dist, "system.json"), manifestText);
console.log(`Built ${path.relative(REPO_DIR, out)} and dist/system.json: v${manifest.version}, ${Object.keys(files).length} files`);
if (repo) console.log(`Manifest URL to share: ${manifest.manifest}`);
