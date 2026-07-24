import assert from "node:assert/strict";
import { test } from "node:test";
import { percentile, summarizeIdleSamples } from "./bench-metrics.mjs";

test("nearest-rank P95 does not hide a late CPU spike", () => {
  const values = Array.from({ length: 20 }, (_, index) => index === 18 ? 1.8 : index === 19 ? 8 : 0.4);
  assert.equal(percentile(values, 0.95), 1.8);
});

test("idle summary reports average, P95, and memory", () => {
  const summary = summarizeIdleSamples([
    { cpuPercent: 0.5, workingSetMiB: 80 },
    { cpuPercent: 1.5, workingSetMiB: 82 },
  ]);
  assert.deepEqual(summary, {
    samples: 2,
    seconds: 2,
    averageCpuPercent: 1,
    p95CpuPercent: 1.5,
    averageWorkingSetMiB: 81,
    peakWorkingSetMiB: 82,
  });
});
