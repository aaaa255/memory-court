import { MAX_VOICES, newVoice } from "./counter.js";
import { nameKey } from "./weigh.js";

/* Reads what a visitor heard, in their own words or as a conversation copied from a messenger, into claims for the
   source counter: who says it, and how each of them knows. It goes by names and by a few turns of phrase in English
   and Chinese, needs no model, and sends nothing anywhere. It guesses nothing: whoever does not say how they know
   stays without it, for the visitor to fill in. */

const MAX_TEXT = 20000;

const words = list => list.trim().split(/\s+/).join("|");

// One message to a line, as "Ana: text" or with the time before or after the name, or a line with the name and the time
// above the text. WhatsApp, Telegram, Slack, Discord and WeChat copy one of these.
const CLOCK = String.raw`\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[ap]\.?m\b\.?)?`;
const DAY = String.raw`(?:\d{1,4}[./-]\d{1,2}(?:[./-]\d{1,4})?|(?:\d{4}年)?\d{1,2}月\d{1,2}日|(?:today|yesterday|mon|tue|wed|thu|fri|sat|sun)[a-z]*|今天|昨天|前天|(?:星期|周)[一二三四五六日天])`;
const STAMP = String.raw`[\[(（]?(?:${DAY}[,，]?\s*(?:at\s+)?)?(?:上午|下午|晚上|凌晨|早上|中午)?\s*${CLOCK}[\])）]?`;
const NAME = String.raw`[^\s:：][^:：]{0,39}?`;
const SAID = new RegExp(String.raw`^(?:${STAMP}\s*[-–—]?\s*)?(${NAME})(?:\s+${STAMP})?\s*[:：](?!\d\d|//)\s*(.*)$`, "iu");
const HEADED = new RegExp(String.raw`^(${NAME})\s*[,，—–-]?\s*${STAMP}$`, "iu");
const NOT_A_NAME = new RegExp(`^(?:${words("https? note ps re fwd? subject from to cc date time place where when who what why how update edit reminder warning breaking fyi btw sources? claim q 注 备注 时间 地点 主题 来源 问 答")})$`, "iu");
const SPEAKS = /\s*(?:\b(?:says?|said|wrote|writes|replied|told me)|说|讲|表示|告诉我)$/iu;

const isName = name => /\p{L}/u.test(name) && !NOT_A_NAME.test(name) && !/[.!?。！？,，;；"“”/\\]/u.test(name.replace(/\b(?:dr|mrs?|ms|st|prof)\./iu, ""))
  && name.split(/\s+/).length <= 4;

function conversation(lines) {
  const messages = [];
  let loose = 0;
  for (const line of lines) {
    const headed = HEADED.exec(line);
    const said = headed ? null : SAID.exec(line);
    const name = ((headed ?? said)?.[1] ?? "").replace(/[\p{Extended_Pictographic}\ufe0f]/gu, "").trim().replace(SPEAKS, "");
    if (name && isName(name)) messages.push({ name, text: said?.[2] ?? "" });
    else if (messages.length > 0) messages.at(-1).text += "\n" + line;
    else loose++;
  }
  return messages.length > 1 || (messages.length === 1 && loose === 0 && messages[0].text) ? messages : null;
}

// Messages that say nothing about the matter: thanks, a greeting, a picture.
const CHATTER = new RegExp(`^(?:${words("ok(?:ay)? k thanks? thank you ty thx so much cool great nice good morning night evening lol (?:ha)+h? wow oh omg y(?:es|ep|eah|up) no(?:pe)? sure hi hello hey all everyone 好[的吧哒]? 收到 谢谢[你您啦]? 多谢 嗯+ 哦+ 啊+ 哈+ 是[的啊]? 对[的啊]? 行 早 早上好 晚安 大家好 真的")})$`, "iu");
const LEFT_OUT = /<[^>\n]*>|\[[\p{L} ]{1,12}\]|https?:\/\/\S+/giu;
const saysNothing = text => !/[?？]/.test(text) && !text.includes("撤回了一条消息")
  ? text.replace(LEFT_OUT, "").split(/[^\p{L}\p{N}'’]+/u).filter(Boolean).every(word => CHATTER.test(word)) && !/https?:\/\//i.test(text)
  : text.includes("撤回了一条消息");
const ASKS = /[?？]\s*$/u;
const DENIES = /^(?:(?:no|nope|not true|wrong|false|actually|but)\b|that(?:'s|’s| is) (?:not|wrong)|it(?:'s|’s| is)(?:n't| not)|不是|不对|没有|错了|假的|谣言|其实|并没有)/iu;

// First hand. A sentence often leaves the "I" out.
const SAW = new RegExp([
  String.raw`\bI(?:'m|’m| am| was|'ve been|’ve been)\s+(?:\w+\s+){0,2}?(?:here|there|at|in front|outside|inside|on site|standing|looking at)\b`,
  String.raw`(?:\bI(?:'ve|’ve)?|^|[,.;!]\s*)\s*(?:just\s+|also\s+|actually\s+)*(?:saw|seen|watched|checked|noticed|walked|went|passed|drove|visited|tried|tested|witnessed)\b`,
  String.raw`\b(?:my own eyes|first-?hand|in person|standing (?:outside|in front))\b`,
  "亲眼|亲自|(?:^|[，。！,.!]\\s*)刚(?:刚|才)?(?:路过|经过|从|去|到|看)",
  "我(?:刚刚?|刚才|今天|昨天|早上|也|正|现在|就)*(?:看到|看见|见到|路过|经过|去过|去了|到了|在现场|在门口|在这|在那|在外面|试过|试了)",
].join("|"), "iu");
const PASSES_ON = /\b(?:told|tells?|says?|said|heard|hear|from|according to|per|via|asked|confirm(?:s|ed)|mention(?:s|ed)|post(?:s|ed)|reports|reported|wrote|writes|shared?|forward(?:s|ed)|sent|quot(?:es|ing)|repeats?)\b|说|讲|告诉|听|据|转发|转自|发的|通知|问过|问了|提到/iu;

// Something to read, or somebody who is not in the conversation.
const PLACE = `(?:${words("website webpage web\\spage site page homepage news newspaper paper article post blog report e-?mail newsletter app feed channel notice sign poster announcement press\\srelease statement radio tv forum thread wiki(?:pedia)? twitter facebook instagram reddit tiktok youtube linkedin google(?:\\smaps)? calendar document spreadsheet")})`;
const OF = String.raw`(?:(?:the|a|an|my|our|your|their|his|her|this|some)\s+)?`;
const WORD = String.raw`[\p{L}\p{N}'’-]+`;
const ELSEWHERE = [
  /https?:\/\/(?:www\.)?([^\s/]+)/iu,
  new RegExp(String.raw`\b(?:according to|per|via|from|on|in|read|saw|see|checked)\s+(${OF}(?:${WORD}\s+){0,2}?${PLACE})\b(?!\s+office)`, "iu"),
  /(?:看到?了?|看见|查了?|根据|据)[^，。！？,.!?]{0,8}?(公告|通知|告示|海报|官网|网站|网页|新闻|公众号|朋友圈|微博|短信|邮件|报纸|文件)|(官网|网站|网页|新闻|公众号|朋友圈|微博|短信|邮件|报纸|电视|广播|公告)(?:上面?|里)?(?:说|写|显示|发|贴|讲|报道)/u,
  new RegExp(String.raw`\b(?:according to|(?:heard|got|know|learned|read)(?:\s+(?:it|this|that))?\s+(?:from|through|via))\s+(${OF}${WORD}(?:\s+(?!that\b|it\b|and\b|but\b)${WORD})?)`, "iu"),
  new RegExp(String.raw`(?:^|[,.;:!?]\s*|\b(?:and|but|because|since|as)\s+)(${OF}${WORD}(?:\s+${WORD})?)\s+(?:just\s+|also\s+)?(?:told (?:me|us|everyone)|says?|said|wrote|posted|announced|confirmed|reports|reported|mentioned|texted me|called me)\b`, "iu"),
  /(?:听|据|从|根据|来自|转自)\s*([^\s，。！？、：:,.!?]{1,10}?)\s*(?:上|里)?(?:说|讲|告诉|报道|写|发布|发|通知|公布|得知|知道|看到|看见|看的|听的|的消息)/u,
  /(?:^|[，。！？；,.!?;]\s*)([^\s，。！？、：:,.!?]{1,8}?)(?:刚刚?|刚才|也|今天|昨天)?(?:告诉我|跟我说|和我说|通知|说|讲|发布|宣布)/u,
];
const READ = 3; // how many of these patterns are about something to read
const LEAD = /^(?:(?:yes|yep|yeah|no|nope|ok|okay|hey|hi|well|so|oh|wow|是的?|对|嗯|哦|不是|不对)[\s,，:：!！.。]+)+/iu;
const NOBODY = new RegExp(`^(?:${words("i we you he she they it who which that this there everyone everybody someone somebody people nobody what one 我们? 你们? 您 他们? 她们? 它 大家 有人 别人 谁 都 也 是 这 那 就 听 刚 还 所以 但是? 因为 网上")})$`, "iu");

const IS_AI = new RegExp(String.raw`(?<![a-z\d])(?:ai|(?:chat)?gpt(?:-?\d\S*)?|claude|gemini|copilot|siri|alexa|(?:chat)?bot|assistant|perplexity|grok|deepseek|kimi|llama)(?![a-z\d])|机器人|助手|智能体|豆包|文心|通义`, "iu");
const IS_RECORD = new RegExp(String.raw`(?<![a-z\d])(?:alert|notice|news|website|bulletin|announcement|calendar)(?![a-z\d])|通知|公告|官网|新闻|公众号`, "iu");
const kindOf = name => (IS_AI.test(name) ? "ai" : IS_RECORD.test(name) ? "record" : "person");

const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const names = (text, name) => (/\p{Script=Han}/u.test(name) ? text.includes(name)
  : new RegExp(String.raw`(?<![\p{L}\p{N}])${escaped(name)}(?![\p{L}\p{N}])`, "iu").test(text));

function calledBy(name) {
  // Family is called 妈妈 in the list of names, and 你妈 or 我妈 in the text.
  const [, kin] = /^(\p{Script=Han})\1$/u.exec(name) ?? [];
  if (kin) return [name, ..."你我咱老".split("").map(whose => whose + kin)];
  const [first, second] = name.split(/\s+/);
  return second && /^\p{Lu}/u.test(first) && /^\p{Lu}/u.test(second) && !/^(?:my|the|our|dr|mrs?|ms|prof)\b/iu.test(first) ? [name, first] : [name];
}

/** How a speaker knows, from one message: "own", a `name` they heard it from, or nothing. */
function knowsFrom(speaker, text, speakers) {
  const first = ELSEWHERE.slice(0, READ).map(pattern => pattern.exec(text)).find(Boolean);
  const elsewhere = first?.[1] ?? first?.[2];
  if (elsewhere) return { from: elsewhere };
  if (SAW.test(text)) return { how: "own" };
  if (PASSES_ON.test(text)) {
    const told = speakers.find(other => nameKey(other) !== nameKey(speaker) && calledBy(other).some(name => names(text, name)));
    if (told) return { from: told };
  }
  const bare = text.replace(LEAD, "");
  for (const pattern of ELSEWHERE.slice(READ)) {
    const from = pattern.exec(bare)?.[1].trim().replace(/(?:打电话|来电话?|发短信|发消息|发邮件|在群里|那边)来?$/u, "");
    if (from && !NOBODY.test(from) && nameKey(from) !== nameKey(speaker)) return { from };
  }
  return null;
}

// A web address keeps its small letters.
const upper = text => (/^\S+\.\p{L}{2,}$/u.test(text) ? text : text.replace(/^\p{Ll}/u, letter => letter.toUpperCase()));

// What is claimed, without the words around it that say who told whom.
function claimOf(text) {
  const [sentence] = text.replace(LEFT_OUT, "").split(/[.!?。！？\n]/u).map(part => part.trim()).filter(part => part && !saysNothing(part));
  const bare = (sentence ?? text.trim())
    .replace(/^(?:hey|hi|guys|fyi|btw|omg|ok|so|well|no|nope|actually|听说|话说|各位|大家好|不对|不是|其实)[,，:：!！\s]+/iu, "")
    .replace(new RegExp(String.raw`^(?:i\s+(?:just\s+)?(?:heard|read|saw)(?:\s+(?:from|on|in)\s+${OF}${WORD})?|${OF}${WORD}(?:\s+${WORD})?\s+(?:told me|told us|says|said|confirmed|wrote|posted))\s+(?:that\s+)?(?=\S+\s+\S)`, "iu"), "")
    .replace(/^(?:我?听|据)?[^\s，。]{1,8}?(?:告诉我|跟我说|和我说|说)[，,:：]?(?=.{3})/u, "")
    .replace(/[,，]\s*(?:I\b|we\b|saw\b|heard\b|just\b|my\b|according\b|我|听|刚|亲眼).*$/iu, "");
  return upper(bare.trim()).slice(0, 160);
}

// Without speakers: sentences such as "Bo heard it from Ana" and "小李听小王说的".
const PEOPLE = [
  { find: new RegExp(String.raw`^(${OF}${WORD}(?:\s+${WORD})?)\s+(?:has\s+|also\s+|just\s+|only\s+)*(?:heard|got|read|learned)(?:\s+(?:it|that|this|the same))?\s+(?:from|on|in|via)\s+(${OF}${WORD}(?:\s+(?!that\b)${WORD}){0,2})(?:\s+that\s+(.+))?$`, "iu"), read: ([, who, from, claim]) => ({ who, from, claim }) },
  { find: new RegExp(String.raw`^(${OF}${WORD}(?:\s+${WORD})?)\s+(?:also\s+|just\s+)*(?:saw|watched|checked|noticed|witnessed)\s+(?:it|that|this)?\b(?:\s+(?:firsthand|themselves|himself|herself|myself|happen))?\s*(.*)$`, "iu"), read: ([, who, claim]) => ({ who, how: "own", claim }) },
  { find: new RegExp(String.raw`^(${OF}${WORD}(?:\s+${WORD})?)\s+(?:also\s+|just\s+)*(?:told me|told us|says|said|claims|reports|reported|posted|wrote|texted me|confirmed|thinks)\s*(?:that\s+)?(.*)$`, "iu"), read: ([, who, claim]) => ({ who, claim }) },
  { find: /^([^\s，]{1,8}?)(?:也|是|也是)?(?:听|从)([^\s，]{1,10}?)(?:那里|那儿|那)?(?:说|讲|听说|知道|看到|听来)(?:的|了)?，?(.*)$/u, read: ([, who, from, claim]) => ({ who, from, claim }) },
  { find: /^(?:我)?(?:听说?|据)([^\s，]{1,8}?)(?:说|讲|告诉我)，?(.*)$/u, read: ([, who, claim]) => ({ who, claim }) },
  { find: /^([^\s，]{1,8}?)(?:也|今天|刚刚?|刚才|早上)*(?:亲眼|自己)?(?:看到|看见|见到|去过)了?，?(.*)$/u, read: ([, who, claim]) => ({ who, how: "own", claim }) },
  { find: /^([^\s，]{1,8}?)(?:也|今天|刚刚?|刚才)*(?:告诉我|跟我说|和我说|说|表示)，?(.*)$/u, read: ([, who, claim]) => ({ who, claim }) },
];
const ME = /^(?:i|we|我们?)$/iu;

function told(sentence) {
  for (const { find, read } of PEOPLE) {
    const match = find.exec(sentence);
    if (!match) continue;
    const found = read(match);
    // "I heard it from Ana" makes Ana the voice.
    if (ME.test(found.who) && found.from) return { ...found, who: found.from, from: undefined };
    if (ME.test(found.who) ? found.how : !NOBODY.test(found.who)) return found;
  }
  return null;
}

// What sentences say about people, in the order they come.
function readSentences(text) {
  return text.split(/[.!?;。！？；\n]+|[,，]\s*(?:and\s+|but\s+|then\s+|而|但)?|\s+and\s+(?=\p{Lu}|my\s)/u)
    .map(part => told(part.replace(/^(?:and|but|then)\s+/iu, "").trim())).filter(Boolean)
    .map(({ who, how, from, claim }) => ({ name: upper(who), knows: how ? { how } : from ? { from } : null, claim: claim?.trim() ? claimOf(claim) : "" }));
}

// What each speaker says about the matter, in the order they first do, and how they know, from anything they say.
function readMessages(messages) {
  const speakers = new Map();
  messages.forEach(({ name, text }, at) => {
    if (!speakers.has(nameKey(name))) speakers.set(nameKey(name), { name, said: [] });
    speakers.get(nameKey(name)).said.push({ at, text: text.trim() });
  });
  const names = [...speakers.values()].map(speaker => speaker.name);
  return [...speakers.values()].flatMap(({ name, said }) => {
    const read = said.map(message => ({ ...message, knows: knowsFrom(name, message.text, names) }));
    const says = read.find(({ text, knows }) => !saysNothing(text) && (knows || !ASKS.test(text)));
    return says ? [{ name, at: says.at, knows: read.find(({ knows }) => knows)?.knows ?? null, denies: DENIES.test(says.text), claim: claimOf(says.text) }] : [];
  }).sort((one, other) => one.at - other.at);
}

/**
 * What `input` says, as the counter's claims: a `text` and its `voices`. A plain statement is a claim without voices.
 * Who denies the first claim gets a claim of their own, with everybody who heard it from them.
 */
export function claimsFromTalk(input) {
  const text = String(input ?? "").slice(0, MAX_TEXT).replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "").replace(/\u00a0/g, " ").trim();
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length === 0) return [];
  const messages = conversation(lines);
  const found = messages ? readMessages(messages) : readSentences(text);
  if (found.length === 0) return [{ text: messages ? "" : lines.join(" ").slice(0, 300), voices: [] }];

  const claims = [];
  const placed = new Map(); // each voice, with its claim, by the speaker's name
  for (const { name, knows, denies, claim: says } of found) {
    let claim = denies && claims.length > 0 ? claims[1] : placed.get(nameKey(knows?.from ?? ""))?.claim ?? claims[0];
    if (!claim) claims.push(claim = { text: "", voices: [] });
    claim.text ||= says;
    if (placed.has(nameKey(name)) || claim.voices.length === MAX_VOICES) continue;
    const kind = kindOf(name);
    // A notice or a page is itself what others go by.
    const voice = newVoice(kind, name, kind === "record" ? "own" : "");
    claim.voices.push(voice);
    placed.set(nameKey(name), { claim, voice });
  }
  for (const { name, knows } of found) {
    const { claim, voice } = placed.get(nameKey(name)) ?? {};
    if (!voice || !knows) continue;
    const from = knows.from && claim.voices.find(other => nameKey(other.name) === nameKey(knows.from));
    if (from && from !== voice) Object.assign(voice, { how: "voice", from });
    else if (knows.from) Object.assign(voice, { how: "else", where: upper(knows.from) });
    else voice.how = knows.how;
  }
  return claims;
}
