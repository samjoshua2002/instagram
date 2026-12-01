/**
 * Pure helpers for checking comments by polling (used until Meta sends comment notifications,
 * which needs Advanced Access for the comments permission). Only comments from the last few
 * minutes are answered, so turning this on never replies to old comments.
 */
const LOOKBACK_MS = 15 * 60 * 1000;

/** Posts whose comment count is new or changed since the last check. */
function mediaWithNewComments(media, lastCounts) {
  return (media || []).filter(m => (m.comments_count || 0) > 0 && lastCounts.get(m.id) !== m.comments_count);
}

/** Comment events (same shape as the webhook ones) for comments made in the last LOOKBACK_MS. */
function recentCommentEvents(comments, media, accountId, now = Date.now()) {
  return (comments || [])
    .filter(c => c?.id && c.from?.id && now - Date.parse(c.timestamp) <= LOOKBACK_MS)
    .map(c => ({
      accountId: String(accountId),
      commentId: c.id,
      text: typeof c.text === 'string' ? c.text : '',
      fromId: c.from.id,
      fromUsername: c.from.username || '',
      mediaId: media.id,
      mediaType: media.media_product_type || '',
      parentId: null,
    }));
}

module.exports = { mediaWithNewComments, recentCommentEvents, LOOKBACK_MS };
