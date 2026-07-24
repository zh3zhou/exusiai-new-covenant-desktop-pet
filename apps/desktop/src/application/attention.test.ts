import { describe, expect, it } from "vitest";

import { attentionItemForEvent } from "./attention";

describe("local task attention center", () => {
  it("records only user-relevant events from app-managed tasks", () => {
    const now = new Date("2026-07-19T00:00:00.000Z");
    expect(attentionItemForEvent({ type: "codex.turn.started" }, now)).toBeNull();
    expect(attentionItemForEvent({ type: "codex.requestUserInput" }, now)).toMatchObject({
      kind: "needs-input",
      label: "Codex 需要你的输入",
    });
    expect(attentionItemForEvent({ type: "codex.turn.completed", status: "completed" }, now))
      .toMatchObject({ kind: "ready" });
  });
});
