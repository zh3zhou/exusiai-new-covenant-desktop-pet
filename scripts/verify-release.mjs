import { createHash, randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { mergeSbomComponents, parseCargoLockComponents, parsePnpmLockComponents } from "./release-sbom.mjs";

const releaseRoot = path.resolve("dist/release");
const codexRoot = path.resolve("dist/codex-pets");
const webRoot = path.resolve("dist/web-pets");
const nsisRoot = path.resolve("apps/desktop/src-tauri/target/release/bundle/nsis");
const creatorPromptSource = path.resolve("docs/prompts/create-codex-v2-pet.zh-CN.md");
const expectedSlugs = ["exusiai-new-covenant", "young-exusiai", "apulupie"];

async function sha256(file) {
  return createHash("sha256").update(await readFile(file)).digest("hex");
}

async function ensureFile(file) {
  if (!(await stat(file).catch(() => null))?.isFile()) throw new Error(`Release input missing: ${path.relative(process.cwd(), file)}`);
}

await ensureFile(path.join(codexRoot, "manifest.json"));
await ensureFile(path.join(webRoot, "manifest.json"));
await ensureFile(creatorPromptSource);
for (const slug of expectedSlugs) {
  await ensureFile(path.join(codexRoot, slug, "pet.json"));
  await ensureFile(path.join(codexRoot, slug, "spritesheet.webp"));
  await ensureFile(path.join(webRoot, `${slug}.webp`));
}

const nsisEntries = (await readdir(nsisRoot, { withFileTypes: true }).catch(() => []))
  .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith("-setup.exe"));
if (nsisEntries.length !== 1) throw new Error(`Expected exactly one NSIS setup EXE, found ${nsisEntries.length}`);

const sidecars = [];
async function findCodexSidecars(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) await findCodexSidecars(full);
    else if (/^codex(?:-.+)?\.exe$/i.test(entry.name)) sidecars.push(full);
  }
}
await findCodexSidecars(path.resolve("apps/desktop/src-tauri/target/release/bundle"));
if (sidecars.length) throw new Error(`Public bundle contains a forbidden Codex sidecar: ${sidecars.join(", ")}`);

await rm(releaseRoot, { recursive: true, force: true });
await mkdir(releaseRoot, { recursive: true });
const setupTarget = path.join(releaseRoot, "Apulupie-Windows-x64-Setup.exe");
await copyFile(path.join(nsisRoot, nsisEntries[0].name), setupTarget);
await Promise.all([
  copyFile("THIRD_PARTY_NOTICES.md", path.join(releaseRoot, "THIRD_PARTY_NOTICES.md")),
  copyFile("NOTICE", path.join(releaseRoot, "NOTICE")),
  copyFile(creatorPromptSource, path.join(releaseRoot, "CREATE-YOUR-OWN-CODEX-PET.zh-CN.md")),
]);

function createArchive(sourceDirectory, target, label) {
  const archiveCommand = `Compress-Archive -Path '${sourceDirectory.replaceAll("'", "''")}\\*' -DestinationPath '${target.replaceAll("'", "''")}' -CompressionLevel Optimal -Force`;
  const archive = spawnSync("powershell", ["-NoProfile", "-Command", archiveCommand], { encoding: "utf8" });
  if (archive.status !== 0) throw new Error(`Could not create ${label}: ${archive.stderr || archive.stdout}`);
}

createArchive(codexRoot, path.join(releaseRoot, "Apulupie-Codex-Pets.zip"), "Codex pet archive");
createArchive(webRoot, path.join(releaseRoot, "Apulupie-Web-Pets.zip"), "Web pet archive");

const rootPackage = JSON.parse(await readFile("package.json", "utf8"));
const sbom = {
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  serialNumber: `urn:uuid:${randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: {
      type: "application",
      name: rootPackage.name,
      version: rootPackage.version,
      licenses: [{ license: { id: "Apache-2.0" } }],
    },
  },
  components: mergeSbomComponents(
    parsePnpmLockComponents(await readFile("pnpm-lock.yaml", "utf8")),
    parseCargoLockComponents(await readFile("apps/desktop/src-tauri/Cargo.lock", "utf8")),
  ),
};
await writeFile(path.join(releaseRoot, "sbom.cdx.json"), `${JSON.stringify(sbom, null, 2)}\n`, "utf8");

const releaseFiles = (await readdir(releaseRoot, { withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => entry.name)
  .filter((name) => name !== "SHA256SUMS.txt" && name !== "release-manifest.json")
  .sort();
const artifacts = [];
for (const name of releaseFiles) {
  const file = path.join(releaseRoot, name);
  artifacts.push({ name, bytes: (await stat(file)).size, sha256: await sha256(file) });
}
await writeFile(
  path.join(releaseRoot, "SHA256SUMS.txt"),
  `${artifacts.map((artifact) => `${artifact.sha256}  ${artifact.name}`).join("\n")}\n`,
  "utf8",
);
await writeFile(
  path.join(releaseRoot, "release-manifest.json"),
  `${JSON.stringify({ schemaVersion: 1, version: rootPackage.version, unsigned: true, artifacts }, null, 2)}\n`,
  "utf8",
);

console.log(`Release gate staged ${artifacts.length} hashed artifact(s) in ${path.relative(process.cwd(), releaseRoot)}`);
