import { nameKey } from "./weigh.js";

/* The turns of phrase that talk.js goes by, in English and Chinese: what says nothing, what asks, how somebody says
   they know, and when two people say different things. The rules cover what people write every day, which
   test/fixtures/talk.json collects. What no rule covers stays open, for the visitor to fill in. */

// A list of words as one pattern. An underscore stands for a space.
export const words = list => `(?:${list.trim().split(/\s+/).join("|").replaceAll("_", "\\s+")})`;
const regex = (source, flags = "iu") => new RegExp(source, flags);

// ---- Names ----

const OF = String.raw`(?:(?:the|an?|my|our|your|their|its|his|her|this|some|one(?:\s+of\s+(?:my|the|our|his|her|their))?)\s+)?`;
// Words that are no name, nor part of one.
const PLAIN = words(`it that this them him her us me you we they he she i the a an my our your their its his and or but if whether
  because since as so to for from of on in at by with about around off out up back again now then today yesterday tomorrow
  tonight earlier just also both all each already still even only never really actually is are was were has have had got be
  been do does did can could would should must might not no yes when where why how what who which there here say says said told heard saw works`);
export const WORD = String.raw`(?!${PLAIN}\b)[\p{L}\p{N}][\p{L}\p{N}'’&-]{0,29}`;
/** Somebody or something in an English sentence: "Ana", "my roommate", "one of my friends", "the city website". */
export const ONE = String.raw`${OF}${WORD}(?:\s+${WORD})?`;
export const LONG = String.raw`${OF}${WORD}(?:\s+${WORD}){0,2}`;
/** The same in a Chinese one, where a foreign name can have spaces. */
export const NAME = String.raw`(?:[A-Za-z][\w'’-]*(?:\s[A-Za-z][\w'’-]*){0,2}|[^\s，。！？、：:；;,.!?"“”]{1,8}?)`;

const NOBODY = regex(`^${words(`i we you he she they it who which that this there everyone everybody someone somebody people nobody what one
  我们? 你们? 您 他们? 她们? 它们? 大家 有人 别人 人家 人 某人 [一好很几不]+[少多个]?人 谁 都 也 是 这 那 就 听 据 刚 还 所以 但是? 因为 网上 了`)}$`);
const NO_NAME = /^[我你他她]?(?:也|都(?!市)|还|又|刚|就|是|在|从|只|没|不|先(?!生)|才|再|听|问|想|觉得|知道|以为|感觉|可能|可以|应该|好像|说|的|要|会(?!计)|能|把|被|跟|和|给|这么|那么|这样|真的|看(?!门)|查|一[下圈遍声])|(?:没有?|不|别|未)$/u;

// Something to read or to watch.
const PLACE = words(`website webpage web_page web_site site page homepage news newspaper paper article post blog report e?-?mail newsletter app feed
  channel notice_board noticeboard board notice note sign poster banner flyer leaflet brochure announcement press_release statement memo bulletin radio tv
  forum thread wiki(?:pedia)? twitter tweet facebook insta(?:gram)? reddit tiktok youtube linkedin whatsapp telegram discord slack wechat snapchat
  group_chat group chat google(?:_maps)? map calendar schedule timetable forecast portal document spreadsheet handbook manual guide menu book
  video clip photo picture screenshot magazine journal textbook encyclopa?edia documentary podcast screen`);
export const PLACE_ZH = words(`天气预报 预报 群公告 公告栏 公告 通知 告示 牌子 屏幕 通告 公示 海报 横幅 官网 官微 网站 网页 主页 新闻 公众号 朋友圈 微博 短信 邮件 报纸 文件
  课程表 课表 时间表 日程 日历 小红书 抖音 快手 知乎 B站 豆瓣 贴吧 论坛 帖子 文章 报道 视频 直播 大众点评 点评 美团 高德 百度 地图 电视 广播 说明书 菜单 截图 照片 群里? 群聊`);
const A_PLACE = String.raw`${OF}(?:${WORD}\s+){0,2}?${PLACE}`;

/** One name for one thing to read: "their website" is "the website", "their Instagram" is "Instagram", and "学校官网" is "官网". */
function plain(name) {
  const place = regex(`${PLACE_ZH}+$`).exec(name)?.[0];
  return place?.replace(/^群(?:里|聊)?$/u, "群里")
    ?? name.trim().replace(regex(String.raw`^(?:their|its|his|her|our|your|this|that|the)\s+(?=${words("twitter facebook instagram reddit tiktok youtube linkedin whatsapp telegram discord slack wechat snapchat")}$)`), "")
      .replace(regex(String.raw`^(?:their|its|his|her|our|your|this|that)\s+(?=${PLACE}$)`), "the ");
}

/** Whether a name is nobody in particular: "everyone", "有人", or a piece of a sentence that is no name. */
export const isNobody = name => NOBODY.test(name) || NO_NAME.test(name) || /^(?:every(?:one|body)|nobody|(?:most|many|some)?\s*people)\b/iu.test(name);

const person = name => {
  const bare = name?.trim().replace(/^我?(?:刚刚?|也)?(?:看到|看了|看见|收到|听到?)了?(?=.)|^有(?:一?[个位]|些|几[个位])?(?=.)|(?:那边|那里|那儿|那)$/gu, "");
  return !bare || isNobody(bare) ? null : plain(bare);
};

// ---- Saying nothing, and asking ----

const CHATTER = regex(`^${words(`ok(?:ay)? k+ thanks? thank you ty thx so much very cool great nice good morning night evening afternoon lo+l lmao (?:ha)+h? wow o+h+
  omg wtf y(?:es|ep|eah|up|ay) no+ nope sure hi hello hey all everyone guys really seriously srsly huh h?m+ wait what damn ugh sad same here bye see later got it
  noted me right true way idea clue worries problem for too source there
  好[的吧哒滴嘞]? 收到[啦了]? 谢谢?[你您啦大家]* 多谢 辛苦[了啦]? 嗯+ 哦+ 啊+ 哇+ 哈+ 呜+ 唉 哎 耶 是[的啊]? 对[的啊]?(?:对对?)? 行 早 早上好 晚安 大家好 你好 在吗 真的吗? 真的假的
  不[是会]吧 天[哪啊] 知道[了啦] 明白[了啦]? 了解 可以 没事 没问题 没关系 太?[好棒]了 完了 惨了 离谱 笑死[我了]*`)}$`);
const UNSURE = /^(?:(?:i\s+)?(?:do\s?n['’]?t|do not)\s+know(?:\s+(?:either|yet|anything))?|idk|(?:i['’]?m\s+)?not\s+sure|no\s+(?:idea|clue)|我?也?(?:不知道|不清楚|不确定|没听说)[啊呢呀诶]?)$/iu;
const LEFT_OUT = /<[^>\n]*>|\[[\p{L} ]{1,12}\]|https?:\/\/\S+/giu;

/** Thanks, a greeting, a picture, "no idea". `names` are the people such a message may be for. */
export function saysNothing(text, names = []) {
  if (text.includes("撤回了一条消息")) return true;
  if (/https?:\/\//iu.test(text)) return false;
  const bare = names.reduce((rest, name) => rest.replaceAll("@" + name, " ").replaceAll(name, " "), text.replace(LEFT_OUT, " "));
  return bare.split(/[,，.!?;。！？；~～\n]+/u).map(part => part.trim()).filter(Boolean)
    .every(part => UNSURE.test(part) || part.split(/[^\p{L}\p{N}'’]+/u).filter(Boolean).every(word => CHATTER.test(word)));
}

const TO_BE = "is are was were do does did can could will would should has have had";
const HEY = String.raw`(?:(?:so|and|but|hey|hi|hello|ok|okay|well|wait)[\s,]+)*`;
const ASKS = [
  /[?？]\s*$/u,
  regex(String.raw`^${HEY}${words("what who whose whom where when why how which")}(?:['’](?:s|re|d)\b|\s+${words(TO_BE + " many much long far come about to told said says knows time day")}\b|\s*$)`),
  // "Who won the election", but not "What I heard is ..." or "How the shop works, ...".
  regex(String.raw`^${HEY}${words("what who whose whom why how which")}\s+(?!${words("i we you he she it they the an? my our your his her their this that these those ever")}\b)[^,，]+$`),
  regex(String.raw`^${HEY}(?!(?:have|did)\s+you\s+hear)${words(TO_BE + " am may might")}\s+${words("i you he she it we they this that there the my your our his her their any anyone anybody someone somebody everyone everybody all")}\b`),
  /^says\s+who\b|\b(?:why|who|what|when|where|how\s+come)\s*$/iu,
  // "Is coffee bad for you", but not "Will Smith is coming", "is closed today" or "can confirm".
  regex(String.raw`^${HEY}${words(TO_BE)}\s+(?!${words("not confirm open shut true right wrong off on no now too so still also already really just")}\b|\p{L}+(?:ed|ing)\b)\p{L}+\s(?!.*\b(?:is|are|was|were|will|has|have)\b)`),
  /(?:吗|么|什么|啥|怎么办|怎么样|怎么回事|多少|哪里?|哪儿|哪个|几点|谁)[呀啊呢吧了的]{0,2}\s*[。.!！~～…]*$/u,
  /^(?:请问|那|所以|但是?|可是|你好[,，]?\s*)?(?:(?:什么|啥|怎么|谁|哪里?|哪儿)(?!都|也|怕)|咋|为什么|为啥|几点|你能|你会|你可以|你是)|谁(?:说|讲|告诉|发|传)[^，。]{0,3}$/u,
  /(\p{Script=Han})[不没]\1|可不可以/u,
];
/** One sentence that asks, also without a question mark. */
export const asks = sentence => ASKS.some(pattern => pattern.test(sentence.trim()));

/** Its sentences, each with the mark it ends on. "10.30" and "1.5" stay whole. */
export const sentences = text => text.split(/(?<=[.!?…])(?=\s|$)|(?<=[。！？])|\n+/u).map(part => part.trim()).filter(Boolean);
export const onlyAsks = (text, names) => sentences(text).every(part => asks(part) || saysNothing(part, names));

const TO_AN_AI = regex(String.raw`^(?:please\s+)?(?:help(?:\s+me\b|\s*[.!]*$)|${words("tell_me show_me give_me explain")}\b|i\s+(?:want|need|would\s+like)\s+(?:to|you)\b)|^(?:请(?:问|帮|你|给我|告诉)|帮我|帮忙|给我|告诉我|教我|介绍|解释|说说|讲讲|举[个几一]|我[想要](?:知道|问|了解))`);
/** Whether somebody talks to the page itself, as to an assistant, instead of telling it what they heard. */
export const asksPage = text => text.trim() !== "" && (onlyAsks(text) || TO_AN_AI.test(text.trim()));

// ---- How somebody knows ----

// First hand. A sentence often leaves the "I" out.
const SAW = regex([
  String.raw`\b(?:I|we)(?:['’]m|['’]re|\s+am|\s+are|\s+was|\s+were|['’]ve\s+been)\s+(?:\w+\s+){0,2}?(?:here|there|at|in\s+front|outside|inside|on\s+site|standing|looking\s+at)\b`,
  String.raw`(?:\b(?:I|we)(?:['’]ve)?|^|[,.;!]\s*)\s*(?:(?:just|also|actually)\s+)*(?:saw|seen|watched|checked|noticed|walked|went|passed|drove|visited|tried|tested|witnessed)\b`,
  String.raw`\b(?:my\s+own\s+eyes|first-?hand|in\s+person|standing\s+(?:outside|in\s+front))\b`,
  String.raw`\b(?:I|we)\s+(?:(?:work|live)\s+(?:here|there|at|in|next|near|across)|can\s+(?:see|smell|hear|feel))\b|\b(?:been|stuck|standing|sitting|waiting)\s+(?:\w+\s+){0,2}?here\b|\bgot\s+(?:back|here|there|home)\b`,
  "亲眼|亲自|(?:^|[，。！,.!]\\s*)刚(?:刚|才)?(?:路过|经过|从|去|到|看)",
  `我(?:刚刚?|刚才|今天|昨天|前天|早上|上午|中午|下午|晚上|每天|天天|经常|也|正|现在|就)*(?:看到|看见|见到|路过|经过|去过|去了|到了|试过|试了|吃过|买过|住|从[^，。]{1,8}?(?:回来|出来|过来|下来|走|过)|在(?:这|那|外面|里面|店里|旁边|附近|路上|[^，。]{0,6}?(?:现场|门口|路口|楼[上下]?|站|店|场|馆|桥|学校|教室|医院|食堂|超市|公司|银行|上班|工作)))`,
].join("|"));
const ONLINE = /\bonline\b|\bon\s+the\s+(?:internet|web|net)\b|网上|网络上/iu;

const SAYS = words(`told_(?:me|us|everyone|everybody|them) tells_(?:me|us) says? said wrote writes posted announced confirms? confirmed reports reported mentioned
  texted messaged emailed called(?!_off) informed let_(?:me|us)_know insists claims thinks sent saw checked asked`);
const FROM_OR_OF = String.raw`(?:\s+(?:of\s+(?:mine|ours)|(?:at|from|in)\s+${ONE}))?`;
const SOON = String.raw`(?:(?:just|also|already|even|actually|has|have|both|all)\s+)*`;
// The words between who and what they do: "老师刚刚在群里也说了".
const WHEN = "(?:刚刚?|刚才|今天|昨天|早上|昨晚|也|都|已经|亲口|这么|开会时?|当面|给(?:我们?|你们?|咱们?|大家)|在?(?:会上|课上|电话里|微信[上里]))*";
const START = String.raw`(?:^|[，。！？；,.!?;]\s*)(?:是|就是)?`;

// Who sent or posted it, wherever that was.
const SENT = [
  regex(String.raw`\b(?:e-?mail|text|message|letter|call|note|notice|announcement|memo)\s+(?:from|by)\s+(${ONE})`),
  regex(`(?:${START}|看到了?|看了|看见|收到了?|有)(${NAME})\\s?${WHEN}在[^，。\\s]{0,6}?(?:群|朋友圈|微博)里?${WHEN}(?:说|讲|发|通知|提|转)`),
  regex(`(?:${START}|看到了?|看了|看见|收到了?|有)(${NAME})\\s?${WHEN}(?:发(?:的|了|来的?|过)?[个条封张]?(?:邮件|短信|消息|微信|公告|通知|文件|截图|照片)|群发|来电|打(?:了|来)?个?电话(?:来|说|通知))`),
  regex(`${START}(${NAME})\\s?${WHEN}(?:打(?:了|过)?个?电话了?(?=$|[，。！,.!])|(?:发|转|传|推)给(?:我们?|大家)|贴[在到]|写在|发[在到])`),
  regex(`${START}(${NAME})的?(?:邮件|短信|消息|微信)[里上]?${WHEN}(?:说|写|讲|通知)`),
  regex(`(?:收到|接到|看到|看了|有)了?(${NAME})的(?:邮件|短信|消息|微信|公告|通知|文件|信|电话)`),
];
const READ = [
  /https?:\/\/(?:www\.)?([^\s/]+)/iu,
  regex(String.raw`\b(?:according\s+to|per|via|from|on|in|read|saw|seen|see|checked|visited|opened|looked\s+at|there(?:['’]s|\s+is|\s+was))\s+(${A_PLACE})\b(?!\s+office)`),
  regex(`(?:(?<!没有?)(?:看到?了?|看见|查到?了?|翻了?|收到了?|贴了?|刷到了?|有)|根据|据|按照?)[^，。！？,.!?]{0,8}?(${PLACE_ZH})`),
  regex(`(${PLACE_ZH})(?:上面?|里面?|中)?(?:有?(?:专家|记者|主持人|教授|医生|人))?(?:也|都|已经|刚刚?|刚才|今天|昨天|早就|还|就|是)*(?:说|写|显示|发|贴|讲|报道|报了|报过|登|挂|推送|看到|看见|看的|刷到|有|提到|公布)`),
  // "12306 上显示晚点": a page or a screen that the list above does not have.
  regex(`${START}(${NAME})\\s?(?<![早晚马网路以])上面?${WHEN}(?:显示|写|标|看到|查到)`),
];
const TOLD = [
  regex(String.raw`\b(?:according\s+to|(?:heard|got|know|learned|learnt|read)(?:\s+(?:it|this|that|about\s+it))?\s+(?:from|through|via))\s+(${ONE})`),
  regex(String.raw`(?:\b(?:I|we)(?:['’]ve)?|^|[,.;:!?]\s*|\band)\s*${SOON}(?:asked|called(?!\s+off)|phoned|rang|emailed|texted|messaged|(?:checked|confirmed)\s+with|(?:spoke|talked)\s+(?:to|with)|(?:got\s+)?off\s+the\s+phone\s+with)\s+(${ONE})`),
  regex(String.raw`(?:^|[,.;:!?]\s*|\b(?:and|but|because|since|as|coz|cuz|what)\s+)(${ONE}${FROM_OR_OF})\s+${SOON}${SAYS}\b`),
  regex(String.raw`(?:^|[,.;:!?]\s*|\b(?:and|but|because|since|as)\s+)(${ONE})\s+${SOON}(?:heard\b|${words("put_up put left hung_up hung taped gave handed showed forwarded shared got received")}\s+(?:(?:me|us|everyone|everybody)\s+)?(?:the\s+same|an?|the|that|this)\s+${words("e?-?mail text message letter call note notice sign leaflet flyer link video screenshot photo picture")}\b|(?:gave|handed|showed)\s+it\s+to\s+(?:me|us)\b)`),
  regex(String.raw`(?:^|[,.;:!?]\s*|\b(?:and|but|because|since|as)\s+)(${ONE})\s+(?:works\s+(?:there|at|for|in)|(?:went|was|were)\s+there)\b`),
  regex(`问(?:过|了|的是?|到)(?:问|一下|一声|下)?(${NAME})(?=$|[，。！？,.!?\\s]|说|才|的)`),
  regex(`(?:跟|和|找|向)(${NAME})再?(?:确认|核实|打听|求证|问)[过了]?`),
  regex(`给(${NAME})(?:打[了过]?个?(?:电话|客服)|发[了过]?(?:邮件|消息|微信|短信))`),
  regex(`打[了过]?个?电话(?:给|问|到)了?(${NAME})(?=$|[，。！？,.!?\\s了])`),
  regex(`(?:听|据|从|根据|来自|转自)\\s*(${NAME})\\s?(?:上|里|那里?|那儿|那边)?\\s?(?:说|讲|告诉|报道|写|发布|发|通知|公布|得知|知道|看到|看见|看的|听的|听到|听来|的消息)`),
  regex(`${START}(${NAME})\\s?${WHEN}(?:告诉|[跟和对]我们?说|通知|说|讲|发布|宣布|提到|确认|证实)`),
  regex(`${START}(${NAME})(?:就|也)?在(?:那里?|那儿|那边|里面|[^\\s，。]{1,8}?)(?:上班|工作)`),
];
const LEAD = /^(?:(?:yes|yep|yeah|no|nope|nah|ok|okay|hey|hi|well|so|oh|ah+|um+|uh+|h?m+|wow|wait|weird|sorry|same|right|true|really|actually|lol|haha|是的?|对的?|嗯+|哦+|不是|不对|没错|确实|真的|好的?|收到|哈+)[\s,，:：!！.。]+)+/iu;
const PASSES_ON = /\b(?:told|tells?|says?|said|heard|hear|from|according to|per|via|asked|confirm(?:s|ed)|mention(?:s|ed)|post(?:s|ed)|reports|reported|wrote|writes|shared?|forward(?:s|ed)|sent|quot(?:es|ing)|repeats?)\b|说|讲|告诉|听|据|转发|转自|发的|通知|问过|问了|提到/iu;
// Somebody's mother is not that somebody.
export const KIN = "(?:妈妈?|爸爸?|哥哥?|姐姐?|弟弟?|妹妹?|奶奶|爷爷|叔叔|阿姨|老公|老婆|(?:[男女]?朋|室|校)友|同[学事]|老师|邻居|老板|领导)";

const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isHan = text => /\p{Script=Han}/u.test(text);
const mentions = (text, name) => regex(isHan(name) ? `${escaped(name)}(?!的?${KIN})` : String.raw`(?<![\p{L}\p{N}])${escaped(name)}(?![\p{L}\p{N}]|['’]s\s+${WORD}\s+${SAYS})`).test(text);
const passesOn = (text, name) => regex(isHan(name)
  ? `(?:听|问[过了]?|据|从|是|跟|和)${escaped(name)}(?!的?${KIN})|${escaped(name)}(?!的?${KIN})[^，。！？,.!?]{0,8}?(?:说|讲|告诉|发|通知|转|提)`
  : String.raw`\b(?:from|per|via|by|asked|to|with)\s+${escaped(name)}(?![\p{L}\p{N}'’])|(?<![\p{L}\p{N}])${escaped(name)}(?:\s+${words("just also already both has have")})*\s+${SAYS}\b`).test(text);

/** The names one person goes by: 妈妈 as 你妈 or 我妈, "Lily（助教）" as either of the two, "3栋张姐" as 张姐, and a full name's first name. */
function calledBy(name) {
  const [, kin] = /^(\p{Script=Han})\1$/u.exec(name) ?? [];
  if (kin) return [name, ..."你我咱老".split("").map(whose => whose + kin)];
  const [, outside, inside] = /^(.+?)\s*[（(](.+?)[)）]$/u.exec(name) ?? [];
  if (outside) return [name, outside, inside];
  const [, neighbor] = /^\d+\S{0,3}?[栋楼室号-](\p{Script=Han}{2,})$/u.exec(name) ?? [];
  if (neighbor) return [name, neighbor];
  const [first, second] = name.split(/\s+/);
  return second && /^\p{Lu}/u.test(first) && /^\p{Lu}/u.test(second) && !/^(?:my|the|our|dr|mrs?|ms|prof)\b/iu.test(first) ? [name, first] : [name];
}

// "Who told you?", and an answer that is only a name.
const WHO_SAYS = /\b(?:who|where|source|since\s+when|how\s+(?:do|did)\s+you\s+know|sure|official)\b|谁|哪(?:里|儿|来)|怎么知道|确定吗/iu;
/** Whom a speaker names when somebody has just asked them who says so. */
export function namedWhenAsked(question, answer) {
  const bare = answer.replace(LEAD, "").replace(/[.!。！\s]+$/u, "");
  return asks(question) && WHO_SAYS.test(question) && regex(`^(?:${LONG}|${NAME})$`).test(bare) && !saysNothing(bare) ? person(bare) : null;
}

/** How a speaker knows, from one message: { how: "own" }, whom or what they have it `from`, or null. */
export function knowsFrom(speaker, text, speakers) {
  // "You read it on Facebook again" says nothing about how the speaker knows.
  const bare = text.replace(LEAD, "").replace(/^(?:我?也?)听说(?=.{2})/u, "").replace(/(?:^|(?<=[,.;!?]\s*))you\b(?!r)[^,.;!?]*|(?:^|(?<=[，。！？]))[^，。！？]{0,4}你(?=[又也是看听说在不没从刚就还都])[^，。！？]*/giu, "");
  const others = speakers.filter(other => nameKey(other) !== nameKey(speaker) && !/^(?:me|you|我|你)$/iu.test(other));
  const small = text.toLowerCase();
  const among = test => others.find(other => calledBy(other).some(name => small.includes(name.toLowerCase()) && test(text, name)));
  const first = patterns => {
    for (const pattern of patterns) {
      const from = person(pattern.exec(bare)?.[1]);
      if (from && nameKey(from) !== nameKey(speaker)) return { from: others.find(other => calledBy(other).some(name => nameKey(name) === nameKey(from))) ?? from };
    }
    return null;
  };
  const told = among(passesOn);
  if (told) return { from: told };
  const found = first(SENT) ?? first(READ);
  if (found) return found;
  if (SAW.test(text) && !ONLINE.test(text)) return { how: "own" };
  const named = PASSES_ON.test(text) && among(mentions);
  return named ? { from: named } : first(TOLD);
}

// ---- What is claimed ----

const MONTH = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

// A web address keeps its small letters.
export const upper = text => (/^(?:https?:\/\/|\S+\.\p{L}{2,}$)/u.test(text) ? text : text.replace(/^\p{Ll}/u, letter => letter.toUpperCase()));

const WHO_SAID = [
  regex(String.raw`^(?:i\s+(?:just\s+)?(?:heard|read|saw)(?:\s+(?:from|on|in)\s+${ONE})?|${ONE}\s+${SOON}(?:told\s+(?:me|us)|says?|said|confirmed|wrote|posted)|(?:someone|somebody|people|they|s?he|you)\s+(?:told\s+(?:me|us)|says?|said|are\s+saying))\s+(?:that\s+)?(?=\S+\s+\S|\S*\d|\p{L}+day\b|(?:${words(MONTH.join(" "))})\p{Ll}*$)`),
  regex(`^(?:${NAME})?(?:${PLACE_ZH}[里上]?(?:说|写|显示|标)着?的?|发的(?:${PLACE_ZH}|消息|微信)[里上]?(?:说|写)?的?)是?(?=.{2})`),
  regex(`^(?:(?:我?也?听|据)?${NAME}\\s?${WHEN}(?:告诉我们?|[跟和对]我们?说|说)|我?也?听说|据说)[，,:：]?(?=[^的了过].)`),
];
const WHERE_FROM = [
  /[,，]?\s+according\s+to\b.*$/iu,
  regex(String.raw`[,，;]\s*(?:(?:and|because|as|since)\s+)?(?:(?:I|we|saw|heard|just|my)\b|it(?:['’]s|\s+is|\s+was)\s+(?:(?:also|written|posted|announced)\s+)*(?:on|in)\s+${A_PLACE}\b|there(?:['’]s|\s+is)\s+an?\b|${ONE}\s+${SOON}${SAYS}\b).*$`),
  /[,，]\s*(?:我|听|刚|亲眼|据|从).*$/u,
  /[,，]\s*[^，,。]{1,12}?(?:说|写|讲|发|告诉|通知|显示|看到|贴)[^，,。]{0,5}$/u,
];
const OPENS = /^(?:(?:(?:guys|everyone|all|no|not\s+true|听说|话说|各位|大家好|不对|不是|没有[吧啊]?|其实|是的|对|so|well)(?=[,，:：!！])|so(?=\s+(?:the|it|he|she|they|we|i|my|there|apparently)\b)|hey|hi|fyi|btw|omg|ok|hm+|nope|actually|apparently|supposedly|yes|yeah|heads\s+up|guess\s+what|psa|(?:just\s+)?heard(?:\s+that)?(?=\s+\S+\s+\S)|i\s+(?:think|guess|believe)(?:\s+that)?|我(?:觉得|记得|以为|感觉)是?(?=.))[,，:：!！\s]*(?<![a-z])(?=.))+/iu;

/** What is claimed, without the words around it that say who told whom. */
export function claimOf(text) {
  const parts = sentences(text.replace(LEFT_OUT, "").replace(/[\p{Extended_Pictographic}\ufe0f]/gu, "")).filter(part => !saysNothing(part));
  let bare = (parts.find(part => !asks(part)) ?? parts[0] ?? text).trim().replace(/[.!?。！？…]+$/u, "").replace(OPENS, "");
  for (const pattern of WHO_SAID) bare = bare.replace(pattern, "");
  for (const pattern of WHERE_FROM) bare = bare.replace(pattern, "");
  return upper(bare.trim()).slice(0, 160);
}

// ---- When two people say different things ----

const DENIES = regex([
  String.raw`^(?:no|nope|nah|wrong|false|fake|untrue|incorrect|not\s+true)\b`,
  String.raw`^(?:that|it|this)(?:(?:['’]s|\s+is)\s+(?:wrong|false|fake|an?\s+(?:lie|rumou?r|joke|myth|hoax|scam)|nonsense|not\s+(?:true|right|correct))|\s+isn['’]t\s+(?:true|right|correct))\b`,
  "^(?:不是|不对|错了|假的|谣言|并没|并不|才没|哪有|别听|瞎说|胡说|不可能|没用|没效果|没这回事|没有的事|没有(?=$|[，,。.！!啊吧呀]))",
].join("|"));
/** Whether a message says outright that the matter is not so. */
export const denies = text => DENIES.test(text.trim());

const DAYS = [
  [/\bmon(?:days?)?\b|(?:周|星期|礼拜)一/iu, 1], [/\btue(?:s(?:days?)?)?\b|(?:周|星期|礼拜)二/iu, 2], [/\bwed(?:nesdays?)?\b|(?:周|星期|礼拜)三/iu, 3],
  [/\bthu(?:rs?(?:days?)?)?\b|(?:周|星期|礼拜)四/iu, 4], [/\bfri(?:days?)?\b|(?:周|星期|礼拜)五/iu, 5], [/\bsaturdays?\b|(?:周|星期|礼拜)六/iu, 6], [/\bsundays?\b|(?:周|星期|礼拜)[日天]/iu, 7],
];
const MONTHS = "(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*";
const NUMBERS = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
const NOT = /(?:\bnot|n['’]t|\bnever|\bno\s+longer)(?:\s+(?:be|been|being|going|to|yet|even|really|actually))*\s*$|(?:没有?|不|未|别)[会被用]?$/iu;
const SHUT = /\b(?:closed|shut|cancell?ed|called\s+off|no\s+(?:class(?:es)?|lectures?|lessons?|school|training|practice|meeting|exam|bus(?:es)?|trains?|trams?))\b|关门|关着|关了|关闭|闭馆|停业|歇业|取消|停课|(?:没有?|不|未)开(?=$|[，。！,.!啊呢了哦啦])/giu;
const RUNS = /\bopen\b|(?<=(?:\bis|\bare|['’]s|['’]re)\s+(?:still\s+)?)on\b(?=\s*(?:$|[,.!?;]|today|tonight|as\s+planned))|开门|开着|营业|开放|开馆|照常|(?:没有?|不|未)关(?=$|[，。！,.!啊呢了哦啦])/giu;

// What a sentence pins down: weekdays, months, hours, dates, amounts, numbers with their unit, and whether something is open or goes ahead.
function facts(text) {
  const all = (pattern, read) => [...text.matchAll(pattern)].map(read).filter(value => value !== null);
  const clock = (hour, minutes = 0) => (Number(hour) % 12) * 60 + Number(minutes || 0);
  const said = (pattern, state) => all(pattern, match => (NOT.test(text.slice(Math.max(0, match.index - 24), match.index)) ? !state : state));
  return [
    DAYS.filter(([pattern]) => pattern.test(text)).map(([, day]) => day),
    [
      ...all(/\b(Jan|Feb|Mar|Apr|May(?!\s+(?:I|we|you|be)\b)|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?:uary|ruary|ch|il|e|y|ust|t(?:ember)?|ober|ember)?\b/gu, ([, month]) => MONTH.indexOf(month) + 1),
      ...all(/(\d{1,2}|十[一二]?|[一二三四五六七八九])月/gu, ([, month]) => Number(NUMBERS[month] ?? month)),
    ],
    [
      ...all(/\b(\d{1,2})(?:[:.](\d{2}))?\s?[ap]\.?m\b/giu, ([, hour, minutes]) => clock(hour, minutes)),
      ...all(/\b(\d{1,2}):(\d{2})\b(?!\s?[ap]\.?m)/giu, ([, hour, minutes]) => clock(hour, minutes)),
      ...all(/^(\d{1,2})(?=(?:\s+(?:i\s+think|maybe|sharp|actually|not|o['’]clock)\b.*|[\s.,!]*)$)/giu, ([, hour]) => clock(hour)),
      ...all(/\bat\s(\d{1,2})\b(?![:.]\d|\s?[ap]\.?m|\s?%)/giu, ([, hour]) => clock(hour)),
      ...all(/\b(?:says|said|told\s+(?:me|us)|it['’]?s|until|till|before|after)\s(\d{1,2})(?=\s*(?:$|[.,!?;](?:\s|$)|(?:tomorrow|today|tonight|sharp|o['’]clock|now|not)\b))/giu, ([, hour]) => clock(hour)),
      ...all(/(\d{1,2}|十[一二]?|[二三四五六七八九两])点(半|\d{1,2})?/gu, ([, hour, minutes]) => clock(NUMBERS[hour] ?? hour, minutes === "半" ? 30 : minutes)),
    ],
    [...all(/(\d{1,2})[号日]/gu, ([, day]) => Number(day)), ...all(regex(String.raw`\b${MONTHS}\.?\s+(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?${MONTHS}\b`, "giu"), ([, after, before]) => Number(after ?? before))],
    [...all(/\b(next|this)\s+(week|month|year)\b/giu, ([, which, span]) => (which + " " + span).toLowerCase()), ...all(/明天|后天|(?<!下)下下?(?:周|星期|礼拜|个?月)|[这本](?:周|星期|礼拜|个?月)|[今明后]年/gu, ([when]) => when.replace("个", "").replace("本", "这"))],
    all(/(\d+(?:[.,]\d+)?)\s?(?:%|percent)/giu, ([, sum]) => sum),
    all(/[€$£]\s?(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s?(?:€|euros?\b|dollars?\b|块|元|欧)/giu, ([, before, after]) => before ?? after),
    all(/(\d[\d,.]*)\s?(?!(?:am|pm|st|nd|rd|th|i|we|it|and|or|but|to|is|in|on|at|of|by|for|the|not|if|so|as|from)\b)([a-z]+)\b/giu, ([, sum, unit]) => [unit.toLowerCase().replace(/(?<=..)s$/u, ""), sum.replace(/[,.]$/u, "").replaceAll(",", "")]),
    [...said(SHUT, false), ...said(RUNS, true)],
  ];
}

// The words that a sentence says are not so: "hasn't moved", "没有延长", "没改".
const NOT_SO = /(?:\bnot|n['’]t|\bnever|\bno\s+longer)\s+(?:(?:been|be|being|going|to|an?|the|yet|even|really|actually)\s+)*([a-z]{4,})|(?:没有?|不|未|别)[会能用再被要]?(\p{Script=Han}{1,2})/giu;
const notSo = text => [...text.matchAll(NOT_SO)].flatMap(([, word, two]) => (word ? [word.toLowerCase()] : [two, two[0]].filter(part => part.length > 1 || /[改停封来去变涨降卖坏考]/u.test(part))));

const terms = text => new Set([...text.toLowerCase().matchAll(/[a-z]{4,}|(?=(\p{Script=Han}{2}))/gu)].map(match => match[1] ?? match[0]).filter(term => term && !/day$|^[周期拜]/u.test(term)));

/** Whether a message says something else than a claim does: another day, hour or amount, or closed against open. */
export function differs(claim, message) {
  if (!claim || !message) return false;
  const [one, other] = [facts(claim), facts(message)];
  const apart = index => one[index].length > 0 && other[index].length > 0 && !one[index].some(value => other[index].includes(value));
  if (apart(one.length - 1)) return true;
  // "8,849 m" against "8,848 m".
  const units = one.length - 2;
  for (const [unit] of one[units]) {
    const sums = list => list[units].filter(([other]) => other === unit).map(([, sum]) => sum);
    if (sums(other).length > 0 && !sums(one).some(sum => sums(other).includes(sum))) return true;
  }
  // "I saw the notice on Monday" is about the speaker's Monday.
  const shared = terms(claim);
  const own = /^(?:i|we|my|just)\b|^(?:我|刚)/iu.test(message.trim()) && !/\b(?:think|thought|heard|believe|remember|says?|said|told|it['’]?s|is|are)\b|[听说讲是]|记得|觉得|以为/iu.test(message)
    && ![...terms(message)].some(term => shared.has(term));
  if (!own && one.slice(0, units).some((_, index) => apart(index))) return true;
  const [not, notHere] = [notSo(claim), notSo(message)];
  const has = (text, word) => (isHan(word) ? text.includes(word) : regex(String.raw`\b${word}`).test(text));
  return not.some(word => has(message, word) && !notHere.includes(word)) || notHere.some(word => has(claim, word) && !not.includes(word));
}
