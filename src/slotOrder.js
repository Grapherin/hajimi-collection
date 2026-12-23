import { catCards } from './collection.js';

// Order is a separate, optional projection of immutable wallet numbers.
export const slotKey = '@meow-pass/slots-v1';
export function arrange(tickets, raw) {
  const numbers = tickets.map(t => t.number);
  if (raw === null || raw === undefined) return numbers;
  const saved = JSON.parse(raw);
  const slots = saved?.slots;
  if (saved?.version !== 1 || !Array.isArray(slots) || slots.length > numbers.length + 16) {
    throw new Error('Unknown slot layout');
  }
  const unseen = new Set(numbers);
  for (const id of slots) {
    if (id !== null && !unseen.delete(id)) throw new Error('Unknown or duplicate ticket');
  }
  // Fill holes in order of creation, so a restart or another new card never
  // shifts a card that has already found its place.
  let index = 0;
  const linked = new Set(tickets.filter(t => t.catId != null).map(t => t.number));
  for (const id of [...unseen].reverse()) {
    if (linked.has(id)) { slots.push(id); continue; }
    while (index < slots.length && slots[index] !== null) index++;
    slots[index++] = id;
  }
  return slots;
}

// Keep legacy linked sightings in their original underlying slots. The
// visible indexes address only profile cards and genuine empty pockets.
function visibleSlots(tickets, ids) {
  const visible = new Set(catCards(tickets).map(t => t.number));
  return ids.flatMap((id, i) => id === null || visible.has(id) ? [i] : []);
}

export function slotRoll(tickets, raw) {
  const byId = new Map(tickets.map(t => [t.number, t]));
  let ids, valid = true;
  try { ids = arrange(tickets, raw); }
  catch { ids = arrange(tickets, null); valid = false; }
  return { valid, cards: visibleSlots(tickets, ids).map(i => byId.get(ids[i]) ?? null) };
}

// A continuous roll has a small, usable tail even when the screen is full.
// All extra slots are virtual until a drop. Never exceed the v1 gap budget.
export function pocketCount(length, occupied, slots) {
  if (!occupied) return 0;
  return Math.min(occupied + 16, Math.max(slots + 2, length + 3));
}

// Retain the old projection for compatibility checks on sparse wallets.
export function slotPage(tickets, raw, page, count = 4) {
  const { valid, cards } = slotRoll(tickets, raw);
  const pages = Math.max(1, Math.ceil(cards.length / count));
  const at = Math.max(0, Math.min(page, pages - 1));
  return { page: at, pages, valid, cards: cards.slice(at * count, at * count + count) };
}

// A short pull on the raised edge (which can overlap the preceding slot)
// should extract the portrait. A deliberate move lands under the finger.
export function landing({ x, y, dx, dy, from, floating }, size) {
  if (![x, y, dx, dy].every(Number.isFinite)) return { action: 'cancel' };
  const row = Math.floor((y + dy) / size.height);
  if (x + dx < -18 || x + dx > size.width + 18) return { action: 'cancel' };
  if (!floating && Math.abs(dy) < size.height * 0.58) {
    return { action: Math.hypot(dx, dy) >= 7 ? 'pull' : 'return' };
  }
  if (row < 0 || row >= size.slots) {
    if (!floating && from === 0 && y + dy >= -size.height && row < 0) return { action: 'pull' };
    return { action: 'cancel' };
  }
  if (row !== from) return { action: 'move', row };
  return { action: floating ? 'return' : 'pull' };
}

// Translate the finger from the visible leather to the whole roll. A short
// pull is local unless the strip moved under the finger at a scroll edge.
export function rollLanding(drag, size, offset, count) {
  const { x, y, dx, dy } = drag;
  if (y + dy < -12 || y + dy > size.total + 12) return { action: 'cancel' };
  const shift = offset - drag.offset;
  return landing({ ...drag, x, dx, y: y + drag.offset, dy: dy + shift },
    { ...size, slots: count });
}

// One step per swipe, including gestures that start on the spine.
export function walletSwipe({ opened, page, grid, picked, sorting }, g) {
  if (picked || sorting || g.numberActiveTouches !== 1 || !Number.isFinite(g.dx + g.dy) || Math.abs(g.dx) <= 10 ||
      Math.abs(g.dx) < Math.abs(g.dy) * 1.5) return null;
  if (!opened) return g.dx < 0 ? 'open' : null;
  if (Number.isInteger(page)) {
    if (g.dx > 0) return page ? page - 1 : 'close';
    return page < 3 ? page + 1 : null;
  }
  if (g.dx > 0) return grid ? 'album' : 'close';
  return grid ? null : 'grid';
}

export function coverFraction(open, dx, width) {
  const initial = open ? 1 : 0;
  if (!Number.isFinite(dx) || !(width > 0)) return initial;
  return Math.min(1, Math.max(0, initial - dx / (width * 0.85)));
}

export function createSlotStore(storage) {
  const read = () => storage.getItem(slotKey);
  let tail = Promise.resolve();
  function enqueue(write) {
    const result = tail.then(write);
    tail = result.catch(() => {});
    return result;
  }
  // Anchor the previous display order once. Later saves are projected by
  // arrange() from the encounter log, without a second write per cat.
  function initialize(previous) {
    return enqueue(async () => {
      const current = await read();
      if (current !== null) return current;
      const raw = JSON.stringify({ version: 1, slots: previous.map(t => t.number) });
      await storage.setItem(slotKey, raw);
      return raw;
    });
  }
  // Occupied slots require confirmation tied to the exact pair shown.
  function move(tickets, raw, id, destination, expectedTarget = null, count = 4) {
    return enqueue(async () => {
      if (await read() !== raw) throw new Error('Layout changed');
      const ids = arrange(tickets, raw);
      const origin = ids.indexOf(id);
      const visible = visibleSlots(tickets, ids);
      const occupied = visible.filter(i => ids[i] !== null).length;
      const target = visible[destination] ?? (ids.length + destination - visible.length);
      if (!Number.isSafeInteger(id) || !visible.includes(origin) ||
          !Number.isInteger(destination) || destination < 0 ||
          !Number.isInteger(count) || count < 4 || count > 9 ||
          destination >= pocketCount(visible.length, occupied, count) || target >= tickets.length + 16 || origin === target ||
          (ids[target] ?? null) !== expectedTarget) throw new Error('Invalid or occupied pocket');
      while (ids.length <= target) ids.push(null);
      ids[origin] = expectedTarget;
      ids[target] = id;
      while (ids.at(-1) === null) ids.pop();
      const next = JSON.stringify({ version: 1, slots: ids });
      await storage.setItem(slotKey, next);
      return next;
    });
  }
  return { load: () => tail.then(read), initialize, move };
}
