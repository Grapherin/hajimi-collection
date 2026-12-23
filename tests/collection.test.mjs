import test from 'node:test';
import assert from 'node:assert/strict';
import { albumPage, badgesFor, catGroups, earnedNow, preferences } from '../src/collection.js';
import { frameStyle, portraitAspect } from '../src/framing.js';

function card(number, day, catId, note = '') {
  return { number, date: '2026-11-' + day, name: '麻薯', catId, note };
}
const earned = rows => badgesFor(rows).filter(b => b.earned).map(b => b.id);

test('old records and names never create implicit cat associations', () => {
  const rows = [card(2, 25), card(1, 23)];
  assert.equal(catGroups(rows).size, 2);
  assert.deepEqual(earned(rows), ['moon']);
  assert.equal(badgesFor([]).some(b => b.earned), false);
});

test('reunion needs explicit identity and two distinct dates, awarded only once', () => {
  const old = [card(2, 23, 1), card(1, 23)];
  const next = [card(3, 25, 1), ...old];
  assert.deepEqual(earned(old), ['moon']);
  assert.equal(catGroups(next).size, 1);
  const awards = earnedNow(badgesFor(old), badgesFor(next));
  assert.deepEqual(awards.map(b => b.id), ['rings']);
  assert.deepEqual(awards[0].cards.map(c => c.number), [1, 3]);
  assert.deepEqual(earnedNow(badgesFor(next), badgesFor(next)), []);
});

test('simultaneous unlocks, whitespace, stable original source cards and day thresholds', () => {
  const base = [card(3, 24, undefined, ' '), card(2, 24, undefined, '乙'), card(1, 23, undefined, '甲')];
  const four = [card(4, 26, 1, '丙'), ...base];
  assert.deepEqual(earnedNow(badgesFor(base), badgesFor(four)).map(b => b.id), ['window', 'rings', 'letter']);
  const ten = [...[30,29,28,27,26,26].map((d,i) => card(10-i, d)), ...four];
  assert.equal(badgesFor(ten).filter(b => b.earned).length, 6);
  assert.deepEqual(badgesFor(ten).find(b => b.id === 'window').cards.map(t => t.number), [1,2,3,4]);
  assert.deepEqual(badgesFor(ten).find(b => b.id === 'walk').cards.map(t => t.number), [1,2,4,7,8,9,10]);
});

test('0, 1, 4, 5 and 9 cards have bounded pages and no duplicates', () => {
  for (const count of [0,1,4,5,9]) {
    const rows = Array.from({ length: count }, (_, i) => count - i);
    const { pages, page } = albumPage(rows, 100);
    assert.equal(page, pages - 1);
    assert.equal(pages, Math.max(1, Math.ceil(count / 4)));
    assert.equal(albumPage(rows, -3).page, 0);
    assert.deepEqual(Array.from({ length: pages }, (_, i) => albumPage(rows, i).cards).flat(), rows);
  }
});

test('pin, reduced motion, and haptics survive preference round trips', () => {
  const saved = { pin: 'rings', reduced: true, haptics: false };
  assert.deepEqual(preferences(JSON.stringify(saved)), saved);
  assert.deepEqual(preferences('{"pin":"unknown"}'), preferences(null));
  assert.deepEqual(preferences(), { pin: null, reduced: false, haptics: true });
});

test('grid fits the padded cutout more closely, including narrow and wide cats, without changing explicit framing', () => {
  for (const crop of [[3000,2000,526,97,2463,1848],[1600,900,1400,30,100,180],[1200,2200,0,175,500,1804]]) {
    const [w,h,x,y,cw,ch] = crop;
    const frame = { zoom: 125, x: -13, y: 6 };
    assert.deepEqual(frameStyle(frame,crop,0.846,true),frameStyle(frame,crop,0.846));
    const regular = frameStyle(undefined,crop,0.846);
    const tile = frameStyle(undefined,crop,0.846,true);
    const sx = parseFloat(tile.width)/w, sy = parseFloat(tile.height)/h;
    assert.ok(parseFloat(tile.height)>parseFloat(regular.height));
    assert.ok(parseFloat(tile.top)+sy*y >= -0.01 && parseFloat(tile.top)+sy*(y+ch)<=100.01);
    assert.ok(parseFloat(tile.left)+sx*x >= -0.01 && parseFloat(tile.left)+sx*(x+cw)<=100.01);
  }
});

test('portrait card and thumbnail contain the entire padded crop including distant tips', () => {
  for (const crop of [[3000,2000,526,97,2463,1848],[1600,900,1400,30,100,180],[1200,2200,0,175,500,1804]]) {
    const [w,h,x,y,cw,ch] = crop;
    const style = frameStyle(undefined, crop, portraitAspect);
    for (const width of [95,132,236,276,312,342]) {
      const height = width / portraitAspect;
      const sw = parseFloat(style.width) * width / 100, sh = parseFloat(style.height) * height / 100;
      const scale = Math.min(sw / w, sh / h);
      const l = width * parseFloat(style.left) / 100 + (sw - w * scale) / 2 + x * scale;
      const t = height * parseFloat(style.top) / 100 + (sh - h * scale) / 2 + y * scale;
      assert.ok(l > 0 && t > 0 && l + cw * scale < width && t + ch * scale < height);
    }
  }
});
