import type { ActivityState, PetForm, Ritual } from "@apulupie/contracts";

type Character = {
  name: string;
  short: string;
  greeting: [string,string,string,string];
  greetingActions: [string,string];
  rituals: Record<Ritual, readonly string[]>;
};

export const CAST: Record<PetForm, Character> = {
  "new-covenant-angel": {
    name: "新约能天使", short: "新约",
    greeting: [
      "早！刚出炉的苹果派，先给你留个脆角。今天想从哪件事开始？",
      "哟，搭档。正好赶上下午茶！有好消息要跟我分享吗？",
      "回来啦。今天最想讲给我听的，是哪件事？",
      "还亮着灯啊。要不要把最后一件事交代清楚，就去睡觉？",
    ],
    greetingActions: ["今天好累", "夸夸我"],
    rituals: {
      petting: ["嘿，别把小辫子揉散啦。", "就一下哦。……好吧，再一下。", "光环歪了？这可是新角度。"],
      sharing: ["阿噗噜派！一人一半，说好啦。", "边上最酥的那块，归你。", "这次我请，盘子你洗？"],
      playing: ["击掌！今天也配合得不错嘛。", "来，镜头在这边。耶！", "下次换你先出手，搭档。"],
    },
  },
  "child-remiel": {
    name: "幼年蕾缪乐", short: "幼年",
    greeting: [
      "早呀！今天要不要绕一点路，看看能发现什么？",
      "我把披风撑开试了一下。风是不是也有自己的口袋？",
      "你来啦！今晚可以再讲一个小小的故事吗？",
      "嘘……我们声音小一点。星星好像还没睡。",
    ],
    greetingActions: ["讲个小故事", "一起想点子"],
    rituals: {
      petting: ["咦？刚才那根呆毛又弹回去了！", "等一下……好啦，还可以再摸一下。", "再高一点，就够得到光环啦。"],
      sharing: ["我数了，里面有七小块苹果！", "这一块像月牙。分你一口！", "我偷偷把肉桂留在最后了。"],
      playing: ["这次换左手！", "一、二、三……啪！", "刚才那下，我跳得有这么高！"],
    },
  },
  "apple-remiel": {
    name: "苹果乐", short: "苹果",
    greeting: ["早。再眯一下。", "给你挪了个小位置。", "嗯，我在。", "嘘。一起打个盹。"],
    greetingActions: ["抱抱", "晚安"],
    rituals: {
      petting: ["唔。叶子别揉。", "……有点舒服。", "准你再摸一下。"],
      sharing: ["我可不是馅。", "酥皮给我。", "咔哧。"],
      playing: ["啪。很轻的那种。", "手短。你过来。", "碰到了。"],
    },
  },
};

export const ACTIVITY_LABELS: Record<ActivityState, string> = {
  BOOTING: "正在启动", IDLE: "在身边", LISTENING: "在听", THINKING: "正在思考",
  WORKING: "正在工作", REVIEWING: "正在检查", WAITING_INPUT: "需要你看看",
  READY_UNREAD: "有新回复", BLOCKED: "遇到困难", DRAGGING: "移动中", SLEEPING: "休息中",
};

export function greeting(form: PetForm, hour: number): string {
  return CAST[form].greeting[hour < 6 || hour >= 23 ? 3 : hour < 12 ? 0 : hour < 18 ? 1 : 2];
}

const lastSlice: Record<PetForm, string> = {
  "new-covenant-angel": "三只小盘子。最后一块，搭档，归你！",
  "child-remiel": "最后一块！切成四小块，你也有一份！",
  "apple-remiel": "最后一块。说了我不是馅。分你一半。",
};

/** One shared pie, not a profile: no message, provider, timer or disk state. */
export function createTeaBreak() {
  const served = new Set<PetForm>();
  let until = 0;
  return (form: PetForm, now: number): string | undefined => {
    if (now >= until) served.clear();
    if (served.size === 0) until = now + 180_000;
    served.add(form);
    if (served.size < 3) return;
    served.clear();
    return lastSlice[form];
  };
}
