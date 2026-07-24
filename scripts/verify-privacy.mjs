import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { findUnignoredSensitiveDirectories } from "./public-preflight-utils.mjs";

const roots = ["apps", "packages", "scripts", "docs"];
const excluded = new Set(["node_modules", "dist", "coverage", "target", "generated"]);
const findings = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
    if (excluded.has(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(full);
      continue;
    }
    if (!/\.(?:ts|tsx|js|mjs|rs|json|md|toml|yaml|yml)$/.test(entry.name)) continue;
    const content = await readFile(full, "utf8");
    const secret = content.match(/\bsk-[A-Za-z0-9_-]{16,}\b/);
    if (secret) findings.push(`${full}: possible OpenAI API key`);
    if (/clipboard[_ -]?history|keyboard[_ -]?hook/i.test(content) && !/out of scope|never capture|prohibited/i.test(content)) {
      findings.push(`${full}: prohibited ambient capture capability`);
    }
  }
}

for (const root of roots) await walk(root);

const ignore = await readFile(".gitignore", "utf8");
for (const directory of findUnignoredSensitiveDirectories(process.cwd(), ["assets/local-private", "work/captures"])) {
  findings.push(`${directory}/: privacy-sensitive directory is not ignored by Git`);
}
if (!/^\.env$/m.test(ignore)) findings.push(".gitignore: missing .env");

if (findings.length) throw new Error(`Privacy verification failed:\n${findings.join("\n")}`);
console.log("Privacy boundaries: OK");
