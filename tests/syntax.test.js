const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

// A file the unit tests never load can still break the server at startup: check them all
const ROOT = path.join(__dirname, '..');
const files = ['server.js', ...['lib', 'services', 'routes', 'models', 'config'].flatMap(dir =>
  fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js')).map(f => path.join(dir, f)))];

test('every backend file parses', () => {
  const broken = files.filter(f => {
    try {
      execFileSync(process.execPath, ['--check', path.join(ROOT, f)], { stdio: 'pipe' });
      return false;
    } catch {
      return true;
    }
  });
  assert.deepEqual(broken, []);
});
