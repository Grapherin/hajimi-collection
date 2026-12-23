import test from 'node:test';
import assert from 'node:assert/strict';
import { coverSelection, preferences, withComposition, ticketColor, walletBadges } from '../src/collection.js';
import { walletSwipe } from '../src/slotOrder.js';

const cat = (number, catId) => ({ number, name: '同名', catId, date: '2026-12-' + (10 + number), photo: number + '.png', note: '' });
const log = [cat(3, 1), cat(2), cat(1)];
const badges = walletBadges(log);
const prefs = preferences('{"pin":"moon","haptics":false}');
const a = { x: 0.4, y: 0.9, size: 0.16, angle: -45 };
const b = { x: 0.6, y: 0.2, size: 0.25, angle: 120 };
const draft = { pins: ['moon'], cats: [1], poses: { 'cat-1': a, moon: b } };
const save = value => withComposition(prefs, value, badges, log);

test('cover follows exact encounter, ticket color follows profile even after reordering', () => {
  assert.deepEqual(coverSelection(log, prefs.cover), log.slice(0,2));
  const restored = preferences(JSON.stringify(save(draft)));
  assert.deepEqual(coverSelection([log[1],log[2],log[0]], restored.cover), [log[2]]);
  assert.deepEqual(restored.cover.poses, { 'cat-1': a });
  assert.deepEqual(restored.cover.layers, ['cat-1', 'moon']);
  assert.deepEqual(restored.pinPoses, { moon: b });
  assert.equal(restored.haptics, false);
  assert.equal(ticketColor(log[0]), ticketColor(log[2]));
  assert.notEqual(ticketColor(log[0]), ticketColor(log[1]));
});
test('explicit empty cover persists, invalid or duplicate art cannot partially save', () => {
  const empty = preferences(JSON.stringify(save({ pins: [], cats: [], poses: {} })));
  assert.equal(empty.pin, null);
  assert.deepEqual(coverSelection(log, empty.cover), []);
  for (const changes of [
    { pins: ['cats50'], poses: { 'cat-1': a, cats50: b } },
    { cats: [1, 3], poses: { ...draft.poses, 'cat-3': b } },
    { cats: [1, 1] }, { cats: [404] }, { poses: { ...draft.poses, unknown: a } },
    { poses: { ...draft.poses, 'cat-1': { ...a, x: NaN } } },
  ]) assert.equal(save({ ...draft, ...changes }), null);
  assert.equal(prefs.pin, 'moon');
  assert.deepEqual(coverSelection(log, { cats: [3, 1, 2, 4] }), log.slice(0, 2));
});
test('swipes move between adjacent leaves, respect limits, vertical scrolling and sorting', () => {
  const swipe = (page, dx, extra = {}, dy = 0) =>
    walletSwipe({ page, opened: true, ...extra }, { dx, dy, numberActiveTouches: 1 });
  assert.deepEqual([0,1,2,3].map(i => swipe(i,-72)), [1,2,3,null]);
  assert.deepEqual([0,1,2,3].map(i => swipe(i,72)), ['close',0,1,2]);
  assert.equal(swipe(0,-60,{ opened: false }), 'open');
  assert.equal(swipe(1,-72,{ sorting: true }), null);
  assert.equal(swipe(0,-72,{ picked: log[0] }), null);
  assert.equal(swipe(2,-60,{},76), null);
});
