const mongoose = require('mongoose');

/**
 * Comment automation for one post or reel. No record means the post follows the general settings.
 *  mode          'auto' (the bot answers its comments) or 'off' (it leaves them)
 *  instructions  what the owner wrote about this post (what it is, prices, how to buy, FAQ); the AI
 *                uses it to answer, explain and guide people in the comments and DMs
 */
const postAutomationSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    mediaId: { type: String, required: true },
    mode: { type: String, enum: ['auto', 'off'], default: 'auto' },
    instructions: { type: String, default: '', trim: true, maxlength: 2000 },
  },
  { timestamps: true, versionKey: false },
);

postAutomationSchema.index({ ownerId: 1, mediaId: 1 }, { unique: true });

module.exports = mongoose.model('PostAutomation', postAutomationSchema);
