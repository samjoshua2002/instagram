/**
 * Files sent by comment code words, kept in MongoDB (GridFS bucket "codewords") because the
 * server's own disk is wiped on every deploy. Each file gets a long random key; the DM carries
 * {BACKEND_URL}/f/{key}, which anyone with the link can download (like a shared link), and nothing
 * else can be listed or guessed.
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const { Readable } = require('stream');
const { detectFileType, safeFileName } = require('../lib/codeWordFileTypes');

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'codewords' });

/** Stores the file. Returns the attachment record, or { error } when the type isn't allowed. */
async function saveFile(buffer, originalName) {
  const type = detectFileType(buffer);
  if (!type) return { error: 'Only PDF, image (PNG, JPG, WEBP, GIF) and MP4 files can be sent.' };
  const key = crypto.randomBytes(24).toString('hex');
  const name = safeFileName(originalName);
  const upload = bucket().openUploadStream(name, { metadata: { key, type } });
  await new Promise((resolve, reject) => {
    Readable.from(buffer).pipe(upload).on('finish', resolve).on('error', reject);
  });
  return { fileId: upload.id, key, name, type, size: buffer.length };
}

async function deleteFile(fileId) {
  if (!fileId) return;
  await bucket()
    .delete(new mongoose.Types.ObjectId(String(fileId)))
    .catch(() => {});
}

/** Streams the file with this key to the response (404 when unknown). */
async function sendFile(key, res) {
  if (!/^[a-f0-9]{48}$/.test(String(key))) return res.status(404).send('Not found');
  const [file] = await bucket().find({ 'metadata.key': key }).limit(1).toArray();
  if (!file) return res.status(404).send('Not found');
  res.set({
    'Content-Type': file.metadata.type,
    'Content-Length': String(file.length),
    'Content-Disposition': `inline; filename="${safeFileName(file.filename)}"`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, max-age=3600',
  });
  bucket()
    .openDownloadStream(file._id)
    .on('error', () => res.end())
    .pipe(res);
}

/** The public link for a stored file, or '' when the server's address isn't configured. */
function fileUrl(attachment) {
  const base = String(process.env.BACKEND_URL || '').replace(/\/+$/, '');
  return attachment?.key && base ? `${base}/f/${attachment.key}` : '';
}

module.exports = { saveFile, deleteFile, sendFile, fileUrl };
