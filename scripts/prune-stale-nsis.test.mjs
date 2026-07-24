import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { expectedNsisInstallerName, pruneStaleNsisDirectory } from "./prune-stale-nsis-utils.mjs";

test("derives the exact current NSIS installer name from Tauri metadata", () => {
  assert.equal(
    expectedNsisInstallerName({ productName: "Apulupie! Exusiai Desktop Pet", version: "1.0.0-rc.1" }),
    "Apulupie! Exusiai Desktop Pet_1.0.0-rc.1_x64-setup.exe",
  );
});

test("removes only stale setup executables", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "apulupie-nsis-test-"));
  const expected = "Apulupie_1.0.0_x64-setup.exe";
  try {
    await writeFile(path.join(root, expected), "current");
    await writeFile(path.join(root, "Remiel_0.3.0_x64-setup.exe"), "stale");
    await writeFile(path.join(root, "notes.txt"), "keep");

    assert.equal(await pruneStaleNsisDirectory(root, expected), 1);
    assert.equal(await readFile(path.join(root, expected), "utf8"), "current");
    assert.equal(await readFile(path.join(root, "notes.txt"), "utf8"), "keep");
    await assert.rejects(readFile(path.join(root, "Remiel_0.3.0_x64-setup.exe"), "utf8"), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
