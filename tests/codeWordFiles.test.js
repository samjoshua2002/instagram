const test = require('node:test');
const assert = require('node:assert');
const { detectFileType, safeFileName, MAX_FILE_BYTES } = require('../lib/codeWordFileTypes');

test('allowed files are recognised by their real first bytes, not their name', () => {
  assert.equal(detectFileType(Buffer.from('%PDF-1.7\n...')), 'application/pdf');
  assert.equal(detectFileType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), 'image/png');
  assert.equal(detectFileType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), 'image/jpeg');
  assert.equal(detectFileType(Buffer.from('RIFF\0\0\0\0WEBP')), 'image/webp');
  assert.equal(detectFileType(Buffer.from('GIF89a......')), 'image/gif');
  assert.equal(detectFileType(Buffer.from('\0\0\0\x18ftypmp42')), 'video/mp4');
});

test('scripts, web pages and unknown files are refused', () => {
  assert.equal(detectFileType(Buffer.from('<html><script>alert(1)</script>')), null);
  assert.equal(detectFileType(Buffer.from('<svg onload=alert(1)>')), null);
  assert.equal(detectFileType(Buffer.from('MZ\x90\0')), null);
  assert.equal(detectFileType(Buffer.alloc(0)), null);
});

test('file names are cleaned for the download header', () => {
  assert.equal(safeFileName('My Guide (v2).pdf'), 'My Guide (v2).pdf');
  assert.equal(safeFileName('../../etc/passwd'), 'passwd');
  assert.equal(safeFileName('a"b\r\nc.pdf'), 'abc.pdf');
  assert.equal(safeFileName(''), 'file');
  assert.ok(MAX_FILE_BYTES >= 10 * 1024 * 1024);
});
