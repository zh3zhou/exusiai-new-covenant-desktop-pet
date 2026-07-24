function component(type, ecosystem, name, version) {
  const purlName = ecosystem === "npm" && name.startsWith("@") ? name.replace("/", "%2F") : name;
  return { type, name, version, purl: `pkg:${ecosystem}/${purlName}@${version}` };
}

export function parsePnpmLockComponents(lockText) {
  const packagesSection = lockText.split(/^packages:\s*$/m)[1]?.split(/^snapshots:\s*$/m)[0] ?? "";
  const components = new Map();
  for (const line of packagesSection.split(/\r?\n/)) {
    const match = line.match(/^  ['"]?(.+?)['"]?:\s*$/);
    if (!match) continue;
    const key = match[1].replace(/\(.+$/, "");
    const split = key.lastIndexOf("@");
    if (split <= 0) continue;
    const name = key.slice(0, split);
    const version = key.slice(split + 1);
    if (!version || version.startsWith("npm:")) continue;
    components.set(`npm:${name}@${version}`, component("library", "npm", name, version));
  }
  return [...components.values()];
}

export function parseCargoLockComponents(lockText) {
  const components = new Map();
  for (const block of lockText.split(/\r?\n\[\[package\]\]\r?\n/).slice(1)) {
    const name = block.match(/^name = "([^"]+)"$/m)?.[1];
    const version = block.match(/^version = "([^"]+)"$/m)?.[1];
    if (!name || !version) continue;
    components.set(`cargo:${name}@${version}`, component("library", "cargo", name, version));
  }
  return [...components.values()];
}

export function mergeSbomComponents(...groups) {
  const merged = new Map();
  for (const item of groups.flat()) merged.set(item.purl, item);
  return [...merged.values()].sort((a, b) => a.purl.localeCompare(b.purl));
}
