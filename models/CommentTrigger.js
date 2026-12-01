const mongoose = require('mongoose');

/**
 * A comment code word: when someone comments `keyword` on the account's post or reel, they get
 * `dmMessage` + `link` as a DM, and `publicReply` under their comment.
 */
const commentTriggerSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    // null: works on every post; otherwise only on this post or reel
    mediaId: { type: String, default: null },
    keyword: { type: String, required: true, trim: true, lowercase: true, maxlength: 40 },
    link: { type: String, default: '', trim: true, maxlength: 500 },
    // A file sent with the DM (stored in GridFS, see services/codeWordFiles.js)
    attachment: {
      fileId: { type: mongoose.Schema.Types.ObjectId, default: null },
      key: { type: String, default: '' },
      name: { type: String, default: '' },
      type: { type: String, default: '' },
      size: { type: Number, default: 0 },
    },
    dmMessage: { type: String, default: '', trim: true, maxlength: 500 },
    publicReply: { type: String, default: '', trim: true, maxlength: 150 },
    active: { type: Boolean, default: true },
    uses: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false },
);

commentTriggerSchema.index({ ownerId: 1, mediaId: 1, keyword: 1 }, { unique: true });

module.exports = mongoose.model('CommentTrigger', commentTriggerSchema);
