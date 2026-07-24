import type { ModelResponse, PetForm } from "@apulupie/contracts";

export type MockIntent = "empty" | "failure" | "review" | "completion" | "question" | "general";

const FAILURE_TERMS = ["失败", "报错", "错误", "不工作", "fail", "error", "broken"];
const REVIEW_TERMS = ["检查", "审查", "复核", "review", "看看"];
const COMPLETION_TERMS = ["完成", "好了", "谢谢", "done", "thanks", "thank you"];

export function classifyMockIntent(message: string): MockIntent {
  const normalized = message.trim().toLowerCase();
  if (normalized.length === 0) return "empty";
  if (FAILURE_TERMS.some((term) => normalized.includes(term))) return "failure";
  if (REVIEW_TERMS.some((term) => normalized.includes(term))) return "review";
  if (COMPLETION_TERMS.some((term) => normalized.includes(term))) return "completion";
  if (/[?？]$/.test(normalized) || /^(怎么|如何|为什么|what|how|why)\b/.test(normalized)) {
    return "question";
  }
  return "general";
}

export interface MockDialogueInput {
  readonly form: PetForm;
  readonly message: string;
}

/** A local-only, deterministic fallback. It never echoes untrusted desktop text. */
export function createMockResponse(input: MockDialogueInput): ModelResponse {
  const intent = classifyMockIntent(input.message);
  return RESPONSE_TABLE[input.form][intent];
}

export const SAFE_INVALID_OUTPUT_FALLBACK: ModelResponse = Object.freeze({
  schemaVersion: 1,
  bubbleText: "这次回复没有通过安全校验，我先保留在本地 Mock 模式。",
  detailText: null,
  emotion: "concerned",
  animationHint: "failed",
  followUps: Object.freeze(["重试", "继续使用 Mock"]),
});

type ResponseTable = Readonly<Record<PetForm, Readonly<Record<MockIntent, ModelResponse>>>>;

const RESPONSE_TABLE: ResponseTable = {
  "new-covenant-angel": {
    empty: response("请告诉我现在要处理什么。", "calm", "waiting", ["查看可用功能"]),
    failure: response(
      "我已记下故障描述。当前是本地 Mock，不会执行命令；接入 Codex 后可继续诊断。",
      "concerned",
      "failed",
      ["整理复现步骤", "继续描述错误"],
    ),
    review: response(
      "可以先明确审查范围和验收标准；当前 Mock 不会读取或修改文件。",
      "focused",
      "review",
      ["列出审查范围", "切换 Codex 模式"],
    ),
    completion: response("收到。当前事项可以先标记为已确认。", "pleased", "waving", []),
    question: response(
      "当前运行在本地 Mock：桌宠交互可用，但不会调用模型、读取文件或观察屏幕。",
      "focused",
      "idle",
      ["查看 Codex 状态", "继续提问"],
    ),
    general: response(
      "请求已在本地收到。启用 Codex 后，我会把它交给当前形态的独立任务处理。",
      "focused",
      "running",
      ["查看 Codex 状态"],
    ),
  },
  "child-remiel": {
    empty: response("想探索什么？给我一个问题或小目标就好。", "curious", "waiting", ["给我一个起点"]),
    failure: response(
      "这个问题值得拆小一点。Mock 模式不会动文件，我们可以先整理现象和复现步骤。",
      "concerned",
      "failed",
      ["整理现象", "列出复现步骤"],
    ),
    review: response(
      "我们可以先定三个观察点：目标、证据和可能遗漏。现在仍是只读的本地 Mock。",
      "curious",
      "review",
      ["定义目标", "列出检查点"],
    ),
    completion: response("好耶，先把这次进展记住。", "pleased", "jumping", ["想想下一步"]),
    question: response(
      "我现在是本地 Mock，所以会给出安全的示例回应；接入 Codex 后才能真正分析任务上下文。",
      "curious",
      "idle",
      ["继续探索", "查看 Codex 状态"],
    ),
    general: response(
      "我记下这个方向了。可以把它变成一个更小、能验证的问题。",
      "curious",
      "running",
      ["帮我拆成小问题", "列出可能方向"],
    ),
  },
  "apple-remiel": {
    empty: response("我在。", "sleepy", "idle", []),
    failure: response("这里有一个未解决的问题；当前 Mock 不会执行任何操作。", "concerned", "failed", []),
    review: response("需要复核时再叫我；现在保持本地待机。", "calm", "review", []),
    completion: response("收到。", "pleased", "waving", []),
    question: response("当前是本地 Mock，不会连接模型或读取桌面内容。", "calm", "idle", []),
    general: response("记下了。", "calm", "idle", []),
  },
};

function response(
  bubbleText: string,
  emotion: ModelResponse["emotion"],
  animationHint: ModelResponse["animationHint"],
  followUps: readonly string[],
): ModelResponse {
  return Object.freeze({
    schemaVersion: 1,
    bubbleText,
    detailText: null,
    emotion,
    animationHint,
    followUps: Object.freeze([...followUps]),
  });
}
