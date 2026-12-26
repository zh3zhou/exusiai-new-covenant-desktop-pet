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
const median = (values) => {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
};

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
  // A pending review must still block packaging, but it does not invalidate measurements.
  if (required.some((name) => !Number.isFinite(landmarks[name]))
    || !Number.isFinite(top) || !Number.isFinite(sole) || sole <= top) {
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

  if (
    audit.review?.requiresAnimationConsistency === true
    && audit.animationConsistency?.hoverReaction === undefined
    && audit.animationConsistency?.directionalMovement === undefined
  ) {
    errors.push(
      "review.requiresAnimationConsistency needs hoverReaction or directionalMovement evidence",
    );
  }

  if (
    audit.review?.requiresAnimationConsistency === true
    && audit.animationConsistency?.hoverReaction !== undefined
  ) {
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

  const directional = audit.animationConsistency?.directionalMovement;
  if (directional !== undefined) {
    const referenceHeight = audit.animationConsistency?.referenceHeight;
    const referencePixelArea = audit.animationConsistency?.referencePixelArea;
    const referenceHeadProxyHeight = directional.referenceHeadProxyHeight;
    const referenceBodyToHeadProxy = directional.referenceBodyToHeadProxy;
    const directionalLimits = directional.limits ?? {};
    const rowResults = {};

    if (!Number.isFinite(referenceHeight) || referenceHeight <= 0) {
      errors.push("directional movement requires a positive animationConsistency.referenceHeight");
    }
    if (!Number.isFinite(referencePixelArea) || referencePixelArea <= 0) {
      errors.push("directional movement requires a positive animationConsistency.referencePixelArea");
    }
    if (!Number.isFinite(referenceHeadProxyHeight) || referenceHeadProxyHeight <= 0) {
      errors.push("directional movement requires a positive referenceHeadProxyHeight");
    }
    if (!Number.isFinite(referenceBodyToHeadProxy) || referenceBodyToHeadProxy <= 0) {
      errors.push("directional movement requires a positive referenceBodyToHeadProxy");
    }

    for (const [rowName, row] of [
      ["runningRight", directional.runningRight],
      ["runningLeft", directional.runningLeft],
    ]) {
      const frameHeights = row?.frameHeights;
      const framePixelAreas = row?.framePixelAreas;
      const headProxyHeights = row?.headProxyHeights;
      const bodyToHeadProxy = row?.bodyToHeadProxy;
      if (!Array.isArray(frameHeights) || frameHeights.length !== 8 || !frameHeights.every(Number.isFinite)) {
        errors.push(`animationConsistency.directionalMovement.${rowName}.frameHeights must contain eight numbers`);
        continue;
      }
      if (!Array.isArray(framePixelAreas) || framePixelAreas.length !== 8 || !framePixelAreas.every(Number.isFinite)) {
        errors.push(`animationConsistency.directionalMovement.${rowName}.framePixelAreas must contain eight numbers`);
        continue;
      }
      if (!Array.isArray(headProxyHeights) || headProxyHeights.length !== 8 || !headProxyHeights.every(Number.isFinite)) {
        errors.push(`animationConsistency.directionalMovement.${rowName}.headProxyHeights must contain eight numbers`);
        continue;
      }
      if (!Array.isArray(bodyToHeadProxy) || bodyToHeadProxy.length !== 8 || !bodyToHeadProxy.every(Number.isFinite)) {
        errors.push(`animationConsistency.directionalMovement.${rowName}.bodyToHeadProxy must contain eight numbers`);
        continue;
      }
      if (!Number.isFinite(referenceHeight) || !Number.isFinite(referencePixelArea)) continue;

      const heightRatios = frameHeights.map((height) => height / referenceHeight);
      const areaRatios = framePixelAreas.map((area) => area / referencePixelArea);
      const minimumHeightRatio = Math.min(...heightRatios);
      const maximumHeightRatio = Math.max(...heightRatios);
      const minimumAreaRatio = Math.min(...areaRatios);
      const maximumAreaRatio = Math.max(...areaRatios);
      const frameAreaSpread = Math.max(...framePixelAreas) / Math.min(...framePixelAreas);
      const frameHeightSpread = Math.max(...frameHeights) / Math.min(...frameHeights);
      const medianRelativeBodyToHeadProxy =
        median(bodyToHeadProxy) / referenceBodyToHeadProxy;
      const medianRelativeHeadProxyHeight =
        median(headProxyHeights) / referenceHeadProxyHeight;
      const minimumRelativeBodyToHeadProxy =
        Math.min(...bodyToHeadProxy) / referenceBodyToHeadProxy;
      const lowProxyThreshold = directionalLimits.lowProxyFrameThreshold;
      const lowProxyFrameCount = Number.isFinite(lowProxyThreshold)
        ? bodyToHeadProxy.filter(
          (value) => value / referenceBodyToHeadProxy < lowProxyThreshold,
        ).length
        : Number.POSITIVE_INFINITY;

      for (const [name, value] of [
        ["minHeightRatio", minimumHeightRatio],
        ["maxHeightRatio", maximumHeightRatio],
        ["minPixelAreaRatio", minimumAreaRatio],
        ["maxPixelAreaRatio", maximumAreaRatio],
        ["maxFrameHeightSpread", frameHeightSpread],
        ["maxFrameAreaSpread", frameAreaSpread],
      ]) {
        const limit = directionalLimits[name];
        if (!Number.isFinite(limit)) {
          errors.push(`directional movement limit ${name} is required`);
          continue;
        }
        const isMinimum = name.startsWith("min");
        if ((isMinimum && value < limit) || (!isMinimum && value > limit)) {
          errors.push(
            `${rowName} ${name} ${value.toFixed(3)} violates ${limit.toFixed(3)}`,
          );
        }
      }

      for (const [name, value, comparison] of [
        ["minMedianRelativeBodyToHeadProxy", medianRelativeBodyToHeadProxy, "minimum"],
        ["minPerFrameRelativeBodyToHeadProxy", minimumRelativeBodyToHeadProxy, "minimum"],
        ["maxMedianRelativeHeadProxyHeight", medianRelativeHeadProxyHeight, "maximum"],
        ["maxLowProxyFrames", lowProxyFrameCount, "maximum"],
      ]) {
        const limit = directionalLimits[name];
        if (!Number.isFinite(limit)) {
          errors.push(`directional movement limit ${name} is required`);
          continue;
        }
        const violates = comparison === "minimum" ? value < limit : value > limit;
        if (violates) {
          errors.push(`${rowName} ${name} ${value.toFixed(3)} violates ${limit.toFixed(3)}`);
        }
      }

      rowResults[rowName] = {
        medianBodyToHeadProxy: median(bodyToHeadProxy),
        medianHeadProxyHeight: median(headProxyHeights),
        minimumHeightRatio,
        maximumHeightRatio,
        minimumAreaRatio,
        maximumAreaRatio,
        frameHeightSpread,
        frameAreaSpread,
        minimumRelativeBodyToHeadProxy,
        medianRelativeBodyToHeadProxy,
        medianRelativeHeadProxyHeight,
        lowProxyFrameCount,
      };
    }

    if (rowResults.runningRight && rowResults.runningLeft) {
      const rightMedian = rowResults.runningRight.medianBodyToHeadProxy;
      const leftMedian = rowResults.runningLeft.medianBodyToHeadProxy;
      const medianBodyToHeadDelta =
        Math.abs(rightMedian - leftMedian) / Math.max(rightMedian, leftMedian);
      const maximumDelta = directionalLimits.maxDirectionalMedianBodyToHeadDelta;

      if (Number.isFinite(maximumDelta) && medianBodyToHeadDelta > maximumDelta) {
        errors.push(
          `running-left/right median body-to-head delta ${medianBodyToHeadDelta.toFixed(3)} `
          + `exceeds ${maximumDelta.toFixed(3)}`,
        );
      }
      metrics.directionalMedianBodyToHeadDelta = medianBodyToHeadDelta;
    }
    metrics.directionalMovement = rowResults;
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

  const unreviewed = validateProportionAudit(fixture({ review: { status: "pending" } }));
  if (unreviewed.ok || unreviewed.metrics?.bodyHeight !== 160
    || !unreviewed.errors.some((error) => error.includes("approved before public packaging"))) {
    throw new Error("pending reviews must report geometry without approving the artwork");
  }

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

  const consistentDirectionalMovement = validateProportionAudit(fixture({
    animationConsistency: {
      referenceHeight: 198,
      referencePixelArea: 10_000,
      directionalMovement: {
        proportionProxyMethod: "largest-body-component-and-upper-red-hair-proxy",
        referenceHeadProxyHeight: 33,
        referenceBodyToHeadProxy: 6,
        runningRight: {
          frameHeights: [176, 174, 177, 171, 179, 174, 177, 173],
          framePixelAreas: [9_100, 8_900, 8_850, 8_200, 8_500, 8_250, 8_100, 8_000],
          headProxyHeights: [31, 31, 32, 31, 31, 32, 31, 31],
          bodyToHeadProxy: [5.5, 5.4, 5.45, 5.3, 5.55, 5.35, 5.4, 5.3],
        },
        runningLeft: {
          frameHeights: [176, 172, 170, 167, 167, 168, 170, 168],
          framePixelAreas: [8_300, 8_000, 7_700, 7_500, 7_900, 7_850, 7_500, 8_250],
          headProxyHeights: [34, 34, 35, 34, 34, 35, 34, 34],
          bodyToHeadProxy: [5.2, 5.1, 5.0, 5.15, 5.2, 5.1, 5.0, 5.2],
        },
        limits: {
          minHeightRatio: 0.80,
          maxHeightRatio: 1.02,
          minPixelAreaRatio: 0.70,
          maxPixelAreaRatio: 1.0,
          maxFrameHeightSpread: 1.08,
          maxFrameAreaSpread: 1.2,
          minMedianRelativeBodyToHeadProxy: 0.82,
          minPerFrameRelativeBodyToHeadProxy: 0.68,
          maxMedianRelativeHeadProxyHeight: 1.18,
          lowProxyFrameThreshold: 0.80,
          maxLowProxyFrames: 1,
        },
      },
    },
  }));
  if (!consistentDirectionalMovement.ok) {
    throw new Error(
      `valid directional movement failed: ${consistentDirectionalMovement.errors.join("; ")}`,
    );
  }

  const chibiDirectionalMovement = validateProportionAudit(fixture({
    animationConsistency: {
      referenceHeight: 198,
      referencePixelArea: 10_000,
      directionalMovement: {
        proportionProxyMethod: "largest-body-component-and-upper-red-hair-proxy",
        referenceHeadProxyHeight: 33,
        referenceBodyToHeadProxy: 6,
        runningRight: {
          frameHeights: [190, 195, 188, 192, 190, 194, 189, 193],
          framePixelAreas: [9_400, 9_000, 8_500, 9_200, 8_800, 8_300, 8_000, 8_200],
          headProxyHeights: [44, 45, 46, 44, 45, 46, 45, 44],
          bodyToHeadProxy: [3.8, 3.9, 3.7, 3.8, 3.9, 3.7, 3.8, 3.9],
        },
        runningLeft: {
          frameHeights: [190, 194, 188, 191, 190, 193, 189, 192],
          framePixelAreas: [9_100, 8_800, 8_500, 8_900, 8_600, 8_300, 8_000, 8_200],
          headProxyHeights: [43, 44, 45, 43, 44, 45, 44, 43],
          bodyToHeadProxy: [3.9, 3.8, 3.7, 3.9, 3.8, 3.7, 3.8, 3.9],
        },
        limits: {
          minHeightRatio: 0.80,
          maxHeightRatio: 1.02,
          minPixelAreaRatio: 0.70,
          maxPixelAreaRatio: 1.0,
          maxFrameHeightSpread: 1.08,
          maxFrameAreaSpread: 1.2,
          minMedianRelativeBodyToHeadProxy: 0.82,
          minPerFrameRelativeBodyToHeadProxy: 0.68,
          maxMedianRelativeHeadProxyHeight: 1.18,
          lowProxyFrameThreshold: 0.80,
          maxLowProxyFrames: 1,
        },
      },
    },
  }));
  if (
    chibiDirectionalMovement.ok
    || !chibiDirectionalMovement.errors.some(
      (error) => error.includes("minMedianRelativeBodyToHeadProxy"),
    )
  ) {
    throw new Error("directional head/body regression was not rejected");
  }

  const asymmetricAdult = JSON.parse(fs.readFileSync(
    path.resolve(ROOT, "assets/public/pets/exusiai-new-covenant/proportion-audit.json"),
    "utf8",
  ));
  asymmetricAdult.animationConsistency.directionalMovement.runningLeft.bodyToHeadProxy = [
    5.3714, 5.1667, 5.3429, 5.1714, 5.3235, 5.3529, 5.5, 5.2,
  ];
  const asymmetricDirectionalMovement = validateProportionAudit(asymmetricAdult);
  if (
    asymmetricDirectionalMovement.ok
    || !asymmetricDirectionalMovement.errors.some(
      (error) => error.includes("running-left/right median body-to-head delta"),
    )
  ) {
    throw new Error("left/right directional anatomy divergence was not rejected");
  }

  const draft = validateProportionAudit({
    ...asymmetricAdult,
    review: { status: "pending", requiresAnimationConsistency: true },
  });
  if (draft.ok || !draft.errors.some((error) => error.includes("running-left/right median"))
    || !draft.errors.some((error) => error.includes("review.reviewedBy"))) {
    throw new Error("a missing review must not mask a directional anatomy regression");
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
