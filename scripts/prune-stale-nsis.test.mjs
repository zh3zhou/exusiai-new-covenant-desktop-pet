import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { currentInstaller, expectedNsisInstallerName, pruneStaleNsisDirectory } from "./prune-stale-nsis-utils.mjs";
import { nativeTargetRoot } from "./native-build-paths.mjs";

test("resolves the configured Cargo target for both build and packaging", () => {
  const cwd = path.resolve("project");
  assert.equal(nativeTargetRoot(cwd, "cache"), path.join(cwd, "cache"));
  assert.equal(nativeTargetRoot(cwd, ""), path.join(cwd, "apps/desktop/src-tauri/target"));
});

test("derives the exact current NSIS installer name from Tauri metadata", () => {
  assert.equal(
    expectedNsisInstallerName({ productName: "Apulupie! Exusiai Desktop Pet", version: "1.0.0-rc.1" }),
    "Apulupie! Exusiai Desktop Pet_1.0.0-rc.1_x64-setup.exe",
  );
});

test("requires this exact product, version and architecture in shared Cargo output", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "apulupie-select-"));
  const config = {productName: "Apulupie", version: "1.1.0"};
  const target = path.join(root, expectedNsisInstallerName(config));
  try {
    const unrelated = path.join(root, "OtherProject_1.1.0_x64-setup.exe");
    await writeFile(unrelated, "other");
    await assert.rejects(currentInstaller(root, config), /Missing current NSIS/);
    await writeFile(path.join(root, "Apulupie_1.0.9_x64-setup.exe"), "previous");
    await assert.rejects(currentInstaller(root, config), /Missing current NSIS/);
    await writeFile(target, "current");
    assert.equal(await currentInstaller(root, config), target);
    assert.equal(await readFile(unrelated, "utf8"), "other");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("removes only stale setup executables", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "apulupie-nsis-test-"));
  const expected = "Apulupie_1.0.0_x64-setup.exe";
  try {
    await writeFile(path.join(root, expected), "current");
    await writeFile(path.join(root, "Remiel_0.3.0_x64-setup.exe"), "stale");
    await writeFile(path.join(root, "notes.txt"), "keep");
    await writeFile(path.join(root, "OtherProject_2_x64-setup.exe"), "unrelated");

    assert.equal(await pruneStaleNsisDirectory(root, expected), 1);
    assert.equal(await readFile(path.join(root, expected), "utf8"), "current");
    assert.equal(await readFile(path.join(root, "notes.txt"), "utf8"), "keep");
    assert.equal(await readFile(path.join(root, "OtherProject_2_x64-setup.exe"), "utf8"), "unrelated");
    await assert.rejects(readFile(path.join(root, "Remiel_0.3.0_x64-setup.exe"), "utf8"), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
