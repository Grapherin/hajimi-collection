import test from 'node:test';
import assert from 'node:assert/strict';
import { canTilt, cardPose, spatialLayer } from '../src/cardPose.js';

test('single horizontal drag wins, ordinary taps and scrolls pass through', () => {
  const accepts = (dx, dy, numberActiveTouches = 1) => canTilt({ dx, dy, numberActiveTouches });
  assert(accepts(35, -14) && accepts(-10, 0));
  assert(!accepts(5, 0) && !accepts(10, 13) && !accepts(0, -20));
  assert(!accepts(28, 0, 2) && !accepts(Infinity, 0));
});

test('normalized pose bounds rotation and reflection under synthetic drag traces', () => {
  assert.deepEqual(cardPose(NaN, 21), cardPose(0, 0));
  assert.deepEqual(cardPose(0, 0), { x: 0, y: 0, gloss: 0 });
  assert.deepEqual(cardPose(-230, 2000), { x: -1, y: 1, gloss: 1 });
  for (let i = 0; i < 200; i++) {
    const { x, y, gloss } = cardPose(i, -i);
    assert(x >= 0 && x <= 1 && y <= 0 && y >= -1 && gloss >= 0 && gloss <= 1);
    assert.equal(cardPose(-i, i).gloss, gloss);
  }
});

test('only a compatible provider with separate local views can supply a spatial layer', () => {
  const source = { kind: 'multiview', views: ['file:///synthetic/l', 'file:///synthetic/r'] };
  const provider = { sourceFor: () => source, canRender: () => true, Renderer() {} };
  assert.equal(spatialLayer(null, 1), null);
  assert.equal(spatialLayer(provider, 1).source, source);
  for (const change of [{ kind: 'livePhoto' }, { kind: 'video' }, { views: [source.views[0]] },
    { views: ['file:///x', 'file:///x'] }, { views: ['file:///x', 'https://example.invalid'] }]) {
    assert.equal(spatialLayer({ ...provider, sourceFor: () => ({ ...source, ...change }) }, 1), null);
  }
  assert.equal(spatialLayer({ ...provider, canRender: () => false }, 1), null);
  assert.equal(spatialLayer({ ...provider, sourceFor: () => { throw Error(); } }, 1), null);
});
