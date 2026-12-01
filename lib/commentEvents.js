/**
 * Pure helpers for comments on the account's own posts and reels (no network or database).
 *
 * Meta sends comment notifications in two shapes:
 *  - Instagram Login:  entry[].field === 'comments', entry[].value = { id, from, text, media }
 *  - Facebook Login:   entry[].changes[] = { field: 'comments', value: { comment_id, parent_id?, ... } }
 */
const HOUR_MS = 60 * 60 * 1000;
const MAX_PUBLIC_REPLY = 300;
const MAX_DM = 1000;

const str = v => (typeof v === 'string' ? v : '');

// live_comments: comments during an Instagram Live, same shape as comments
const COMMENT_FIELDS = new Set(['comments', 'live_comments']);

function toEvent(accountId, value, field = 'comments') {
  if (!value || typeof value !== 'object') return null;
  const commentId = str(value.id) || str(value.comment_id);
  const fromId = str(value.from?.id);
  if (!commentId || !fromId) return null;
  return {
    accountId: String(accountId || ''),
    commentId,
    text: str(value.text),
    fromId,
    fromUsername: str(value.from?.username),
    mediaId: str(value.media?.id),
    mediaType: field === 'live_comments' ? 'LIVE' : str(value.media?.media_product_type),
    parentId: str(value.parent_id) || null,
  };
}

/** Every comment event in a webhook body (both shapes); anything else is ignored. */
function extractCommentEvents(body) {
  const events = [];
  for (const entry of Array.isArray(body?.entry) ? body.entry : []) {
    if (COMMENT_FIELDS.has(entry?.field)) events.push(toEvent(entry.id, entry.value, entry.field));
    for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
      if (COMMENT_FIELDS.has(change?.field)) events.push(toEvent(entry.id, change.value, change.field));
    }
  }
  return events.filter(Boolean);
}

const handleOf = name => str(name).replace(/^@/, '').trim().toLowerCase();

/** Why this comment gets no reply, or null to consider answering it. */
function whySkipComment(event, { accountUsername = '' } = {}) {
  if (event.fromId === event.accountId) return 'own comment';
  if (accountUsername && handleOf(event.fromUsername) === handleOf(accountUsername)) return 'own comment';
  if (event.parentId) return 'reply in a thread (only top-level comments are answered)';
  if (!event.text.trim()) return 'no text';
  return null;
}

/** The AI's JSON answer, cleaned: { skip, publicReply, dm }. Nothing to say means skip. */
function parseCommentDecision(out) {
  const publicReply = str(out?.publicReply).trim().slice(0, MAX_PUBLIC_REPLY);
  const dm = str(out?.dm).trim().slice(0, MAX_DM);
  return { skip: Boolean(out?.skip) || !publicReply, publicReply, dm, needsOwner: out?.needsOwner === true };
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The first switched-on code word rule whose keyword appears in the comment as a whole word. */
function matchCodeWord(text, rules) {
  const t = str(text).toLowerCase();
  if (!t.trim()) return null;
  return (
    (rules || []).find(r => {
      const kw = str(r?.keyword).trim().toLowerCase();
      return r?.active && kw && new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(kw)}($|[^\\p{L}\\p{N}])`, 'u').test(t);
    }) || null
  );
}

const DEFAULT_CODE_WORD_DM = "Here's the link 👇";

/** A post's own code words are checked before the ones for all posts; other posts' words never apply. */
function pickCodeWord(text, mediaId, rules) {
  const mine = (rules || []).filter(r => r?.mediaId && r.mediaId === mediaId);
  const everywhere = (rules || []).filter(r => !r?.mediaId);
  return matchCodeWord(text, mine) || matchCodeWord(text, everywhere);
}

/** The DM a code word sends: its message, then the link and the file link, each on its own line. */
function codeWordDm(rule, fileUrl = '') {
  const lines = [
    str(rule.dmMessage).trim() || DEFAULT_CODE_WORD_DM,
    str(rule.link).trim(),
    fileUrl ? `📎 ${fileUrl}` : '',
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Where a post shows on the Automations page:
 *  off        you switched it off
 *  needs_you  comments the AI could not answer (or failed) in the last 7 days
 *  custom     it has its own description or code words
 *  auto       answered automatically with your general settings (the default)
 */
function postStatus(setting, stats = {}) {
  if (setting?.mode === 'off') return 'off';
  if ((stats.needsYou || 0) > 0) return 'needs_you';
  if (str(setting?.instructions).trim() || (stats.codeWords || 0) > 0) return 'custom';
  return 'auto';
}

/** At most `limit` actions per key in any rolling hour. */
function createHourlyLimiter(limit, now = Date.now) {
  const stamps = new Map();
  return {
    take(key) {
      const t = now();
      const recent = (stamps.get(key) || []).filter(s => s > t - HOUR_MS);
      if (recent.length >= limit) {
        stamps.set(key, recent);
        return false;
      }
      stamps.set(key, [...recent, t]);
      return true;
    },
  };
}

module.exports = {
  extractCommentEvents,
  whySkipComment,
  parseCommentDecision,
  createHourlyLimiter,
  matchCodeWord,
  pickCodeWord,
  codeWordDm,
  postStatus,
};
