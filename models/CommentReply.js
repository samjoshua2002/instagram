const mongoose = require('mongoose');

/**
 * One comment on the account's own post or reel and what the AI did with it. The unique commentId
 * makes Meta's duplicate notifications harmless: the second insert fails and nothing is sent twice.
 */
const commentReplySchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    accountId: { type: String, required: true },
    commentId: { type: String, required: true, unique: true },
    mediaId: { type: String, default: '' },
    mediaType: { type: String, default: '' },
    fromId: { type: String, default: '' },
    fromUsername: { type: String, default: '' },
    text: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'replied', 'skipped', 'failed'], default: 'pending' },
    reason: { type: String, default: '' },
    publicReply: { type: String, default: '' },
    replyCommentId: { type: String, default: '' },
    dm: { type: String, default: '' },
    dmSent: { type: Boolean, default: false },
    // The AI couldn't answer from what it knows: shown as "Needs you" on the Automations page
    needsOwner: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false },
);

commentReplySchema.index({ ownerId: 1, createdAt: -1 });
commentReplySchema.index({ ownerId: 1, mediaId: 1, createdAt: -1 });

module.exports = mongoose.model('CommentReply', commentReplySchema);
