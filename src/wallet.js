import { validCrop, validFrame } from './framing.js';

const KEY = '@meow-pass/wallet-v1';

export function localDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function localTime(date = new Date()) {
  return [date.getHours(), date.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
}

export function validEncounter(date, time) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return false;
  const [year, month, day] = date.split('-').map(Number);
  return localDate(new Date(year, month - 1, day, 12)) === date;
}

export function ticketNumber(number) {
  return String(number).padStart(6, '0');
}

export function isLocal(uri) {
  return typeof uri === 'string' && /^(file|content):\/\//.test(uri);
}

function validTicket(ticket, index, all) {
  return ticket && Number.isSafeInteger(ticket.number) && ticket.number > 0 &&
    (index === 0 || all[index - 1].number > ticket.number) &&
    typeof ticket.name === 'string' && ticket.name.trim() &&
    typeof ticket.place === 'string' && ticket.place.trim() &&
    (ticket.catId === undefined || (Number.isSafeInteger(ticket.catId) &&
      ticket.catId > 0 && ticket.catId < ticket.number)) &&
    typeof ticket.note === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ticket.date) &&
    (ticket.frame === undefined || validFrame(ticket.frame)) &&
    (ticket.crop === undefined || validCrop(ticket.crop)) &&
    typeof ticket.photo === 'string' && /^cat-\d+-\d+\.png$/.test(ticket.photo);
}

// iOS can relocate the application container. Rebuild URIs from relative file names.
export function createWallet(storage, { Directory, File, Paths }) {
  const folder = new Directory(Paths.document, 'meow-pass');
  const uriFor = (ticket) => new File(folder, ticket.photo).uri;

  async function load() {
    const json = await storage.getItem(KEY);
    if (json === null) return [];
    const tickets = JSON.parse(json);
    if (!Array.isArray(tickets) || !tickets.every(validTicket)) {
      throw new Error('Unreadable wallet');
    }
    return tickets;
  }

  async function save(tickets, draft, cutoutUri) {
    const number = (tickets[0]?.number ?? 0) + 1;
    if (draft.catId != null &&
        !tickets.some((item) => item.number === draft.catId && item.catId === undefined)) {
      throw new Error('Unknown cat');
    }
    const ticket = {
      number,
      ...(draft.catId != null && { catId: draft.catId }),
      portrait: true,
      name: draft.name.trim(),
      place: draft.place.trim(),
      note: draft.note.trim(),
      ...(draft.frame !== undefined && { frame: draft.frame }),
      ...(draft.crop !== undefined && { crop: draft.crop }),
      date: draft.date,
      ...(draft.time !== undefined && { time: draft.time }),
      photo: 'cat-' + number + '-' + Date.now() + '.png',
    };
    if (!validTicket(ticket, 0) || !isLocal(cutoutUri) ||
        (draft.time !== undefined && !validEncounter(draft.date, draft.time))) throw new Error('Invalid ticket');

    folder.create({ intermediates: true, idempotent: true });
    const destination = new File(folder, ticket.photo);
    if (destination.exists) throw new Error('Image already exists');
    const source = new File(cutoutUri);
    const next = [ticket, ...tickets];
    try {
      await source.copy(destination);
      if (!destination.exists || !destination.size ||
          (source.size > 0 && destination.size !== source.size)) {
        throw new Error('Incomplete image copy');
      }
      await storage.setItem(KEY, JSON.stringify(next));
      return next;
    } catch (error) {
      // Never delete a picked original or any previously committed file.
      try {
        if (destination.exists) destination.delete();
      } catch {
        // Preserve the original failure even when cleanup is unavailable.
      }
      throw error;
    }
  }

  // A mistaken match can be split and restored without rewriting a photo,
  // number, location or attachment. Never silently move another encounter.
  async function toggleLink(tickets, number) {
    const current = await load();
    if (JSON.stringify(current) !== JSON.stringify(tickets)) throw new Error('Stale collection');
    const row = current.find(t => t.number === number);
    const parent = row?.catId ?? row?.priorCatId;
    if (!Number.isSafeInteger(parent) || parent >= number ||
        !current.some(t => t.number === parent && t.catId === undefined) ||
        current.some(t => t.catId === number)) throw new Error('Invalid association');
    if (row.catId !== undefined) {
      row.priorCatId = parent;
      delete row.catId;
    } else {
      row.catId = parent;
      delete row.priorCatId;
    }
    await storage.setItem(KEY, JSON.stringify(current));
    return current;
  }
  return { load, save, uriFor, toggleLink };
}
