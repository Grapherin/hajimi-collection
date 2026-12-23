import test from 'node:test';
import assert from 'node:assert/strict';
import { coverWindow, headWindow, validFocus } from '../src/framing.js';

test('a thumbnail centres the selected point in the full image without mutating crop or stretching it', () => {
  const crop = Object.freeze([3000, 2000, 520, 95, 2460, 1850]);
  for (const zoom of [1, 2, 3, 4, 5]) {
    const focus = Object.freeze({ version: 1, x: 0.25, y: 0.3, zoom });
    const { style, point } = headWindow(crop, {}, focus, 56, 50);
    assert.equal(point, focus);
    assert.ok(Math.abs(style.left + style.width * focus.x - 28) < 1e-6);
    assert.ok(Math.abs(style.top + style.height * focus.y - 25) < 1e-6);
    assert.ok(Math.abs(style.width / style.height - 1.5) < 1e-6);
  }
});

test('old records and bad or unknown focus settings show the entire subject by default', () => {
  for (const invalid of [null, 'bad', {version:2,x:.2,y:.5,zoom:3}, {version:1,x:-.1,y:.5,zoom:1},
    {version:1,x:0,y:0,zoom:6}, {version:1,x:0,y:Infinity,zoom:1}]) {
    assert.ok(!validFocus(invalid));
    const { point, style } = headWindow(null, {width:400,height:1000}, invalid, 50, 44);
    assert.ok(validFocus(point));assert.equal(point.x,.5);assert.equal(point.y,.5);
    assert.ok(style.top >= 0 && style.top + style.height <= 44);
    assert.ok(Object.values(style).every(Number.isFinite));
  }
});

test('wide, tall and off-centre cutouts fit the cover, album and circular map previews', () => {
  for (const crop of [
    [1780, 780, 0, 0, 1780, 780], [820, 1560, 0, 0, 820, 1560],
    [3000, 2000, 2410, 30, 560, 725], [2100, 2500, 2, 1840, 1340, 600],
  ]) {
    const [w, h, x, y, cw, ch] = Object.freeze(crop);
    const corners = frame => {
      assert.ok(Math.abs(frame.width / frame.height - w / h) < 1e-6);
      return [x, x + cw].flatMap(a => [y, y + ch].map(b =>
        [frame.left + a * frame.width / w, frame.top + b * frame.height / h]));
    };
    for (const input of [crop, ...(w === cw && h === ch ? [null] : [])]) {
      const image = {width:w, height:h};
      for (const peek of [0, 0.5, 1]) {
        for (const [a,b] of corners(coverWindow(input,image,100,peek))) {
          assert.ok(a >= -3.01 && a <= 103.01 && b >= -25.01 && b <= 100);
        }
      }
      for (const [a,b] of corners(headWindow(input,image,null,114,105).style)) {
        assert.ok(a >= 0 && a <= 114 && b >= 9 && b <= 96);
      }
      for (const [a,b] of corners(headWindow(input,image,null,46,46,true).style)) {
        assert.ok(Math.hypot(a-23,b-23) <= 23);
      }
    }
  }
});
