/**
 * What kind of Instagram messaging notification this is (pure). Only 'message' goes on to the reply
 * path; reactions, edits, seen receipts and ig.me referrals are recorded, never answered.
 */
const str = v => (typeof v === 'string' ? v : '');

function classifyMessagingEvent(event) {
  if (!event || typeof event !== 'object') return { kind: 'other' };
  if (event.message) return { kind: 'message' };
  const ids = { contactId: str(event.sender?.id), accountId: str(event.recipient?.id) };

  const r = event.reaction;
  if (r && str(r.mid)) {
    const removed = r.action === 'unreact';
    return {
      kind: 'reaction',
      ...ids,
      mid: r.mid,
      removed,
      reaction: removed ? '' : str(r.reaction),
      emoji: removed ? '' : str(r.emoji),
    };
  }
  const e = event.message_edit;
  if (e && str(e.mid)) {
    return { kind: 'edit', ...ids, mid: e.mid, text: str(e.text), editCount: Number(e.num_edit) || 1 };
  }
  if (event.read && str(event.read.mid)) {
    return { kind: 'seen', ...ids, mid: event.read.mid, at: Number(event.timestamp) || Date.now() };
  }
  if (event.referral && (str(event.referral.ref) || str(event.referral.source))) {
    return { kind: 'referral', ...ids, ref: str(event.referral.ref), source: str(event.referral.source) };
  }
  return { kind: 'other' };
}

module.exports = { classifyMessagingEvent };
