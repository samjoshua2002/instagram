const test = require('node:test');
const assert = require('node:assert');
const { Writable } = require('node:stream');
const pino = require('pino');
const { routeConsoleTo, requestLogFields, shouldUseJsonLogs } = require('../lib/logger');

function capture() {
  const lines = [];
  const stream = new Writable({
    write(chunk, enc, cb) {
      lines.push(JSON.parse(chunk));
      cb();
    },
  });
  return { logger: pino({ level: 'debug' }, stream), lines };
}

test('console calls become structured log lines at the right level', () => {
  const { logger, lines } = capture();
  const fakeConsole = {};
  routeConsoleTo(logger, fakeConsole);
  fakeConsole.log('hello %s', 'world', { n: 1 });
  fakeConsole.warn('careful');
  fakeConsole.error('broke:', new Error('boom'));
  assert.deepEqual(
    lines.map(l => l.level),
    [30, 40, 50],
  );
  assert.equal(lines[0].msg, 'hello world { n: 1 }');
  assert.match(lines[2].msg, /broke: Error: boom/);
});

test('request logs never include query strings or headers (they can carry tokens)', () => {
  const fields = requestLogFields({
    method: 'GET',
    url: '/auth/callback?code=SECRET&state=x',
    headers: { authorization: 'Bearer t' },
  });
  assert.deepEqual(fields, { method: 'GET', path: '/auth/callback' });
});

test('JSON logs in production or when asked, readable console logs otherwise', () => {
  assert.equal(shouldUseJsonLogs({ NODE_ENV: 'production' }), true);
  assert.equal(shouldUseJsonLogs({ LOG_FORMAT: 'json' }), true);
  assert.equal(shouldUseJsonLogs({ NODE_ENV: 'production', LOG_FORMAT: 'pretty' }), false);
  assert.equal(shouldUseJsonLogs({}), false);
});
