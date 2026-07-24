import type { PetForm } from "@apulupie/contracts";

export interface CharacterPromptDefinition {
  readonly form: PetForm;
  readonly displayName: string;
  readonly purpose: string;
  readonly systemPrompt: string;
}
