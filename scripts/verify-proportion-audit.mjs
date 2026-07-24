import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const PUBLIC_AUDITS = [
  "assets/public/pets/exusiai-new-covenant/proportion-audit.json",
  "assets/public/pets/young-exusiai/proportion-audit.json",
  "assets/public/pets/apulupie/proportion-audit.json",
];

const closeEnough = (actual, [minimum, maximum]) =>
  Number.isFinite(actual) && actual >= minimum - 1e-9 && actual <= maximum + 1e-9;

const percent = (value) => `${(value * 100).toFixed(2)}%`;

export function validateProportionAudit(audit) {
  const errors = [];
  const warnings = [];

  if (!audit || typeof audit !== "object" || Array.isArray(audit)) {
    return { ok: false, errors: ["audit must be a JSON object"], warnings, metrics: null };
  }

  if (audit.schemaVersion !== 1) errors.push("schemaVersion must equal 1");
  if (typeof audit.petId !== "string" || audit.petId.length === 0) errors.push("petId is required");
  if (!['humanoid', 'compact'].includes(audit.kind)) errors.push("kind must be humanoid or compact");

  const frame = audit.frame ?? {};
  if (frame.width !== 192 || frame.height !== 208) {
    errors.push("frame must be exactly 192x208");
  }

  const bounds = audit.bodyBounds ?? {};
  const top = bounds.top;
  const sole = bounds.sole;
  if (!Number.isFinite(top) || !Number.isFinite(sole) || sole <= top) {
    errors.push("bodyBounds.top and bodyBounds.sole must define a positive body height");
  }

  if (audit.review?.status !== "approved") {
    errors.push("review.status must be approved before public packaging");
  }
  if (typeof audit.review?.reviewedBy !== "string" || audit.review.reviewedBy.length === 0) {
    errors.push("review.reviewedBy is required");
  }

  if (audit.kind === "compact") {
    const width = bounds.right - bounds.left;
    const height = sole - top;
    if (![bounds.left, bounds.right].every(Number.isFinite) || width <= 0) {
      errors.push("compact audits require bodyBounds.left/right");
    } else if (height > 0) {
      const aspect = width / height;
      const range = audit.limits?.aspectRatio;
      if (!Array.isArray(range) || range.length !== 2 || !closeEnough(aspect, range)) {
        errors.push(`compact aspect ratio ${aspect.toFixed(4)} is outside the declared limit`);
      }
      return { ok: errors.length === 0, errors, warnings, metrics: { bodyHeight: height, aspectRatio: aspect } };
    }
    return { ok: false, errors, warnings, metrics: null };
  }

  const landmarks = audit.landmarks ?? {};
  const required = ["chin", "crotch", "knee", "ankle"];
  for (const name of required) {
    if (!Number.isFinite(landmarks[name])) errors.push(`landmarks.${name} is required`);
  }
  if (errors.length > 0 || !Number.isFinite(top) || !Number.isFinite(sole) || sole <= top) {
    return { ok: false, errors, warnings, metrics: null };
  }

  const bodyHeight = sole - top;
  const headFraction = (landmarks.chin - top) / bodyHeight;
  const headsTall = 1 / headFraction;
  const legFraction = (sole - landmarks.crotch) / bodyHeight;
  const kneeFraction = (landmarks.knee - top) / bodyHeight;
  const ankleFraction = (landmarks.ankle - top) / bodyHeight;
  const metrics = { bodyHeight, headFraction, headsTall, legFraction, kneeFraction, ankleFraction };
  const limits = audit.limits ?? {};

  for (const [name, value] of [
    ["headFraction", headFraction],
    ["headsTall", headsTall],
    ["legFraction", legFraction],
    ["kneeFraction", kneeFraction],
    ["ankleFraction", ankleFraction],
  ]) {
    const range = limits[name];
    if (range === undefined) continue;
    if (!Array.isArray(range) || range.length !== 2 || !closeEnough(value, range)) {
      errors.push(`${name} ${name.endsWith("Fraction") ? percent(value) : value.toFixed(3)} is outside [${range?.join?.(", ") ?? "invalid"}]`);
    }
  }

  if (Number.isFinite(limits.hardMaxLegFraction) && legFraction > limits.hardMaxLegFraction + 1e-9) {
    errors.push(`legFraction ${percent(legFraction)} exceeds hard maximum ${percent(limits.hardMaxLegFraction)}`);
  }

  if (!(top < landmarks.chin && landmarks.chin < landmarks.crotch && landmarks.crotch < landmarks.knee && landmarks.knee < landmarks.ankle && landmarks.ankle < sole)) {
    errors.push("landmarks must be vertically ordered: top < chin < crotch < knee < ankle < sole");
  }

  if (audit.review?.requiresAnimationConsistency === true) {
    const consistency = audit.animationConsistency ?? {};
    const referenceHeight = consistency.referenceHeight;
    const referencePixelArea = consistency.referencePixelArea;
    const hover = consistency.hoverReaction ?? {};
    const frameHeights = hover.frameHeights;
    const framePixelAreas = hover.framePixelAreas;
    const consistencyLimits = consistency.limits ?? {};

    if (!Number.isFinite(referenceHeight) || referenceHeight <= 0) {
      errors.push("animationConsistency.referenceHeight must be positive");
    }
    if (!Number.isFinite(referencePixelArea) || referencePixelArea <= 0) {
      errors.push("animationConsistency.referencePixelArea must be positive");
    }
    if (!Array.isArray(frameHeights) || frameHeights.length !== 5 || !frameHeights.every(Number.isFinite)) {
      errors.push("animationConsistency.hoverReaction.frameHeights must contain five numbers");
    }
    if (!Array.isArray(framePixelAreas) || framePixelAreas.length !== 5 || !framePixelAreas.every(Number.isFinite)) {
      errors.push("animationConsistency.hoverReaction.framePixelAreas must contain five numbers");
    }

    if (
      Number.isFinite(referenceHeight)
      && Array.isArray(frameHeights)
      && frameHeights.length === 5
      && frameHeights.every(Number.isFinite)
    ) {
      const maximumHeightDeviation = Math.max(
        ...frameHeights.map((height) => Math.abs(height - referenceHeight)),
      );
      if (
        !Number.isFinite(consistencyLimits.maxHeightDeviationPx)
        || maximumHeightDeviation > consistencyLimits.maxHeightDeviationPx
      ) {
        errors.push(
          `hover height deviation ${maximumHeightDeviation}px exceeds `
          + `${consistencyLimits.maxHeightDeviationPx ?? "missing"}px`,
        );
      }
      metrics.hoverMaximumHeightDeviationPx = maximumHeightDeviation;
    }

    if (
      Number.isFinite(referencePixelArea)
      && Array.isArray(framePixelAreas)
      && framePixelAreas.length === 5
      && framePixelAreas.every(Number.isFinite)
    ) {
      const maximumAreaRatio = Math.max(...framePixelAreas) / referencePixelArea;
      if (
        !Number.isFinite(consistencyLimits.maxPixelAreaRatio)
        || maximumAreaRatio > consistencyLimits.maxPixelAreaRatio
      ) {
        errors.push(
          `hover pixel-area ratio ${maximumAreaRatio.toFixed(3)} exceeds `
          + `${consistencyLimits.maxPixelAreaRatio ?? "missing"}`,
        );
      }
      metrics.hoverMaximumPixelAreaRatio = maximumAreaRatio;
    }
  }

  return { ok: errors.length === 0, errors, warnings, metrics };
}

function fixture(overrides = {}) {
  return {
    schemaVersion: 1,
    petId: "exusiai-new-covenant",
    kind: "humanoid",
    frame: { width: 192, height: 208 },
    bodyBounds: { top: 30, sole: 190 },
    landmarks: { chin: 55.6, crotch: 110, knee: 150, ankle: 174 },
    limits: {
      headFraction: [0.155, 0.165],
      headsTall: [6.2, 6.5],
      legFraction: [0.48, 0.52],
      hardMaxLegFraction: 0.53,
      kneeFraction: [0.73, 0.76],
      ankleFraction: [0.89, 0.92],
    },
    review: { status: "approved", reviewedBy: "self-test" },
    ...overrides,
  };
}

function runSelfTest() {
  const passing = validateProportionAudit(fixture());
  if (!passing.ok) throw new Error(`valid fixture failed: ${passing.errors.join("; ")}`);

  const longLegs = validateProportionAudit(fixture({
    landmarks: { chin: 55.6, crotch: 101, knee: 150, ankle: 174 },
  }));
  if (longLegs.ok || !longLegs.errors.some((error) => error.includes("hard maximum"))) {
    throw new Error("long-leg regression was not rejected by the hard gate");
  }

  const compact = validateProportionAudit({
    schemaVersion: 1,
    petId: "apulupie",
    kind: "compact",
    frame: { width: 192, height: 208 },
    bodyBounds: { top: 42, sole: 182, left: 25, right: 167 },
    limits: { aspectRatio: [0.95, 1.08] },
    review: { status: "approved", reviewedBy: "self-test" },
  });
  if (!compact.ok) throw new Error(`valid compact fixture failed: ${compact.errors.join("; ")}`);

  const consistentHover = validateProportionAudit(fixture({
    review: {
      status: "approved",
      reviewedBy: "self-test",
      requiresAnimationConsistency: true,
    },
    animationConsistency: {
      referenceHeight: 198,
      referencePixelArea: 9_050,
      hoverReaction: {
        frameHeights: [198, 198, 198, 198, 198],
        framePixelAreas: [9_050, 9_046, 9_830, 9_083, 9_084],
      },
      limits: {
        maxHeightDeviationPx: 2,
        maxPixelAreaRatio: 1.15,
      },
    },
  }));
  if (!consistentHover.ok) {
    throw new Error(`valid hover consistency failed: ${consistentHover.errors.join("; ")}`);
  }

  const scalePop = validateProportionAudit(fixture({
    review: {
      status: "approved",
      reviewedBy: "self-test",
      requiresAnimationConsistency: true,
    },
    animationConsistency: {
      referenceHeight: 198,
      referencePixelArea: 9_050,
      hoverReaction: {
        frameHeights: [198, 198, 198, 198, 198],
        framePixelAreas: [16_146, 13_240, 11_056, 11_747, 11_747],
      },
      limits: {
        maxHeightDeviationPx: 2,
        maxPixelAreaRatio: 1.15,
      },
    },
  }));
  if (scalePop.ok || !scalePop.errors.some((error) => error.includes("pixel-area ratio"))) {
    throw new Error("hover scale-pop regression was not rejected");
  }

  process.stdout.write("proportion audit self-test: ok\n");
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    runSelfTest();
    return;
  }

  const allowMissing = args.includes("--allow-missing");
  const supplied = args.filter((value) => !value.startsWith("--"));
  const files = supplied.length > 0 ? supplied : PUBLIC_AUDITS;
  const failures = [];

  for (const relativeOrAbsolute of files) {
    const file = path.resolve(ROOT, relativeOrAbsolute);
    if (!fs.existsSync(file)) {
      if (!allowMissing) failures.push(`${relativeOrAbsolute}: missing`);
      continue;
    }
    const result = validateProportionAudit(JSON.parse(fs.readFileSync(file, "utf8")));
    if (!result.ok) failures.push(`${relativeOrAbsolute}: ${result.errors.join("; ")}`);
  }

  if (failures.length > 0) {
    for (const failure of failures) process.stderr.write(`${failure}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(`proportion audits: ok (${files.length})\n`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
