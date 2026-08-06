import assert from "node:assert/strict";
import { test } from "node:test";
import { creatorPromptReleaseArtifacts, verifyCreatorPromptContract } from "./creator-prompt-contract.mjs";

test("shared creator prompts satisfy the portable, skill-first, and evidence contracts", async () => {
  const result = await verifyCreatorPromptContract();
  assert.deepEqual(Object.keys(result).sort(), ["checklist", "portable", "quick"]);
  for (const artifact of Object.values(result)) {
    assert.ok(artifact.bytes > 1_000);
  }
});

test("release artifact names preserve the complete, quick, and checklist downloads", () => {
  assert.deepEqual(
    creatorPromptReleaseArtifacts.map((artifact) => artifact.target),
    [
      "CREATE-YOUR-OWN-CODEX-PET.zh-CN.md",
      "QUICKSTART-HATCH-PET.zh-CN.md",
      "CODEX-PET-ACCEPTANCE-CHECKLIST.zh-CN.md",
    ],
  );
});
