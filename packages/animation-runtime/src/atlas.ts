export const CODEX_V2_ATLAS = {
  spriteVersionNumber: 2,
  width: 1536,
  height: 2288,
  cellWidth: 192,
  cellHeight: 208,
  columns: 8,
  rows: 11,
} as const;

export const STANDARD_ANIMATION_ROWS = {
  idle: 0,
  "running-right": 1,
  "running-left": 2,
  waving: 3,
  jumping: 4,
  failed: 5,
  waiting: 6,
  running: 7,
  review: 8,
} as const;

export type StandardAnimationClip = keyof typeof STANDARD_ANIMATION_ROWS;

export const LOOK_ANGLES = [
  "000",
  "022.5",
  "045",
  "067.5",
  "090",
  "112.5",
  "135",
  "157.5",
  "180",
  "202.5",
  "225",
  "247.5",
  "270",
  "292.5",
  "315",
  "337.5",
] as const;

export type LookAngle = (typeof LOOK_ANGLES)[number];
export type LookAnimationClip = `look-${LookAngle}`;
export type AnimationClip = StandardAnimationClip | LookAnimationClip;

export const ANIMATION_CLIPS: readonly AnimationClip[] = [
  ...Object.keys(STANDARD_ANIMATION_ROWS) as StandardAnimationClip[],
  ...LOOK_ANGLES.map((angle) => `look-${angle}` as const),
];

export interface FrameRect {
  readonly x: number;
  readonly y: number;
  readonly width: 192;
  readonly height: 208;
}

export function isAnimationClip(value: unknown): value is AnimationClip {
  return typeof value === "string" && (ANIMATION_CLIPS as readonly string[]).includes(value);
}

function isLookAnimationClip(clip: AnimationClip): clip is LookAnimationClip {
  return clip.startsWith("look-");
}

export function getClipFrameRects(clip: AnimationClip): readonly FrameRect[] {
  if (isLookAnimationClip(clip)) {
    const angle = clip.slice(5) as LookAngle;
    const index = LOOK_ANGLES.indexOf(angle);
    if (index < 0) {
      throw new Error(`Unknown look angle: ${angle}`);
    }
    const row = index < 8 ? 9 : 10;
    const column = index % 8;
    return [frameRect(row, column)];
  }

  const row = STANDARD_ANIMATION_ROWS[clip];
  return Array.from({ length: CODEX_V2_ATLAS.columns }, (_, column) => frameRect(row, column));
}

function frameRect(row: number, column: number): FrameRect {
  return {
    x: column * CODEX_V2_ATLAS.cellWidth,
    y: row * CODEX_V2_ATLAS.cellHeight,
    width: CODEX_V2_ATLAS.cellWidth,
    height: CODEX_V2_ATLAS.cellHeight,
  };
}

export interface CodexV2PetManifest {
  readonly id: string;
  readonly displayName: string;
  readonly description: string;
  readonly spriteVersionNumber: 2;
  readonly spritesheetPath: string;
}

export function isCodexV2PetManifest(value: unknown): value is CodexV2PetManifest {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const manifest = value as Record<string, unknown>;
  return (
    typeof manifest.id === "string" &&
    manifest.id.length > 0 &&
    typeof manifest.displayName === "string" &&
    manifest.displayName.length > 0 &&
    typeof manifest.description === "string" &&
    manifest.spriteVersionNumber === 2 &&
    typeof manifest.spritesheetPath === "string" &&
    manifest.spritesheetPath.length > 0
  );
}
