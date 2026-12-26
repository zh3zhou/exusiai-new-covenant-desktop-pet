import { PET_FORMS, validateModelResponse } from "@apulupie/contracts";
import { describe, expect, it } from "vitest";

import { classifyMockIntent, createMockResponse, SAFE_INVALID_OUTPUT_FALLBACK, type MockIntent } from "../src";

const examples = {
  declinePie: "今天不想吃苹果派",
  empty: "",
  quiet: "陪我发会儿呆",
  night: "小乐，晚安啦",
  morning: "早安",
  greeting: "小乐，在吗？",
  welcome: "我回来啦",
  tired: "今天好累",
  sad: "今天不开心",
  happy: "今天真开心",
  hug: "能抱抱我吗？",
  pat: "摸摸头",
  again: "再摸一下",
  five: "击个掌",
  pie: "一起吃苹果派？",
  crust: "我要脆边",
  filling: "我要软心",
  story: "讲个小故事",
  star: "小星星去哪了",
  wind: "一起想点子",
  rooftop: "带风去屋顶",
  cape: "缝在披风上",
  playful: "有点无聊",
  praise: "夸夸我",
  company: "想你啦",
  cheer: "给我加油",
  thanks: "谢谢你",
  failure: "报错了",
  review: "请 review",
  unfinished: "还没做完",
  completion: "我完成啦",
  question: "为什么",
  general: "嗯……",
} satisfies Record<MockIntent, string>;

describe("deterministic local Mock", () => {
  it.each(["我不吃苹果派", "别再分苹果派了", "不要脆边", "今天不想吃派", "不想分享苹果派"])(
    "does not coax a visitor into sharing a pie after %s", (message) => {
      expect(classifyMockIntent(message)).toBe("declinePie");
      for (const form of PET_FORMS) {
        expect(createMockResponse({form, message}).followUps).toEqual([]);
      }
    },
  );
  it("returns the same frozen value for the same form and intent", () => {
    const first = createMockResponse({ form: "new-covenant-angel", message: "请检查一下" });
    const second = createMockResponse({ form: "new-covenant-angel", message: "请检查一下" });
    expect(first).toEqual(second);
    expect(Object.isFrozen(first)).toBe(true);
  });

  it("keeps the three form voices distinct", () => {
    const replies = PET_FORMS.map((form) => createMockResponse({ form, message: "你好" }).bubbleText);
    expect(new Set(replies).size).toBe(3);
  });

  it("lets the child finish either pocket-of-wind path without saving a transcript", () => {
    const form = "child-remiel";
    const start = createMockResponse({form,message:"一起想点子"});
    expect(start.bubbleText).toContain("口袋");
    expect(start.followUps).toEqual(["带风去屋顶", "缝在披风上"]);
    const endings = start.followUps.map(message => createMockResponse({form,message}));
    expect(endings[0]?.bubbleText).toContain("屋顶");
    expect(endings[1]?.bubbleText).toContain("披风");
    expect(endings.every(x => x.followUps.length === 0)).toBe(true);
    expect(classifyMockIntent("我想静静，晚点再一起想点子")).toBe("quiet");
  });

  it("covers every intent with three distinct voices and usable next lines", () => {
    for (const [intent, message] of Object.entries(examples)) {
      expect(classifyMockIntent(message), message).toBe(intent);
      const lines = new Set<string>();
      for (const form of PET_FORMS) {
        const reply = createMockResponse({ form, message });
        expect(validateModelResponse(reply)).toMatchObject({ ok: true });
        expect(Object.isFrozen(reply.followUps)).toBe(true);
        lines.add(reply.bubbleText);
        if (form === "apple-remiel" || intent === "quiet" || intent === "night") {
          expect(reply.followUps).toEqual([]);
        }
        for (const next of reply.followUps) {
          expect(["general", "question", "empty", intent]).not.toContain(classifyMockIntent(next));
          expect(createMockResponse({ form, message: next }).bubbleText).not.toBe(reply.bubbleText);
        }
      }
      expect(lines.size, intent).toBe(PET_FORMS.length);
    }
    expect(validateModelResponse(SAFE_INVALID_OUTPUT_FALLBACK)).toMatchObject({ ok: true });
  });

  it.each([
    ["别再摸摸头了", "quiet"],
    ["不要抱抱", "quiet"],
    ["想安静一会，谢谢", "quiet"],
    ["今天有点累，晚安", "night"],
    ["今天很不开心", "sad"],
    ["我还没完成", "unfinished"],
    ["我又失败了", "sad"],
    ["请帮我完成报告", "general"],
    ["要怎么完成？", "question"],
    ["终于搞定了！", "completion"],
    ["完成了吗？", "question"],
    ["怎么才能完成", "question"],
    ["谢谢，程序还是报错", "failure"],
    ["我想你帮忙检查代码", "review"],
    ["Why?", "question"],
    [" HIGH-FIVE! ", "five"],
  ])("handles overlapping cues in %s", (message, expected) => {
    expect(classifyMockIntent(message)).toBe(expected);
  });

  it("keeps untrusted text out of every response field", () => {
    const secret = "TOP-SECRET-UNTRUSTED-CONTEXT";
    for (const form of PET_FORMS) {
      for (const message of [secret, "抱抱 " + secret, "报错了 " + secret, "请 review " + secret]) {
        expect(JSON.stringify(createMockResponse({ form, message }))).not.toContain(secret);
      }
    }
  });
});
