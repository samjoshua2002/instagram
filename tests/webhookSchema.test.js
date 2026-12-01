const test = require('node:test');
const assert = require('node:assert');
const { checkWebhookEvent } = require('../lib/webhookSchema');

const good = {
  sender: { id: '111' },
  recipient: { id: '222' },
  timestamp: 1733000000000,
  message: { mid: 'm1', text: 'hi', attachments: [{ type: 'audio', payload: { url: 'https://cdn/x.mp4' } }] },
};

test('a normal message event passes, untouched', () => {
  const r = checkWebhookEvent(good);
  assert.equal(r.ok, true);
  assert.deepEqual(r.event, good);
});

test('fields Instagram adds later are kept, not stripped', () => {
  const r = checkWebhookEvent({ ...good, brand_new_field: { x: 1 }, message: { ...good.message, also_new: true } });
  assert.equal(r.ok, true);
  assert.equal(r.event.brand_new_field.x, 1);
  assert.equal(r.event.message.also_new, true);
});

test('events without a message (reads, reactions) still pass', () => {
  assert.equal(checkWebhookEvent({ sender: { id: '1' }, recipient: { id: '2' }, read: { mid: 'm' } }).ok, true);
});

test('attachments with null payload or url are fine', () => {
  const r = checkWebhookEvent({
    ...good,
    message: {
      attachments: [
        { type: 'sticker', payload: null },
        { type: 'image', payload: { url: null } },
      ],
    },
  });
  assert.equal(r.ok, true);
});

test('missing sender is rejected, with the field named and no message content', () => {
  const r = checkWebhookEvent({ recipient: { id: '2' }, message: { text: 'secret words' } });
  assert.equal(r.ok, false);
  assert.match(r.reason, /sender/);
  assert.ok(!r.reason.includes('secret'));
});

test('an attachment url that is not text is rejected (the parser calls url.includes)', () => {
  const r = checkWebhookEvent({
    ...good,
    message: { attachments: [{ type: 'image', payload: { url: { nested: 1 } } }] },
  });
  assert.equal(r.ok, false);
  assert.match(r.reason, /message\.attachments\.0\.payload\.url/);
});

test('not an object at all', () => {
  assert.equal(checkWebhookEvent(null).ok, false);
  assert.equal(checkWebhookEvent('x').ok, false);
});
