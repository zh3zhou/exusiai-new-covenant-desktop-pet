import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

import { validateModelResponse } from "../packages/contracts/src/model-response.ts";

const command = process.env.APULUPIE_CODEX_PATH?.trim() || process.env.REMIEL_CODEX_PATH?.trim();
if (!command) {
  console.error("APULUPIE_CODEX_PATH must point to a supported native codex executable.");
  process.exit(1);
}
if (process.env.APULUPIE_ALLOW_MODEL_CALL !== "1") {
  console.error(
    "This smoke test makes one external model call. Set APULUPIE_ALLOW_MODEL_CALL=1 to opt in.",
  );
  process.exit(1);
}

const REQUEST_TIMEOUT_MS = 15_000;
const TURN_TIMEOUT_MS = 180_000;
const isolatedCwd = await mkdtemp(join(tmpdir(), "apulupie-app-server-turn-"));
const supportedCodexVersion = extractSemver(
  await readFile(
    "apps/desktop/src-tauri/generated/app-server/supported-codex-version.txt",
    "utf8",
  ),
);
if (!supportedCodexVersion) {
  throw new Error("generated App Server protocol version is missing or unreadable");
}
const outputSchema = JSON.parse(
  await readFile("packages/contracts/schemas/dialogue-response.schema.json", "utf8"),
);
const child = spawn(command, ["app-server", "--listen", "stdio://"], {
  windowsHide: true,
  stdio: ["pipe", "pipe", "pipe"],
});
const pending = new Map();
const completedTurns = new Map();
const completionWaiters = new Map();
const finalMessages = new Map();
const tokenUsage = new Map();
let nextId = 1;
let stderr = "";
let protocolError;

child.stderr.setEncoding("utf8");
child.stderr.on("data", (chunk) => (stderr += chunk));
child.once("error", (error) => failAll(error));

const lines = createInterface({ input: child.stdout });
lines.on("line", (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch (error) {
    protocolError = new Error(
      `Codex emitted invalid JSONL: ${error instanceof Error ? error.message : String(error)}`,
    );
    failAll(protocolError);
    return;
  }

  if (message.method && message.id !== undefined) {
    declineServerRequest(message);
    return;
  }
  if (!message.method && message.id !== undefined) {
    settleRequest(message);
    return;
  }
  if (message.method) observeNotification(message.method, message.params ?? {});
});

function failAll(error) {
  for (const waiter of pending.values()) waiter.reject(error);
  pending.clear();
  for (const waiter of completionWaiters.values()) waiter.reject(error);
  completionWaiters.clear();
}

function settleRequest(message) {
  const waiter = pending.get(String(message.id));
  if (!waiter) return;
  pending.delete(String(message.id));
  if (message.error) {
    waiter.reject(new Error(message.error.message ?? "App Server error"));
  } else {
    waiter.resolve(message.result);
  }
}

function declineServerRequest(message) {
  let result;
  switch (message.method) {
    case "item/commandExecution/requestApproval":
    case "item/fileChange/requestApproval":
      result = { decision: "decline" };
      break;
    case "item/tool/requestUserInput":
      result = { answers: {} };
      break;
    case "mcpServer/elicitation/request":
      result = { action: "decline", content: null };
      break;
    default:
      write({
        id: message.id,
        error: { code: -32601, message: "unsupported by Apulupie real-turn verifier" },
      });
      return;
  }
  write({ id: message.id, result });
}

function observeNotification(method, params) {
  if (method === "item/completed" && params?.item?.type === "agentMessage") {
    const phase = params.item.phase;
    if (phase == null || phase === "final_answer") {
      finalMessages.set(params.turnId, params.item.text);
    }
    return;
  }
  if (method === "thread/tokenUsage/updated" && typeof params.turnId === "string") {
    tokenUsage.set(params.turnId, params.tokenUsage);
    return;
  }
  if (method !== "turn/completed") return;
  const turnId = params?.turn?.id;
  if (typeof turnId !== "string") return;
  completedTurns.set(turnId, params.turn);
  const waiter = completionWaiters.get(turnId);
  if (waiter) {
    completionWaiters.delete(turnId);
    waiter.resolve(params.turn);
  }
}

function write(message) {
  child.stdin.write(`${JSON.stringify(message)}\n`);
}

function extractSemver(value) {
  return String(value)
    .split(/[^0-9.]+/u)
    .find((candidate) => candidate.split(".").length >= 2 && /\d/u.test(candidate));
}

function send(method, params) {
  if (protocolError) return Promise.reject(protocolError);
  const id = nextId++;
  write({ method, id, params });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(String(id));
      reject(new Error(`${method} timed out`));
    }, REQUEST_TIMEOUT_MS);
    pending.set(String(id), {
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
  });
}

function waitForTurn(turnId) {
  const completed = completedTurns.get(turnId);
  if (completed) return Promise.resolve(completed);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      completionWaiters.delete(turnId);
      reject(new Error("turn/completed timed out"));
    }, TURN_TIMEOUT_MS);
    completionWaiters.set(turnId, {
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
  });
}

try {
  const initialized = await send("initialize", {
    clientInfo: {
      name: "apulupie_turn_verifier",
      title: "Apulupie real-turn verifier",
      version: "1.0.0-rc.1",
    },
  });
  write({ method: "initialized", params: {} });
  const actualCodexVersion = extractSemver(initialized?.userAgent);
  if (actualCodexVersion !== supportedCodexVersion) {
    throw new Error(
      `Codex CLI version ${actualCodexVersion ?? "unknown"} does not match generated protocol version ${supportedCodexVersion}`,
    );
  }

  const account = await send("account/read", { refreshToken: false });
  const models = await send("model/list", { limit: 20, includeHidden: false });
  const modelList = Array.isArray(models?.data) ? models.data : [];
  const defaultModel = modelList.find((model) => model?.isDefault) ?? modelList[0];
  const accountReady = account?.requiresOpenaiAuth === false || account?.account != null;
  if (!accountReady || !defaultModel?.model) {
    throw new Error("authenticated account or visible model unavailable");
  }

  const started = await send("thread/start", {
    model: defaultModel.model,
    cwd: isolatedCwd,
    approvalPolicy: "never",
    sandbox: "read-only",
    serviceName: "apulupie_turn_verifier",
    ephemeral: true,
  });
  const threadId = started?.thread?.id;
  if (typeof threadId !== "string" || threadId.length === 0) {
    throw new Error("thread/start did not return a thread id");
  }

  const turnStarted = await send("turn/start", {
    threadId,
    input: [
      {
        type: "text",
        text:
          "这是蕾缪乐桌宠的合成连接测试。不要调用工具、读取文件或使用桌面上下文。只输出符合 outputSchema 的 JSON：bubbleText 简短说明连接成功；emotion 为 calm；animationHint 为 idle；followUps 为空数组。不要输出形态字段或额外属性。",
        text_elements: [],
      },
    ],
    approvalPolicy: "never",
    sandboxPolicy: { type: "readOnly", networkAccess: false },
    outputSchema,
  });
  const turnId = turnStarted?.turn?.id;
  if (typeof turnId !== "string" || turnId.length === 0) {
    throw new Error("turn/start did not return a turn id");
  }

  const completed = await waitForTurn(turnId);
  if (completed?.status !== "completed") {
    const detail = completed?.error ? `: ${JSON.stringify(completed.error)}` : "";
    throw new Error(`Codex turn ended with status ${completed?.status ?? "unknown"}${detail}`);
  }
  const finalText = finalMessages.get(turnId);
  if (typeof finalText !== "string" || finalText.trim().length === 0) {
    throw new Error("completed turn did not contain a final agent message");
  }
  let parsed;
  try {
    parsed = JSON.parse(finalText.trim());
  } catch (error) {
    throw new Error(
      `final agent message was not JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const validation = validateModelResponse(parsed);
  if (!validation.ok) {
    throw new Error(`final model JSON failed the repository schema contract: ${validation.errors.join("; ")}`);
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        userAgent: initialized?.userAgent ?? null,
        supportedCodexVersion,
        accountReady,
        model: defaultModel.displayName ?? defaultModel.model,
        threadEphemeral: true,
        sandbox: "readOnly",
        networkAccess: false,
        turnStatus: completed.status,
        schemaValid: true,
        bubbleText: validation.value.bubbleText,
        tokenUsage: tokenUsage.get(turnId)?.last ?? null,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  if (stderr.trim()) console.error(stderr.trim().split(/\r?\n/)[0]);
  process.exitCode = 1;
} finally {
  lines.close();
  if (child.exitCode === null && child.signalCode === null) {
    const closed = new Promise((resolve) => child.once("close", resolve));
    child.kill();
    await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 5_000))]);
  }
  await rm(isolatedCwd, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
