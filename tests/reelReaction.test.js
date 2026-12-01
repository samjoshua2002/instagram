const test = require('node:test');
const assert = require('node:assert');
const { planReelReaction, REEL_REACT_CHANCE } = require('../services/humanizeService');

const reacts = 0; // a roll of 0 always reacts
const skips = 0.99; // a roll above REEL_REACT_CHANCE never reacts

test('not every reel gets a reaction', () => {
  assert.equal(planReelReaction({ caption: 'lol', roll: skips }), null);
  assert.ok(REEL_REACT_CHANCE > 0 && REEL_REACT_CHANCE < 1);
});

test('funny reels get a laugh, not a heart', () => {
  assert.equal(planReelReaction({ caption: 'POV: your mom finds the snacks 😂', roll: reacts }), '😂');
  assert.equal(planReelReaction({ caption: 'bro is dead 💀', roll: reacts }), '😂');
});

test('sad, wild and impressive reels get matching reactions', () => {
  assert.equal(planReelReaction({ caption: 'when you miss someone 💔', roll: reacts }), '😢');
  assert.equal(planReelReaction({ caption: 'this is insane how did he do that', roll: reacts }), '😮');
  assert.equal(planReelReaction({ caption: 'gym progress 🔥', roll: reacts }), '👍');
});

test('cute reels get a heart', () => {
  assert.equal(planReelReaction({ caption: 'cutest puppy ever', roll: reacts }), '❤️');
});

test('no caption: picks vary instead of always a heart', () => {
  const picks = new Set([0, 0.1, 0.2, 0.3].map(pick => planReelReaction({ caption: '', roll: reacts, pick })));
  assert.ok(picks.size > 1, `only got ${[...picks]}`);
});

test('no caption with a roasting friend: a laugh', () => {
  assert.equal(planReelReaction({ caption: '', roastiness: 80, roll: reacts }), '😂');
});
