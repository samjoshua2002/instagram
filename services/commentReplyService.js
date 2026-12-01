/**
 * Replies to comments on the account's own posts and reels ("Comment replies" switch, personal
 * and business). Personal accounts reply like the owner chatting with followers; business accounts
 * also answer questions from their business documents. For each new top-level comment from someone else:
 *  1. records it (a duplicate notification stops here),
 *  2. asks the AI for a short public reply in the account's voice, using its business documents,
 *     and, when the person wants details (price, link, booking), a DM with them,
 *  3. posts the reply under the comment and sends the DM as Instagram's "private reply".
 * Prices, links and contact details only go in the DM, never in the public reply.
 */
const CommentReply = require('../models/CommentReply');
const instagramService = require('./instagramService');
const ai = require('./azureOpenAI');
const ragService = require('./ragService');
const workspaceFeatureService = require('./workspaceFeatureService');
const { promptFor, personForComment } = require('../lib/commentPrompt');
const UserMemory = require('../models/UserMemory');
const PersonMemory = require('../models/PersonMemory');
const CommentTrigger = require('../models/CommentTrigger');
const PostAutomation = require('../models/PostAutomation');
const codeWordFiles = require('./codeWordFiles');
const {
  whySkipComment,
  parseCommentDecision,
  createHourlyLimiter,
  pickCodeWord,
  codeWordDm,
} = require('../lib/commentEvents');

const DEFAULT_CODE_WORD_REPLY = 'Sent you a DM 💌';

const MAX_COMMENT_REPLIES_PER_HOUR = Number(process.env.MAX_COMMENT_REPLIES_PER_HOUR) || 60;
const { TOP_MODEL } = require('./models');
const voiceService = require('./voiceService');
const limiter = createHourlyLimiter(MAX_COMMENT_REPLIES_PER_HOUR);

const escapeRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\async function claim(event, ownerId) {');

/** The contact this commenter already is in the owner's chats (same id or username), or null. */
async function knownPerson(ownerId, event) {
  const or = [{ senderId: event.fromId }];
  if (event.fromUsername) or.push({ username: new RegExp(`^${escapeRe(event.fromUsername)}/**
 * Replies to comments on the account's own posts and reels ("Comment replies" switch, personal
 * and business). Personal accounts reply like the owner chatting with followers; business accounts
 * also answer questions from their business documents. For each new top-level comment from someone else:
 *  1. records it (a duplicate notification stops here),
 *  2. asks the AI for a short public reply in the account's voice, using its business documents,
 *     and, when the person wants details (price, link, booking), a DM with them,
 *  3. posts the reply under the comment and sends the DM as Instagram's "private reply".
 * Prices, links and contact details only go in the DM, never in the public reply.
 */
const CommentReply = require('../models/CommentReply');
const instagramService = require('./instagramService');
const ai = require('./azureOpenAI');
const ragService = require('./ragService');
const workspaceFeatureService = require('./workspaceFeatureService');
const { promptFor, personForComment } = require('../lib/commentPrompt');
const UserMemory = require('../models/UserMemory');
const PersonMemory = require('../models/PersonMemory');
const CommentTrigger = require('../models/CommentTrigger');
const PostAutomation = require('../models/PostAutomation');
const codeWordFiles = require('./codeWordFiles');
const {
  whySkipComment,
  parseCommentDecision,
  createHourlyLimiter,
  pickCodeWord,
  codeWordDm,
} = require('../lib/commentEvents');

const DEFAULT_CODE_WORD_REPLY = 'Sent you a DM 💌';

const MAX_COMMENT_REPLIES_PER_HOUR = Number(process.env.MAX_COMMENT_REPLIES_PER_HOUR) || 60;
const { TOP_MODEL } = require('./models');
const voiceService = require('./voiceService');
const limiter = createHourlyLimiter(MAX_COMMENT_REPLIES_PER_HOUR);

, 'i') });
  const mem = await UserMemory.findOne({ ownerId, $or: or }).lean().catch(() => null);
  if (!mem) return null;
  const doc = await PersonMemory.findOne({ ownerId, senderId: mem.senderId }).select('doc').lean().catch(() => null);
  return { mem, doc: doc?.doc || '' };
}

async function claim(event, ownerId) {
  try {
    return await CommentReply.create({ ownerId, ...event, status: 'pending' });
  } catch (err) {
    if (err?.code === 11000) return null; // already handled (Meta sent it twice)
    throw err;
  }
}

/** A code word matched: reply under the comment and DM them the link and/or file. */
async function answerCodeWord(event, record, rule, token) {
  const publicReply = rule.publicReply || DEFAULT_CODE_WORD_REPLY;
  const fileLink = codeWordFiles.fileUrl(rule.attachment);
  if (!rule.link && !fileLink) {
    return finish(record, { status: 'failed', reason: `code word "${rule.keyword}" has no link or file to send`, needsOwner: true });
  }
  const dm = codeWordDm(rule, fileLink);
  // The DM is what they asked for, so it goes first; the public reply is a courtesy
  const dmSent = Boolean(await instagramService.sendPrivateReply(event.commentId, dm, token));
  const replyCommentId = await instagramService.replyToComment(event.commentId, publicReply, token).catch(err => {
    console.warn('⚠️ [Comments] Code word DM sent, but the public reply failed:', err.response?.data?.error?.message || err.message);
    return null;
  });
  await CommentTrigger.updateOne({ _id: rule._id }, { $inc: { uses: 1 } });
  return finish(record, {
    status: 'replied',
    reason: `code word "${rule.keyword}"`,
    publicReply: replyCommentId ? publicReply : '',
    replyCommentId: replyCommentId || '',
    dm,
    dmSent,
  });
}

async function finish(record, update) {
  await CommentReply.updateOne({ _id: record._id }, { $set: update });
  return update.status;
}

/**
 * Handles one comment event. `context` is the account's { ownerUser, config, creatorAccessToken }
 * (from loadReplyContext), or null when the account isn't set up. Returns what happened.
 */
async function handleComment(event, context) {
  if (!context) return 'skipped: account not set up';
  const { ownerUser, config, creatorAccessToken } = context;
  const features = await workspaceFeatureService.getFeaturesSafe(ownerUser);
  const aiReplies = Boolean(features.enabledFeatures?.commentReplies);
  const codeWords = Boolean(features.enabledFeatures?.commentCodeWords);
  if (!aiReplies && !codeWords) return 'skipped: comment replies and code words are off';
  const skipReason = whySkipComment(event, { accountUsername: config.instagramHandle });
  if (skipReason) return `skipped: ${skipReason}`;

  const ownerId = ownerUser?._id || null;
  const post = event.mediaId ? await PostAutomation.findOne({ ownerId, mediaId: event.mediaId }).lean() : null;
  if (post?.mode === 'off') return 'skipped: automation is off for this post';

  const known = await knownPerson(ownerId, event);
  if (known?.mem?.aiEnabled === false) return 'skipped: AI is off for this person';

  const record = await claim(event, ownerId);
  if (!record) return 'skipped: already handled';
  if (!limiter.take(event.accountId)) return finish(record, { status: 'skipped', reason: 'hourly limit reached' });

  try {
    if (codeWords) {
      const rules = await CommentTrigger.find({ ownerId, active: true, mediaId: { $in: [event.mediaId || null, null] } }).lean();
      const rule = pickCodeWord(event.text, event.mediaId, rules);
      if (rule) return await answerCodeWord(event, record, rule, creatorAccessToken);
    }
    if (!aiReplies) return finish(record, { status: 'skipped', reason: 'no code word, and AI comment replies are off' });

    const [media, rag, voice] = await Promise.all([
      event.mediaId ? instagramService.getMediaInfo(event.mediaId, creatorAccessToken) : null,
      features.enabledFeatures?.ragKnowledgeBase && ownerUser?._id
        ? ragService.retrieve({ ownerId: ownerUser._id, incomingText: event.text }).catch(() => null)
        : null,
      // The owner's real texting voice, learned from their own messages (same as DM replies)
      voiceService.getVoiceBlock({ ownerId, contactId: known?.mem?.senderId || event.fromId, creatorName: config.creatorName || 'You', incomingText: event.text }),
    ]);
    const decision = parseCommentDecision(
      await ai.jsonWithFallback(
        TOP_MODEL,
        promptFor({ config, event, caption: media?.caption || '', knowledge: rag?.context || '', postNotes: post?.instructions || '', voiceBlock: voice?.block || '', person: personForComment(known?.mem, known?.doc) }),
      ),
    );
    if (decision.skip) return finish(record, { status: 'skipped', reason: 'AI chose not to reply', needsOwner: decision.needsOwner });

    const replyCommentId = await instagramService.replyToComment(
      event.commentId,
      decision.publicReply,
      creatorAccessToken,
    );
    let dmSent = false;
    if (decision.dm) {
      dmSent = Boolean(
        await instagramService.sendPrivateReply(event.commentId, decision.dm, creatorAccessToken).catch(err => {
          console.warn(
            `⚠️ [Comments] Private reply to @${event.fromUsername} failed:`,
            err.response?.data?.error?.message || err.message,
          );
          return null;
        }),
      );
    }
    return finish(record, {
      status: 'replied',
      publicReply: decision.publicReply,
      replyCommentId: replyCommentId || '',
      dm: decision.dm,
      dmSent,
      needsOwner: decision.needsOwner,
    });
  } catch (err) {
    const message = err.response?.data?.error?.message || err.message;
    console.warn(`⚠️ [Comments] Could not reply to comment ${event.commentId}:`, message);
    return finish(record, { status: 'failed', reason: String(message).slice(0, 300), needsOwner: true });
  }
}

module.exports = { handleComment, MAX_COMMENT_REPLIES_PER_HOUR };
