import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

const manifest = JSON.parse(await readFile("assets/placeholders/manifest.json", "utf8"));
const expected = new Set(["new-covenant-angel", "child-remiel", "apple-remiel"]);
for (const form of manifest.forms ?? []) {
  expected.delete(form.id);
  if (form.officialAsset !== false) throw new Error(`${form.id} is not marked as a non-official placeholder`);
}
if (expected.size) throw new Error(`Missing placeholder forms: ${[...expected].join(", ")}`);

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if ((await stat(full)).size > 20 * 1024 * 1024) throw new Error(`Asset exceeds 20 MiB: ${full}`);
  }
}

await walk("assets/placeholders");
console.log("Placeholder asset policy: OK");

