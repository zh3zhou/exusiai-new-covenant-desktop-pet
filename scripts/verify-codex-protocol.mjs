import { access, readdir, readFile } from "node:fs/promises";

const root = "apps/desktop/src-tauri/generated/app-server";
const versionPath = `${root}/supported-codex-version.txt`;
const schemaPath = `${root}/json-schema`;

try {
  await access(versionPath);
  await access(schemaPath);
} catch {
  console.error(
    "Codex protocol verification: FAILED (generated artifacts are absent). Run apps/desktop/src-tauri/scripts/generate-app-server-schemas.ps1 with a supported Codex CLI.",
  );
  process.exit(1);
}

const version = (await readFile(versionPath, "utf8")).trim();
const schemas = (await readdir(schemaPath, { recursive: true })).filter((name) => name.endsWith(".json"));
if (!/\d+\.\d+/.test(version) || schemas.length === 0) {
  throw new Error("Generated Codex protocol artifacts are incomplete.");
}

console.log(`Codex protocol verification: OK (${version}, ${schemas.length} JSON schemas)`);
