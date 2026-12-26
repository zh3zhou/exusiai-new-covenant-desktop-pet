import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { assertLocalFrontend, assertEmbeddedKeys } from "./embedded-frontend.mjs";

test("rejects external and drive-letter Tauri frontends, including local Windows URLs", () => {
  for (const value of ["C:/temp/dist", "D:\\temp\\dist", "//host/path", "/root", "http://localhost:1420", null, ""]) {
    assert.throws(() => assertLocalFrontend(value), /relative/);
  }
  assert.doesNotThrow(() => assertLocalFrontend("../dist"));
});

test("requires a linked renderer and all three pet keys, not just an EXE", () => {
  const slugs = ["alpha", "beta", "gamma"];
  const html = '<script src="/assets/index-fresh.js"></script><link href="/assets/style.css">';
  const keys = ["/index.html", "/assets/index-fresh.js", "/assets/style.css", ...slugs.map(s => "/pets/" + s + "/spritesheet.webp")];
  const fixture = keys => Buffer.from(keys.join("\0"));
  assert.doesNotThrow(() => assertEmbeddedKeys(fixture(keys), html, slugs));
  for (const key of keys) {
    assert.throws(() => assertEmbeddedKeys(fixture(keys.filter(k => k !== key)), html, slugs), /missing embedded asset key/);
  }
  assert.throws(() => assertEmbeddedKeys(fixture(keys), html.replace("fresh","newer"), slugs), /newer/);
  assert.throws(() => assertEmbeddedKeys(fixture(keys), "<html></html>", slugs), /missing a local/);
});

function normalizeNewlines(source) {
  return source.replace(/\r\n?/g, "\n");
}

test("production CSP excludes development loopback while devCsp permits Vite", async () => {
  const config = JSON.parse(await readFile("apps/desktop/src-tauri/tauri.conf.json", "utf8"));
  const { csp, devCsp } = config.app.security;
  assert.ok(!csp.includes("localhost:1420"));
  assert.ok(!csp.includes("ws://"));
  assert.match(devCsp, /http:\/\/localhost:1420/);
  assert.match(devCsp, /ws:\/\/localhost:1420/);
});

test("draft release provisions the pinned Web-pet image dependency before building", async () => {
  const workflow = await readFile(".github/workflows/release.yml", "utf8");
  const setupPython = workflow.indexOf("actions/setup-python@v5");
  const installPillow = workflow.indexOf("Pillow==12.2.0");
  const buildRelease = workflow.indexOf("pnpm build:windows:public");
  assert.ok(setupPython >= 0, "release workflow must provision Python");
  assert.ok(installPillow > setupPython, "release workflow must install pinned Pillow after Python");
  assert.ok(buildRelease > installPillow, "release build must run after Pillow is available");
});

test("Windows startup avoids cursor IPC before WebView2 is ready", async () => {
  const source = normalizeNewlines(
    await readFile("apps/desktop/src-tauri/src/settings.rs", "utf8"),
  );
  const applyInitialWindow = source.match(
    /pub fn apply_initial_window\([\s\S]*?\n}\n\npub fn resize_dialogue_window/,
  )?.[0];
  assert.ok(applyInitialWindow, "apply_initial_window function was not found");
  assert.doesNotMatch(
    applyInitialWindow,
    /\.set_ignore_cursor_events\(/,
    "cursor passthrough IPC must wait until WebView2 is ready",
  );
});

test("the transparent pet window cannot remain permanently hidden when renderer IPC fails", async () => {
  const config = JSON.parse(await readFile("apps/desktop/src-tauri/tauri.conf.json", "utf8"));
  const [window] = config.app.windows;
  assert.equal(window.transparent, true);
  assert.deepEqual(window.backgroundColor, [0, 0, 0, 0]);
  assert.equal(window.decorations, false);
  assert.equal(window.visible, true);
});

test("native window mutations are deferred until the renderer signals readiness", async () => {
  const setup = normalizeNewlines(
    await readFile("apps/desktop/src-tauri/src/lib.rs", "utf8"),
  );
  const commands = normalizeNewlines(
    await readFile("apps/desktop/src-tauri/src/commands.rs", "utf8"),
  );
  assert.doesNotMatch(setup, /apply_initial_window\(/);
  assert.match(commands, /pub fn show_when_ready[\s\S]*?apply_initial_window\(&window, &settings\)/);
  const readyCommand = commands.match(
    /pub fn show_when_ready\([\s\S]*?\n}\n\n#\[tauri::command\]\npub fn hide_window/,
  )?.[0];
  assert.ok(readyCommand, "show_when_ready command was not found");
  assert.match(readyCommand, /initial_window_applied\.swap\(true, Ordering::AcqRel\)/);
  assert.match(
    setup,
    /\.on_page_load\([\s\S]*?PageLoadEvent::Finished[\s\S]*?window\.show\(\)/,
    "page load must retain a visible-window fallback when atlas readiness fails",
  );
});
