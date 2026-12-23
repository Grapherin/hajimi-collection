import test from 'node:test';
import assert from 'node:assert/strict';
import { createPinStore, eventCell, findFootprints, gridTouch, initialMapRegion, mapGroups, mapKey, mapScene, parsePins, validCell } from '../src/mapPins.js';

test('private footprint search keeps unmarked visits, the original order and the exact encounter', () => {
  const visits = [
    { number: 7, catId: 1, name: '芝麻', date: '2026-12-21', time: '16:25', place: '梧桐巷', note: 'private' },
    { number: 6, name: '芝麻', date: '2026-12-20', place: '湖边' },
    { number: 1, name: '芝麻', date: '2026-12-18', time: '13:15', place: '梧桐巷' },
    { number: 2, name: 'Kiki', date: '2026-12-18' },
  ];
  assert.equal(findFootprints(visits, '  '), visits);
  assert.deepEqual(findFootprints(visits, '芝麻  梧桐').map(t => t.number), [7, 1]);
  assert.equal(findFootprints(visits, '12-18 芝麻')[0], visits[2]);
  assert.equal(findFootprints(visits, '16:25')[0], visits[0]);
  assert.equal(findFootprints(visits, 'kIkI')[0], visits[3]);
  assert.deepEqual(findFootprints(visits, 'private'), []);
  const groups = mapGroups(visits, new Map([[1,[0,0]], [7,[0,0]]]));
  assert.deepEqual(groups.get('0,0').cards, [visits[0], visits[2]]);
  assert.deepEqual(JSON.parse(mapScene(groups, [0,0], null, false)), {
    dots: [[0,0,2]], focus: [0,0], proposal: null, editing: false,
  });
});

test('Expo Go touch uses the same rounded grids, zoom guard and date line as the iOS wallet', () => {
  const point = { latitude: -1.125, longitude: 179.998, private: 'discard' };
  assert.deepEqual(gridTouch(point, 1), { zoomIn: true });
  assert.deepEqual(gridTouch(point, undefined), { zoomIn: true });
  assert.deepEqual(gridTouch(point, .3), { latE2: -113, lonE2: -18000 });
  assert.equal(gridTouch({ latitude: NaN, longitude: 1 }, .2), null);
  assert.equal(gridTouch({ latitude: 86, longitude: 0 }, .2), null);
  assert.equal(gridTouch({ latitude: 10, longitude: 181 }, .2), null);
  assert.equal(gridTouch(null, .2), null);
});

test('empty Expo Go map starts at a fixed overview and saved grids drive subsequent framing', () => {
  assert.deepEqual(initialMapRegion({ dots: [] }), { latitude: 35, longitude: 105, latitudeDelta: 48, longitudeDelta: 60 });
  const dots = [[100, 300, 1], [200, 500, 2]];
  const region = initialMapRegion({ dots });
  assert.equal(region.latitude, 1.5);
  assert.equal(region.longitude, 4);
  assert.ok(region.latitudeDelta > 1 && region.longitudeDelta > 2);
  assert.equal(initialMapRegion({ dots, focus: [100, 300] }).longitude, 3);
});

function mock() {
  const state = new Map([['@meow-pass/wallet-v1', 'unchanged']]);
  const storage = {
    async getItem(k) { assert.equal(k, mapKey); return state.get(k) ?? null; },
    async setItem(k, value) { assert.equal(k, mapKey); state.set(k, value); },
  };
  return { storage, state, store: createPinStore(storage) };
}

test('bridge accepts only integer centidegrees, never raw coordinates, longitudes wrap at +180', () => {
  assert.deepEqual(eventCell({ nativeEvent: { latE2: 0, lonE2: -18000, precise: 1.2222 } }), [0, -18000]);
  for (const pair of [[1.1, 2], [8501, 0], [-8501, 0], [0, 18000], [0, -18001], ['1', 0], [NaN, 0], [1, 2, 3]]) {
    assert(!validCell(pair));
  }
  assert.equal(eventCell({ nativeEvent: { latitude: 0, longitude: 0 } }), null);
});

test('old wallets have no automatic points, and points survive reopen, move and individual removal', async () => {
  const { store, storage, state } = mock();
  assert.equal((await store.load()).size, 0);
  assert.equal(state.size, 1);
  await store.save(3, [100, -100]);
  const reopened = createPinStore(storage);
  assert.deepEqual((await reopened.load()).get(3), [100, -100]);
  await reopened.save(3, [101, -100]);
  assert.deepEqual([...(await store.load())], [[3, [101, -100]]]);
  assert.equal((await store.save(3, null)).size, 0);
  assert.equal(state.get('@meow-pass/wallet-v1'), 'unchanged');
});

test('native scene combines overlapping cells, excludes orphan markers, names, photos, ticket IDs and notes', () => {
  const cards = [900, 800, 700].map(number => ({ number, place: '同名', photo: 'private.png', note: 'private' }));
  const pins = new Map([[900, [1, 2]], [800, [1, 2]], [700, [3, 4]], [600, [5, 6]]]);
  const groups = mapGroups(cards, pins);
  assert.deepEqual(groups.get('1,2').cards, cards.slice(0, 2));
  assert.deepEqual(JSON.parse(mapScene(groups, null, [2, 3], false)), {
    dots: [[1, 2, 2], [3, 4, 1]], focus: null, proposal: null, editing: false,
  });
  assert.deepEqual(JSON.parse(mapScene(groups, [1, 2], [3, 4], true)).proposal, [3, 4]);
});

test('no overwrite on malformed, foreign or duplicate records', async () => {
  const { store, state } = mock();
  for (const raw of ['bad', 'null', '{"format":"gcj02","pins":[]}',
    '{"format":"mapkit-manual-e2-v1","pins":[[1,2,3],[1,3,4]]}',
    '{"format":"mapkit-manual-e2-v1","pins":[[1,1.25,2]]}']) {
    state.set(mapKey, raw);
    assert.throws(() => parsePins(raw));
    await assert.rejects(store.save(1, [3, 4]));
    assert.equal(state.get(mapKey), raw);
  }
});

test('serialized writes recover from failure without stale replacement or write on invalid input', async () => {
  const { store, storage, state } = mock();
  const write = storage.setItem;
  storage.setItem = async () => { throw new Error('storage full'); };
  await assert.rejects(store.save(2, [5, 6]));
  storage.setItem = write;
  await assert.rejects(store.save(1, [0, 0.001]));
  await assert.rejects(store.save(0, [1, 2]));
  assert.equal(state.has(mapKey), false);
  await Promise.all([store.save(1, [0, 1]), store.save(2, [3, 4])]);
  assert.deepEqual([...(await store.load())], [[1, [0, 1]], [2, [3, 4]]]);
});
