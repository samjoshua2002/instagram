/**
 * Which files a code word may send (pure). The type comes from the file's own first bytes, never
 * from its name or the browser, so a web page or script can't be uploaded as a "PDF".
 */
const path = require('path');

const MAX_FILE_BYTES = 15 * 1024 * 1024;

const SIGNATURES = [
  ['application/pdf', b => b.subarray(0, 5).toString('latin1') === '%PDF-'],
  ['image/png', b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  [
    'image/webp',
    b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  ],
  ['image/gif', b => b.subarray(0, 4).toString('latin1') === 'GIF8'],
  ['video/mp4', b => b.subarray(4, 8).toString('latin1') === 'ftyp'],
];

/** The file's real type if it is one we allow, else null. */
function detectFileType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;
  const hit = SIGNATURES.find(([, test]) => test(buffer));
  return hit ? hit[0] : null;
}

/** A file name safe to put in a download header: no folders, quotes or line breaks. */
function safeFileName(name) {
  const base = path
    .basename(String(name || ''))
    .replace(/["\r\n\\]/g, '')
    .trim();
  return base.slice(0, 120) || 'file';
}

module.exports = { detectFileType, safeFileName, MAX_FILE_BYTES };
