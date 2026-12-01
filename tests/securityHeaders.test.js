const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const { securityHeaders } = require('../lib/securityHeaders');

async function headersFor(path) {
  const app = express();
  app.use(securityHeaders());
  app.get('/x', (req, res) => res.json({ ok: true }));
  const server = app.listen(0);
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`);
    return res.headers;
  } finally {
    server.close();
  }
}

test('security headers are set on every response', async () => {
  const h = await headersFor('/x');
  assert.equal(h.get('x-content-type-options'), 'nosniff');
  assert.equal(h.get('x-frame-options'), 'SAMEORIGIN');
  assert.ok(h.get('strict-transport-security'));
  assert.ok(h.get('referrer-policy'));
  assert.equal(h.get('x-powered-by'), null, 'does not advertise Express');
});

test('Instagram sign-in popups can still message the window that opened them', async () => {
  const h = await headersFor('/x');
  assert.equal(h.get('cross-origin-opener-policy'), null);
  assert.equal(h.get('content-security-policy'), null, 'the popup pages use inline scripts');
});

test('stickers and uploads can be loaded by the frontend on another origin', async () => {
  const h = await headersFor('/x');
  assert.equal(h.get('cross-origin-resource-policy'), 'cross-origin');
});
