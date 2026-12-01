const test = require('node:test');
const assert = require('node:assert');
const { withTranscript, extOf, UNHEARD_MARKER } = require('../services/transcribeService');

test('voice note: the transcript replaces the placeholder', () => {
  const t = withTranscript('[Sent a Voice message]', 'are you coming tonight');
  assert.match(t, /they said: "are you coming tonight"/);
  assert.ok(!t.includes('[Sent a Voice message]'));
});

test('voice note that could not be transcribed gets a human fallback, never "cannot process audio"', () => {
  const t = withTranscript('[Sent a Voice message]', null);
  assert.match(t, /can't listen to right now/);
  assert.match(t, /Never say you are unable to process audio/);
});

test('file type for the speech-to-text upload', () => {
  assert.equal(extOf('audio/mp4'), 'mp4');
  assert.equal(extOf('audio/ogg; codecs=opus'), 'ogg');
  assert.equal(extOf('', 'https://cdn/x/voice.m4a?sig=1'), 'mp4');
  assert.equal(extOf('application/octet-stream', 'https://cdn/x/a.mp3'), 'mp3');
});

test('a second unheard voice note does not ask them to type again', () => {
  const t = withTranscript('[Sent a Voice message]', null, { alreadyAsked: true });
  assert.match(t, /already told them/);
  assert.match(t, /do not ask/i);
  assert.ok(t.includes(UNHEARD_MARKER), 'still marked so a third note is recognised too');
});

test('the first unheard voice note carries the marker used to recognise it later', () => {
  assert.ok(withTranscript('[Sent a Voice message]', null).includes(UNHEARD_MARKER));
});

test('a transcript wins even if they were asked before', () => {
  const t = withTranscript('[Sent a Voice message]', 'call me', { alreadyAsked: true });
  assert.match(t, /they said: "call me"/);
  assert.ok(!t.includes(UNHEARD_MARKER));
});
