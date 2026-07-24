import assert from "node:assert/strict";
import { test } from "node:test";
import { findUnignoredSensitiveDirectories } from "./public-preflight-utils.mjs";

test("all publication-sensitive directories are ignored by Git", () => {
  assert.deepEqual(findUnignoredSensitiveDirectories(process.cwd()), []);
});
