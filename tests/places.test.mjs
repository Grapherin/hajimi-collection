import test from 'node:test';
import assert from 'node:assert/strict';
import { indexPlaces } from '../src/places.js';

test('empty and blank places produce no synthetic matches', () => {
  assert.deepEqual(indexPlaces([]), []);
  assert.deepEqual(indexPlaces([{ place: '  ' }]), []);
});

test('read-only index groups exact place labels and counts linked cats only once per place', () => {
  const tickets = Object.freeze([
    { number: 5, place: ' 树下 ', catId: 1 },
    { number: 4, place: '树下北边' },
    { number: 3, place: '树下' },
    { number: 2, place: '另一处', catId: 1 },
    { number: 1, place: '树下' },
  ].map(Object.freeze));
  const indexed = indexPlaces(tickets);
  assert.deepEqual(indexed.map(p => [p.name, p.count, p.cards.map(t => t.number)]), [
    ['树下', 2, [5, 3, 1]], ['树下北边', 1, [4]], ['另一处', 1, [2]],
  ]);
  assert.equal(indexed[0].cards[0], tickets[0]);
  assert.equal(tickets[0].place, ' 树下 ');
});

test('untrusted place text stays literal, never interpreted as a link, address or object key', () => {
  const names = ['__proto__', 'constructor', 'file:///not-a-path', '0,0', '北 门', '北门'];
  const groups = indexPlaces(names.map((place, i) => ({ place, number: i + 1 })));
  assert.deepEqual(groups.map(g => g.name), names);
});
