import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { webpDimensions } from "./webp-utils.mjs";

const sourceRoot = path.resolve("assets/public/pets");
const outputRoot = path.resolve("dist/codex-pets");
const expectedSlugs = new Set(["exusiai-new-covenant", "young-exusiai", "apulupie"]);

async function sha256(file) {
  return createHash("sha256").update(await readFile(file)).digest("hex");
}

const manifest = JSON.parse(await readFile(path.join(sourceRoot, "manifest.json"), "utf8"));
const pets = manifest.pets ?? [];
const slugs = new Set(pets.map((pet) => pet.slug));
for (const slug of expectedSlugs) if (!slugs.has(slug)) throw new Error(`Public pet manifest is missing '${slug}'`);
for (const slug of slugs) if (!expectedSlugs.has(slug)) throw new Error(`Unexpected public pet '${slug}'`);

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });
const outputManifest = { schemaVersion: 1, generatedAt: new Date().toISOString(), pets: [] };

for (const descriptor of pets) {
  const sourceDirectory = path.join(sourceRoot, descriptor.slug);
  const petPath = path.join(sourceDirectory, "pet.json");
  const sheetPath = path.join(sourceDirectory, "spritesheet.webp");
  const provenancePath = path.join(sourceDirectory, "provenance.json");
  const [pet, provenance, sheet] = await Promise.all([
    readFile(petPath, "utf8").then(JSON.parse),
    readFile(provenancePath, "utf8").then(JSON.parse),
    readFile(sheetPath),
  ]);

  if (pet.id !== descriptor.slug) throw new Error(`${descriptor.slug}: pet.json id must match the public slug`);
  if (pet.spriteVersionNumber !== 2) throw new Error(`${descriptor.slug}: spriteVersionNumber must be 2`);
  if (pet.spritesheetPath !== "spritesheet.webp") throw new Error(`${descriptor.slug}: spritesheetPath must be spritesheet.webp`);
  if (provenance.license !== "CC-BY-NC-4.0" || provenance.sourceType !== "original-redraw") {
    throw new Error(`${descriptor.slug}: public provenance is incomplete`);
  }
  const dimensions = webpDimensions(sheet);
  if (dimensions.width !== 1536 || dimensions.height !== 2288) {
    throw new Error(`${descriptor.slug}: expected 1536x2288, got ${dimensions.width}x${dimensions.height}`);
  }
  const sheetHash = createHash("sha256").update(sheet).digest("hex");
  if (provenance.canonicalSpritesheetSha256 && provenance.canonicalSpritesheetSha256 !== sheetHash) {
    throw new Error(`${descriptor.slug}: provenance hash does not match spritesheet.webp`);
  }

  const outputDirectory = path.join(outputRoot, descriptor.slug);
  await mkdir(outputDirectory, { recursive: true });
  await Promise.all([
    copyFile(petPath, path.join(outputDirectory, "pet.json")),
    copyFile(sheetPath, path.join(outputDirectory, "spritesheet.webp")),
  ]);
  outputManifest.pets.push({
    slug: descriptor.slug,
    displayName: descriptor.displayName,
    spriteVersionNumber: 2,
    width: dimensions.width,
    height: dimensions.height,
    files: {
      "pet.json": await sha256(petPath),
      "spritesheet.webp": sheetHash,
    },
    license: "CC-BY-NC-4.0",
  });
}

await writeFile(path.join(outputRoot, "manifest.json"), `${JSON.stringify(outputManifest, null, 2)}\n`, "utf8");
console.log(`Built ${outputManifest.pets.length} Codex v2 pet directories in ${path.relative(process.cwd(), outputRoot)}`);
