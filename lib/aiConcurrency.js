const pLimit = require('p-limit');

/**
 * One cap on AI requests in flight across the whole server. Bursts (a Voice Check self-test scores
 * 24 messages at once, many chats replying together) otherwise hit Azure's rate limit (429).
 * Passed as the OpenAI client's `fetch`, so every chat / JSON / memory call goes through it.
 */
const DEFAULT_AI_CONCURRENCY = 8;

function concurrencyFromEnv(env = process.env) {
  const n = Number.parseInt(env.AI_MAX_CONCURRENCY, 10);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_AI_CONCURRENCY;
}

/** A fetch that runs at most `limit` requests at once; the rest wait their turn. */
function createLimitedFetch(limit, baseFetch = globalThis.fetch) {
  const queue = pLimit(limit);
  return (url, init) => queue(() => baseFetch(url, init));
}

const aiFetch = createLimitedFetch(concurrencyFromEnv());

module.exports = { aiFetch, createLimitedFetch, concurrencyFromEnv, DEFAULT_AI_CONCURRENCY };
