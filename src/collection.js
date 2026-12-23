// IDs are local ticket numbers. A matching name never identifies a cat.
export function catKey(ticket) {
  return ticket.catId ?? ticket.number;
}

export function catGroups(tickets) {
  const groups = new Map();
  for (const ticket of tickets) {
    const key = catKey(ticket);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ticket);
  }
  return groups;
}

// Keep the original card and its picture stable when a new sighting is added.
export function catCards(tickets) {
  const roots = new Set(tickets.filter(t => t.catId === undefined).map(t => t.number));
  return tickets.filter(t => !roots.has(t.catId));
}

export function timeline(records) {
  const stamp = t => t.date + ' ' + (t.time ?? '');
  return [...records].sort((a, b) => stamp(b).localeCompare(stamp(a)) || b.number - a.number);
}

// Groups retain the wallet's newest-first order. One portrait per profile.
export function coverCats(groups) {
  const cats = [];
  for (const [latest] of groups.values()) {
    // A shared local file can decorate the cover only once. This does
    // not merge profiles or affect any badge evidence.
    if (latest.photo && cats.some(cat => cat.photo === latest.photo)) continue;
    cats.push(latest);
    if (cats.length === 3) break;
  }
  return cats;
}

export const badgeDefs = [
  ['moon', '初见', '把第一张相遇纪念卡收入钱包', 1, '张'],
  ['window', '满一页', '记录四次相遇，再次见面也算', 4, '次'],
  ['rings', '又见面了', '在两个不同的日子，记录同一只猫', 2, '天'],
  ['letter', '小小传记', '为三次相遇写下故事', 3, '篇'],
  ['walk', '七日散步', '在七个不同的日子记录相遇，不用连续', 7, '天'],
  ['laurel', '十次相遇', '把十次相遇收入钱包', 10, '次'],
];

export const catMilestoneDefs = [
  ['cats4', '四猫小队', '收集 4 份猫咪档案，已关联的相遇合并计数', 4, '只'],
  ['cats10', '十猫成群', '收集 10 份猫咪档案，已关联的相遇合并计数', 10, '只'],
  ['cats20', '猫咪街区', '收集 20 份猫咪档案，已关联的相遇合并计数', 20, '只'],
  ['cats50', '猫咪小镇', '收集 50 份猫咪档案，已关联的相遇合并计数', 50, '只'],
];
const badgeIds = new Set([...badgeDefs, ...catMilestoneDefs].map(([id]) => id));

function badgeWithEvidence([id, name, rule, goal, unit], records) {
  const cards = records.slice(0, goal);
  return { id, name, rule, goal, unit, cards, earned: cards.length === goal };
}

// The append-only ticket log is the single source of truth. Backfill old
// wallets silently and show an award only after a successful new commit.
function badgeHistory(tickets) {
  const oldest = [...tickets].reverse();
  const days = new Map();
  const stories = [];
  const first = new Map();
  let reunion = [];
  for (const ticket of oldest) {
    if (!days.has(ticket.date)) days.set(ticket.date, ticket);
    if (ticket.note.trim()) stories.push(ticket);
    const id = catKey(ticket);
    if (!first.has(id)) first.set(id, ticket);
    if (!reunion.length && first.get(id).date !== ticket.date) {
      reunion = [first.get(id), ticket];
    }
  }
  const evidence = {
    moon: oldest, window: oldest, rings: reunion.length ? reunion : oldest.slice(0, 1),
    letter: stories, walk: [...days.values()], laurel: oldest,
  };
  const encounters = badgeDefs.map(def => badgeWithEvidence(def, evidence[def[0]]));
  return { encounters, first };
}

export function badgesFor(tickets) {
  return badgeHistory(tickets).encounters;
}

export function walletBadges(tickets) {
  const { encounters, first } = badgeHistory(tickets);
  // Map insertion order gives each profile's first card in collection order.
  const firstCards = [...first.values()];
  const milestones = catMilestoneDefs.map(def => ({
    ...badgeWithEvidence(def, firstCards),
    category: 'cats',
  }));
  return [...milestones, ...encounters];
}

export function earnedNow(previous, next) {
  const owned = new Set(previous.filter((item) => item.earned).map((item) => item.id));
  return next.filter((item) => item.earned && !owned.has(item.id));
}

export function albumPage(tickets, index) {
  const pages = Math.max(1, Math.ceil(tickets.length / 4));
  const page = Math.max(0, Math.min(pages - 1, index));
  return { page, pages, cards: tickets.slice(page * 4, page * 4 + 4) };
}

export const prefKey = '@meow-pass/atelier-v1';

// Keep v1's single pin for older readers. An explicit list takes priority,
// including [] when the last badge has been removed.
function pinFields(ids) {
  const pin = ids.at(-1) ?? null;
  return ids.length > 1 ? { pin, pins: ids } : { pin };
}

export function wornBadges(prefs, badges) {
  const earned = new Map(badges.filter(b => b.earned).map(b => [b.id, b]));
  return (prefs.pins ?? [prefs.pin]).map(id => earned.get(id)).filter(Boolean);
}

export function withPins(prefs, ids, badges) {
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length ||
      ids.some(id => !badges.some(b => b.earned && b.id === id))) return null;
  const next = { ...prefs };
  delete next.pins;
  return { ...next, ...pinFields([...ids]) };
}

// The palette follows a profile across slot moves, map markers and repeated visits.
export const ticketPalette = ['#FFDA67', '#FF8D72', '#F9AFC7', '#91D0F5', '#91DEC2', '#C6B6F5'];
export function ticketColor(ticket) {
  return ticketPalette[(catKey(ticket) - 1) % ticketPalette.length];
}

// A cover choice refers to an encounter's exact photo, never its slot index.
export const catSticker = number => 'cat-' + number;
function readCover(raw) {
  if (!Array.isArray(raw?.cats) || raw.cats.some(id => !Number.isSafeInteger(id) || id < 1)) return undefined;
  const cats = [...new Set(raw.cats)];
  const allowed = new Set(cats.map(catSticker));
  const layers = Array.isArray(raw.layers) ? raw.layers.filter(id => allowed.has(id) || badgeIds.has(id)) : [];
  return { cats, layers: [...new Set(layers)], poses: checkedPoses(raw.poses, allowed) };
}

export function coverSelection(tickets, cover) {
  if (!cover) return coverCats(catGroups(tickets));
  const byId = new Map(tickets.map(ticket => [ticket.number, ticket]));
  const result = [];
  for (const id of cover.cats) {
    const entry = byId.get(id);
    if (entry && !result.some(t => t.photo === entry.photo || catKey(t) === catKey(entry))) result.push(entry);
  }
  return result;
}

// Save the entire composition together. Never partially commit a failed edit.
export function withComposition(prefs, { pins, cats, poses }, badges, tickets) {
  const next = withPins(prefs, pins, badges);
  const cover = readCover({ cats, poses, layers: Object.keys(poses ?? {}) });
  if (!next || !cover || coverSelection(tickets, cover).length !== cats.length ||
      Object.keys(poses ?? {}).length !== pins.length + cats.length ||
      Object.keys(cover.poses).length !== cats.length) return null;
  const badgePoses = checkedPoses(poses);
  const result = pins.length ? withPinPoses(next, badgePoses, badges) : next;
  return result ? { ...result, cover } : null;
}

function checkedPoses(raw, allowed = badgeIds) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result = {};
  for (const [id, pose] of Object.entries(raw)) {
    if (!allowed.has(id) || !pose) continue;
    const { x, y, size, angle } = pose;
    if ([x, y, size, angle].every(Number.isFinite) && x >= 0 && x <= 1 && y >= 0 && y <= 1 &&
        size > 0 && size <= 1 && Math.abs(angle) <= 180) result[id] = { x, y, size, angle };
  }
  return result;
}

export function withPinPoses(prefs, draft, badges) {
  const valid = checkedPoses(draft);
  const worn = wornBadges(prefs, badges);
  if (!worn.length || Object.keys(valid).length !== worn.length ||
      !worn.every(({ id }) => valid[id])) return null;
  // Removing a pin doesn't forget its position. The most recently moved
  // pin is last in drawing order, independent of the selection order.
  const pinPoses = { ...prefs.pinPoses };
  for (const id of Object.keys(valid)) delete pinPoses[id];
  return { ...prefs, pinPoses: { ...pinPoses, ...valid } };
}

export function preferences(json) {
  const saved = json ? JSON.parse(json) : {};
  const ids = Array.isArray(saved?.pins) ? saved.pins : [saved?.pin];
  const pinPoses = checkedPoses(saved?.pinPoses);
  const cover = readCover(saved?.cover);
  return {
    ...pinFields([...new Set(ids.filter(id => badgeIds.has(id)))]),
    ...(Object.keys(pinPoses).length ? { pinPoses } : {}),
    ...(cover && { cover }),
    reduced: saved?.reduced === true,
    haptics: saved?.haptics !== false,
  };
}
