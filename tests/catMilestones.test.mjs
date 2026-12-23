import test from 'node:test';
import assert from 'node:assert/strict';
import {
  badgesFor, catGroups, catMilestoneDefs, coverCats, earnedNow, preferences, walletBadges, withPins, withPinPoses, wornBadges,
} from '../src/collection.js';

function ticket(number, overrides = {}) {
  return { number, name: '小橘', date: '2026-12-01', note: '', ...overrides };
}

function profiles(count) {
  return Array.from({ length: count }, (_, i) => ticket(count - i));
}

test('pin layout keeps legacy preferences and never grants a badge or drops hidden placements', () => {
  const badges = walletBadges(profiles(4));
  const legacy = preferences('{"pin":"moon","haptics":false}');
  const p = { x: 0.123, y: 0.8, angle: -47, size: 0.18 };
  const bad = { ...p, size: -4 };
  assert.equal(withPinPoses(legacy, { cats50: p }, badges), null);
  assert.equal(withPinPoses(legacy, { moon: bad }, badges), null);
  const saved = withPinPoses(legacy, { moon: p }, badges);
  const hidden = withPins(saved, ['cats4'], badges);
  const next = withPinPoses(hidden, { cats4: { ...p, angle: 24 } }, badges);
  const restored = preferences(JSON.stringify(withPins(next, ['cats4', 'moon'], badges)));
  assert.deepEqual(restored.pinPoses.moon, p);
  assert.equal(restored.pinPoses.cats4.angle, 24);
  assert.equal(restored.haptics, false);
  const corrupt = preferences(JSON.stringify({ pin: 'moon', pinPoses: {
    cats4: bad, test: p, letter: null, cats50: p, moon: { ...p, x: 'NaN' },
  } }));
  assert.deepEqual(corrupt.pinPoses, { cats50: p });
  assert.deepEqual(wornBadges(corrupt, badges).map(b => b.id), ['moon']);
});

test('a legacy badge grows into an ordered set and can be removed independently', () => {
  const earned = walletBadges(profiles(10));
  const original = Object.freeze(preferences('{"pin":"moon","haptics":false,"reduced":true}'));
  const active = prefs => wornBadges(prefs, earned).map(b => b.id);
  assert.deepEqual(active(original), ['moon']);
  const next = withPins(original, ['moon', 'cats4', 'window'], earned);
  const restored = preferences(JSON.stringify(next));
  assert.deepEqual(active(restored), ['moon', 'cats4', 'window']);
  assert.equal(restored.pin, 'window');
  assert.deepEqual(withPins(restored, ['moon'], earned), original);
  assert.deepEqual(withPins(restored, [], earned), { pin: null, haptics: false, reduced: true });
});

test('corrupt, duplicate, missing and no-longer-earned pins cannot manufacture an award', () => {
  const badges = walletBadges(profiles(1));
  const p = preferences('{"pins":["moon","moon","cats50","oops",null]}');
  assert.deepEqual(wornBadges(p, badges).map(b => b.id), ['moon']);
  assert.deepEqual(wornBadges(p, walletBadges([])), []);
  for (const invalid of [['moon','moon'], ['cats50'], ['oops'], 'moon', null]) {
    assert.equal(withPins(p, invalid, badges), null);
  }
  assert.deepEqual(preferences('{"pin":"moon","pins":[]}'), preferences());
});

function milestones(rows) {
  return walletBadges(rows).filter(b => b.category === 'cats');
}

test('the cover stays empty without cards and shows at most three latest distinct local portraits', () => {
  assert.deepEqual(coverCats(catGroups([])), []);
  const original = Object.freeze([ticket(8, { catId: 2 }), ticket(7), ticket(6, { catId: 2 }),
    ticket(5), ticket(4), ticket(2)]);
  assert.deepEqual(coverCats(catGroups(original)), [original[0], original[1], original[3]]);
  assert.deepEqual(coverCats(catGroups(original.slice(-1))), [original[5]]);
});

test('cover deduplicates local photo references without merging profiles or changing awards', () => {
  const rows = [
    ticket(5, { catId: 1, photo: 'cat-5-100.png' }),
    ticket(4, { photo: 'cat-5-100.png' }),
    ticket(3, { photo: 'cat-3-101.png' }),
    ticket(2, { photo: 'cat-2-102.png' }),
    ticket(1, { photo: 'cat-1-103.png' }),
  ];
  const groups = catGroups(rows);
  assert.deepEqual(coverCats(groups).map(t => t.photo), ['cat-5-100.png', 'cat-3-101.png', 'cat-2-102.png']);
  assert.equal(groups.size, 4);
  assert.equal(milestones(rows)[0].earned, true);
  assert.equal(rows.length, 5);
});

test('empty wallet has no earned badges and pins never count as evidence', () => {
  const empty = walletBadges([]);
  assert.equal(empty.length, 10);
  assert.ok(empty.every(b => !b.earned && b.cards.length === 0));
  const ids = ['cats4', 'cats10', 'cats20', 'cats50'];
  assert.deepEqual(empty.slice(0, 4).map(b => b.id), ids);
  assert.deepEqual(catMilestoneDefs.map(([id]) => id), ids);
  assert.ok(empty.slice(0, 4).every(b => b.unit === '只'));
  const { pin } = preferences('{"pin":"cats4"}');
  assert.equal(pin, 'cats4');
  assert.equal(empty.find(b => b.id === pin && b.earned), undefined);
});

test('each distinct profile threshold awards exactly once with stable first cards', () => {
  for (const goal of [4, 10, 20, 50]) {
    const prior = milestones(profiles(goal - 1));
    const current = milestones(profiles(goal));
    const next = milestones(profiles(goal + 1));
    const id = 'cats' + goal;
    assert.equal(prior.find(b => b.id === id).cards.length, goal - 1);
    const awards = earnedNow(prior, current);
    assert.deepEqual(awards.map(b => b.id), [id]);
    assert.equal(awards[0].goal, goal);
    assert.deepEqual(awards[0].cards.map(c => c.number), Array.from({ length: goal }, (_, i) => i + 1));
    assert.deepEqual(earnedNow(current, next), []);
    assert.deepEqual(next.find(b => b.id === id).cards, awards[0].cards);
  }
});

test('tickets linked across names and dates count once, unrelated namesakes count separately', () => {
  const rows = [
    ticket(9, { catId: 4 }), ticket(8, { catId: 1, date: '2026-12-02', name: '新名字' }),
    ticket(7), ticket(6, { catId: 4 }), ticket(5), ticket(4), ticket(1),
  ];
  const [four, ten] = milestones(rows);
  assert.equal(four.earned, true);
  assert.equal(ten.earned, false);
  assert.equal(ten.cards.length, catGroups(rows).size);
  assert.deepEqual(four.cards.map(c => c.number), [1, 4, 5, 7]);
  assert.deepEqual(earnedNow(walletBadges(rows.slice(2)), walletBadges(rows)).map(b => b.id), ['rings']);
});

test('all six historic badges survive even when fifty encounters belong to one cat', () => {
  const history = profiles(50).map(row => Object.freeze({
    ...row, ...(row.number > 1 ? { catId: 1 } : {}),
    note: '又见面了', date: '2026-12-0' + Math.min(row.number, 7),
  }));
  const rows = Object.freeze(history);
  const old = badgesFor(rows);
  const all = walletBadges(rows);
  assert.deepEqual(all.slice(4), old);
  assert.deepEqual(all.filter(b => b.earned).map(b => b.id),
    ['moon', 'window', 'rings', 'letter', 'walk', 'laurel']);
  assert.ok(milestones(rows).every(b => b.cards.length === 1 && b.cards[0] === rows.at(-1)));
  assert.deepEqual(earnedNow(all, walletBadges(rows)), []);
});

test('new profiles and encounters can cross different thresholds on one successful save', () => {
  for (const [count, encounter] of [[4, 'window'], [10, 'laurel']]) {
    const before = walletBadges(profiles(count - 1));
    const after = walletBadges(profiles(count));
    assert.deepEqual(earnedNow(before, after).map(b => b.id), ['cats' + count, encounter]);
    assert.deepEqual(earnedNow(after, walletBadges([ticket(count + 1, { catId: 1 }), ...profiles(count)])), []);
  }
});

test('every existing and new pin ID round-trips with both appearance settings', () => {
  for (const { id: pin } of walletBadges([])) {
    const saved = { pin, reduced: true, haptics: false };
    assert.deepEqual(preferences(JSON.stringify(saved)), saved);
  }
  assert.equal(preferences('{"pin":"cats5"}').pin, null);
});
