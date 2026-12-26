import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { checkPetIdentity, findUnignoredSensitiveDirectories } from "./public-preflight-utils.mjs";

const root = process.cwd();
const expectedSlugs = new Set(["exusiai-new-covenant", "young-exusiai", "apulupie"]);
const findings = [];

const excludedDirectoryNames = new Set([
  ".git",
  ".pnpm-store",
  "node_modules",
  "coverage",
  "dist",
  "target",
  "work",
]);

const excludedRelativeDirectories = new Set([
  "assets/local-private",
  "apps/desktop/public/pets-private",
  "apps/desktop/src-tauri/binaries",
  "apps/desktop/src-tauri/gen",
]);

const textExtensions = new Set([
  ".cjs", ".css", ".html", ".js", ".json", ".jsx", ".md", ".mjs",
  ".ps1", ".rs", ".toml", ".ts", ".tsx", ".txt", ".yaml", ".yml",
]);
const forbiddenBinaryExtensions = new Set([
  ".7z", ".dll", ".dmg", ".exe", ".gz", ".msi", ".rar", ".tar", ".zip",
]);

function relative(file) {
  return path.relative(root, file).split(path.sep).join("/");
}

function isExcludedDirectory(file) {
  const rel = relative(file);
  if (excludedRelativeDirectories.has(rel)) return true;
  return rel.split("/").some((segment) => excludedDirectoryNames.has(segment));
}

function isRealUserPath(match) {
  return !/[<>{}\[\]$%]/.test(match);
}

function inspectText(rel, content) {
  const windowsPaths = content.match(/[A-Za-z]:[\\/](?:Users|Documents and Settings)[\\/][^\\/\s"'`)]+/g) ?? [];
  for (const match of windowsPaths) {
    if (isRealUserPath(match)) findings.push(`${rel}: absolute user path '${match}'`);
  }

  const unixPaths = content.match(/\/(?:Users|home)\/[A-Za-z0-9._-]+\//g) ?? [];
  for (const match of unixPaths) {
    if (!/\/(?:Users|home)\/(?:you|user|username)\//i.test(match)) {
      findings.push(`${rel}: absolute user path '${match}'`);
    }
  }

  const secretPatterns = [
    [/\bsk-[A-Za-z0-9_-]{16,}\b/g, "possible OpenAI API key"],
    [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, "possible GitHub token"],
    [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, "private key material"],
    [/authorization\s*[:=]\s*bearer\s+(?!<|\$|example|placeholder)[A-Za-z0-9._~-]{16,}/gi, "Bearer credential"],
  ];
  for (const [pattern, label] of secretPatterns) {
    if (pattern.test(content)) findings.push(`${rel}: ${label}`);
  }
}

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(directory, entry.name);
    const rel = relative(full);
    if (entry.isDirectory()) {
      if (!isExcludedDirectory(full)) await walk(full);
      continue;
    }

    const lower = entry.name.toLowerCase();
    if ((lower === ".env" || lower.startsWith(".env.")) && lower !== ".env.example") {
      findings.push(`${rel}: local environment file must not be published`);
    }
    if (/secret-dump|keychain-export|credential-dump|credentials-export/i.test(lower)) {
      findings.push(`${rel}: possible credential export`);
    }
    if (forbiddenBinaryExtensions.has(path.extname(lower))) {
      findings.push(`${rel}: undeclared binary/archive is forbidden in source`);
    }
    if (/小红书|xiaohongshu|rednote|wechat|微信|wxid_|social[-_ ]?media/i.test(rel)) {
      findings.push(`${rel}: social-media/reference material filename`);
    }

    if (textExtensions.has(path.extname(lower)) || ["LICENSE", "NOTICE"].includes(entry.name)) {
      inspectText(rel, await readFile(full, "utf8"));
    }
  }
}

async function validatePublicPets() {
  const petsRoot = path.join(root, "assets", "public", "pets");
  const manifestPath = path.join(petsRoot, "manifest.json");
  let manifest;
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch (error) {
    findings.push(`assets/public/pets/manifest.json: missing or invalid (${error.message})`);
    return;
  }

  const seen = new Set();
  for (const pet of manifest.pets ?? []) {
    if (!expectedSlugs.has(pet?.slug)) {
      findings.push(`assets/public/pets/manifest.json: unknown slug '${pet?.slug}'`);
      continue;
    }
    if (seen.has(pet.slug)) findings.push(`assets/public/pets/manifest.json: duplicate slug '${pet.slug}'`);
    seen.add(pet.slug);
    if (pet.license !== "CC-BY-NC-4.0") {
      findings.push(`assets/public/pets/manifest.json: ${pet.slug} must declare CC-BY-NC-4.0`);
    }

    const petDirectory = path.join(petsRoot, pet.slug);
    const required = ["pet.json", "spritesheet.webp", "provenance.json", "proportion-audit.json"];
    for (const filename of required) {
      const file = path.join(petDirectory, filename);
      if (!(await stat(file).catch(() => null))?.isFile()) findings.push(`${relative(file)}: required public asset missing`);
    }

    const provenancePath = path.join(petDirectory, "provenance.json");
    const provenance = await readFile(provenancePath, "utf8")
      .then((value) => JSON.parse(value))
      .catch(() => null);
    const readJson = (name) => readFile(path.join(petDirectory, name), "utf8")
      .then(JSON.parse).catch(() => null);
    const [identity, audit, sheet] = await Promise.all([
      readJson("pet.json"),
      readJson("proportion-audit.json"),
      readFile(path.join(petDirectory, "spritesheet.webp")).catch(() => null),
    ]);
    const digest = sheet ? createHash("sha256").update(sheet).digest("hex") : null;
    for (const issue of checkPetIdentity(pet, identity, provenance, audit, digest)) {
      findings.push(`${relative(petDirectory)}: ${issue}`);
    }
    if (provenance) {
      if (provenance.license !== "CC-BY-NC-4.0") findings.push(`${relative(provenancePath)}: wrong license`);
      if (provenance.sourceType !== "original-redraw") findings.push(`${relative(provenancePath)}: sourceType must be original-redraw`);
      if (provenance.privateReferencesCommitted !== false) findings.push(`${relative(provenancePath)}: privateReferencesCommitted must be false`);
      if (!Array.isArray(provenance.authors) || provenance.authors.length === 0) findings.push(`${relative(provenancePath)}: authors required`);
      if (!Array.isArray(provenance.tools) || !provenance.tools.some((tool) => tool?.name === "OpenAI GPT Image")) {
        findings.push(`${relative(provenancePath)}: OpenAI GPT Image tool record required`);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(provenance.createdAt ?? "")) findings.push(`${relative(provenancePath)}: createdAt date required`);
      if (!/^\d{4}-\d{2}-\d{2}T/.test(provenance.userApprovedAt ?? "")) findings.push(`${relative(provenancePath)}: userApprovedAt timestamp required`);
      if (!/^[a-f0-9]{64}$/.test(provenance.canonicalSpritesheetSha256 ?? "")) findings.push(`${relative(provenancePath)}: canonicalSpritesheetSha256 required`);
    }
  }

  for (const slug of expectedSlugs) {
    if (!seen.has(slug)) findings.push(`assets/public/pets/manifest.json: missing '${slug}'`);
  }
}

await walk(root);
for (const directory of findUnignoredSensitiveDirectories(root)) {
  findings.push(`${directory}/: sensitive directory must be ignored by Git`);
}
await validatePublicPets();

for (const required of [
  "LICENSE",
  "NOTICE",
  "ART_ASSETS_LICENSE.md",
  "SECURITY.md",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "THIRD_PARTY_NOTICES.md",
]) {
  if (!(await stat(path.join(root, required)).catch(() => null))?.isFile()) findings.push(`${required}: required publication file missing`);
}

const readme = await readFile(path.join(root, "README.md"), "utf8").catch(() => "");
if (readme.split(/\r?\n/, 1)[0] !== "阿噗噜派！") findings.push("README.md: first line must be exactly '阿噗噜派！'");
if (!readme.includes("https://github.com/zh3zhou/exusiai-new-covenant-desktop-pet/releases/latest")) {
  findings.push("README.md: latest Release link missing");
}
if (!readme.includes("releases/latest/download/Apulupie-Windows-x64-Setup.exe")) {
  findings.push("README.md: fixed latest EXE link missing");
}

if (findings.length) {
  console.error(`Public preflight failed with ${findings.length} finding(s):\n${findings.map((value) => `- ${value}`).join("\n")}`);
  process.exit(1);
}

console.log("Public preflight: OK (source, privacy, licenses, and public pet provenance)");
