export const MODEL_EMOTIONS = [
  "calm",
  "focused",
  "curious",
  "pleased",
  "concerned",
  "sleepy",
] as const;

export type ModelEmotion = (typeof MODEL_EMOTIONS)[number];

export const MODEL_ANIMATION_HINTS = [
  "idle",
  "waving",
  "jumping",
  "failed",
  "waiting",
  "running",
  "review",
] as const;

export type ModelAnimationHint = (typeof MODEL_ANIMATION_HINTS)[number];

export interface ModelResponse {
  readonly schemaVersion: 1;
  readonly bubbleText: string;
  readonly detailText: string | null;
  readonly emotion: ModelEmotion;
  readonly animationHint: ModelAnimationHint;
  readonly followUps: readonly string[];
}

export interface ModelResponseValidation {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly value?: ModelResponse;
}

export const MODEL_RESPONSE_KEYS = [
  "schemaVersion",
  "bubbleText",
  "detailText",
  "emotion",
  "animationHint",
  "followUps",
] as const;

const REQUIRED_KEYS = [
  "schemaVersion",
  "bubbleText",
  "detailText",
  "emotion",
  "animationHint",
  "followUps",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBoundedString(value: unknown, minimum: number, maximum: number): value is string {
  if (typeof value !== "string") return false;
  // JSON Schema maxLength is measured in Unicode code points, while JS
  // String.length counts UTF-16 code units. Keep the renderer boundary aligned
  // with the Rust/jsonschema trust boundary for astral characters such as emoji.
  const codePointLength = Array.from(value).length;
  return codePointLength >= minimum && codePointLength <= maximum;
}

/**
 * Mirrors the repository JSON Schema at the renderer boundary without coercion.
 * Rust remains the authoritative trust boundary for model output.
 */
export function validateModelResponse(value: unknown): ModelResponseValidation {
  if (!isRecord(value)) {
    return { ok: false, errors: ["response must be an object"] };
  }

  const errors: string[] = [];
  const allowedKeys = new Set<string>(MODEL_RESPONSE_KEYS);
  const unknownKeys = Object.keys(value).filter((key) => !allowedKeys.has(key));
  if (unknownKeys.length > 0) {
    errors.push(`unknown properties: ${unknownKeys.sort().join(", ")}`);
  }

  for (const key of REQUIRED_KEYS) {
    if (!Object.hasOwn(value, key)) {
      errors.push(`missing required property: ${key}`);
    }
  }

  if (value.schemaVersion !== 1) {
    errors.push("schemaVersion must be 1");
  }
  if (!isBoundedString(value.bubbleText, 1, 240)) {
    errors.push("bubbleText must contain 1-240 characters");
  }
  if (value.detailText !== null && !isBoundedString(value.detailText, 0, 6000)) {
    errors.push("detailText must be null or at most 6000 characters");
  }
  if (!(MODEL_EMOTIONS as readonly unknown[]).includes(value.emotion)) {
    errors.push("emotion is not allowed");
  }
  if (!(MODEL_ANIMATION_HINTS as readonly unknown[]).includes(value.animationHint)) {
    errors.push("animationHint is not allowed");
  }
  if (!Array.isArray(value.followUps) || value.followUps.length > 3) {
    errors.push("followUps must be an array with at most 3 items");
  } else if (value.followUps.some((item) => !isBoundedString(item, 1, 48))) {
    errors.push("each follow-up must contain 1-48 characters");
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, errors: [], value: value as unknown as ModelResponse };
}

export function isModelResponse(value: unknown): value is ModelResponse {
  return validateModelResponse(value).ok;
}
