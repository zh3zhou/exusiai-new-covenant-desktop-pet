import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeSbomComponents, parseCargoLockComponents, parsePnpmLockComponents } from "./release-sbom.mjs";

test("SBOM parsers include both npm and Cargo components", () => {
  const npm = parsePnpmLockComponents("packages:\n  '@scope/pkg@1.2.3':\n    resolution: {}\nsnapshots:\n");
  const cargo = parseCargoLockComponents("version = 4\n\n[[package]]\nname = \"serde\"\nversion = \"1.0.0\"\n");
  const merged = mergeSbomComponents(npm, cargo);
  assert.deepEqual(merged.map((entry) => entry.purl), ["pkg:cargo/serde@1.0.0", "pkg:npm/@scope%2Fpkg@1.2.3"]);
});
