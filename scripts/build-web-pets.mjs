import { createHash } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";

const sourceRoot = path.resolve("assets/public/pets");
const outputRoot = path.resolve("dist/web-pets");
const maxBytes = 20 * 1024 * 1024;
const expectedSlugs = new Set(["exusiai-new-covenant", "young-exusiai", "apulupie"]);

function resolvePython() {
  const configured = process.env.APULUPIE_PYTHON;
  const candidates = configured
    ? [{ command: configured, prefix: [] }]
    : [
        { command: "python", prefix: [] },
        { command: "py", prefix: ["-3"] },
      ];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate.command, [...candidate.prefix, "--version"], { encoding: "utf8" });
    if (probe.status === 0) return candidate;
  }
  throw new Error("Python 3 was not found. Set APULUPIE_PYTHON to a Python executable with Pillow installed.");
}

const pythonProgram = String.raw`
import sys
try:
    from PIL import Image
except ImportError:
    raise SystemExit("Pillow is required: python -m pip install Pillow")
source, target = sys.argv[1], sys.argv[2]
with Image.open(source) as image:
    if image.size != (1536, 2288):
        raise SystemExit(f"expected 1536x2288, got {image.size[0]}x{image.size[1]}")
    # Lossless WebP can still replace RGB under fully transparent pixels.
    # Preserve the original edges even for unpremultiplied texture consumers.
    top = image.crop((0, 0, 1536, 1872)).convert("RGBA")
    top.save(target, "WEBP", lossless=True, exact=True, method=6)
with Image.open(target) as output:
    if output.size != (1536, 1872):
        raise SystemExit(f"invalid output size {output.size}")
    if output.convert("RGBA").tobytes() != top.tobytes():
        raise SystemExit("Web output must match every RGBA pixel of the first nine rows")
`;

function hash(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

const manifest = JSON.parse(await readFile(path.join(sourceRoot, "manifest.json"), "utf8"));
const pets = manifest.pets ?? [];
const slugs = new Set(pets.map((pet) => pet.slug));
for (const slug of expectedSlugs) if (!slugs.has(slug)) throw new Error(`Public pet manifest is missing '${slug}'`);
for (const slug of slugs) if (!expectedSlugs.has(slug)) throw new Error(`Unexpected public pet '${slug}'`);

const python = resolvePython();
await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });
const outputManifest = { schemaVersion: 1, generatedAt: new Date().toISOString(), derivation: "top-nine-rows", pets: [] };

for (const descriptor of pets) {
  const source = path.join(sourceRoot, descriptor.slug, "spritesheet.webp");
  const output = path.join(outputRoot, `${descriptor.slug}.webp`);
  const result = spawnSync(python.command, [...python.prefix, "-c", pythonProgram, source, output], {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`${descriptor.slug}: Web crop failed\n${result.stderr || result.stdout}`);
  }
  const [sourceBytes, outputBytes, outputStats] = await Promise.all([readFile(source), readFile(output), stat(output)]);
  if (outputStats.size > maxBytes) throw new Error(`${descriptor.slug}: Web sheet exceeds 20 MiB`);
  outputManifest.pets.push({
    slug: descriptor.slug,
    displayName: descriptor.displayName,
    width: 1536,
    height: 1872,
    bytes: outputStats.size,
    sourceSha256: hash(sourceBytes),
    sha256: hash(outputBytes),
    license: "CC-BY-NC-4.0",
  });
}

await writeFile(path.join(outputRoot, "manifest.json"), `${JSON.stringify(outputManifest, null, 2)}\n`, "utf8");
console.log(`Built ${outputManifest.pets.length} deterministic Web pet sheets in ${path.relative(process.cwd(), outputRoot)}`);
