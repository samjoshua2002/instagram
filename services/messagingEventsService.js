/**
 * Records Instagram notifications that are not new messages. None of them triggers a reply.
 *  - reaction: their reaction (or its removal) on a message, on that message
 *  - edit:     the new text of a message they edited
 *  - seen:     when they read the account's message
 *  - referral: the ig.me link (ref / source) that brought them into the chat, on their contact
 * Messages are matched by Instagram's message id, which is unique.
 */
const Message = require('../models/Message');
const UserMemory = require('../models/UserMemory');

async function record(ev) {
  switch (ev.kind) {
    case 'reaction':
      await Message.updateOne(
        { mid: ev.mid },
        { $set: { theirReaction: { reaction: ev.reaction, emoji: ev.emoji, at: ev.removed ? null : new Date() } } },
      );
      return ev.removed ? 'reaction removed' : `reacted ${ev.emoji || ev.reaction}`;
    case 'edit':
      await Message.updateOne(
        { mid: ev.mid },
        { $set: { text: ev.text, editedAt: new Date(), editCount: ev.editCount } },
      );
      return 'message edited';
    case 'seen':
      await Message.updateOne({ mid: ev.mid, seenAt: null }, { $set: { seenAt: new Date(ev.at) } });
      return 'seen';
    case 'referral':
      await UserMemory.updateMany(
        { senderId: ev.contactId },
        { $set: { referral: { ref: ev.ref, source: ev.source, at: new Date() } } },
      );
      return `came from link ${ev.ref || ev.source}`;
    default:
      return 'ignored';
  }
}

module.exports = { record };
