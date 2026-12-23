import { MAX_VOICES, newVoice } from "./counter.js";
import { asks, claimOf, denies, differs, isNobody, KIN, knowsFrom, LONG, NAME, namedWhenAsked, ONE, onlyAsks, PLACE_ZH, saysNothing, upper, words } from "./phrases.js";
import { nameKey } from "./weigh.js";

export { asksPage } from "./phrases.js";

/* Reads what a visitor heard, in their own words or as a conversation copied from a messenger, into claims for the
   source counter: who says it, and how each of them knows. It goes by names and by the turns of phrase in phrases.js,
   needs no model, and sends nothing anywhere. It guesses nothing: whoever does not say how they know stays without
   it, for the visitor to fill in. */

const MAX_TEXT = 20000;
const MAX_CLAIMS = 4;
// So many speakers, and so many parts of a text without speakers, are read. The counter holds fewer.
const MAX_SPEAKERS = 60;
const MAX_PARTS = 200;

// One message to a line, as "Ana: text" or with the time before or after the name, or a line with the name and the time
// above the text. WhatsApp, Telegram, Slack, Discord and WeChat copy one of these.
const CLOCK = String.raw`\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[ap]\.?m\b\.?)?`;
const DAY = String.raw`(?:\d{1,4}[./-]\d{1,2}(?:[./-]\d{1,4})?|(?:\d{4}年)?\d{1,2}月\d{1,2}日|(?:today|yesterday|mon|tue|wed|thu|fri|sat|sun)[a-z]*|今天|昨天|前天|(?:星期|周)[一二三四五六日天])`;
const STAMP = String.raw`[\[(（]?(?:${DAY}[,，]?\s*(?:at\s+)?)?(?:上午|下午|晚上|凌晨|早上|中午)?\s*${CLOCK}[\])）]?`;
const PERSON = String.raw`[^\s:：][^:：]{0,39}?`;
const SAID = new RegExp(String.raw`^(?:${STAMP}\s*[-–—]?\s*)?(${PERSON})(?:\s+${STAMP})?\s*[:：](?!//|(?<=\d[:：])\d\d)\s*(.*)$`, "iu");
const HEADED = new RegExp(String.raw`^(${PERSON})\s*[,，—–-]?\s*${STAMP}$`, "iu");
const NOT_A_NAME = new RegExp(`^${words("https? note ps re fwd? subject from to cc date time place where when who what why how update edit reminder warning breaking fyi btw sources? claim q question 注 备注 时间 地点 主题 来源 问 答")}$`, "iu");
const SPEAKS = /\s*(?:\b(?:says?|said|wrote|writes|replied|told me)|说|讲|表示|告诉我)$/iu;

const isName = name => /\p{L}/u.test(name) && !NOT_A_NAME.test(name) && !/[.!?。！？,，;；"“”/\\]/u.test(name.replace(/\b(?:dr|mrs?|ms|st|prof)\./iu, ""))
  && name.split(/\s+/).length <= 4;

function conversation(lines) {
  const messages = [];
  let loose = 0;
  for (const line of lines) {
    const headed = HEADED.exec(line);
    const said = headed ? null : SAID.exec(line);
    const name = ((headed ?? said)?.[1] ?? "").replace(/[\p{Extended_Pictographic}\ufe0f*_]/gu, "").trim().replace(SPEAKS, "");
    if (name && isName(name)) messages.push({ name, text: said?.[2] ?? "" });
    else if (messages.length > 0) messages.at(-1).text += "\n" + line;
    else loose++;
  }
  return messages.length > 1 || (messages.length === 1 && loose === 0 && messages[0].text) ? messages : null;
}

const IS_AI = new RegExp(String.raw`(?<![a-z\d])(?:ai|(?:chat)?gpt(?:-?\d\S*)?|claude|gemini|copilot|siri|alexa|(?:chat)?bot|assistant|perplexity|grok|deepseek|kimi|llama)(?![a-z\d])|机器人|助手|智能体|豆包|文心|通义|元宝`, "iu");
const IS_RECORD = new RegExp(String.raw`(?<![a-z\d])(?:alert|notice|news|(?:web)?site|web\s?page|bulletin|announcement|calendar|sign|poster|forecast|schedule|timetable|app|(?:news)?paper|magazine|book|radio|tv)(?![a-z\d])|通知|公告|官网|新闻|公众号|预报|告示|海报|课表`, "iu");
const kindOf = name => (IS_AI.test(name) ? "ai" : IS_RECORD.test(name) ? "record" : "person");

// What each speaker says about the matter, in the order they first do, and how they know, from anything they say.
function readMessages(messages) {
  const speakers = new Map();
  messages.forEach(({ name, text }, at) => {
    if (!speakers.has(nameKey(name)) && speakers.size < MAX_SPEAKERS) speakers.set(nameKey(name), { name, said: [] });
    speakers.get(nameKey(name))?.said.push({ at, text: text.trim(), before: messages[at - 1]?.text ?? "" });
  });
  const names = [...speakers.values()].map(speaker => speaker.name);
  return [...speakers.values()].flatMap(({ name, said }) => {
    const read = said.filter(({ text }) => !saysNothing(text, names) && !onlyAsks(text, names)).map(message => {
      const knows = knowsFrom(name, message.text, names);
      const named = knows ? null : namedWhenAsked(message.before, message.text);
      return { ...message, named, knows: named ? { from: named } : knows };
    });
    const says = read.find(({ named }) => !named) ?? read[0];
    return says ? [{ name, at: says.at, knows: read.find(({ knows }) => knows)?.knows ?? null, denies: denies(says.text) || denies(claimOf(says.text)), claim: claimOf(says.text), says: says.text }] : [];
  }).sort((one, other) => one.at - other.at);
}

// Without speakers: sentences such as "Ana and Bo both say the pool is closed" and "小李听小王说的". Each pattern finds
// who, and maybe whom they heard it from, whether they saw it themselves, and what they say.
const SOON = String.raw`(?:\s+${words("also just both all each only now then still already even has have had")})*`;
const SAY = words(`told_(?:me|us|everyone) tells_(?:me|us) says? said claims? claimed reports? reported posted wrote writes confirms? confirmed thinks? insists?
  mentions? mentioned announced swears? stated lists suggests? warns? warned gave_(?:me|us) (?:texted|messaged|emailed)(?:_(?:me|us))?`);
const ANYONE = `(?:${LONG}|i|we|s?he|they)`;
const WHO = String.raw`${ANYONE}(?:＆${ANYONE}){0,5}(?:\s+(?:at|from|in|of)\s+${ONE})?`;
const FROM = `${LONG}(?:＆${ONE}){0,5}`;
const WHO_ZH = String.raw`${NAME}(?:\s?(?:和|跟|与|、|及|还有)\s?(?![我你])${NAME}){0,4}`;
const SOON_ZH = "(?:也|都|全|是|今天|昨天|刚刚?|刚才|早上|昨晚|两个人?|这么|这样|还)*";
const SENTENCES = [
  [String.raw`^(${WHO})${SOON}\s+(?:heard|hears?|got|gets?|read|learned|learnt|knows?|knew)(?:\s+(?:it|that|this|so|the\s+(?:same|news)|about\s+it))?\s+(?:from|on|in|via|through)\s+(${FROM})(?:\s+that\s+(.+))?$`, ([, who, from, claim]) => ({ who, from, claim })],
  [String.raw`^(${WHO})${SOON}\s+heard(?:\s+(?:it|that|so|the\s+same|about\s+it))?(?:\s+(?:too|as\s+well))?$`, ([, who]) => ({ who })],
  // "Lisa told Tom the show is sold out" makes Tom a voice too.
  [String.raw`^(${WHO})${SOON}\s+(?:told|tells|texted|messaged|emailed)\s+(?!me\b|us\b)(${ONE})\s+(?:that\s+)?(.{4,})$`, ([, who, tells, claim]) => ({ who, tells, claim })],
  [String.raw`^(${WHO})${SOON}\s+(?:saw|seen|read|found|checked|got)(?:\s+(?:it|that|this))?(?:\s+(?:on|in))?\s+((?:(?:the|an?|my|our|their|his|her)\s+)?(?:\S+\s+){0,2}?${words("website webpage site page news newspaper paper sign notice poster app email newsletter forecast schedule timetable calendar tv radio instagram facebook twitter reddit tiktok youtube")})(?:\s+(?:that|saying|says?)\s+(.+))?$`, ([, who, from, claim]) => ({ who, from, claim })],
  [String.raw`^(${WHO})${SOON}\s+(?:saw|watched|checked|noticed|witnessed|(?:was|were|is|went)\s+there)\b(?:\s+(?:it|that|this|so)\b)?(?:\s+${words("firsthand first-hand themselves himself herself myself happen")}\b)?\s*(.*)$`, ([, who, claim]) => ({ who, how: "own", claim })],
  [String.raw`^(${WHO})${SOON}\s+${SAY}\b(?:\s+(?:so|it|the\s+same)(?=\s*(?:too|as\s+well)?$)|\s+that\b)?[\s:]*(?:too|as\s+well)?\s*(.*)$`, ([, who, claim]) => ({ who, claim })],
  [String.raw`^(${WHO})${SOON}\s+(?:sent|showed|forwarded|shared)\s+(?:me|us)\s+(?:the\s+same|it|that|this|an?|the)\b.*$`, ([, who]) => ({ who })],
  [String.raw`^(?:says|said|(?:so\s+)?(?:did|does))\s+(${ONE})$`, ([, who]) => ({ who })],
  [String.raw`^(?:(.{4,}?)\s+)?according\s+to\s+(?:(?:an?|the)\s+(?:\S+\s+)?(?:report|study|survey|article|post|statement)\s+(?:by|from|in|on)\s+)?(${LONG})$`, ([, claim, who]) => ({ who, claim })],
  [String.raw`^according\s+to\s+(${ONE})\s+(${words("the an? my our it there this that they")}\s.+)$`, ([, who, claim]) => ({ who, claim })],
  [String.raw`^(${WHO})${SOON}\s+(?:quot(?:es?|ed)|cit(?:es?|ed)|repeat(?:s|ed)|reposted|retweeted|copied)\s+(${LONG})$`, ([, who, from]) => ({ who, from })],
  [String.raw`^(${WHO_ZH})\s?${SOON_ZH}(?:听|从|在)\s?(${NAME})\s?(?:那里?|那儿|上|里)?(?:说|讲|听说|知道|看到|看的|听来|听到|得知|获悉|了解到)(?:的|了)*(?:说|讲)?，?(.*)$`, ([, who, from, claim]) => ({ who, from, claim })],
  [String.raw`^我?(?:听说?|据)(${NAME})\s?(?:说|讲|告诉我|报道)，?(.*)$`, ([, who, claim]) => ({ who, claim })],
  [String.raw`^(?:据|根据)(${NAME})(?:的?(?:消息|说法))?$`, ([, who]) => ({ who })],
  [String.raw`^(${WHO_ZH})\s?${SOON_ZH}(?:看到|看见|见到|查到|收到|看)了?([^，]{0,6}?${PLACE_ZH})(?:上|里)?(?:说|写|讲)着?，?(.*)$`, ([, who, from, claim]) => ({ who, from, claim })],
  [String.raw`^(${WHO_ZH})\s?${SOON_ZH}(?:亲眼|自己)?(?:看到|看见|见到|去过|去看了|在现场)了?，?(.*)$`, ([, who, claim]) => ({ who, how: "own", claim })],
  [String.raw`^(${WHO_ZH})\s?${SOON_ZH}(?:告诉了?|[跟和对])(我的?${KIN})说?，?(.{3,})$`, ([, who, tells, claim]) => ({ who, tells, claim })],
  [String.raw`^(${WHO_ZH})\s?${SOON_ZH}在?(?:告诉我们?|[跟和对]我们?说|通知我?们?|(?:发消息|发邮件|打电话)来?说|说|讲|表示|觉得|认为)(?:的|了|是)?，?(.*)$`, ([, who, claim]) => ({ who, claim })],
].map(([pattern, read]) => [new RegExp(pattern, "iu"), read]);
const ME = /^(?:i|we|我们?)$/iu;
const THEY = /^(?:s?he|they|他们?|她们?)$/iu;

// "Two friends" are two voices, and "小王和小李" as well.
function everyoneIn(who) {
  const [, count, some] = /^(?:(?:my|the|our)\s+)?(two|three|four|five|[2-5])\s+(?!of\b)(.+)$/iu.exec(who) ?? /^(?:我的?)?([两二三四五2-5])[个位名](.+)$/u.exec(who) ?? [];
  if (!count) return who.split(/＆|\s?(?:和|跟|与|、|及|还有)\s?/u).map(name => name.trim().replace(new RegExp(`(?<=${PLACE_ZH})(?<!群)[上里]$`, "u"), "")).filter(Boolean);
  const one = some.replace(/^(?:different|other|separate)\s+(?=\p{L})/iu, "").replace(/^people$/iu, "person").replace(/ies$/iu, "y").replace(/(?<=[^s])s$/iu, "").replace(/都$/u, "").replace(/^人$/u, "某人");
  return Array.from({ length: Number({ two: 2, three: 3, four: 4, five: 5, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5 }[count.toLowerCase()] ?? count) }, (_, at) => one + " " + (at + 1));
}

function told(clause) {
  for (const [pattern, read] of SENTENCES) {
    const match = pattern.exec(clause);
    if (!match) continue;
    const { who, claim = "", ...rest } = read(match);
    // "I heard it from Ana" makes Ana the voice.
    if (ME.test(who) && rest.from) return { who: everyoneIn(rest.from), claim };
    if (THEY.test(who)) return { ...rest, who: null, claim };
    if (ME.test(who) ? !rest.how : isNobody(who)) continue;
    // "Lucy said Mark said the party is on Saturday" and "Bo says he heard it from Ana".
    const next = !rest.from && !rest.how && !rest.tells && claim ? told(claim) : null;
    const from = next?.who ? next.claim && next.who.length === 1 && next.who[0] : next?.from;
    if (from) return { who: everyoneIn(who), from, claim: next.claim };
    return { ...rest, who: everyoneIn(who), claim };
  }
  return null;
}

// "Ana and Bo" before a word such as "say", or after "from", belong together, so the text is not cut between them.
const LIST = String.raw`(${ANYONE}(?:\s*,\s*${ANYONE}){0,4}),?\s+(?:and|&)\s+(${ANYONE})`;
const TOGETHER = [
  new RegExp(String.raw`(?<=(?:^|[.!?;,\n]|\b(?:and|but|because))\s*)${LIST}(?=${SOON}\s+(?:${SAY}|heard|hears?|saw|got|read|checked)\b)`, "giu"),
  new RegExp(String.raw`(?<=\bfrom\s+)${LIST}(?=\s+that\b|\s*(?:[.;!?\n]|$))`, "giu"),
];
const APART = /[.!?]+(?=\s|$)|[;。！？；\n]+|[,，](?!\d)\s*(?:(?:and|but|then|so|while|because|since)\s+|而且?|但是?|不过|可是|然后|所以)?|\s+(?:but|while)\s+|\s+and\s+(?=(?:\p{Lu}|my\s|he\b|she\b|they\b)[^,.;!?\n]{0,40}?\b(?:heard|saw|says?|said|told|got|read|checked|thinks?|confirmed)\b)/u;

// "The bridge will close, officials said on Tuesday" says when they said it, and the claim stands before.
const ONLY_WHEN = /^(?:(?:on|in|at|late|early|earlier|this|last|yesterday|today|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|afternoon|evening|night|week)(?:\s+|$))+$/iu;

// What sentences say about people, in the order they come, and what is said without them.
function readSentences(text) {
  const found = [];
  let last = [];
  let loose = "";
  const joined = TOGETHER.reduce((whole, list) => whole.replace(list, (_, first, second) => first.split(/\s*,\s*/).join("＆") + "＆" + second),
    text.replace(/\bboth\s+(?:of\s+)?(my|our|the)\s+(?=\p{L}+s\b)/giu, "$1 two "));
  for (const part of joined.split(APART).map(clause => clause.replace(/^(?:and|but|then|so)\s+/iu, "").trim()).filter(Boolean).slice(0, MAX_PARTS)) {
    const read = told(part);
    const names = read?.who ?? (read ? last : []);
    if (names.length === 0) {
      if (!asks(part) && !saysNothing(part)) loose ||= part.replaceAll("＆", " and ");
      continue;
    }
    last = names;
    const claim = /[\p{L}\p{N}]/u.test(read.claim) && !(loose && ONLY_WHEN.test(read.claim)) ? claimOf(read.claim) : "";
    for (const name of names) found.push({ name: upper(name), knows: read.how ? { how: read.how } : read.from ? { from: read.from } : null, denies: denies(claim), claim, says: claim });
    if (read.tells) found.push({ name: upper(read.tells), knows: { from: names[0] }, claim, says: claim });
  }
  return { found, loose };
}

const HEARSAY = /^(?:i\s+(?:just\s+)?heard|(?:someone|somebody|people|they)\s+(?:told\s+me|says?|said|are\s+saying)|rumou?r\s+has\s+it)\s+(?:that\s+)?(?=\S+\s+\S)|^(?:我?也?听说|据说|有人说)[，,]?(?=.{2})/iu;

/**
 * What `input` says, as the counter's claims: a `text` and its `voices`. A plain statement is a claim without voices.
 * Whoever says something else, such as another day, gets a claim of their own, with everybody who heard it from them.
 */
export function claimsFromTalk(input) {
  const text = String(input ?? "").slice(0, MAX_TEXT).replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "").replace(/\u00a0/g, " ").trim();
  // A list's marks are not part of what is in it.
  const lines = text.split(/\r?\n/).map(line => line.trim().replace(/^(?:[-*•·–—>]|\d{1,2}[.)])\s+/u, "")).filter(Boolean);
  if (lines.length === 0) return [];
  const messages = conversation(lines);
  const { found, loose } = messages ? { found: readMessages(messages), loose: "" } : readSentences(lines.join("\n"));
  if (found.length === 0) return [{ text: messages ? "" : upper(lines.join(" ").replace(HEARSAY, "")).slice(0, 300), voices: [] }];

  const claims = [];
  const placed = new Map(); // each voice, with its claim, by the speaker's name
  for (const { name, knows, denies: not, claim: says, says: message } of found) {
    if (placed.has(nameKey(name))) continue;
    const agrees = claim => !differs(claim.text, message);
    const from = placed.get(nameKey(knows?.from ?? ""))?.claim;
    let claim = from && agrees(from) ? from : claims.slice(not ? 1 : 0).find(agrees);
    if (!claim && claims.length < MAX_CLAIMS) claims.push(claim = { text: "", voices: [] });
    if (!claim || claim.voices.length === MAX_VOICES) continue;
    claim.text ||= says;
    const kind = kindOf(name);
    // A notice or a page is itself what others go by.
    const voice = newVoice(kind, name, kind === "record" ? "own" : "");
    claim.voices.push(voice);
    placed.set(nameKey(name), { claim, voice });
  }
  claims[0].text ||= upper(claimOf(loose));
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
