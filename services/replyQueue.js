/**
 * Replies that survive a restart (BullMQ on Redis).
 *
 * The live reply path stays in memory (debounce timers, cancelling when the owner types). Each
 * pending reply is also saved here as a delayed job, holding only ids and the message text. The
 * live path removes its job when it starts sending, and when the owner takes over. A job only runs
 * if the server restarted before the reply went out: then `onRecover` rebuilds and sends it.
 * Without REDIS_URL this module is off and the bot works exactly as before.
 */
const { Queue, Worker } = require('bullmq');

const RECOVERY_GRACE_MS = 90 * 1000; // the live reply had this long to go out first
const QUEUE_NAME = 'pending-replies';
const ATTEMPTS = 3;
const BACKOFF_MS = 15 * 1000;

const jobIdFor = key => `reply-${Buffer.from(String(key)).toString('base64url')}`;

function recoveryDelayMs(holdUntil, now = Date.now(), graceMs = RECOVERY_GRACE_MS) {
  return Math.max(0, holdUntil - now) + graceMs;
}

/** What is saved in Redis: ids and message text only, never tokens or database documents. */
function jobDataFor(entry, firstAt = Date.now()) {
  return {
    key: entry.key,
    ownerId: entry.ownerUser?._id ? String(entry.ownerUser._id) : null,
    senderId: entry.senderId,
    recipientId: entry.recipientId,
    targetAccountId: entry.targetAccountId,
    messages: (entry.messages || []).map(m => ({ text: m.text, mid: m.mid })),
    lastMid: entry.lastMid,
    holdUntil: entry.holdUntil,
    firstAt,
  };
}

const OFF = {
  enabled: false,
  remember: async () => {},
  forget: async () => {},
  close: async () => {},
};

function createReplyQueue({
  redisUrl = process.env.REDIS_URL,
  queueName = QUEUE_NAME,
  graceMs = RECOVERY_GRACE_MS,
  onRecover,
} = {}) {
  if (!redisUrl) return OFF;
  // BullMQ needs maxRetriesPerRequest: null; separate connections for the queue and the worker
  const connection = { url: redisUrl, maxRetriesPerRequest: null };
  const queue = new Queue(queueName, { connection });
  queue.on('error', err => console.warn('⚠️ [Reply queue] Redis error:', err.message));
  const firstSeen = new Map(); // key -> when its first message arrived (kept across debounce updates)
  let chain = Promise.resolve(); // one update at a time, so remove + add never interleave

  const serial = fn => {
    chain = chain.then(fn, fn).catch(err => console.warn('⚠️ [Reply queue]', err.message));
    return chain;
  };

  const worker = onRecover
    ? new Worker(
        queueName,
        async job => {
          firstSeen.delete(job.data.key);
          const outcome = await onRecover(job.data);
          console.log(`♻️ [Reply queue] Recovered reply for ${job.data.senderId}: ${outcome || 'sent'}`);
        },
        { connection },
      )
    : null;
  worker?.on('failed', (job, err) =>
    console.warn(`⚠️ [Reply queue] Recovery failed (try ${job?.attemptsMade}/${ATTEMPTS}):`, err.message),
  );
  worker?.on('error', err => console.warn('⚠️ [Reply queue] Worker error:', err.message));

  return {
    enabled: true,
    /** Save (or replace) the pending reply for this contact. */
    remember(entry) {
      if (!firstSeen.has(entry.key)) firstSeen.set(entry.key, Date.now());
      const data = jobDataFor(entry, firstSeen.get(entry.key));
      const jobId = jobIdFor(entry.key);
      return serial(async () => {
        await queue.remove(jobId);
        await queue.add('reply', data, {
          jobId,
          delay: recoveryDelayMs(entry.holdUntil, Date.now(), graceMs),
          attempts: ATTEMPTS,
          backoff: { type: 'exponential', delay: BACKOFF_MS },
          removeOnComplete: true,
          removeOnFail: 100,
        });
      });
    },
    /** The live path is sending it, or the owner took over: no recovery needed. */
    forget(key) {
      firstSeen.delete(key);
      return serial(() => queue.remove(jobIdFor(key)));
    },
    async close({ drop = false } = {}) {
      await chain;
      await worker?.close();
      if (drop) await queue.obliterate({ force: true }).catch(() => {});
      await queue.close();
    },
  };
}

module.exports = { createReplyQueue, jobIdFor, recoveryDelayMs, jobDataFor, RECOVERY_GRACE_MS };
