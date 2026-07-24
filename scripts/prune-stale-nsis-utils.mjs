import { readdir, rm } from "node:fs/promises";
import path from "node:path";

export function expectedNsisInstallerName(config) {
  if (typeof config?.productName !== "string" || typeof config?.version !== "string") {
    throw new TypeError("Tauri config must provide string productName and version fields.");
  }
  return `${config.productName}_${config.version}_x64-setup.exe`;
}

export async function pruneStaleNsisDirectory(root, expected) {
  let removed = 0;
  for (const entry of await readdir(root, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith("-setup.exe") || entry.name === expected) continue;
    await rm(path.join(root, entry.name), { force: true });
    removed += 1;
  }
  return removed;
}
