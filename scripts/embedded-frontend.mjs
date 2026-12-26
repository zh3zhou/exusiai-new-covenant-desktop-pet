import path from "node:path";
import { readFile } from "node:fs/promises";

/** Tauri deserializes C:/... as a URL before it tries a directory. A successful
 * linker exit alone says nothing about the presence of an offline renderer. */
export function assertLocalFrontend(frontendDist) {
  if (typeof frontendDist !== "string" || !frontendDist.trim() ||
      /[:?#\x00-\x1f]/.test(frontendDist) || path.win32.isAbsolute(frontendDist)) {
    throw new Error("frontendDist must be a relative directory, never a drive path or URL.");
  }
}

export function assertEmbeddedKeys(binary, html, slugs) {
  const entries = Array.from(html.matchAll(/\b(?:src|href)=["'](\/assets\/[^"']+)["']/g), match => match[1]);
  if (!entries.some(p => p.endsWith(".js")) || !entries.some(p => p.endsWith(".css"))) {
    throw new Error("Desktop entry is missing a local script or stylesheet.");
  }
  const keys = ["/index.html", ...entries, ...slugs.map(slug => "/pets/" + slug + "/spritesheet.webp")];
  for (const key of keys) {
    if (!binary.includes(key)) throw new Error("Native host missing embedded asset key: " + key);
  }
}

export async function checkEmbeddedFrontend(executable, directory, slugs) {
  const [binary, html] = await Promise.all([readFile(executable), readFile(path.join(directory,"index.html"),"utf8")]);
  assertEmbeddedKeys(binary, html, slugs);
}
