/**
 * Checks each connected account's recent posts for new comments every few minutes and answers
 * them with the same handler as webhook comments. Meta only sends comment webhooks to apps with
 * Advanced Access, so until then this is how comments get replies. Each comment is answered at
 * most once (CommentReply.commentId is unique), so webhooks and polling never double-reply.
 */
const User = require('../models/User');
const CommentReply = require('../models/CommentReply');
const instagramService = require('./instagramService');
const workspaceFeatureService = require('./workspaceFeatureService');
const commentReplyService = require('./commentReplyService');
const { getOwnerSendToken } = require('./instagramTokenService');
const { mediaWithNewComments, recentCommentEvents } = require('../lib/commentPolling');

const POLL_MINUTES = Number(process.env.COMMENT_POLL_MINUTES) || 2;
const RECENT_POSTS = 10;
const lastCounts = new Map(); // mediaId -> comments_count at the last check

async function pollOwner(user, loadReplyContext) {
  const features = await workspaceFeatureService.getFeaturesSafe(user);
  if (!features.enabledFeatures?.commentReplies && !features.enabledFeatures?.commentCodeWords) return 0;
  const token = await getOwnerSendToken(user._id);
  if (!token) return 0;
  const media = await instagramService.listMedia(token, RECENT_POSTS);
  let handled = 0;
  for (const m of mediaWithNewComments(media, lastCounts)) {
    const comments = await instagramService.listComments(m.id, token);
    lastCounts.set(m.id, m.comments_count);
    for (const event of recentCommentEvents(comments, m, user.instagramAccountId)) {
      if (await CommentReply.exists({ commentId: event.commentId })) continue;
      const outcome = await commentReplyService.handleComment(event, await loadReplyContext(user.instagramAccountId));
      console.log(`💬 [Comment, checked] @${event.fromUsername} on ${event.mediaType || 'post'} ${event.mediaId}: ${outcome}`);
      handled += 1;
    }
  }
  return handled;
}

async function pollAll(loadReplyContext) {
  const owners = await User.find({ instagramAccountId: { $nin: [null, ''] }, isBanned: { $ne: true } });
  for (const user of owners) {
    await pollOwner(user, loadReplyContext).catch(err => console.warn(`⚠️ [Comment check] ${user.instagramUsername || user._id}:`, err.message));
  }
}

/** Starts the loop. `loadReplyContext(accountId)` gives { ownerUser, config, creatorAccessToken }. */
function startScheduler(loadReplyContext) {
  let running = false;
  const tick = () => {
    if (running) return;
    running = true;
    pollAll(loadReplyContext).catch(err => console.warn('⚠️ [Comment check]', err.message)).finally(() => { running = false; });
  };
  setTimeout(tick, 30 * 1000).unref?.();
  setInterval(tick, POLL_MINUTES * 60 * 1000).unref?.();
  console.log(`💬 [Comment check] New comments checked every ${POLL_MINUTES} min`);
}

module.exports = { startScheduler, pollOwner };
