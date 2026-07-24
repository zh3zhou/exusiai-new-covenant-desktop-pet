import type { HostBridgeEvent } from "@apulupie/contracts";

export type AttentionKind = "needs-input" | "blocked" | "ready";

export interface AttentionItem {
  readonly id: string;
  readonly kind: AttentionKind;
  readonly label: string;
  readonly createdAt: string;
}

export function attentionItemForEvent(
  event: HostBridgeEvent,
  now = new Date(),
): AttentionItem | null {
  const common = { id: `${now.getTime()}-${event.type}`, createdAt: now.toISOString() };
  switch (event.type) {
    case "codex.approval.requested":
    case "codex.requestUserInput":
      return { ...common, kind: "needs-input", label: "Codex 需要你的输入" };
    case "codex.turn.completed":
      return event.status === "failed"
        ? { ...common, kind: "blocked", label: "本应用任务运行失败" }
        : { ...common, kind: "ready", label: "本应用任务已完成" };
    default:
      return null;
  }
}
