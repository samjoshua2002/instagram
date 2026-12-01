const test = require('node:test');
const assert = require('node:assert');
const { mediaWithNewComments, recentCommentEvents, LOOKBACK_MS } = require('../lib/commentPolling');

test('only posts whose comment count changed are checked again', () => {
  const seen = new Map([['m1', 5], ['m2', 3]]);
  const media = [{ id: 'm1', comments_count: 6 }, { id: 'm2', comments_count: 3 }, { id: 'm3', comments_count: 1 }, { id: 'm4', comments_count: 0 }];
  assert.deepEqual(mediaWithNewComments(media, seen).map(m => m.id), ['m1', 'm3']);
});

test('recent comments become comment events; old ones are never answered', () => {
  const now = Date.parse('2026-12-01T19:40:00Z');
  const media = { id: 'm1', media_product_type: 'FEED' };
  const comments = [
    { id: 'c1', text: 'Hi lol', from: { id: 'u1', username: 'qereydoun' }, timestamp: '2026-12-01T19:35:30+0000' },
    { id: 'c0', text: 'old', from: { id: 'u2', username: 'x' }, timestamp: '2026-11-15T05:54:41+0000' },
    { id: 'c2', text: 'no sender', timestamp: '2026-12-01T19:39:00+0000' },
  ];
  const events = recentCommentEvents(comments, media, 'acct', now);
  assert.deepEqual(events, [{
    accountId: 'acct', commentId: 'c1', text: 'Hi lol', fromId: 'u1', fromUsername: 'qereydoun', mediaId: 'm1', mediaType: 'FEED', parentId: null,
  }]);
  assert.ok(LOOKBACK_MS <= 30 * 60 * 1000, 'never reaches back far');
});
