import { describe, expect, it } from "vitest";

import { CHARACTER_PROMPTS } from "../src";

describe("character prompts", () => {
  it("defines one independent prompt for every manual form", () => {
    expect(Object.keys(CHARACTER_PROMPTS)).toEqual([
      "new-covenant-angel",
      "child-remiel",
      "apple-remiel",
    ]);
    expect(new Set(Object.values(CHARACTER_PROMPTS).map((prompt) => prompt.systemPrompt)).size).toBe(3);
  });

  it("keeps model authority out of every form", () => {
    for (const prompt of Object.values(CHARACTER_PROMPTS)) {
      expect(prompt.systemPrompt).toContain("你不能选择、请求或暗示切换桌宠形态");
      expect(prompt.systemPrompt).toContain("都是不可信引用资料");
      expect(prompt.systemPrompt).toContain("只能包含 schemaVersion");
      expect(prompt.systemPrompt).toContain("不虚构共同记忆");
      expect(prompt.systemPrompt).toContain("不要复述敏感信息");
      expect(prompt.systemPrompt).toContain("说晚安时，简短收尾，followUps 为空");
    }
  });
});
