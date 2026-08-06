import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export const creatorPromptFiles = {
  portable: "docs/prompts/create-codex-v2-pet.zh-CN.md",
  quick: "docs/prompts/create-codex-v2-pet-hatch.zh-CN.md",
  checklist: "docs/prompts/codex-v2-pet-acceptance-checklist.zh-CN.md",
};

export const creatorPromptReleaseArtifacts = [
  { source: creatorPromptFiles.portable, target: "CREATE-YOUR-OWN-CODEX-PET.zh-CN.md" },
  { source: creatorPromptFiles.quick, target: "QUICKSTART-HATCH-PET.zh-CN.md" },
  { source: creatorPromptFiles.checklist, target: "CODEX-PET-ACCEPTANCE-CHECKLIST.zh-CN.md" },
];

const requiredPortableMarkers = [
  "【执行模式：只能选择一种】",
  "Hatch-Pet 模式",
  "Portable 模式",
  "形态类型",
  "稳定锚点",
  "mirror_decision",
  "chroma_key",
  "1536×2288",
  "1536×1872",
  "192×208",
  "spriteVersionNumber: 2",
  "x3→idle",
  "delivery_status",
  "installed-and-smoke-tested",
  "真正的一次性 hover",
];

const forbiddenPublicPathPatterns = [/[A-Z]:\\Users\\/i, /\/Users\/[^/<]+\//, /小红书号|微信号/];

function requireMarker(text, marker, label) {
  if (!text.includes(marker)) throw new Error(`${label} is missing required marker: ${marker}`);
}

export async function verifyCreatorPromptContract(root = process.cwd()) {
  const entries = Object.fromEntries(
    await Promise.all(
      Object.entries(creatorPromptFiles).map(async ([name, relative]) => {
        const file = path.resolve(root, relative);
        const metadata = await stat(file).catch(() => null);
        if (!metadata?.isFile() || metadata.size <= 1_000) {
          throw new Error(`${relative} is missing or unexpectedly small`);
        }
        return [name, { file, relative, text: await readFile(file, "utf8"), bytes: metadata.size }];
      }),
    ),
  );

  for (const marker of requiredPortableMarkers) requireMarker(entries.portable.text, marker, "portable creator prompt");
  for (const pattern of forbiddenPublicPathPatterns) {
    if (pattern.test(entries.portable.text)) throw new Error(`portable creator prompt contains forbidden public data: ${pattern}`);
  }

  if (!/```text\s*\$hatch-pet/.test(entries.quick.text)) {
    throw new Error("Hatch-Pet quick prompt must begin its copyable block with $hatch-pet");
  }
  requireMarker(entries.quick.text, "当前安装的 `$hatch-pet`、脚本和验证器作为流程与格式权威", "Hatch-Pet quick prompt");
  requireMarker(entries.quick.text, "qa_verdict=pass|fail|not-run", "Hatch-Pet quick prompt");
  requireMarker(entries.quick.text, "installed-and-smoke-tested", "Hatch-Pet quick prompt");
  if (entries.quick.text.length >= 8_000) throw new Error("Hatch-Pet quick prompt has grown into a second full workflow");

  requireMarker(entries.checklist.text, "没有证据的项目不能标记 `PASS`", "acceptance checklist");
  requireMarker(entries.checklist.text, "Running、Needs input、Ready、Blocked", "acceptance checklist");
  requireMarker(entries.checklist.text, "validation JSON 报告 `ok: true`", "acceptance checklist");
  requireMarker(entries.checklist.text, "只有第 1–6 节所有适用硬门均为 `PASS`", "acceptance checklist");

  requireMarker(entries.portable.text, "(create-codex-v2-pet-hatch.zh-CN.md)", "portable creator prompt");
  requireMarker(entries.portable.text, "(codex-v2-pet-acceptance-checklist.zh-CN.md)", "portable creator prompt");

  return Object.fromEntries(Object.entries(entries).map(([name, entry]) => [name, { file: entry.file, bytes: entry.bytes }]));
}
