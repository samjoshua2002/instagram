/**
 * Automations page API: comment code words and recent comment activity (signed-in owner only;
 * every query is scoped to req.user._id). Mounted at /api/comments behind requireAuth.
 *   GET    /api/comments/code-words          list
 *   POST   /api/comments/code-words          { keyword, link, dmMessage?, publicReply?, active? }
 *   PATCH  /api/comments/code-words/:id      any of those fields
 *   DELETE /api/comments/code-words/:id
 *   POST   /api/comments/code-words/:id/file multipart "file": the file the DM sends (PDF, image, MP4)
 *   DELETE /api/comments/code-words/:id/file
 *   GET    /api/comments/recent              the last 50 comments and what the bot did (?mediaId=)
 *   GET    /api/comments/posts               your posts and reels with their automation and status
 *   PUT    /api/comments/posts/:mediaId      { mode?: 'auto'|'off', instructions? }
 *   POST   /api/comments/posts/:mediaId/suggest  a description written from the post's caption (not saved)
 */
const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const CommentTrigger = require('../models/CommentTrigger');
const CommentReply = require('../models/CommentReply');
const multer = require('multer');
const { isHttpUrl } = require('../lib/serverSecurity');
const PostAutomation = require('../models/PostAutomation');
const instagramService = require('../services/instagramService');
const { getOwnerSendToken } = require('../services/instagramTokenService');
const codeWordFiles = require('../services/codeWordFiles');
const { postStatus } = require('../lib/commentEvents');
const { MAX_FILE_BYTES } = require('../lib/codeWordFileTypes');
const { suggestPrompt } = require('../lib/commentPrompt');
const PersonaConfig = require('../models/PersonaConfig');

const FAST = () => process.env.FAST_MODEL || 'gpt-5.4-mini';
const MAX_SUGGESTION = 600;

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } });
const NEEDS_YOU_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const MEDIA_ID = /^[0-9]{5,30}$/;

const router = express.Router();
const MAX_CODE_WORDS = 50;

const fields = {
  keyword: z.string().trim().min(1, 'Add a code word').max(40, 'Keep the code word under 40 characters'),
  mediaId: z.string().regex(MEDIA_ID, 'Unknown post').nullable().optional(),
  link: z
    .union([z.literal(''), z.string().trim().refine(isHttpUrl, 'The link must start with http:// or https://')])
    .optional(),
  dmMessage: z.string().trim().max(500).optional(),
  publicReply: z.string().trim().max(150).optional(),
  active: z.boolean().optional(),
};
const createSchema = z.object(fields);
const updateSchema = z.object(fields).partial();

const fail = (res, err) => {
  console.error('❌ [Comments API]', err.message);
  res.status(500).json({ error: 'Something went wrong. Try again.' });
};
const badRequest = (res, result) =>
  res.status(400).json({ error: result.error.issues[0]?.message || 'Check the fields and try again.' });
const duplicate = res => res.status(409).json({ error: 'You already have that code word.' });
const validId = id => mongoose.Types.ObjectId.isValid(id);

router.get('/code-words', async (req, res) => {
  try {
    // ?mediaId=<id>: that post's own words; ?mediaId=all: words for every post; nothing: all of them
    const q = String(req.query.mediaId || '');
    const scope = q === 'all' ? { mediaId: null } : MEDIA_ID.test(q) ? { mediaId: q } : {};
    res.json({
      codeWords: await CommentTrigger.find({ ownerId: req.user._id, ...scope })
        .sort({ createdAt: -1 })
        .lean(),
    });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/code-words', async (req, res) => {
  const parsed = createSchema.safeParse(req.body || {});
  if (!parsed.success) return badRequest(res, parsed);
  try {
    if ((await CommentTrigger.countDocuments({ ownerId: req.user._id })) >= MAX_CODE_WORDS) {
      return res.status(400).json({ error: `You can have up to ${MAX_CODE_WORDS} code words.` });
    }
    const codeWord = await CommentTrigger.create({ ...parsed.data, ownerId: req.user._id });
    res.status(201).json({ codeWord });
  } catch (err) {
    if (err?.code === 11000) return duplicate(res);
    fail(res, err);
  }
});

router.patch('/code-words/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ error: 'Code word not found.' });
  const parsed = updateSchema.safeParse(req.body || {});
  if (!parsed.success) return badRequest(res, parsed);
  try {
    const codeWord = await CommentTrigger.findOneAndUpdate(
      { _id: req.params.id, ownerId: req.user._id },
      { $set: parsed.data },
      { new: true, runValidators: true },
    ).lean();
    if (!codeWord) return res.status(404).json({ error: 'Code word not found.' });
    res.json({ codeWord });
  } catch (err) {
    if (err?.code === 11000) return duplicate(res);
    fail(res, err);
  }
});

router.delete('/code-words/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ error: 'Code word not found.' });
  try {
    const word = await CommentTrigger.findOneAndDelete({ _id: req.params.id, ownerId: req.user._id }).lean();
    if (!word) return res.status(404).json({ error: 'Code word not found.' });
    await codeWordFiles.deleteFile(word.attachment?.fileId);
    res.json({ success: true });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/code-words/:id/file', (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ error: 'Code word not found.' });
  upload.single('file')(req, res, async uploadErr => {
    if (uploadErr) {
      const tooBig = uploadErr.code === 'LIMIT_FILE_SIZE';
      return res.status(400).json({ error: tooBig ? 'The file is over 15 MB.' : 'Could not read the file.' });
    }
    if (!req.file) return res.status(400).json({ error: 'Choose a file to send.' });
    try {
      const word = await CommentTrigger.findOne({ _id: req.params.id, ownerId: req.user._id });
      if (!word) return res.status(404).json({ error: 'Code word not found.' });
      const saved = await codeWordFiles.saveFile(req.file.buffer, req.file.originalname);
      if (saved.error) return res.status(400).json({ error: saved.error });
      const old = word.attachment?.fileId;
      word.attachment = saved;
      await word.save();
      await codeWordFiles.deleteFile(old);
      res.json({ codeWord: word.toObject() });
    } catch (err) {
      fail(res, err);
    }
  });
});

router.delete('/code-words/:id/file', async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ error: 'Code word not found.' });
  try {
    const word = await CommentTrigger.findOne({ _id: req.params.id, ownerId: req.user._id });
    if (!word) return res.status(404).json({ error: 'Code word not found.' });
    await codeWordFiles.deleteFile(word.attachment?.fileId);
    word.attachment = undefined;
    await word.save();
    res.json({ codeWord: word.toObject() });
  } catch (err) {
    fail(res, err);
  }
});

router.get('/posts', async (req, res) => {
  try {
    const ownerId = req.user._id;
    const token = await getOwnerSendToken(ownerId);
    if (!token) return res.json({ posts: [], connected: false });
    const media = await instagramService.listMedia(token);
    const ids = media.map(m => m.id);
    const since = new Date(Date.now() - NEEDS_YOU_WINDOW_MS);
    const [settings, words, stats] = await Promise.all([
      PostAutomation.find({ ownerId, mediaId: { $in: ids } }).lean(),
      CommentTrigger.aggregate([
        { $match: { ownerId: new mongoose.Types.ObjectId(String(ownerId)), mediaId: { $in: ids } } },
        { $group: { _id: '$mediaId', n: { $sum: 1 } } },
      ]),
      CommentReply.aggregate([
        { $match: { ownerId: new mongoose.Types.ObjectId(String(ownerId)), mediaId: { $in: ids } } },
        {
          $group: {
            _id: '$mediaId',
            handled: { $sum: { $cond: [{ $eq: ['$status', 'replied'] }, 1, 0] } },
            needsYou: {
              $sum: { $cond: [{ $and: [{ $eq: ['$needsOwner', true] }, { $gte: ['$createdAt', since] }] }, 1, 0] },
            },
          },
        },
      ]),
    ]);
    const byId = list => new Map(list.map(x => [x.mediaId || x._id, x]));
    const [settingOf, wordsOf, statsOf] = [byId(settings), byId(words), byId(stats)];
    const posts = media.map(m => {
      const setting = settingOf.get(m.id) || null;
      const s = {
        codeWords: wordsOf.get(m.id)?.n || 0,
        handled: statsOf.get(m.id)?.handled || 0,
        needsYou: statsOf.get(m.id)?.needsYou || 0,
      };
      return {
        id: m.id,
        caption: m.caption || '',
        kind: m.media_product_type === 'REELS' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'carousel' : 'post',
        thumbnail:
          m.thumbnail_url || (m.media_type === 'IMAGE' || m.media_type === 'CAROUSEL_ALBUM' ? m.media_url : '') || '',
        permalink: m.permalink || '',
        timestamp: m.timestamp || null,
        comments: m.comments_count ?? null,
        mode: setting?.mode || 'auto',
        instructions: setting?.instructions || '',
        ...s,
        status: postStatus(setting, s),
      };
    });
    res.json({ posts, connected: true });
  } catch (err) {
    fail(res, err);
  }
});

const postSchema = z.object({
  mode: z.enum(['auto', 'off']).optional(),
  instructions: z.string().trim().max(2000, 'Keep the description under 2000 characters').optional(),
});

router.put('/posts/:mediaId', async (req, res) => {
  if (!MEDIA_ID.test(req.params.mediaId)) return res.status(404).json({ error: 'Post not found.' });
  const parsed = postSchema.safeParse(req.body || {});
  if (!parsed.success) return badRequest(res, parsed);
  try {
    const post = await PostAutomation.findOneAndUpdate(
      { ownerId: req.user._id, mediaId: req.params.mediaId },
      { $set: parsed.data },
      { new: true, upsert: true, runValidators: true },
    ).lean();
    res.json({ post });
  } catch (err) {
    fail(res, err);
  }
});

router.post('/posts/:mediaId/suggest', async (req, res) => {
  if (!MEDIA_ID.test(req.params.mediaId)) return res.status(404).json({ error: 'Post not found.' });
  try {
    const token = await getOwnerSendToken(req.user._id);
    if (!token) return res.status(400).json({ error: 'Connect Instagram first.' });
    const [media, config] = await Promise.all([
      instagramService.getMediaInfo(req.params.mediaId, token),
      PersonaConfig.findOne({ ownerId: req.user._id }).lean(),
    ]);
    if (!media?.caption?.trim()) return res.status(400).json({ error: 'This post has no caption to work from. Write a few words yourself.' });
    const kind = media.mediaType === 'VIDEO' ? 'reel' : 'post';
    const out = await require('../services/azureOpenAI').jsonWithFallback(FAST(), suggestPrompt({ config: config || {}, caption: media.caption, kind }));
    const suggestion = String(out?.description || '').trim().slice(0, MAX_SUGGESTION);
    if (!suggestion) return res.status(502).json({ error: 'Could not write a suggestion. Try again.' });
    res.json({ suggestion });
  } catch (err) {
    fail(res, err);
  }
});

router.get('/recent', async (req, res) => {
  try {
    const mediaFilter = MEDIA_ID.test(String(req.query.mediaId || '')) ? { mediaId: String(req.query.mediaId) } : {};
    const items = await CommentReply.find({ ownerId: req.user._id, ...mediaFilter })
      .sort({ createdAt: -1 })
      .limit(50)
      .select('fromUsername text mediaType mediaId status reason publicReply dm dmSent needsOwner createdAt')
      .lean();
    res.json({ items });
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
