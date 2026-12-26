import { readdir, rm } from "node:fs/promises";
import path from "node:path";

export function expectedNsisInstallerName(config) {
  if (typeof config?.productName !== "string" || typeof config?.version !== "string") {
    throw new TypeError("Tauri config must provide string productName and version fields.");
  }
  return `${config.productName}_${config.version}_x64-setup.exe`;
}

// CARGO_TARGET_DIR can contain other apps' installers. Never pick the first
// *.exe, follow a symlink, or silently substitute a different RC.
export async function currentInstaller(root, config) {
  const expected = expectedNsisInstallerName(config);
  const entries = await readdir(root, { withFileTypes: true });
  if (!entries.some(entry => entry.isFile() && entry.name === expected)) {
    throw new Error(`Missing current NSIS installer: ${expected}`);
  }
  return path.join(root, expected);
}

export async function pruneStaleNsisDirectory(root, expected) {
  let removed = 0;
  for (const entry of await readdir(root, { withFileTypes: true }).catch(() => [])) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith("-setup.exe") || entry.name === expected) continue;
    // A CARGO_TARGET_DIR cache may be shared with unrelated projects.
    if (!/^(?:Apulupie(?:! Exusiai Desktop Pet)?|Remiel(?: Codex Companion)?)_/i.test(entry.name)) continue;
    await rm(path.join(root, entry.name), { force: true });
    removed += 1;
  }
  return removed;
}
