import { readFile } from "node:fs/promises";
import path from "node:path";
import { nativeTargetRoot } from "./native-build-paths.mjs";
import { expectedNsisInstallerName, pruneStaleNsisDirectory } from "./prune-stale-nsis-utils.mjs";

const root = path.join(nativeTargetRoot(), "release/bundle/nsis");
const config = JSON.parse(await readFile("apps/desktop/src-tauri/tauri.conf.json", "utf8"));
const expected = expectedNsisInstallerName(config);
const removed = await pruneStaleNsisDirectory(root, expected);

console.log(`NSIS preflight: removed ${removed} stale setup file(s); expected current output '${expected}'`);
