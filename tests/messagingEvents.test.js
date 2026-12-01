const test = require('node:test');
const assert = require('node:assert');
const { classifyMessagingEvent } = require('../lib/messagingEvents');

const base = { sender: { id: 'u1' }, recipient: { id: 'acct' }, timestamp: 1733000000000 };

test('a normal message is left to the reply path', () => {
  assert.equal(classifyMessagingEvent({ ...base, message: { mid: 'm1', text: 'hi' } }).kind, 'message');
});

test('reactions: react and unreact, never a message', () => {
  assert.deepEqual(
    classifyMessagingEvent({ ...base, reaction: { mid: 'm1', action: 'react', reaction: 'love', emoji: '❤️' } }),
    {
      kind: 'reaction',
      contactId: 'u1',
      accountId: 'acct',
      mid: 'm1',
      removed: false,
      reaction: 'love',
      emoji: '❤️',
    },
  );
  const un = classifyMessagingEvent({ ...base, reaction: { mid: 'm1', action: 'unreact' } });
  assert.equal(un.kind, 'reaction');
  assert.equal(un.removed, true);
  assert.equal(un.emoji, '');
});

test('edits carry the new text and edit count', () => {
  assert.deepEqual(
    classifyMessagingEvent({ ...base, message_edit: { mid: 'm2', text: 'actually 6pm', num_edit: '1' } }),
    {
      kind: 'edit',
      contactId: 'u1',
      accountId: 'acct',
      mid: 'm2',
      text: 'actually 6pm',
      editCount: 1,
    },
  );
});

test('seen receipts and ig.me referrals', () => {
  assert.deepEqual(classifyMessagingEvent({ ...base, read: { mid: 'm3' } }), {
    kind: 'seen',
    contactId: 'u1',
    accountId: 'acct',
    mid: 'm3',
    at: 1733000000000,
  });
  assert.deepEqual(
    classifyMessagingEvent({ ...base, referral: { ref: 'summer_sale', source: 'ig.me/x', type: 'OPEN_THREAD' } }),
    {
      kind: 'referral',
      contactId: 'u1',
      accountId: 'acct',
      ref: 'summer_sale',
      source: 'ig.me/x',
    },
  );
});

test('a referral that comes with a message is still a message (the message gets answered)', () => {
  assert.equal(
    classifyMessagingEvent({ ...base, message: { mid: 'm4', text: 'hi' }, referral: { ref: 'x' } }).kind,
    'message',
  );
});

test('anything else (postbacks, unknown types, missing ids) is "other"', () => {
  assert.equal(classifyMessagingEvent({ ...base, postback: { title: 'x' } }).kind, 'other');
  assert.equal(
    classifyMessagingEvent({ ...base, reaction: { action: 'react' } }).kind,
    'other',
    'reaction without mid',
  );
  assert.equal(classifyMessagingEvent(null).kind, 'other');
});
