import { spawn } from "node:child_process";

const configured = process.env.APULUPIE_CODEX_PATH?.trim() || process.env.REMIEL_CODEX_PATH?.trim();
const candidates = configured ? [configured] : ["codex"];

function probe(command) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(command, ["--version"], { windowsHide: true, shell: false });
    } catch (error) {
      resolve({
        command,
        available: false,
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill(), 5000);
    child.stdout?.on("data", (chunk) => (stdout += chunk));
    child.stderr?.on("data", (chunk) => (stderr += chunk));
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ command, available: false, error: error.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ command, available: code === 0, code, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

let result;
for (const candidate of candidates) {
  result = await probe(candidate);
  if (result.available) break;
}

console.log(JSON.stringify({ mockModeAvailable: true, codex: result }, null, 2));
if (!result?.available) {
  console.warn("Codex CLI is unavailable; Codex features remain disabled and Mock mode is the supported fallback.");
  if (process.env.APULUPIE_REQUIRE_CODEX === "1") process.exitCode = 1;
}
