import { catKey } from './collection.js';

// The wallet already keeps newest first. Build only a transient index and
// leave spelling, ticket order and the original local metadata untouched.
export function indexPlaces(tickets) {
  const groups = new Map();
  for (const ticket of tickets) {
    const name = ticket.place.trim();
    if (!name) continue;
    if (!groups.has(name)) groups.set(name, { name, cards: [], cats: new Set() });
    const group = groups.get(name);
    group.cards.push(ticket);
    group.cats.add(catKey(ticket));
  }
  return Array.from(groups.values(), ({ name, cards, cats }) => ({ name, cards, count: cats.size }));
}
