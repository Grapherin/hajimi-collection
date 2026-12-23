import test from 'node:test';
import assert from 'node:assert/strict';
import { arrange, coverFraction, createSlotStore, landing, pocketCount, rollLanding, slotKey, slotPage, slotRoll, walletSwipe } from '../src/slotOrder.js';

test('left advances from cover to album to grid, right returns one page even at the spine', () => {
  const swipe = (opened, grid, dx, spine) => walletSwipe({ opened, grid, spine },
    { dx, dy: 2, numberActiveTouches: 1 });
  for (const spine of [true, false]) {
    assert.equal(swipe(false, false, -100, spine), 'open');
    assert.equal(swipe(true, false, -100, spine), 'grid');
    assert.equal(swipe(true, true, -100, spine), null);
    assert.equal(swipe(true, true, 100, spine), 'album');
    assert.equal(swipe(true, false, 100, spine), 'close');
    assert.equal(swipe(false, false, 100, spine), null);
  }
});

test('the hinge never captures sorting, a selected card, multitouch, jitter or vertical scrolling', () => {
  for (const grid of [true, false]) {
    for (const dx of [-90, 90]) {
      const move = (options, g = {}) => walletSwipe({ opened: true, grid, ...options },
        { dx, dy: 0, numberActiveTouches: 1, ...g });
      assert.equal(move({ sorting: true }), null);
      assert.equal(move({ picked: true }), null);
      for (const g of [{ numberActiveTouches: 2 }, { dx: 9 }, { dy: 75 }, { dy: -150 }, { dx: NaN }]) {
        assert.equal(move({}, g), null);
      }
    }
  }
});

test('offscreen insertion follows scroll offset without accepting a drop outside the wallet', () => {
  const size = { width: 254, height: 80, slots: 4, total: 320 };
  const d = { x: 42, y: 40, dx: 6, dy: 250, offset: 400, from: 5, floating: false };
  assert.deepEqual(rollLanding(d, size, 400, 16), { action: 'move', row: 8 });
  assert.deepEqual(rollLanding(d, size, 720, 16), { action: 'move', row: 12 });
  assert.deepEqual(rollLanding({ ...d, dy: 340 }, size, 720, 16), { action: 'cancel' });
});

const cards = [3, 2, 1].map(number => Object.freeze({ number, place: '样本' + number, photo: number + '.png' }));
const fixture = () => {
  const db = new Map([['@meow-pass/wallet-v1', JSON.stringify(cards)],
    ['@meow-pass/mapkit-manual-e2-v1', 'pin'], ['@meow-pass/moment-v1/1', 'pair']]);
  const storage = {
    getItem: async key => db.get(key) ?? null,
    setItem: async (key, value) => { assert.equal(key, slotKey); db.set(key, value); },
  };
  return { db, storage, store: createSlotStore(storage) };
};

test('automatic pockets preserve an unsorted album and grow across many five-colour cycles', async () => {
  const { store, storage, db } = fixture();
  const before = [...db];
  const raw = await store.initialize(cards);
  const records = [...cards];
  const expected = [3, 2, 1];
  for (let number = 4; number <= 121; number++) {
    const repeat = number % 7 === 0;
    records.unshift(repeat ? { number, catId: 1 } : { number });
    if (!repeat) expected.push(number);
    const reopened = await createSlotStore(storage).load();
    assert.equal(reopened, raw);
    const { cards: roll, valid } = slotRoll(records, reopened);
    assert(valid);
    assert.deepEqual(roll.map(t => t.number), expected);
    assert(pocketCount(roll.length, roll.length, 6) > roll.length);
  }
  assert.deepEqual([...db].filter(([key]) => key !== slotKey), before);
});

test('first automatic placement respects a concurrent manual move and reuses its gap', async () => {
  const { store } = fixture();
  const moving = store.move(cards, null, 2, 3);
  const starting = store.initialize(cards);
  assert.equal(await starting, await moving);
  const more = [{ number: 6 }, { number: 5, catId: 1 }, { number: 4 }, ...cards];
  assert.deepEqual(slotRoll(more, await store.load()).cards.map(t => t.number), [3, 4, 1, 2, 6]);
});

test('cover follows both directions through half open, clamped to the ends', () => {
  assert.equal(coverFraction(false, -85, 200), 0.5);
  assert.equal(coverFraction(true, 85, 200), 0.5);
  assert.equal(coverFraction(false, -300, 200), 1);
  assert.equal(coverFraction(true, 300, 200), 0);
  assert.equal(coverFraction(true, NaN, 200), 1);
});

test('edge pull, free return and out-of-range cancel are distinct from a move', () => {
  const size = { width: 220, height: 58, slots: 8 };
  const point = { from: 2, x: 202, y: 145, dx: -64, dy: 0 };
  assert.deepEqual(landing(point, size), { action: 'pull' });
  assert.deepEqual(landing({ ...point, dx: 20 }, size), { action: 'pull' });
  assert.deepEqual(landing({ ...point, dx: 4 }, size), { action: 'return' });
  assert.deepEqual(landing({ ...point, floating: true }, size), { action: 'return' });
  assert.deepEqual(landing({ ...point, dy: 58 * 5 }, size), { action: 'move', row: 7 });
  for (const [dx, dy] of [[54, 0], [-300, 0], [0, -146], [0, 319], [NaN, 30], [10, Infinity]]) {
    assert.deepEqual(landing({ ...point, dx, dy }, size), { action: 'cancel' });
  }
});

test('short vertical pulls on the raised edge do not accidentally swap the previous card', () => {
  const size = { width: 199, height: 55, slots: 6 };
  const edge = { x: 75, y: 101, dx: 0, dy: -19, from: 2 };
  assert.deepEqual(landing(edge, size), { action: 'pull' });
  assert.deepEqual(landing({ ...edge, y: -6, from: 0, dy: -40 }, size), { action: 'pull' });
  assert.deepEqual(landing({ ...edge, dy: 92 }, size), { action: 'move', row: 3 });
});

test('the finger over a free portrait, not the centre of its source slot, decides insertion', () => {
  for (const slots of [6, 7, 8, 9]) {
    const size = { slots, width: 196, height: 59.5 };
    for (const y of [5, 137, 204]) for (let row = 0; row < slots; row++) {
      const point = { floating: true, from: 0, x: 70, y, dx: 119, dy: (row + 0.5) * size.height - y };
      assert.deepEqual(landing(point, size), row ? { action: 'move', row } : { action: 'return' });
    }
  }
});

test('existing sparse four-slot placement survives repagination and a cross-page swap', async () => {
  const { store } = fixture();
  const records = Array.from({ length: 13 }, (_, i) => ({ number: 13 - i }));
  const saved = await store.move(records, null, 1, 15, null, 4);
  for (const capacity of [6, 7, 8, 9]) {
    const page = slotPage(records, saved, Math.floor(15 / capacity), capacity);
    assert.equal(page.cards[15 % capacity], records.at(-1));
  }
  const next = await store.move(records, saved, 13, 15, 1, 8);
  assert.equal(slotPage(records, next, 1, 8).cards[7], records[0]);
  assert.equal(slotPage(records, next, 0, 8).cards[0], records.at(-1));
  await assert.rejects(store.move(records, next, 13, 19, null, 8));
  assert.equal(await store.load(), next);
});

test('move and reopen preserve all wallet, attachment and location values, with a stable gap for new cards', async () => {
  const { db, store, storage } = fixture();
  const before = [...db];
  await store.move(cards, null, 1, 3);
  const raw = await createSlotStore(storage).load();
  assert.deepEqual(arrange(cards, raw), [3, 2, null, 1]);
  assert.deepEqual(arrange([{ number: 5 }, { number: 4 }, ...cards], raw), [3, 2, 4, 1, 5]);
  assert.deepEqual([...db].filter(([k]) => k !== slotKey), before);
});

test('occupied pocket rejects implicit overwrite, explicit swap targets both exact IDs', async () => {
  const { db, store } = fixture();
  await assert.rejects(store.move(cards, null, 1, 0));
  await assert.rejects(store.move(cards, null, 1, 0, 2));
  await assert.rejects(store.move(cards, null, 1, 6));
  assert(!db.has(slotKey));
  const raw = await store.move(cards, null, 1, 0, 3);
  assert.deepEqual(arrange(cards, raw), [1, 2, 3]);
  await assert.rejects(store.move(cards, null, 2, 0, 3));
  assert.equal(await store.load(), raw);
});

test('concurrent drop, corrupt layout and failed write never discard a record', async () => {
  const { store, db, storage } = fixture();
  const results = await Promise.allSettled([store.move(cards, null, 1, 3), store.move(cards, null, 2, 3)]);
  assert.deepEqual(results.map(r => r.status), ['fulfilled', 'rejected']);
  const raw = await store.load();
  storage.setItem = async () => { throw new Error('full'); };
  await assert.rejects(store.move(cards, raw, 3, 2), /full/);
  assert.equal(await store.load(), raw);
  for (const s of ['invalid', '{"version":1,"slots":[1,1]}', '{"version":2,"slots":[]}']) {
    db.set(slotKey, s);
    const fallback = slotPage(cards, s, 0);
    assert(!fallback.valid);
    assert.deepEqual(fallback.cards, cards);
    await assert.rejects(store.move(cards, s, 1, 3));
    assert.equal(db.get(slotKey), s);
  }
});

test('explicit cross-page placement does not change original order or attachment identity', async () => {
  const { store } = fixture();
  const records = [{ number: 5 }, { number: 4 }, ...cards];
  const raw = await store.move(records, null, 3, 7);
  assert.equal(slotPage(records, raw, 1).cards[3], cards[0]);
  assert.equal(slotPage(records, raw, 0).cards[2], null);
  assert.deepEqual(records.map(r => r.number), [5, 4, 3, 2, 1]);
});

test('blank pockets scroll on short and exactly full rolls without creating saved cards', () => {
  for (const slots of [4, 5, 6, 7, 8, 9]) {
    assert.equal(pocketCount(0, 0, slots), 0);
    assert.equal(pocketCount(3, 3, slots), slots + 2);
    assert.equal(pocketCount(slots, slots, slots), slots + 3);
    assert.equal(pocketCount(slots * 2, slots * 2, slots), slots * 2 + 3);
    assert.equal(pocketCount(19, 3, slots), 19);
  }
});

test('scrolling to a new empty destination keeps linked sightings intact and stops at 16 gaps', async () => {
  const { db, store, storage } = fixture();
  const records = [{ number: 4, catId: 1 }, ...cards];
  const before = [...db];
  let raw = null;
  for (const end of [8, 11, 14, 17, 19]) {
    await assert.rejects(store.move(records, raw, 1, end, null, 6));
    raw = await store.move(records, raw, 1, end - 1, null, 6);
    const saved = await createSlotStore(storage).load();
    assert.equal(slotRoll(records, saved).cards[end - 1].number, 1);
    assert.equal(arrange(records, saved)[0], 4);
  }
  assert.equal(arrange(records, raw).length, records.length + 16);
  await assert.rejects(store.move(records, raw, 1, 19, null, 6));
  assert.deepEqual([...db].filter(([k]) => k !== slotKey), before);
});
