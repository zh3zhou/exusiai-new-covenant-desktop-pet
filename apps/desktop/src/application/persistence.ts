import { PET_FORMS, PRESENCE_MODES, type PetForm, type PresenceMode } from "@apulupie/contracts";
import { normalizeFocusMinutes } from "./focusTimer";

const STORAGE_KEY = "remiel-companion.preferences.v1";

export interface PersistedPreferences {
  form: PetForm;
  formLocked: boolean;
  alwaysOnTop: boolean;
  presenceMode: PresenceMode;
  focusWorkMinutes: number;
  focusBreakMinutes: number;
  notificationsEnabled: boolean;
  focusBadge?: boolean;
  reducedMotion?: boolean;
  wanderEnabled?: boolean;
}

export function loadPreferences(storage: Pick<Storage, "getItem"> = window.localStorage): Partial<PersistedPreferences> {
  try {
    const value = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null") as Partial<PersistedPreferences> | null;
    if (!value || typeof value !== "object") return {};
    return {
      ...(PET_FORMS.includes(value.form as PetForm) ? { form: value.form as PetForm } : {}),
      ...(typeof value.formLocked === "boolean" ? { formLocked: value.formLocked } : {}),
      ...(typeof value.alwaysOnTop === "boolean" ? { alwaysOnTop: value.alwaysOnTop } : {}),
      ...(PRESENCE_MODES.includes(value.presenceMode as PresenceMode)
        ? { presenceMode: value.presenceMode as PresenceMode }
        : {}),
      ...(typeof value.focusWorkMinutes === "number"
        ? { focusWorkMinutes: normalizeFocusMinutes(value.focusWorkMinutes, 25) }
        : {}),
      ...(typeof value.focusBreakMinutes === "number"
        ? { focusBreakMinutes: normalizeFocusMinutes(value.focusBreakMinutes, 5) }
        : {}),
      ...(typeof value.notificationsEnabled === "boolean"
        ? { notificationsEnabled: value.notificationsEnabled }
        : {}),
      ...(typeof value.focusBadge === "boolean" ? { focusBadge: value.focusBadge } : {}),
      ...(typeof value.reducedMotion === "boolean" ? { reducedMotion: value.reducedMotion } : {}),
      ...(typeof value.wanderEnabled === "boolean" ? { wanderEnabled: value.wanderEnabled } : {}),
    };
  } catch {
    return {};
  }
}

export function savePreferences(
  state: PersistedPreferences,
  storage: Pick<Storage, "setItem"> = window.localStorage,
): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // A full/locked WebView store must not take down the offline pet.
  }
}
