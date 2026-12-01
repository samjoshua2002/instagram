/**
 * Human Mimicry Post-Processor (PLAN.md §15.6)
 * Cleans AI replies so personal DMs read like real texting:
 * strips robotic clichés and bullet lists, drops terminal periods on
 * single-sentence replies, and splits two-thought replies into 2-3 bubbles.
 */

// Robotic openers / closers that give the AI away (§15.6.3)
const BANNED_PATTERNS = [
  /\bas an ai(?: language model)?\b[^.!?\n]*[.!?]?/gi,
  /\bi(?:'m| am) (?:just )?an ai\b[^.!?\n]*[.!?]?/gi,
  /\bi hope (?:this|that) helps!?\.?/gi,
  /\bhope (?:this|that) helps!?\.?/gi,
  /^\s*(?:certainly|absolutely|of course|great question|sure thing)[!.,]\s*/gim,
  /\bfeel free to (?:ask|reach out|let me know)[^.!?\n]*[.!?]?/gi,
  /\b(?:is there )?anything else i can help (?:you )?with\??/gi,
  /\blet me know if you (?:have any|need any)[^.!?\n]*[.!?]?/gi,
  /^\s*here(?:'s| is| are) (?:some|a few|my|the|a list of)\b[^:\n]*:\s*$/gim,
];

const BULLET_LINE = /^\s*(?:[-*•]|\d+[.)])\s+/;

function stripBullets(text) {
  const lines = text.split('\n');
  if (!lines.some(l => BULLET_LINE.test(l))) return text;
  // Collapse a bulleted list into casual comma-joined text
  const out = [];
  let list = [];
  for (const line of lines) {
    if (BULLET_LINE.test(line)) {
      list.push(line.replace(BULLET_LINE, '').replace(/[.;]\s*$/, '').trim());
    } else {
      if (list.length) { out.push(list.join(', ')); list = []; }
      out.push(line);
    }
  }
  if (list.length) out.push(list.join(', '));
  return out.join('\n');
}

function countSentences(text) {
  return (text.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || []).filter(s => s.trim()).length;
}

// Single-sentence lines lose their terminal period (keeps "..." and "!" / "?")
function dropTerminalPeriod(line) {
  if (/\.\.\.$/.test(line)) return line;
  if (countSentences(line) > 1) return line;
  return line.replace(/\.\s*$/, '');
}

// Lowercase a casual opener ("Hey", "Haha", "Yo") but keep names / "I"
const CASUAL_OPENERS = /^(Hey|Hi|Hello|Haha+|Hahaha+|Lol|Lmao+|Omg|Yo+|Nah|Yeah|Yea|Yep|Ok|Okay|Bro|Wait|Damn|Oh|Ohh+|Wow|Sure|Fr|Ngl|Tbh|Same|True|Bruh)\b/;

function lowercaseOpener(line) {
  return line.replace(CASUAL_OPENERS, m => m.toLowerCase());
}

/**
 * Clean a raw AI reply. Business tenants only get cliché/bullet removal;
 * personal tenants also get casual punctuation and casing.
 */
function humanizeReply(text, { isBusiness = false } = {}) {
  if (!text) return text;
  let out = String(text);

  for (const re of BANNED_PATTERNS) out = out.replace(re, '');
  if (!isBusiness) out = stripBullets(out);

  out = out
    .split('\n')
    .map(l => l.replace(/\s{2,}/g, ' ').trim())
    .filter(Boolean)
    .map(l => (isBusiness ? l : lowercaseOpener(dropTerminalPeriod(l))))
    .join('\n')
    .trim();

  // Empty means the reply was pure filler; the caller swaps in its casual fallback
  return out;
}

/**
 * Split a reply holding two or more distinct thoughts into 2-3 short bubbles.
 * Explicit line breaks win; otherwise split on sentence boundaries when long enough.
 */
// Most messages in one reply (a "say it 300 times" or a long count)
const MAX_BUBBLES = 300;

/**
 * Expands the AI's shorthand for long bursts, so it never has to type 300 lines itself:
 *   [REPEAT 300] i love you   -> "i love you" as 300 separate messages
 *   [COUNT 53-67]             -> 53, 54, ... 67 as separate messages (also counts down)
 */
function expandDirectives(lines, cap = MAX_BUBBLES) {
  const out = [];
  for (const line of lines) {
    if (out.length >= cap) break;
    const rep = line.match(/^\[REPEAT\s+(\d{1,6})\]\s*(.+)$/i);
    const cnt = line.match(/^\[COUNT\s+(-?\d{1,7})\s*(?:-|to)\s*(-?\d{1,7})\]$/i);
    if (rep) {
      const n = Math.min(Number(rep[1]), cap - out.length);
      for (let i = 0; i < n; i++) out.push(rep[2].trim());
    } else if (cnt) {
      const a = Number(cnt[1]);
      const b = Number(cnt[2]);
      const step = a <= b ? 1 : -1;
      for (let v = a; out.length < cap; v += step) {
        out.push(String(v));
        if (v === b) break;
      }
    } else {
      out.push(line);
    }
  }
  return out;
}

function splitIntoBubbles(text, { maxBubbles = MAX_BUBBLES, minLength = 60 } = {}) {
  const clean = (text || '').trim();
  if (!clean) return [];

  // The AI decides how the reply is sent: every line it writes goes out as its own message,
  // exactly like a person tapping send (a count, a burst of short reactions, one long line...)
  let parts = expandDirectives(clean.split(/\n+/).map(s => s.trim()).filter(Boolean), maxBubbles);

  // One long line with two clear sentences reads like two texts
  if (parts.length === 1 && clean.length >= minLength) {
    const sentences = (clean.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || [clean])
      .map(s => s.trim())
      .filter(Boolean);
    if (sentences.length >= 2 && sentences.length <= 3) parts = sentences.map(dropTerminalPeriod);
  }

  // Safety only: never more than maxBubbles messages in one go (the rest join the last one)
  if (parts.length <= maxBubbles) return parts;
  return [...parts.slice(0, maxBubbles - 1), parts.slice(maxBubbles - 1).join(' ')];
}

// Gap between bubbles: 300-600 ms
function bubbleGapMs() {
  return 300 + Math.floor(Math.random() * 300);
}

// Share of shared reels that get a reaction at all: people don't double tap every reel they're sent
const REEL_REACT_CHANCE = 0.45;
const ROASTY_FRIEND = 50;
// First match wins, so "miss you 💔" is sad, not love
const REEL_MOODS = [
  ['😂', /😂|🤣|💀|😭|☠️|\b(?:lol|lmao|haha+|funny|meme|pov|bro|me when|dead|joke|prank)\b/i],
  ['😢', /💔|🥺|😢|\b(?:sad|miss(?:ing)?|cry(?:ing)?|alone|lonely|heartbreak|grief|rip)\b/i],
  ['😮', /🤯|😱|😳|\b(?:insane|crazy|wtf|unbelievable|how did|wild|shocking|omg)\b/i],
  ['👍', /🔥|💯|💪|\b(?:gym|goals?|skills?|workout|fit|talent|beast|car|build)\b/i],
  ['❤️', /❤️|😍|🥰|\b(?:cute|cutest|love|couple|baby|puppy|dog|cat|kitten|aww+)\b/i],
];
const NO_CLUE_PICKS = ['😂', '😮', '❤️', '👍'];

/**
 * The emoji to react to a shared reel with, or null to leave it (most reels). Read from the caption
 * when it says something; with no clue a roasting friend gets a laugh, anyone else a varied pick.
 * `roll` and `pick` are 0..1 randoms (passed in by tests).
 */
function planReelReaction({ caption = '', roastiness, roll = Math.random(), pick = Math.random() } = {}) {
  if (roll >= REEL_REACT_CHANCE) return null;
  const mood = REEL_MOODS.find(([, re]) => re.test(String(caption)));
  if (mood) return mood[0];
  if (Number.isFinite(roastiness) && roastiness >= ROASTY_FRIEND) return '😂';
  return NO_CLUE_PICKS[Math.min(NO_CLUE_PICKS.length - 1, Math.floor(pick * NO_CLUE_PICKS.length))];
}

module.exports = { humanizeReply, splitIntoBubbles, expandDirectives, bubbleGapMs, planReelReaction, REEL_REACT_CHANCE, MAX_BUBBLES };
