import { createHash, randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { nativeTargetRoot } from "./native-build-paths.mjs";
import { currentInstaller } from "./prune-stale-nsis-utils.mjs";
import { checkEmbeddedFrontend } from "./embedded-frontend.mjs";
import { creatorPromptReleaseArtifacts, verifyCreatorPromptContract } from "./creator-prompt-contract.mjs";
import { mergeSbomComponents, parseCargoLockComponents, parsePnpmLockComponents } from "./release-sbom.mjs";

const releaseRoot = path.resolve("dist/release");
const codexRoot = path.resolve("dist/codex-pets");
const webRoot = path.resolve("dist/web-pets");
const nsisRoot = path.join(nativeTargetRoot(), "release/bundle/nsis");
const creatorPromptSources = creatorPromptReleaseArtifacts.map((prompt) => ({
  source: path.resolve(prompt.source),
  target: prompt.target,
}));
const expectedSlugs = ["exusiai-new-covenant", "young-exusiai", "apulupie"];

await verifyCreatorPromptContract();
await checkEmbeddedFrontend(
  path.join(nativeTargetRoot(), "release/apulupie-desktop-host.exe"),
  path.resolve("apps/desktop/dist"),
  expectedSlugs,
);

async function sha256(file) {
  return createHash("sha256").update(await readFile(file)).digest("hex");
}

async function ensureFile(file) {
  if (!(await stat(file).catch(() => null))?.isFile()) throw new Error(`Release input missing: ${path.relative(process.cwd(), file)}`);
}

async function readPetManifest(root) {
  const { pets } = JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8"));
  if (!Array.isArray(pets) || pets.length !== expectedSlugs.length ||
      !expectedSlugs.every((slug) => pets.some((pet) => pet?.slug === slug))) {
    throw new Error(`Incomplete or duplicate pet list in ${path.basename(root)}`);
  }
  return new Map(pets.map((pet) => [pet.slug, pet]));
}

const sourceRoot = path.resolve("assets/public/pets");
const desktopRoot = path.resolve("apps/desktop/dist/pets");
const sourcePets = await readPetManifest(sourceRoot);
const codexPets = await readPetManifest(codexRoot);
const webPets = await readPetManifest(webRoot);
for (const prompt of creatorPromptSources) await ensureFile(prompt.source);
for (const slug of expectedSlugs) {
  for (const file of ["pet.json", "spritesheet.webp"]) {
    const hash = await sha256(path.join(sourceRoot, slug, file));
    if ((await sha256(path.join(codexRoot, slug, file))) !== hash ||
        (await sha256(path.join(desktopRoot, slug, file))) !== hash ||
        codexPets.get(slug).files?.[file] !== hash) {
      throw new Error(`Desktop/Codex archive input is stale: ${slug}/${file}`);
    }
    if (file === "spritesheet.webp") {
      const entry = sourcePets.get(slug);
      const web = webPets.get(slug);
      if ((entry.sha256 !== undefined && entry.sha256 !== hash) ||
          web.sourceSha256 !== hash || web.sha256 !== await sha256(path.join(webRoot, `${slug}.webp`))) {
        throw new Error(`Source/Web atlas mismatch: ${slug}`);
      }
    }
  }
}

const tauriConfig = JSON.parse(await readFile("apps/desktop/src-tauri/tauri.conf.json", "utf8"));
const installer = await currentInstaller(nsisRoot, tauriConfig);

const sidecars = [];
async function findCodexSidecars(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) await findCodexSidecars(full);
    else if (/^codex(?:-.+)?\.exe$/i.test(entry.name)) sidecars.push(full);
  }
}
await findCodexSidecars(path.join(nativeTargetRoot(), "release/bundle"));
if (sidecars.length) throw new Error(`Public bundle contains a forbidden Codex sidecar: ${sidecars.join(", ")}`);

await rm(releaseRoot, { recursive: true, force: true });
await mkdir(releaseRoot, { recursive: true });
const setupTarget = path.join(releaseRoot, "Apulupie-Windows-x64-Setup.exe");
await copyFile(installer, setupTarget);
await Promise.all([
  copyFile("THIRD_PARTY_NOTICES.md", path.join(releaseRoot, "THIRD_PARTY_NOTICES.md")),
  copyFile("NOTICE", path.join(releaseRoot, "NOTICE")),
  ...creatorPromptSources.map((prompt) => copyFile(prompt.source, path.join(releaseRoot, prompt.target))),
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
