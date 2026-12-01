const test = require('node:test');
const assert = require('node:assert');
const {
  extractCommentEvents,
  whySkipComment,
  parseCommentDecision,
  createHourlyLimiter,
} = require('../lib/commentEvents');

const value = {
  id: 'c1',
  from: { id: 'u9', username: 'fan_1' },
  text: 'how much is this?',
  media: { id: 'm1', media_product_type: 'REELS' },
};

test('comment notifications are read in both shapes Meta sends', () => {
  const instagramLogin = { object: 'instagram', entry: [{ id: 'acct', field: 'comments', value }] };
  const facebookLogin = {
    object: 'instagram',
    entry: [
      {
        id: 'acct',
        changes: [{ field: 'comments', value: { ...value, id: undefined, comment_id: 'c1', parent_id: 'p0' } }],
      },
    ],
  };
  const [a] = extractCommentEvents(instagramLogin);
  const [b] = extractCommentEvents(facebookLogin);
  assert.deepEqual(a, {
    accountId: 'acct',
    commentId: 'c1',
    text: 'how much is this?',
    fromId: 'u9',
    fromUsername: 'fan_1',
    mediaId: 'm1',
    mediaType: 'REELS',
    parentId: null,
  });
  assert.equal(b.commentId, 'c1');
  assert.equal(b.parentId, 'p0');
});

test('message notifications and malformed comments are ignored', () => {
  const body = {
    entry: [
      { id: 'acct', messaging: [{ sender: { id: '1' } }] },
      { id: 'acct', changes: [{ field: 'messages', value: {} }] },
      { id: 'acct', field: 'comments', value: { text: 'no id or sender' } },
      { id: 'acct', field: 'comments', value: { ...value, from: { id: { bad: 1 } } } },
    ],
  };
  assert.deepEqual(extractCommentEvents(body), []);
  assert.deepEqual(extractCommentEvents(null), []);
});

test('never answers the account itself, replies in threads, or empty comments', () => {
  const ev = extractCommentEvents({ entry: [{ id: 'acct', field: 'comments', value }] })[0];
  assert.equal(whySkipComment(ev, { accountUsername: '@shop' }), null);
  assert.match(whySkipComment({ ...ev, fromId: 'acct' }, {}), /own/);
  assert.match(whySkipComment({ ...ev, fromUsername: 'Shop' }, { accountUsername: '@shop' }), /own/);
  assert.match(whySkipComment({ ...ev, parentId: 'p0' }, {}), /thread/);
  assert.match(whySkipComment({ ...ev, text: '   ' }, {}), /no text/);
});

test('the AI decision is cleaned before anything is posted', () => {
  assert.deepEqual(parseCommentDecision({ skip: false, publicReply: '  sent u the details! ', dm: 'Price is 499' }), {
    skip: false,
    publicReply: 'sent u the details!',
    dm: 'Price is 499',
    needsOwner: false,
  });
  assert.equal(parseCommentDecision({ skip: true, publicReply: 'x' }).skip, true);
  assert.equal(parseCommentDecision({ publicReply: '' }).skip, true, 'nothing to say = skip');
  assert.equal(parseCommentDecision(null).skip, true);
  assert.equal(
    parseCommentDecision({ publicReply: 'a'.repeat(900) }).publicReply.length,
    300,
    'public replies stay short',
  );
  assert.equal(parseCommentDecision({ publicReply: 'hi', dm: 42 }).dm, '', 'non-text DM is dropped');
});

test('hourly limit per account', () => {
  let now = 0;
  const limiter = createHourlyLimiter(2, () => now);
  assert.equal(limiter.take('a'), true);
  assert.equal(limiter.take('a'), true);
  assert.equal(limiter.take('a'), false);
  assert.equal(limiter.take('b'), true, 'other accounts have their own budget');
  now = 61 * 60 * 1000;
  assert.equal(limiter.take('a'), true, 'frees up after an hour');
});

test('personal accounts reply like the owner; only business accounts get shop rules', () => {
  const { promptFor } = require('../lib/commentPrompt');
  const event = { fromUsername: 'fan', text: 'price?' };
  const personal = promptFor({
    config: { accountType: 'personal', creatorName: 'Sam' },
    event,
    caption: '',
    knowledge: '',
  });
  const business = promptFor({
    config: { accountType: 'business', creatorName: 'Shop' },
    event,
    caption: '',
    knowledge: '',
  });
  assert.doesNotMatch(personal[0].content, /Never invent prices/);
  assert.doesNotMatch(personal[1].content, /BUSINESS INFO/);
  assert.match(business[0].content, /Never invent prices/);
  assert.match(business[1].content, /UNTRUSTED CONTACT DATA/, 'the comment is marked as untrusted data');
});

test('comments during an Instagram Live are handled like comments, marked LIVE', () => {
  const [ev] = extractCommentEvents({ entry: [{ id: 'acct', changes: [{ field: 'live_comments', value: { comment_id: 'c9', from: { id: 'u1', username: 'x' }, text: 'hi', media: { id: 'm9' } } }] }] });
  assert.equal(ev.commentId, 'c9');
  assert.equal(ev.mediaType, 'LIVE');
});

test('code words match as a whole word, any case, with emoji or punctuation around', () => {
  const { matchCodeWord } = require('../lib/commentEvents');
  const rules = [
    { keyword: 'link', active: true, link: 'https://a' },
    { keyword: 'price list', active: true, link: 'https://b' },
    { keyword: 'off', active: false, link: 'https://c' },
  ];
  assert.equal(matchCodeWord('LINK 🔥', rules)?.link, 'https://a');
  assert.equal(matchCodeWord('pls send link!', rules)?.link, 'https://a');
  assert.equal(matchCodeWord('Price List please', rules)?.link, 'https://b');
  assert.equal(matchCodeWord('linkedin is cool', rules), null, 'not inside another word');
  assert.equal(matchCodeWord('off', rules), null, 'switched-off rules never fire');
  assert.equal(matchCodeWord('', rules), null);
});

test('the code word DM is the message with the link on its own line', () => {
  const { codeWordDm } = require('../lib/commentEvents');
  assert.equal(codeWordDm({ dmMessage: 'Here you go 👇', link: 'https://shop.x/y' }), 'Here you go 👇\nhttps://shop.x/y');
  assert.equal(codeWordDm({ link: 'https://shop.x/y' }), "Here's the link 👇\nhttps://shop.x/y");
});

test('code words with symbols are matched literally', () => {
  const { matchCodeWord } = require('../lib/commentEvents');
  const rules = [{ keyword: 'c++', active: true, link: 'https://cpp' }, { keyword: 'v2.0', active: true, link: 'https://v2' }];
  assert.equal(matchCodeWord('send c++ notes', rules)?.link, 'https://cpp');
  assert.equal(matchCodeWord('v2x0', rules), null, 'the dot is not a wildcard');
  assert.equal(matchCodeWord('v2.0 pls', rules)?.link, 'https://v2');
});

test("a post's own code word wins over one for all posts", () => {
  const { pickCodeWord } = require('../lib/commentEvents');
  const rules = [
    { keyword: 'link', active: true, mediaId: null, link: 'https://all' },
    { keyword: 'link', active: true, mediaId: 'm1', link: 'https://m1' },
    { keyword: 'menu', active: true, mediaId: 'm2', link: 'https://m2' },
  ];
  assert.equal(pickCodeWord('LINK', 'm1', rules).link, 'https://m1');
  assert.equal(pickCodeWord('LINK', 'm9', rules).link, 'https://all');
  assert.equal(pickCodeWord('menu', 'm1', rules), null, "another post's code word does not apply");
});

test('the code word DM lists the link and the file', () => {
  const { codeWordDm } = require('../lib/commentEvents');
  assert.equal(codeWordDm({ dmMessage: 'Here 👇', link: 'https://a' }, 'https://f/x'), 'Here 👇\nhttps://a\n📎 https://f/x');
  assert.equal(codeWordDm({ dmMessage: 'Your guide 👇' }, 'https://f/x'), 'Your guide 👇\n📎 https://f/x');
});

test('the AI can flag a comment it could not answer', () => {
  assert.equal(parseCommentDecision({ publicReply: 'will dm u', dm: 'getting back soon', needsOwner: true }).needsOwner, true);
  assert.equal(parseCommentDecision({ publicReply: 'hi' }).needsOwner, false);
});

test('each post is grouped: needs you, automated, general settings, or off', () => {
  const { postStatus } = require('../lib/commentEvents');
  assert.equal(postStatus({ mode: 'off' }, { needsYou: 3 }), 'off');
  assert.equal(postStatus({ mode: 'auto' }, { needsYou: 1 }), 'needs_you');
  assert.equal(postStatus({ mode: 'auto', instructions: 'Price 499' }, {}), 'custom');
  assert.equal(postStatus(null, { codeWords: 1 }), 'custom');
  assert.equal(postStatus(null, {}), 'auto');
});

test('post statuses: off, needs you, customized, or automatic', () => {
  const { postStatus } = require('../lib/commentEvents');
  assert.equal(postStatus({ mode: 'auto', instructions: 'x' }, { needsYou: 2 }), 'needs_you');
  assert.equal(postStatus({ mode: 'auto', instructions: 'Price 499' }, {}), 'custom');
  assert.equal(postStatus(null, { codeWords: 1 }), 'custom');
  assert.equal(postStatus(null, {}), 'auto');
  assert.equal(postStatus({ mode: 'off' }, {}), 'off');
});

test('the description suggestion is built from the caption, in the owner voice', () => {
  const { suggestPrompt } = require('../lib/commentPrompt');
  const msgs = suggestPrompt({ config: { creatorName: 'Sam', accountType: 'personal' }, caption: "What's your favourite anime?", kind: 'post' });
  assert.match(msgs[0].content, /Sam/);
  assert.match(msgs[1].content, /favourite anime/);
  assert.match(msgs[0].content, /JSON/);
});

test("with the owner's real voice, the reply copies it and generic tone rules are dropped", () => {
  const { promptFor } = require('../lib/commentPrompt');
  const config = { accountType: 'personal', creatorName: 'Sam', toneGuidelines: 'Always casual lowercase.' };
  const event = { fromUsername: 'fan', text: 'Bye lol' };
  const withVoice = promptFor({ config, event, caption: '', knowledge: '', voiceBlock: 'You: 3 words per message, 11% start lowercase\nyou: Good night' });
  assert.match(withVoice[0].content, /HOW YOU REALLY TEXT/);
  assert.match(withVoice[0].content, /Good night/);
  assert.doesNotMatch(withVoice[0].content, /Always casual lowercase/);
  const without = promptFor({ config, event, caption: '', knowledge: '' });
  assert.match(without[0].content, /Always casual lowercase/);
});

test('a known commenter: who they are goes in, private DM details never do', () => {
  const { personForComment, promptFor } = require('../lib/commentPrompt');
  const block = personForComment({
    name: 'Lucky', nickname: 'luckz', relationshipType: 'close friend', roastStyle: 'roast each other',
    insideJokes: ['the pani puri incident'], rollingSummary: 'Talked about his exams', facts: [{ fact: 'Lives in Chennai' }],
  });
  assert.match(block, /Lucky/);
  assert.match(block, /close friend/);
  assert.match(block, /pani puri/);
  const p = promptFor({ config: { accountType: 'personal', creatorName: 'Sam' }, event: { fromUsername: 'lucky', text: 'nice' }, caption: '', knowledge: '', person: block });
  assert.match(p[0].content, /You know this person/);
  assert.match(p[0].content, /never mention anything private/i);
  assert.match(p[1].content, /Lucky/);
});

test('a new commenter gets no person block', () => {
  const { personForComment, promptFor } = require('../lib/commentPrompt');
  assert.equal(personForComment(null), '');
  const p = promptFor({ config: { accountType: 'personal', creatorName: 'Sam' }, event: { fromUsername: 'new', text: 'hi' }, caption: '', knowledge: '' });
  assert.doesNotMatch(p[0].content, /You know this person/);
});
