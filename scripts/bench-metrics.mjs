export function percentile(values, fraction) {
  if (!Array.isArray(values) || values.length === 0) throw new Error("percentile requires samples");
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil(sorted.length * fraction) - 1);
  return sorted[index];
}

export function summarizeIdleSamples(samples) {
  if (!Array.isArray(samples) || samples.length === 0) throw new Error("idle benchmark produced no samples");
  const cpu = samples.map((sample) => Number(sample.cpuPercent));
  if (cpu.some((value) => !Number.isFinite(value) || value < 0)) throw new Error("idle benchmark produced invalid CPU data");
  const averageCpuPercent = cpu.reduce((sum, value) => sum + value, 0) / cpu.length;
  return {
    samples: samples.length,
    seconds: samples.length,
    averageCpuPercent: Number(averageCpuPercent.toFixed(3)),
    p95CpuPercent: Number(percentile(cpu, 0.95).toFixed(3)),
    averageWorkingSetMiB: Number((samples.reduce((sum, sample) => sum + Number(sample.workingSetMiB), 0) / samples.length).toFixed(1)),
    peakWorkingSetMiB: Number(Math.max(...samples.map((sample) => Number(sample.workingSetMiB))).toFixed(1)),
  };
}
