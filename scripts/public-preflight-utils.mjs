import { spawnSync } from "node:child_process";
import path from "node:path";

export const SENSITIVE_IGNORED_DIRECTORIES = [
  "work",
  "assets/local-private",
  "apps/desktop/public/pets-private",
  "apps/desktop/public/pets",
];

export function findUnignoredSensitiveDirectories(root, directories = SENSITIVE_IGNORED_DIRECTORIES) {
  const findings = [];
  for (const directory of directories) {
    const probe = path.join(directory, ".apulupie-public-preflight-probe");
    const result = spawnSync(
      "git",
      ["check-ignore", "--no-index", "--quiet", "--", probe],
      { cwd: root, encoding: "utf8" },
    );
    if (result.status !== 0) findings.push(directory.split(path.sep).join("/"));
  }
  return findings;
}

// [crown to chin, crown to supporting sole], in native pixels. A cape,
// hair mass or halo is deliberately not a substitute for either landmark.
function checkHeadToSole(poses) {
  const valid = (p) => Array.isArray(p) && p.length === 2 &&
    p.every(Number.isFinite) && p[0] > 0 && p[0] < p[1] && p[1] <= 208;
  if (!valid(poses?.idle)) return ["missing idle head/sole landmarks"];
  const fraction = ([head, height]) => head / height;
  const idle = fraction(poses.idle);
  const issues = [];
  for (const action of ["runningRight", "runningLeft"]) {
    const row = poses[action];
    if (!Array.isArray(row) || row.length !== 8 || !row.every(valid)) {
      issues.push(`${action} requires eight head/sole pairs`);
      continue;
    }
    row.forEach((pose, frame) => {
      const current = fraction(pose);
      const previous = fraction(row[(frame + row.length - 1) % row.length]);
      if (Math.abs(current / idle - 1) > 0.08 + 1e-9 ||
          Math.abs(current / previous - 1) > 0.08 + 1e-9) {
        issues.push(`${action} frame ${frame} differs from idle or its loop neighbour by more than 8%`);
      }
    });
  }
  return issues;
}

export function checkPetIdentity(entry, pet, source, audit, hash) {
  const issues = [];
  if (!pet || pet.id !== entry.slug || pet.spriteVersionNumber !== 2 ||
      pet.spritesheetPath !== "spritesheet.webp") issues.push("invalid v2 pet identity or path");
  if (!source || source.petId !== entry.slug || source.canonicalSpritesheetSha256 !== hash)
    issues.push("provenance does not match the actual atlas");
  if (!audit || audit.petId !== entry.slug || audit.review?.status !== "approved")
    issues.push("missing, mismatched or unapproved proportion audit");
  // A reviewed gaze edition requires all three independently recorded digests.
  // Historical turnarounds predate manifest and audit digests but have signed-off provenance.
  if (entry.directionMode === "gaze-v1" || entry.sha256 || audit?.sha256) {
    if (entry.directionMode !== "gaze-v1" || source?.qa?.directionHardGatesPassed !== true)
      issues.push("gaze edition requires verified direction semantics");
    if (entry.slug !== "apulupie") {
      issues.push(...checkHeadToSole(audit?.animationConsistency?.headToSole));
    }
    if (entry.sha256 !== hash || audit?.sha256 !== hash)
      issues.push("manifest or measured geometry belongs to a different atlas");
  }
  return issues;
}
