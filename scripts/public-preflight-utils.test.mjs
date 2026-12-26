import assert from "node:assert/strict";
import { test } from "node:test";
import { checkPetIdentity, findUnignoredSensitiveDirectories } from "./public-preflight-utils.mjs";

test("all publication-sensitive directories are ignored by Git", () => {
  assert.deepEqual(findUnignoredSensitiveDirectories(process.cwd()), []);
});

test("public builds bind the slug, approval and measured sheet to the actual bytes", () => {
  const slug = "apulupie";
  const hash = "a".repeat(64);
  const entry = { slug, directionMode: "gaze-v1", sha256: hash };
  const pet = { id: slug, spriteVersionNumber: 2, spritesheetPath: "spritesheet.webp" };
  const audit = { petId: slug, sha256: hash, review: { status: "approved" } };
  const source = { petId: slug, canonicalSpritesheetSha256: hash, qa: { directionHardGatesPassed: true } };
  assert.deepEqual(checkPetIdentity(entry, pet, source, audit, hash), []);
  const other = "f".repeat(64);
  const problems = (m, p, s, a, h = hash) =>
    assert.ok(checkPetIdentity(m, p, s, a, h).length);
  problems(entry, pet, source, audit, other);
  problems(entry, pet, source, { ...audit, sha256: other });
  problems(entry, pet, source, { ...audit, review: { status: "pending" } });
  problems(entry, pet, { ...source, canonicalSpritesheetSha256: other }, audit);
  problems(entry, pet, null, audit);
  problems(entry, { ...pet, id: "exusiai-new-covenant" }, source, audit);
  problems(entry, { ...pet, spritesheetPath: "../spritesheet.webp" }, source, audit);
  problems(entry, pet, { ...source, qa: {} }, audit);
  problems({ ...entry, sha256: other }, pet, source, audit);
  problems({ ...entry, sha256: undefined }, pet, source, audit);
});

test("the eight running frames must match the standing head, not just each other", () => {
  const slug = "young-exusiai";
  const hash = "a".repeat(64);
  const entry = { slug, directionMode: "gaze-v1", sha256: hash };
  const pet = { id: slug, spriteVersionNumber: 2, spritesheetPath: "spritesheet.webp" };
  const source = { petId: slug, canonicalSpritesheetSha256: hash, qa: { directionHardGatesPassed: true } };
  const audit = { petId: slug, kind: "humanoid", sha256: hash, review: { status: "approved" } };
  const poses = {
    idle: [33, 185],
    runningLeft: Array.from({ length: 8 }, () => [33, 174]),
    runningRight: Array.from({ length: 8 }, () => [33, 176]),
  };
  const faults = (evidence) =>
    checkPetIdentity(entry, pet, source, { ...audit, animationConsistency: { headToSole: evidence } }, hash);
  assert.deepEqual(faults(poses), []);
  // A taller head PLUS a shorter stride fails; a single enlarged frame also fails.
  assert.ok(faults({ ...poses, runningRight: Array(8).fill([35, 176]) }).length);
  assert.ok(faults({ ...poses, runningLeft: [...poses.runningLeft.slice(1), [37, 174]] }).length);
  assert.ok(faults({ ...poses, runningLeft: poses.runningLeft.slice(1) }).length);
  assert.ok(faults({ ...poses, idle: [0, 0] }).length);
  assert.ok(faults({ ...poses, idle: ["33", 185] }).length);
  assert.ok(faults({ ...poses, runningRight: Array(8).fill([40, 224]) }).length);
  assert.ok(faults({ ...poses, runningRight: Array(8).fill([34, 176]) }).length);
  assert.ok(faults({ ...poses, runningLeft: [[31, 180], ...poses.runningLeft.slice(1)] }).length);
  assert.ok(faults(undefined).length);
});
