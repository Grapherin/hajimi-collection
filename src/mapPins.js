// The units are 0.01 degrees in the coordinate space returned by the iOS
// map view. Do not import GPS, EXIF, geocoder or other providers' numbers.
export const mapKey = '@meow-pass/mapkit-manual-e2-v1';
const format = 'mapkit-manual-e2-v1';

export function validCell(cell) {
  return Array.isArray(cell) && cell.length === 2 &&
    Number.isInteger(cell[0]) && Math.abs(cell[0]) <= 8500 &&
    Number.isInteger(cell[1]) && cell[1] >= -18000 && cell[1] < 18000;
}

export function eventCell(event) {
  const value = event?.nativeEvent;
  const cell = [value?.latE2, value?.lonE2];
  return validCell(cell) ? cell : null;
}

// Only the Expo Go bridge receives a transient touch coordinate in JS.
// Match Swift's rounding (including negative half cells) before state or I/O.
export function gridTouch(point, latitudeDelta) {
  if (!Number.isFinite(latitudeDelta) || latitudeDelta <= 0 || latitudeDelta >= 1) return { zoomIn: true };
  const { latitude, longitude } = point ?? {};
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 85 || Math.abs(longitude) > 180) return null;
  const round = x => Math.sign(x) * Math.round(Math.abs(x * 100)) || 0;
  const lon = round(longitude);
  return { latE2: round(latitude), lonE2: lon === 18000 ? -18000 : lon };
}

export function initialMapRegion({ focus, dots }) {
  if (validCell(focus)) return { latitude: focus[0] / 100, longitude: focus[1] / 100,
    latitudeDelta: 0.06, longitudeDelta: 0.06 };
  if (!dots.length) return { latitude: 35, longitude: 105, latitudeDelta: 48, longitudeDelta: 60 };
  let south = 85, north = -85, west = 180, east = -180;
  for (const [lat, lon] of dots) {
    south = Math.min(south, lat / 100);
    north = Math.max(north, lat / 100);
    west = Math.min(west, lon / 100);
    east = Math.max(east, lon / 100);
  }
  return {
    latitude: (south + north) / 2, longitude: (west + east) / 2,
    latitudeDelta: Math.min(170, Math.max(0.15, (north - south) * 1.6)),
    longitudeDelta: Math.min(359, Math.max(0.15, (east - west) * 1.6)),
  };
}

function validNumber(n) {
  return Number.isSafeInteger(n) && n > 0;
}

export function parsePins(raw) {
  const pins = new Map();
  if (raw === null) return pins;
  const doc = JSON.parse(raw);
  if (doc?.format !== format || !Array.isArray(doc.pins) || Object.keys(doc).length !== 2) {
    throw new Error('Unknown map data');
  }
  for (const row of doc.pins) {
    if (!Array.isArray(row) || !validNumber(row[0]) || pins.has(row[0]) || !validCell(row.slice(1))) {
      throw new Error('Invalid marker');
    }
    pins.set(row[0], row.slice(1));
  }
  return pins;
}

// Serialize writes across dismiss/reopen. Always read the latest copy before
// a mutation. A failed write or a newer schema must not erase the old data.
export function createPinStore(storage) {
  let tail = Promise.resolve();
  const read = async () => parsePins(await storage.getItem(mapKey));
  function save(ticketNumber, cell) {
    const next = tail.then(async () => {
      if (!validNumber(ticketNumber) || (cell !== null && !validCell(cell))) {
        throw new Error('Invalid marker');
      }
      const pins = await read();
      if (cell === null) pins.delete(ticketNumber);
      else pins.set(ticketNumber, [...cell]);
      const rows = Array.from(pins, ([number, point]) => [number, ...point]);
      await storage.setItem(mapKey, JSON.stringify({ format, pins: rows }));
      return pins;
    });
    tail = next.catch(() => {});
    return next;
  }
  return { load: () => tail.then(read), save };
}

// Search only the wallet. Never send the query to a map or geocoder.
export function findFootprints(tickets, query) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  if (!terms[0]) return tickets;
  return tickets.filter(item => {
    const text = [item.name, item.place, item.date, item.time].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

// Identical area, different encounters. Keep all private detail in JS.
export function mapGroups(tickets, pins) {
  const groups = new Map();
  for (const ticket of tickets) {
    const cell = pins.get(ticket.number);
    if (!cell) continue;
    const key = cell.join(',');
    if (!groups.has(key)) groups.set(key, { cell, cards: [] });
    groups.get(key).cards.push(ticket);
  }
  return groups;
}

export function mapScene(groups, focus, proposal, editing) {
  return JSON.stringify({
    dots: Array.from(groups.values(), ({ cell, cards }) => [...cell, cards.length]),
    focus: validCell(focus) ? focus : null,
    proposal: editing && validCell(proposal) ? proposal : null,
    editing: !!editing,
  });
}
