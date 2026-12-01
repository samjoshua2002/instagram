const test = require('node:test');
const assert = require('node:assert');
const { createLimitedFetch, concurrencyFromEnv, DEFAULT_AI_CONCURRENCY } = require('../lib/aiConcurrency');

test('never more AI requests in flight than the limit', async () => {
  let running = 0;
  let peak = 0;
  const slowFetch = async () => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise(r => setTimeout(r, 10));
    running -= 1;
    return new Response('{}');
  };
  const limited = createLimitedFetch(3, slowFetch);
  await Promise.all(Array.from({ length: 20 }, () => limited('https://ai.example/x')));
  assert.equal(peak, 3);
});

test('a failed request frees its slot for the next one', async () => {
  const limited = createLimitedFetch(1, async url => {
    if (url.endsWith('bad')) throw new Error('boom');
    return new Response('ok');
  });
  await assert.rejects(limited('https://ai.example/bad'), /boom/);
  assert.equal(await (await limited('https://ai.example/good')).text(), 'ok');
});

test('the limit comes from AI_MAX_CONCURRENCY, with a safe default', () => {
  assert.equal(concurrencyFromEnv({ AI_MAX_CONCURRENCY: '4' }), 4);
  assert.equal(concurrencyFromEnv({}), DEFAULT_AI_CONCURRENCY);
  assert.equal(concurrencyFromEnv({ AI_MAX_CONCURRENCY: 'lots' }), DEFAULT_AI_CONCURRENCY);
  assert.equal(concurrencyFromEnv({ AI_MAX_CONCURRENCY: '0' }), DEFAULT_AI_CONCURRENCY);
});
