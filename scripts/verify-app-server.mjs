import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const command = process.env.APULUPIE_CODEX_PATH?.trim() || process.env.REMIEL_CODEX_PATH?.trim();
if (!command) {
  console.error("APULUPIE_CODEX_PATH must point to a supported native codex executable.");
  process.exit(1);
}

const supportedCodexVersion = extractSemver(
  await readFile(
    "apps/desktop/src-tauri/generated/app-server/supported-codex-version.txt",
    "utf8",
  ),
);
const isolatedCwd = await mkdtemp(join(tmpdir(), "apulupie-app-server-probe-"));
const child = spawn(command, ["app-server", "--listen", "stdio://"], {
  windowsHide: true,
  stdio: ["pipe", "pipe", "pipe"],
});
const pending = new Map();
let nextId = 1;
let stderr = "";
child.stderr.setEncoding("utf8");
child.stderr.on("data", (chunk) => (stderr += chunk));
child.once("error", (error) => {
  for (const waiter of pending.values()) waiter.reject(error);
  pending.clear();
});

const lines = createInterface({ input: child.stdout });
lines.on("line", (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  if (message.id === undefined) return;
  const waiter = pending.get(String(message.id));
  if (!waiter) return;
  pending.delete(String(message.id));
  if (message.error) waiter.reject(new Error(message.error.message ?? "App Server error"));
  else waiter.resolve(message.result);
});

function send(method, params) {
  const id = nextId++;
  child.stdin.write(`${JSON.stringify({ method, id, params })}\n`);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(String(id));
      reject(new Error(`${method} timed out`));
    }, 15_000);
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

function extractSemver(value) {
  return String(value)
    .split(/[^0-9.]+/u)
    .find((candidate) => candidate.split(".").length >= 2 && /\d/u.test(candidate));
}

try {
  const initialized = await send("initialize", {
    clientInfo: { name: "apulupie_verifier", title: "Apulupie verifier", version: "1.0.0-rc.1" },
  });
  child.stdin.write(`${JSON.stringify({ method: "initialized" })}\n`);
  const actualCodexVersion = extractSemver(initialized?.userAgent);
  if (!supportedCodexVersion || actualCodexVersion !== supportedCodexVersion) {
    throw new Error(
      `Codex CLI version ${actualCodexVersion ?? "unknown"} does not match generated protocol version ${supportedCodexVersion ?? "unverified"}`,
    );
  }
  const account = await send("account/read", { refreshToken: false });
  const models = await send("model/list", { limit: 20, includeHidden: false });
  const modelList = Array.isArray(models?.data) ? models.data : [];
  const defaultModel = modelList.find((model) => model?.isDefault) ?? modelList[0];
  const accountReady = account?.requiresOpenaiAuth === false || account?.account != null;
  if (!accountReady || !defaultModel?.model) throw new Error("authenticated account or visible model unavailable");

  // thread/start validates session plumbing. This probe deliberately never sends turn/start,
  // so it does not submit text to a model or create model usage. A freshly started thread has
  // no persisted rollout until its first turn, therefore thread/resume cannot be probed here
  // without making the external model call that this diagnostic is designed to avoid.
  const started = await send("thread/start", {
    model: defaultModel.model,
    cwd: isolatedCwd,
    approvalPolicy: "never",
    sandbox: "read-only",
    serviceName: "apulupie_verifier",
    ephemeral: true,
  });
  const threadId = started?.thread?.id;
  if (typeof threadId !== "string" || threadId.length === 0) {
    throw new Error("thread/start did not return a thread id");
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        userAgent: initialized?.userAgent ?? null,
        supportedCodexVersion,
        accountReady,
        visibleModels: modelList.length,
        defaultModel: defaultModel.displayName ?? defaultModel.model,
        isolatedCwd,
        threadStartReady: true,
        threadResumeProbe: "not-run: a rollout exists only after a real turn",
        turnStarted: false,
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
