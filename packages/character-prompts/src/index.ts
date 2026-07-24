import type { PetForm } from "@apulupie/contracts";

import { APPLE_REMIEL_PROMPT } from "./apple-remiel";
import { CHILD_REMIEL_PROMPT } from "./child-remiel";
import { NEW_COVENANT_ANGEL_PROMPT } from "./new-covenant-angel";
import type { CharacterPromptDefinition } from "./types";

export * from "./apple-remiel";
export * from "./child-remiel";
export * from "./new-covenant-angel";
export * from "./shared";
export * from "./types";

export const CHARACTER_PROMPTS: Readonly<Record<PetForm, CharacterPromptDefinition>> = {
  "new-covenant-angel": NEW_COVENANT_ANGEL_PROMPT,
  "child-remiel": CHILD_REMIEL_PROMPT,
  "apple-remiel": APPLE_REMIEL_PROMPT,
};

export function getCharacterPrompt(form: PetForm): CharacterPromptDefinition {
  return CHARACTER_PROMPTS[form];
}
