import path from "node:path";

/** Respect the same explicit Cargo target override used by the actual build. */
export function nativeTargetRoot(cwd = process.cwd(), target = process.env.CARGO_TARGET_DIR) {
  return path.resolve(cwd, target || "apps/desktop/src-tauri/target");
}
