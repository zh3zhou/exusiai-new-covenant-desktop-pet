import { spawnSync } from "node:child_process";

const manifest = "apps/desktop/src-tauri/Cargo.toml";
const cargo = spawnSync("cargo", ["--version"], { encoding: "utf8", windowsHide: true });

if (cargo.error?.code === "ENOENT") {
  console.error("Rust verification: FAILED (Cargo is not installed; native completion remains blocked).");
  process.exit(1);
}
if (cargo.status !== 0) {
  throw new Error(`Cargo probe failed: ${cargo.stderr || cargo.error?.message || "unknown error"}`);
}

const commands = [
  ["fmt", "--manifest-path", manifest, "--check"],
  ["test", "--manifest-path", manifest],
  ["clippy", "--manifest-path", manifest, "--all-targets", "--", "-D", "warnings"],
];

for (const args of commands) {
  const result = spawnSync("cargo", args, { stdio: "inherit", windowsHide: true });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log("Rust verification: OK");
