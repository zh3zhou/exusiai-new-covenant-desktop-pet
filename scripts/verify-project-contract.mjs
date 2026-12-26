import { access, readFile } from "node:fs/promises";
import { assertLocalFrontend } from "./embedded-frontend.mjs";

const required = [
  "AGENTS.md",
  "README.md",
  "PROJECT_CONTEXT.md",
  "docs/architecture.md",
  "docs/privacy.md",
  "packages/contracts/schemas/dialogue-response.schema.json"
];

for (const path of required) {
  await access(path).catch(() => {
    throw new Error(`Missing required project contract: ${path}`);
  });
}

const agents = await readFile("AGENTS.md", "utf8");
for (const invariant of ["state machine is the sole authority", "Windows Credential Manager", "pnpm verify"]) {
  if (!agents.includes(invariant)) {
    throw new Error(`AGENTS.md is missing invariant: ${invariant}`);
  }
}

const tauriConfig = JSON.parse(await readFile("apps/desktop/src-tauri/tauri.conf.json", "utf8"));
assertLocalFrontend(tauriConfig.build?.frontendDist);
const mainWindow = tauriConfig.app?.windows?.find((window) => window.label === "main");
if (
  !mainWindow
  || mainWindow.visible !== true
  || mainWindow.transparent !== true
  || mainWindow.decorations !== false
  || JSON.stringify(mainWindow.backgroundColor) !== "[0,0,0,0]"
) {
  throw new Error(
    "The main window must start visible but fully transparent and frameless so renderer IPC failure cannot hide the app.",
  );
}

const desktopHtml = await readFile("apps/desktop/index.html", "utf8");
if (!desktopHtml.includes("data-apulupie-critical-transparent")) {
  throw new Error("Desktop HTML is missing the pre-stylesheet transparent background guard.");
}

const nativeCommands = await readFile("apps/desktop/src-tauri/src/commands.rs", "utf8");
const nativeTray = await readFile("apps/desktop/src-tauri/src/tray.rs", "utf8");
const nativeLib = await readFile("apps/desktop/src-tauri/src/lib.rs", "utf8");
for (const [path, source] of [
  ["commands.rs", nativeCommands],
  ["tray.rs", nativeTray],
]) {
  if (/window_settings[\s\S]{0,260}set_dialogue_open\s*\(/.test(source)) {
    throw new Error(`${path} must not hold window_settings while resizing the native window.`);
  }
}
// The manual anchor is now recorded explicitly after manual movement. A raw
// Moved observer cannot distinguish delayed autonomous moves from manual ones.
if (nativeLib.includes("WindowEvent::Moved")) {
  throw new Error("Raw WindowEvent::Moved must not persist or lock the manual placement anchor.");
}
if (!nativeCommands.includes("record_manual_position(window)")
  || !nativeCommands.includes("window_motion::on_gui(window")) {
  throw new Error("Manual movement must use the GUI queue and explicitly record its placement anchor.");
}

console.log("Project contract: OK");
