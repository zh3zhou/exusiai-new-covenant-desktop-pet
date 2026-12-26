export const PET_FORMS = [
  "new-covenant-angel",
  "child-remiel",
  "apple-remiel",
] as const;

export type PetForm = (typeof PET_FORMS)[number];

export const FORM_STATES = [
  "NEW_COVENANT_ANGEL",
  "CHILD_REMIEL",
  "APPLE_REMIEL",
] as const;

export type FormState = (typeof FORM_STATES)[number];

export const FORM_STATE_BY_FORM: Readonly<Record<PetForm, FormState>> = {
  "new-covenant-angel": "NEW_COVENANT_ANGEL",
  "child-remiel": "CHILD_REMIEL",
  "apple-remiel": "APPLE_REMIEL",
};

export const PET_FORM_BY_STATE: Readonly<Record<FormState, PetForm>> = {
  NEW_COVENANT_ANGEL: "new-covenant-angel",
  CHILD_REMIEL: "child-remiel",
  APPLE_REMIEL: "apple-remiel",
};

export const ACTIVITY_STATES = [
  "BOOTING",
  "IDLE",
  "LISTENING",
  "THINKING",
  "WORKING",
  "REVIEWING",
  "WAITING_INPUT",
  "READY_UNREAD",
  "BLOCKED",
  "DRAGGING",
  "SLEEPING",
] as const;

export type ActivityState = (typeof ACTIVITY_STATES)[number];

export const PRESENCE_MODES = ["quiet", "balanced", "lively"] as const;
export type PresenceMode = (typeof PRESENCE_MODES)[number];

export const RITUALS = ["petting", "sharing", "playing"] as const;
export type Ritual = (typeof RITUALS)[number];
export const PRESENCE_STATES = ["settled", "hovering", "reacting", "celebrating", "dozing", ...RITUALS] as const;
export type PresenceState = (typeof PRESENCE_STATES)[number];

export const FOCUS_PHASES = ["idle", "focusing", "break", "paused", "completed"] as const;
export type FocusPhase = (typeof FOCUS_PHASES)[number];

export type DomainEventSource = "user" | "codex" | "desktop" | "system" | "mock";

export interface EventCorrelation {
  readonly threadId?: string;
  readonly turnId?: string;
  readonly itemId?: string;
}

export interface DomainEventEnvelope<TType extends string = string, TPayload = unknown> {
  readonly version: 1;
  readonly id: string;
  readonly occurredAt: string;
  readonly source: DomainEventSource;
  readonly type: TType;
  readonly correlation?: EventCorrelation;
  readonly payload: TPayload;
}

export type CodexWorkItemKind =
  | "commandExecution"
  | "fileChange"
  | "toolCall"
  | "review";

export type PetMachineEvent =
  | { readonly type: "user.form.select"; readonly form: PetForm }
  | { readonly type: "user.form.lock"; readonly locked: boolean }
  | {
      readonly type: "user.pet.drag";
      readonly phase: "start" | "move" | "end";
      readonly direction?: "left" | "right";
    }
  | { readonly type: "user.dialogue.submit"; readonly text: string }
  | { readonly type: "user.activity.open" }
  | { readonly type: "user.pet.activate" }
  | { readonly type: "user.pet.ritual"; readonly ritual: Ritual }
  | { readonly type: "user.pet.goodnight" }
  | { readonly type: "user.pet.hover.enter" }
  | { readonly type: "user.pet.hover.cancel" }
  | { readonly type: "user.presence.mode"; readonly mode: PresenceMode }
  | { readonly type: "presence.idle.nudge"; readonly action?: "waving" | "jumping" }
  | { readonly type: "renderer.presence.completed" }
  | { readonly type: "user.focus.start" }
  | { readonly type: "user.focus.pause" }
  | { readonly type: "user.focus.resume" }
  | { readonly type: "user.focus.reset" }
  | { readonly type: "focus.timer.elapsed"; readonly phase: "focusing" | "break" }
  | { readonly type: "codex.turn.started" }
  | { readonly type: "codex.turn.completed"; readonly status: "completed" | "failed" }
  | { readonly type: "codex.item.started"; readonly kind: CodexWorkItemKind }
  | { readonly type: "codex.item.completed"; readonly kind: CodexWorkItemKind }
  | { readonly type: "codex.approval.requested" }
  | { readonly type: "codex.approval.resolved" }
  | { readonly type: "codex.requestUserInput" }
  | { readonly type: "desktop.foreground.changed" }
  | { readonly type: "system.locked" }
  | { readonly type: "system.unlocked" }
  | { readonly type: "system.suspend" }
  | { readonly type: "system.resume" }
  | { readonly type: "renderer.animation.completed" };

export interface DesktopContextSnapshot {
  readonly foregroundProcess: string;
  readonly windowTitle?: string;
  readonly selectedUiText?: string;
  readonly screenshotRef?: string;
  readonly screenshotPreviewUrl?: string;
  readonly collectedAt: string;
  readonly consentId: string;
  readonly excludedFields: readonly string[];
  readonly expiresAt: string;
  readonly simulated?: boolean;
}

export type HostPetMachineEvent = Extract<
  PetMachineEvent,
  | { readonly type: `codex.${string}` }
  | { readonly type: `system.${string}` }
>;

export type HostBridgeEvent =
  | HostPetMachineEvent
  | { readonly type: "tray.form.select"; readonly form: PetForm }
  | { readonly type: "tray.form.lock.toggle" }
  | { readonly type: "tray.clickThrough.changed"; readonly enabled: boolean }
  | { readonly type: "tray.alwaysOnTop.changed"; readonly enabled: boolean }
  | { readonly type: "tray.dialogue.open" };

export type DesktopContextValidation =
  | { readonly ok: true; readonly value: DesktopContextSnapshot }
  | { readonly ok: false; readonly errors: readonly string[] };

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

export function validateDesktopContextSnapshot(
  input: unknown,
  now = new Date(),
): DesktopContextValidation {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, errors: ["context must be an object"] };
  }

  const value = input as Record<string, unknown>;
  const errors: string[] = [];
  if (!isNonEmptyString(value.foregroundProcess)) errors.push("foregroundProcess is required");
  if (!isOptionalString(value.windowTitle)) errors.push("windowTitle must be a string");
  if (!isOptionalString(value.selectedUiText)) errors.push("selectedUiText must be a string");
  if (!isOptionalString(value.screenshotRef)) errors.push("screenshotRef must be a string");
  if (!isOptionalString(value.screenshotPreviewUrl)) errors.push("screenshotPreviewUrl must be a string");
  if (!isNonEmptyString(value.consentId)) errors.push("consentId is required");
  if (!Array.isArray(value.excludedFields) || !value.excludedFields.every(isNonEmptyString)) {
    errors.push("excludedFields must be an array of strings");
  }
  for (const field of ["collectedAt", "expiresAt"] as const) {
    if (!isNonEmptyString(value[field]) || Number.isNaN(Date.parse(value[field]))) {
      errors.push(`${field} must be an ISO date`);
    }
  }
  if (isNonEmptyString(value.expiresAt) && Date.parse(value.expiresAt) <= now.getTime()) {
    errors.push("context has expired");
  }
  if (value.screenshotRef !== undefined && !isNonEmptyString(value.screenshotPreviewUrl)) {
    errors.push("screenshot preview is required before consent");
  }
  if (value.simulated !== undefined && typeof value.simulated !== "boolean") {
    errors.push("simulated must be a boolean");
  }

  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, value: input as DesktopContextSnapshot };
}

const CODEX_WORK_ITEM_KINDS = new Set<CodexWorkItemKind>([
  "commandExecution",
  "fileChange",
  "toolCall",
  "review",
]);

export function parseHostPetMachineEvent(input: unknown): HostPetMachineEvent | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const event = input as Record<string, unknown>;
  switch (event.type) {
    case "system.locked":
    case "system.unlocked":
    case "system.suspend":
    case "system.resume":
    case "codex.turn.started":
    case "codex.approval.requested":
    case "codex.approval.resolved":
    case "codex.requestUserInput":
      return { type: event.type };
    case "codex.turn.completed":
      return event.status === "completed" || event.status === "failed"
        ? { type: event.type, status: event.status }
        : null;
    case "codex.item.started":
    case "codex.item.completed":
      return typeof event.kind === "string" && CODEX_WORK_ITEM_KINDS.has(event.kind as CodexWorkItemKind)
        ? { type: event.type, kind: event.kind as CodexWorkItemKind }
        : null;
    default:
      return null;
  }
}

export function parseHostTrayAction(input: unknown): HostBridgeEvent | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const action = input as Record<string, unknown>;
  switch (action.action) {
    case "select-form":
      return isPetForm(action.form) ? { type: "tray.form.select", form: action.form } : null;
    case "toggle-form-lock":
      return { type: "tray.form.lock.toggle" };
    case "click-through-changed":
      return typeof action.enabled === "boolean"
        ? { type: "tray.clickThrough.changed", enabled: action.enabled }
        : null;
    case "always-on-top-changed":
      return typeof action.enabled === "boolean"
        ? { type: "tray.alwaysOnTop.changed", enabled: action.enabled }
        : null;
    case "open-dialogue":
      return { type: "tray.dialogue.open" };
    default:
      return null;
  }
}

export function isPetForm(value: unknown): value is PetForm {
  return typeof value === "string" && (PET_FORMS as readonly string[]).includes(value);
}

export function isActivityState(value: unknown): value is ActivityState {
  return typeof value === "string" && (ACTIVITY_STATES as readonly string[]).includes(value);
}
