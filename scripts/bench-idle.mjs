import { spawnSync } from "node:child_process";
import { summarizeIdleSamples } from "./bench-metrics.mjs";

const pid = Number(process.env.APULUPIE_PID);
const seconds = Number(process.env.APULUPIE_BENCH_SECONDS ?? 600);
const enforceAppleTargets = process.env.APULUPIE_BENCH_ENFORCE === "1";
if (!Number.isInteger(pid) || pid <= 0) {
  throw new Error("Set APULUPIE_PID to a running Apulupie process before measuring idle CPU.");
}
if (!Number.isFinite(seconds) || seconds < 2) throw new Error("APULUPIE_BENCH_SECONDS must be at least 2.");

const command = [
  `$duration = ${seconds}`,
  "$cores = [Environment]::ProcessorCount",
  "$samples = @()",
  `$previous = (Get-Process -Id ${pid}).CPU`,
  "for ($i = 0; $i -lt $duration; $i++) { Start-Sleep -Seconds 1; $process = Get-Process -Id " + pid + "; $current = $process.CPU; $percent = (($current - $previous) / $cores) * 100; $previous = $current; $samples += [pscustomobject]@{ cpuPercent=[math]::Max(0,[math]::Round($percent,3)); workingSetMiB=[math]::Round($process.WorkingSet64/1MB,1) } }",
  "$samples | ConvertTo-Json -Compress"
].join("; ");

const result = spawnSync("powershell", ["-NoProfile", "-Command", command], { encoding: "utf8" });
if (result.status !== 0) throw new Error(result.stderr || "Idle benchmark failed");
const parsed = JSON.parse(result.stdout.trim());
const samples = Array.isArray(parsed) ? parsed : [parsed];
const summary = { pid, target: "apulupie-idle", ...summarizeIdleSamples(samples) };
summary.targets = { averageCpuPercentBelow: 1, p95CpuPercentBelow: 2 };
summary.passedTargets = summary.averageCpuPercent < 1 && summary.p95CpuPercent < 2;
console.log(JSON.stringify(summary));
if (enforceAppleTargets && !summary.passedTargets) process.exitCode = 1;
