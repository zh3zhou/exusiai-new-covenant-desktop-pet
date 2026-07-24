import { cp, mkdir, readFile, rm, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const defaultSourceRoot = resolve(repositoryRoot, "assets/public/pets");
const defaultTargetRoot = resolve(repositoryRoot, "apps/desktop/public/pets");
const requiredSlugs = ["exusiai-new-covenant", "young-exusiai", "apulupie"];
const expectedSize = { width: 1536, height: 2288 };

function readUint24LE(buffer, offset) {
  return buffer[offset] | (buffer[offset + 1] << 8) | (buffer[offset + 2] << 16);
}

export function readWebpDimensions(buffer) {
  if (buffer.length < 30 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WEBP") {
    throw new Error("not a valid WebP RIFF container");
  }
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const kind = buffer.toString("ascii", offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const data = offset + 8;
    if (data + size > buffer.length) throw new Error(`truncated ${kind} WebP chunk`);
    if (kind === "VP8X" && size >= 10) {
      return { width: readUint24LE(buffer, data + 4) + 1, height: readUint24LE(buffer, data + 7) + 1 };
    }
    if (kind === "VP8L" && size >= 5 && buffer[data] === 0x2f) {
      const b0 = buffer[data + 1];
      const b1 = buffer[data + 2];
      const b2 = buffer[data + 3];
      const b3 = buffer[data + 4];
      return { width: 1 + b0 + ((b1 & 0x3f) << 8), height: 1 + (b1 >> 6) + (b2 << 2) + ((b3 & 0x0f) << 10) };
    }
    if (kind === "VP8 " && size >= 10 && buffer[data + 3] === 0x9d && buffer[data + 4] === 0x01 && buffer[data + 5] === 0x2a) {
      return { width: buffer.readUInt16LE(data + 6) & 0x3fff, height: buffer.readUInt16LE(data + 8) & 0x3fff };
    }
    offset = data + size + (size % 2);
  }
  throw new Error("WebP dimensions were not found");
}

async function validatePackage(sourceRoot, slug) {
  const packageRoot = resolve(sourceRoot, slug);
  const petPath = resolve(packageRoot, "pet.json");
  const sheetPath = resolve(packageRoot, "spritesheet.webp");
  const [pet, sheet] = await Promise.all([
    readFile(petPath, "utf8").then(JSON.parse),
    readFile(sheetPath),
  ]);
  if (pet.id !== slug || pet.spriteVersionNumber !== 2 || pet.spritesheetPath !== "spritesheet.webp") {
    throw new Error(`${slug}: invalid Codex v2 pet.json`);
  }
  const dimensions = readWebpDimensions(sheet);
  if (dimensions.width !== expectedSize.width || dimensions.height !== expectedSize.height) {
    throw new Error(`${slug}: spritesheet must be 1536x2288, got ${dimensions.width}x${dimensions.height}`);
  }
  return { slug, packageRoot };
}

export async function validatePublicPetPackages(sourceRoot = defaultSourceRoot) {
  const manifest = await readFile(resolve(sourceRoot, "manifest.json"), "utf8").then(JSON.parse);
  const slugs = new Set((manifest.pets ?? []).map((pet) => pet.slug));
  for (const slug of requiredSlugs) if (!slugs.has(slug)) throw new Error(`public pet manifest is missing '${slug}'`);
  if (slugs.size !== requiredSlugs.length) throw new Error("public pet manifest contains an unexpected pet");
  return Promise.all(requiredSlugs.map((slug) => validatePackage(sourceRoot, slug)));
}

export async function syncPublicPetPackages(
  sourceRoot = defaultSourceRoot,
  targetRoot = defaultTargetRoot,
  { allowMissingSource = false } = {},
) {
  const sourceStat = await stat(sourceRoot).catch(() => null);
  if (!sourceStat?.isDirectory() && allowMissingSource) {
    await rm(targetRoot, { recursive: true, force: true });
    console.warn("Public visual-v3 assets are not available yet; using the inline Mock pet fallback.");
    return 0;
  }
  const packages = await validatePublicPetPackages(sourceRoot);
  const stagingRoot = `${targetRoot}.syncing`;
  await rm(stagingRoot, { recursive: true, force: true });
  await mkdir(stagingRoot, { recursive: true });
  try {
    for (const { slug, packageRoot } of packages) {
      const target = resolve(stagingRoot, slug);
      await mkdir(target, { recursive: true });
      await cp(resolve(packageRoot, "pet.json"), resolve(target, "pet.json"));
      await cp(resolve(packageRoot, "spritesheet.webp"), resolve(target, "spritesheet.webp"));
    }
    await rm(targetRoot, { recursive: true, force: true });
    await cp(stagingRoot, targetRoot, { recursive: true });
  } finally {
    await rm(stagingRoot, { recursive: true, force: true });
  }
  return packages.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const count = await syncPublicPetPackages(defaultSourceRoot, defaultTargetRoot, {
    allowMissingSource: process.argv.includes("--allow-missing-source"),
  });
  console.log(`Public pet sync: ${count} Codex v2 package(s)`);
}
