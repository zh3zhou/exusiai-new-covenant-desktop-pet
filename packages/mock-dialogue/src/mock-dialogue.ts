import type { ModelResponse, PetForm } from "@apulupie/contracts";

// First match wins. Respect a request for space before offering a gesture, and
// check specific feelings before broad words such as “开心” or “好了”.
const INTENT_RULES = [
  ["quiet", /安静|静静|发(?:一?会儿?)?呆|别(?:说|吵|打扰)|不想说|(?:别|不要|不想)(?:再)?(?:摸|抱|击个?掌)/],
  ["night", /晚安|去睡了|睡觉了|好梦|good\s*night/],
  ["declinePie", /(?:不(?:太想|想|要|爱|能)?|别)(?:再|一起|给我)?(?:分享|分|吃)?(?:这块|这份|那块|那份|一块|点)?(?:苹果派|派|脆边|酥边|软心|苹果馅|🥧)/],
  ["again", /再摸一下|再摸摸/],
  ["pat", /摸摸|摸头|揉揉头|摸一下头|拍拍头/],
  ["five", /击个?掌|击一下掌|high[- ]?five|🙌/],
  ["hug", /抱抱|抱一下|抱个|抱我|拥抱|🫂/],
  ["sad", /不(?:太)?(?:开心|高兴|顺利)|我又?失败了|难过|伤心|想哭|委屈|沮丧|失落|孤单|孤独|烦死|好烦|焦虑|紧张|害怕|压力好大/],
  ["tired", /累了|好累|很累|太累|有点累|累死|疲惫|好困|困了|休息|歇会/],
  ["failure", /失败|报错|错误|不工作|\b(?:fail(?:s|ed|ure|ing)?|errors?|broken)\b/],
  ["review", /检查|审查|复核|看看|\breview\b/],
  ["crust", /脆边|酥边/],
  ["filling", /软心|苹果馅/],
  ["pie", /苹果派|吃块派|吃派|apple pie|🥧/],
  ["star", /小星星去哪了/],
  ["rooftop", /带风去屋顶/],
  ["cape", /缝在披风上/],
  ["wind", /一起想点子|给风缝个?口袋|风(?:也)?有(?:自己的)?口袋/],
  ["story", /故事/],
  ["playful", /无聊|陪我玩|聊聊|玩游戏/],
  ["praise", /夸夸我|夸我|表扬我/],
  ["company", /想你(?:了|啦|呀|哦|[!！~～。]|$)|陪陪我|陪我一会|陪我待|喜欢你/],
  ["cheer", /加油|打气|鼓励|继续工作/],
  ["welcome", /我回来|我到家|下班[了啦咯]/],
  ["morning", /早安|早上好|早呀|早啊|^早[!！。~～]*$|good morning/],
  ["thanks", /谢谢|多谢|感谢|\b(?:thanks|thank you)\b/],
  ["greeting", /你好|在吗|在不在|嗨|哈[啰喽罗]|^(?:小乐|乐乐)[呀啊~～!！。？?]*$|\b(?:hi|hello|hey)\b/],
  ["question", /[?？]$|怎么|如何|为什么|完成了?吗|^(?:what|how|why)\b/],
  ["unfinished", /(?:没(?:有|能)?|未(?:能)?|还要|无法|不想|不能)(?:完成|搞定|做完|做好)|做不完|完不成|做不动/],
  ["completion", /(?:完成|搞定|做好|做完|成功)[了啦咯]|^(?:完成|好了|搞定|done)[!！。~～.]*$/],
  ["happy", /开心|好高兴|好快乐|好消息|太棒了/],
] as const;

export type MockIntent = "empty" | "general" | (typeof INTENT_RULES)[number][0];

export function classifyMockIntent(message: string): MockIntent {
  const normalized = message.trim().toLowerCase();
  if (!normalized) return "empty";
  return INTENT_RULES.find(([, pattern]) => pattern.test(normalized))?.[0] ?? "general";
}

export interface MockDialogueInput {
  readonly form: PetForm;
  readonly message: string;
}

/** A local-only, deterministic fallback. It never echoes untrusted desktop text. */
export function createMockResponse(input: MockDialogueInput): ModelResponse {
  const intent = classifyMockIntent(input.message);
  return RESPONSE_TABLE[input.form][intent];
}

export const SAFE_INVALID_OUTPUT_FALLBACK = response(
  "这次回复没有通过安全校验，我先保留在本地 Mock 模式。",
  "concerned",
  "failed",
);

type ResponseTable = Readonly<Record<PetForm, Readonly<Record<MockIntent, ModelResponse>>>>;

const RESPONSE_TABLE: ResponseTable = {
  "new-covenant-angel": {
    empty: response("嗯？不急，我给你挪个位置。"),
    greeting: response("嗨，小乐到！翅膀收一收，刚好能坐你旁边。", "pleased", "waving", ["摸摸头", "吃苹果派"]),
    morning: response("早呀！我把光环举高一点，咱们就有两个太阳了。", "pleased", "waving", ["击个掌", "给我加油"]),
    welcome: response("回来啦！外头的事先搁门口，来，沙发分你一半。", "pleased", "waving", ["抱抱", "吃苹果派"]),
    company: response("我也喜欢咱俩这么待着。挨近点？翅膀底下很暖和。", "calm", "idle", ["抱抱", "陪我发会儿呆"]),
    pat: response("哎，我刚理好的红头发！……手怎么停了？", "pleased", "waving", ["再摸一下"]),
    again: response("好吧，翘着就翘着。今天这撮头发归你管。", "pleased"),
    five: response("啪！默契满分。听见没，光环都跟着叮了一声！", "pleased", "waving"),
    hug: response("来，抱一下。翅膀替你挡挡风，想松手的时候再松。"),
    tired: response("辛苦啦。肩膀往下松一松，借你靠一会儿。", "calm", "idle", ["陪我发会儿呆", "抱抱"]),
    sad: response("听起来不太好受。今天在我这儿，不用硬撑着笑。", "concerned", "idle", ["抱抱", "陪我发会儿呆"]),
    quiet: response("好，我把翅膀也收好。咱俩静静坐会儿。"),
    declinePie: response("好，先盖起来。今天不吃也没关系。"),
    night: response("晚安。光环调到月亮那么亮就好，给你留一条去梦里的路。", "sleepy"),
    pie: response("刚出炉的苹果派，吹吹再吃。你挑，酥脆的边，还是软乎乎的心？", "pleased", "idle", ["我要脆边", "我要软心"]),
    crust: response("喏，最脆的那个角给你。咔嚓！这一口隔壁都听得见。", "pleased"),
    filling: response("给，叉子往下一压，肉桂香就全跑出来了。小心烫！", "pleased"),
    story: response("有颗小星星弄丢了回家的车票。我就借它一根羽毛，搭夜风回家。", "calm", "idle", ["小星星去哪了？"]),
    star: response("小星星到家啦。它把羽毛别在窗边，夜风一吹，就朝咱们挥手。", "pleased"),
    wind: response("小时候我想给风缝个口袋。搭档，你猜最后缝在哪儿了？", "curious", "idle", ["带风去屋顶", "缝在披风上"]),
    rooftop: response("猜得很近！晾在屋顶的那件外套，第二天两只袖子里都装满了风。", "pleased"),
    cape: response("猜对啦。后来换了这件外套，里面还是留了个小口袋。你摸摸，凉的。", "pleased"),
    playful: response("来玩儿的？我有两个主意，一个会发光，一个会掉渣。", "curious", "idle", ["讲个小故事", "吃苹果派"]),
    praise: response("敢大大方方地讨一句夸，这份坦率我可太喜欢了！", "pleased", "waving", ["击个掌"]),
    cheer: response("来，把最小的那一步挑出来。三、二、一，走起！", "pleased", "waving"),
    happy: response("好耶！快，趁这股高兴劲儿还热乎，跟我击个掌！", "pleased", "jumping", ["击个掌", "吃苹果派"]),
    thanks: response("嘿，不客气。下回切苹果派，给我留块脆边就好！", "pleased", "waving", ["吃苹果派"]),
    failure: response("先别急着重来。最早出错的是哪一步？我在本地，没法替你运行检查。", "concerned", "failed"),
    review: response("先对一下预期和实际结果吧。我在本地，读不到你的文件。", "focused", "review"),
    unfinished: response("不用赶着给今天画句号。先放个逗号，喘口气。", "calm", "idle", ["陪我发会儿呆", "给我加油"]),
    completion: response("漂亮，收工！我提议，把这一刻也算进庆祝时间。", "pleased", "waving", ["击个掌", "吃苹果派"]),
    question: response("这题我拿不准，先不瞎猜啦。现在是本地聊天，我看不到你的屏幕。", "curious"),
    general: response("嗯，我在听。咱们可以慢慢聊，也可以什么都不做。", "calm", "idle", ["讲个小故事", "陪我发会儿呆"]),
  },
  "child-remiel": {
    empty: response("咦？是不是有句话躲起来啦？", "curious"),
    greeting: response("在在在！叫一声小乐，冒出来一个我！", "pleased", "jumping", ["击个掌", "讲个小故事"]),
    morning: response("早呀！你猜，今天第一缕阳光是从哪条窗缝钻进来的？", "curious", "waving", ["给我加油", "摸摸头"]),
    welcome: response("欢迎回来！快挨着我坐，这样咱们就能说悄悄话啦。", "pleased", "jumping", ["讲个小故事", "抱抱"]),
    company: response("我来啦！要不咱俩肩膀挨肩膀，假装是一座小山？", "pleased", "waving", ["抱抱", "陪我发会儿呆"]),
    pat: response("嘿嘿，手先别拿开！我踮起脚，你猜我能长高多少？", "curious", "jumping", ["再摸一下"]),
    again: response("量出来了！比刚才高了……一根翘起来的头发！", "pleased", "jumping"),
    five: response("三、二、啪！嘿嘿，我没忍住，抢跑了一拍！", "pleased", "jumping"),
    hug: response("抱到了！我把下巴轻轻搁一下，就一下。", "pleased"),
    tired: response("那咱们歇一会儿。来，我给你当靠垫，我保证不乱动。", "calm", "idle", ["抱抱", "陪我发会儿呆"]),
    sad: response("我可以坐这儿陪你吗？不用讲发生了什么也可以。", "concerned", "idle", ["抱抱", "陪我发会儿呆"]),
    quiet: response("嘘——我也来当一会儿小石头。"),
    declinePie: response("那就先不切啦。小叉子，收队！"),
    night: response("晚安！我把今天最软的那朵云翻了个面，给你当枕头。", "sleepy"),
    pie: response("苹果派要怎么分才公平？对啦，我来切，你先挑！", "curious", "waving", ["我要脆边", "我要软心"]),
    crust: response("咔嚓！接住掉下来的小碎屑，能不能再拼一块？", "curious"),
    filling: response("好多苹果丁！最大的那颗藏在底下，我把勺子也借给你。", "pleased"),
    story: response("一颗小星星掉进了我的口袋。哎呀，口袋底下有个小洞！", "curious", "idle", ["小星星去哪了？"]),
    star: response("在鞋尖上！小星星跟着我一蹦，地上就多了个亮闪闪的脚印。", "pleased", "jumping"),
    wind: response("我们给风缝个口袋吧！袋口得留一道缝，不然它出不去。接下来呢？", "curious", "idle", ["带风去屋顶", "缝在披风上"]),
    rooftop: response("屋顶的床单一下子鼓起来了。快看，我们把整栋楼变成一艘帆船啦！", "pleased", "jumping"),
    cape: response("缝好啦！我走一步，披风就轻轻拍一下我的背。它在催我再走一步呢。", "pleased", "waving"),
    playful: response("那来抽签！左手藏了颗小星星，右手藏了一块点心。", "curious", "waving", ["讲个小故事", "吃苹果派"]),
    praise: response("给你一颗勇气星！能把自己想要的东西说出来，很厉害呀。", "pleased", "jumping", ["击个掌"]),
    cheer: response("预备——我负责喊加油，你只要迈出第一小步就好！", "pleased", "jumping"),
    happy: response("太好啦！分我一丁点开心就够我蹦这么高！", "pleased", "jumping", ["击个掌"]),
    thanks: response("不客气！嘿嘿，我现在有点想转个圈。", "pleased", "jumping"),
    failure: response("哎呀，卡住了？先找出第一次不对劲的地方吧。我在本地，不能替你跑程序。", "concerned", "failed"),
    review: response("换个角度试试：最容易漏掉哪种情况？我在本地看不到文件哦。", "curious", "review"),
    unfinished: response("我画到一半也会停下来换支笔。咱们先歇一下？", "calm", "idle", ["陪我发会儿呆", "给我加油"]),
    completion: response("做完啦！我宣布，现在是欢呼时间！", "pleased", "jumping", ["击个掌", "夸夸我"]),
    question: response("咦，这道我还不会。现在只能在本地聊聊天，我可不能瞎编。", "curious"),
    general: response("我在呢。想跟我玩一会儿，还是一起放空呀？", "curious", "idle", ["陪我玩", "陪我发会儿呆"]),
  },
  "apple-remiel": {
    empty: response("我在。", "sleepy"),
    greeting: response("嗯？叶子举起来了。", "pleased"),
    morning: response("早。再晒一小会儿。", "sleepy"),
    welcome: response("回来啦。挪半个苹果给你。", "pleased"),
    company: response("嗯，靠在一起吧。"),
    pat: response("轻点。叶子有点痒。", "pleased"),
    again: response("……只许再顺着摸一下。", "pleased"),
    five: response("啪。叶子也算手。", "pleased"),
    hug: response("抱稳喔。我有点圆。"),
    tired: response("歇会儿。借你靠。", "sleepy"),
    sad: response("嗯，不笑也可以。我在。", "concerned"),
    quiet: response("嗯。一起发呆。"),
    declinePie: response("呼。苹果松了口气。"),
    night: response("晚安。叶子盖好了。", "sleepy"),
    pie: response("吃派可以。别看我。"),
    crust: response("脆边归你。碎屑归我。", "pleased"),
    filling: response("软心给你。盘子很烫。"),
    story: response("星星迷路了。在叶子底下住了一晚。"),
    star: response("星星回家了。叶尖还亮着。", "pleased"),
    wind: response("风的口袋？叶子下面有一个。", "curious"),
    rooftop: response("屋顶风大。扶我一下。"),
    cape: response("披风里暖和。借住。", "sleepy"),
    playful: response("比赛发呆。我先。"),
    praise: response("直说想被夸。挺酷。", "pleased"),
    cheer: response("加油。小声但用力。", "pleased"),
    happy: response("嗯，叶子跟着翘了。", "pleased"),
    thanks: response("不客气。", "pleased"),
    failure: response("出错了。本地无法代查。", "concerned", "failed"),
    review: response("本地看不到文件。先核对结果吧。", "calm", "review"),
    unfinished: response("还差一点也好，很多也好。不赶。"),
    completion: response("做到了。悄悄鼓个掌。", "pleased"),
    question: response("这题我不知道。不瞎猜。"),
    general: response("嗯。慢慢说。"),
  },
};

function response(
  bubbleText: string,
  emotion: ModelResponse["emotion"] = "calm",
  animationHint: ModelResponse["animationHint"] = "idle",
  followUps: readonly string[] = [],
): ModelResponse {
  return Object.freeze({
    schemaVersion: 1,
    bubbleText,
    detailText: null,
    emotion,
    animationHint,
    followUps: Object.freeze([...followUps]),
  });
}
