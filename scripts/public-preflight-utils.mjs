import { spawnSync } from "node:child_process";
import path from "node:path";

export const SENSITIVE_IGNORED_DIRECTORIES = [
  "work",
  "assets/local-private",
  "apps/desktop/public/pets-private",
  "apps/desktop/public/pets",
];

export function findUnignoredSensitiveDirectories(root, directories = SENSITIVE_IGNORED_DIRECTORIES) {
  const findings = [];
  for (const directory of directories) {
    const probe = path.join(directory, ".apulupie-public-preflight-probe");
    const result = spawnSync(
      "git",
      ["check-ignore", "--no-index", "--quiet", "--", probe],
      { cwd: root, encoding: "utf8" },
    );
    if (result.status !== 0) findings.push(directory.split(path.sep).join("/"));
  }
  return findings;
}
