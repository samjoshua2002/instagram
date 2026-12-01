const test = require('node:test');
const assert = require('node:assert');
const {
  jobIdFor,
  recoveryDelayMs,
  jobDataFor,
  RECOVERY_GRACE_MS,
  createReplyQueue,
} = require('../services/replyQueue');

const entry = {
  key: '64ab:1789',
  senderId: '1789',
  recipientId: '1784',
  targetAccountId: '1784',
  messages: [
    { text: 'hi', mid: 'm1' },
    { text: 'u there', mid: 'm2' },
  ],
  lastMid: 'm2',
  holdUntil: 1_000_000,
  // live-only fields that must never reach Redis
  creatorAccessToken: 'IGQVJsecret',
  ownerUser: { _id: '64ab', instagramAccessToken: 'x' },
  userMemory: { name: 'Lucky' },
  config: { persona: 'p' },
  timer: {},
};

test('job id is safe for BullMQ (no colons) and stable per contact', () => {
  assert.equal(jobIdFor('64ab:1789'), jobIdFor('64ab:1789'));
  assert.ok(!jobIdFor('64ab:1789').includes(':'));
  assert.notEqual(jobIdFor('64ab:1789'), jobIdFor('64ab:1790'));
});

test('the saved job is only a backup: it fires a grace period after the live reply was due', () => {
  assert.equal(recoveryDelayMs(1_000_000, 990_000), 10_000 + RECOVERY_GRACE_MS);
  assert.equal(recoveryDelayMs(1_000_000, 2_000_000), RECOVERY_GRACE_MS, 'never negative');
});

test('the saved job holds ids and message text only: no token, documents or timers', () => {
  const data = jobDataFor(entry, 900_000);
  assert.deepEqual(
    Object.keys(data).sort(),
    [
      'firstAt',
      'holdUntil',
      'key',
      'lastMid',
      'messages',
      'ownerId',
      'recipientId',
      'senderId',
      'targetAccountId',
    ].sort(),
  );
  assert.equal(data.ownerId, '64ab');
  assert.equal(data.firstAt, 900_000);
  assert.ok(!JSON.stringify(data).includes('IGQVJsecret'));
});

test('without Redis the queue is off and every call is a harmless no-op', async () => {
  const q = createReplyQueue({ redisUrl: '' });
  assert.equal(q.enabled, false);
  await q.remember(entry);
  await q.forget(entry.key);
  await q.close();
});

// Runs only against a real Redis (REDIS_TEST_URL), e.g. redis://127.0.0.1:6390
test(
  'with Redis: a remembered reply is recovered after its delay; a forgotten one never is',
  { skip: !process.env.REDIS_TEST_URL },
  async () => {
    const recovered = [];
    const q = createReplyQueue({
      redisUrl: process.env.REDIS_TEST_URL,
      queueName: `test-replies-${Date.now()}`,
      graceMs: 50,
      onRecover: async data => {
        recovered.push(`${data.key}:${data.messages.length}`);
      },
    });
    try {
      const now = Date.now();
      await q.remember({ ...entry, key: 'a1', holdUntil: now });
      await q.remember({ ...entry, key: 'b2', holdUntil: now });
      await q.remember({
        ...entry,
        key: 'a1',
        holdUntil: now,
        messages: [...entry.messages, { text: 'more', mid: 'm3' }],
      });
      await q.forget('b2');
      await new Promise(r => setTimeout(r, 1500));
      assert.deepEqual(recovered, ['a1:3'], 'a1 once with the latest messages, b2 never');
    } finally {
      await q.close({ drop: true });
    }
  },
);
