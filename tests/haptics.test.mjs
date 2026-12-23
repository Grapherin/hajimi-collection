import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeedback, createPulsePlayer, playFeedback } from '../src/haptics.js';

function expoGo(log) {
  return {
    impactAsync: async style => log.push(['impact', style]),
    notificationAsync: async type => log.push(['notification', type]),
  };
}

const cues = {
  snap: [[60, 'heavy'], [150, 'rigid']],
  close: [[125, 'rigid'], [250, 'heavy']],
  lift: [[0, 'medium'], [110, 'heavy']],
  flip: [[110, 'rigid'], [195, 'medium']],
  award: [[100, 'heavy'], [210, 'rigid'], [360, 'success']],
};

test('five timed patterns use the Expo Go impact and success APIs', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const log = [];
  const player = createPulsePlayer(createFeedback(null, expoGo(log)), () => true);
  for (const [kind, expected] of Object.entries(cues)) {
    player.play(kind, expected[0][0]);
    let last = 0;
    for (const [at, style] of expected) {
      if (at > last) {
        t.mock.timers.tick(at - last - 1);
        assert.deepEqual(log, [], kind);
        t.mock.timers.tick(1);
      }
      assert.deepEqual(log.splice(0), [[style === 'success' ? 'notification' : 'impact', style]], kind);
      last = at;
    }
    t.mock.timers.tick(500);
    assert.deepEqual(log, []);
  }
});

test('local UIKit gets the same beats with no duplicate Expo Go playback', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const log = [];
  const feedback = createFeedback({ feedback: style => log.push(style) }, expoGo(log));
  const player = createPulsePlayer(feedback, () => true);
  for (const [kind, expected] of Object.entries(cues)) {
    player.play(kind);
    assert.deepEqual(log, [expected[0][1]]);
    t.mock.timers.tick(125);
    t.mock.timers.tick(150);
    assert.deepEqual(log.splice(0), expected.map(([, style]) => style));
  }
});

test('a new gesture replaces the remaining beats, and cancellation stops delayed starts', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const log = [];
  const player = createPulsePlayer(style => log.push(style), () => true);
  player.play('award');
  t.mock.timers.tick(110);
  player.play('flip');
  t.mock.timers.tick(85);
  player.play('close', 125);
  player.cancel();
  t.mock.timers.tick(500);
  assert.deepEqual(log, ['heavy', 'rigid', 'rigid', 'medium']);
});

test('background and cancellation silence pending beats even after resume', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const log = [];
  let active = true;
  const player = createPulsePlayer(style => log.push(style), () => active);
  player.play('award');
  active = false;
  t.mock.timers.tick(110);
  player.play('lift');
  active = true;
  t.mock.timers.tick(500);
  player.play('close');
  player.cancel();
  t.mock.timers.tick(500);
  assert.deepEqual(log, ['heavy', 'rigid']);
});

test('missing modules or unknown gestures cannot start a pattern', () => {
  assert.equal(createFeedback(null, null), null);
  assert.equal(createFeedback({}, { impactAsync() {} }), null);
  createPulsePlayer(null, () => true).play('award');
  const log = [];
  createPulsePlayer(createFeedback({}, expoGo(log)), () => true).play('unknown');
  assert.deepEqual(log, []);
});

test('a synchronous or asynchronous haptic failure never rejects the action', async () => {
  function fail() { throw new Error('No haptic hardware'); }
  await assert.doesNotReject(playFeedback(fail, 'heavy'));
  await assert.doesNotReject(playFeedback(async () => fail(), 'success'));
});
