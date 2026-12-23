// SafeAreaView owns the iOS insets. Reserve room when sizing the book,
// without adding the system margins a second time.
export function walletLayout({ width, height, fontScale = 1 }, androidStatusBar = null) {
  const tall = height >= 2 * width;
  const ios = androidStatusBar === null;
  const insetBudget = ios ? (tall ? 100 : 28) : 0;
  const compact = height <= 580;
  const top = (ios ? 0 : androidStatusBar) + (compact ? 4 : 7);
  const bottom = ios ? (compact ? 6 : 8) : 54;
  const gap = compact ? 10 : 12;
  const controlsWidth = Math.min(width - (width < 360 ? 28 : 40), 404);
  const textRoom = Math.ceil(48 * Math.max(0, Math.min(fontScale, 1.3) - 1));
  // Header, gesture hint, actions and seam allowances inside the leather.
  const chrome = compact ? 178 : 66 + gap + 44 + 6 + 54 + textRoom;
  const available = height - insetBudget - top - bottom - chrome;
  // On a very short window let the document scroll instead of shrinking
  // the pockets below finger size. Both sides share the same hinge.
  // Keep the long silhouette on tall screens, with room for legible slips
  // and the thumb controls on the smallest phones.
  // Size against the phone viewport. Give short phones a slightly wider
  // cover so the safe area and touch targets never have to shrink.
  const bookHeight = Math.round(Math.max(360, Math.min(available, 704)));
  const bookWidth = Math.floor(Math.min(controlsWidth - 12, width * 0.84,
    bookHeight / (tall ? 1.66 : 1.5)));
  const shellWidth = controlsWidth + 4;
  const shellHeight = bookHeight + chrome - 6;
  const breathingRoom = Math.max(0, Math.min(100, available - bookHeight));
  return {
    controlsWidth, bookWidth, bookHeight, shellWidth, shellHeight, bottom,
    albumWidth: shellWidth - 16, // 13 pt binding and 3 pt outer edge
    slots: Math.max(4, Math.floor((bookHeight - 2 * pocketEnd(bookHeight)) /
      (91 + Math.min(8, Math.max(0, fontScale - 1) * 16)))),
    top: top + Math.floor(breathingRoom / 2),
    below: gap + Math.ceil(breathingRoom / 2),
  };
}

// First placement only. Users can move pins over the title and photos too.
export function pinLayout({ shellWidth, shellHeight, bookWidth }, count) {
  if (!count) return [];
  const artHeight = shellHeight - 54 - 105;
  const start = artHeight * 0.115 + bookWidth * 0.33 + 6;
  const end = artHeight * 0.572 - 5;
  const rows = Math.ceil(count / 5);
  const columns = Math.ceil(count / rows);
  const gap = Math.round(shellWidth * 0.022);
  const size = Math.floor(Math.min(bookWidth * (count === 1 ? 0.259 : 0.216),
    (shellWidth * 0.82 - (columns - 1) * gap) / columns, (end - start - (rows - 1) * gap) / rows));
  const step = size + gap;
  const top = (start + end - rows * step + gap) / 2;
  const arc = Math.min(step * (rows > 1 && count % 2 ? 0.05 : 0.38), top - start);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const cells = Math.min(columns, count - row * columns);
    const column = i % columns;
    const shift = column - (cells - 1) / 2;
    return {
      size, right: count === 1 ? shellWidth * 0.09 : (shellWidth - size) / 2 - shift * step,
      top: top + row * step + (count > 1 ? arc * [-0.48, 0.92, -1, 0.42, -0.3][column] : 0),
      angle: count === 1 ? 6 : [-7, 4, -3, 7, -4, 5, -6, 3, -4, 6][i % 10],
    };
  });
}

export const pinInset = 54;

// Portraits sit on a shallow diagonal behind the pocket. Store the same
// normalized coordinates as manually arranged stickers, never a new crop.
export function pocketDepth(layout) {
  return Math.round(Math.max(124, Math.min(178, layout.shellHeight * 0.225)));
}

// A low, manually placed sticker can push the lip down. Fit the entire
// ticket below the seam, even in that shallowest pocket.
export function coverTicket(width, depth) {
  const compact = width < 330;
  const height = Math.min(compact ? 58 : 68, depth - 54);
  const inset = Math.round(width * 0.057);
  return { height, inset, bottom: Math.round((depth - height - 25) / 2), compact };
}

export function portraitPose(layout, index, count) {
  const { shellHeight: h, shellWidth: w } = layout;
  const center = index === (count - 1) / 2;
  const x = count === 3 ? [0.226, 0.526, 0.801][index] :
    count === 2 ? [0.302, 0.714][index] : (index + 0.5) / count;
  const size = count === 3 ? (center ? 0.356 : 0.302) : 0.38;
  const lift = w * size * (center ? 0.46 : 0.425);
  const y = h - pocketDepth(layout) - pinInset - lift + (0.5 - x) * w * 0.065;
  return { x, y: y / (h - pinInset - 105), size, angle: 0 };
}

function firstStickers(layout, count) {
  const { shellHeight: h, shellWidth: w } = layout;
  const space = h - pinInset - 105;
  const size = Math.min(w, h * 0.515);
  const at = (x, y, factor, angle) => ({
    x, y: (h * y - pinInset) / space, size: size * factor / w, angle,
  });
  if (count === 1) return [at(0.55, 0.35, 0.39, -7)];
  if (count === 2) return [at(0.30, 0.365, 0.33, -8), at(0.71, 0.314, 0.405, 7)];
  // On short screens leave the encounter count a full line above the stars.
  const short = h < 660;
  return [at(0.26, short ? 0.286 : 0.258, 0.285, -9),
    at(0.72, short ? 0.34 : 0.313, 0.412, 7),
    at(0.373, 0.425, 0.337, -10)];
}

// Centre coordinates use the artwork area, not screen pixels. Diameter is
// relative to cover width, so turning a circular pin never stretches it.
export function pinFrame(layout, pose) {
  const w = layout.shellWidth, h = layout.shellHeight - pinInset - 105;
  const size = Math.max(34, Math.min(w * 0.56, pose.size * w));
  const margin = Math.max(24, size / 2 + 7);
  const bound = (v, limit) => Math.min(limit - margin, Math.max(margin, v));
  return {
    x: bound(pose.x * w, w), y: bound(pose.y * h, h), size,
    angle: ((pose.angle % 360 + 540) % 360) - 180,
  };
}

export function pinPose(layout, frame) {
  const w = layout.shellWidth, h = layout.shellHeight - pinInset - 105;
  const relative = ({ x, y, size, angle }) => ({ x: x / w, y: y / h, size: size / w, angle });
  return relative(pinFrame(layout, relative(frame)));
}

export function arrangePins(layout, ids, saved = {}) {
  const slots = pinLayout(layout, ids.length);
  const poses = Object.fromEntries(Object.entries(saved).filter(([id]) => ids.includes(id)));
  if (ids.length > 0 && ids.length <= 3 && !Object.keys(poses).length) {
    const composition = firstStickers(layout, ids.length);
    return Object.fromEntries(ids.map((id, i) => [id, pinPose(layout, pinFrame(layout, composition[i]))]));
  }
  ids.forEach((id, i) => {
    if (poses[id]) return;
    const { right, top, size, angle } = slots[i];
    const base = { x: layout.shellWidth - right - size / 2, y: top + size / 2, size, angle };
    const others = Object.values(poses).map(p => pinFrame(layout, p));
    const clear = point => others.every(p => Math.hypot(p.x - point.x, p.y - point.y) >= (p.size + size) / 2 + 3);
    // Adding a new pin must not silently move the user's existing ones.
    let best = base;
    if (!clear(base)) {
      let distance = Infinity;
      const h = layout.shellHeight - pinInset - 105;
      for (let y = size / 2 + 10; y < h - size / 2 - 9; y += 12) {
        for (let x = size / 2 + 10; x < layout.shellWidth - size / 2 - 9; x += 12) {
          const d = Math.hypot(base.x - x, base.y - y);
          if (d < distance && clear({ x, y })) {
            best = { ...base, x, y };
            distance = d;
          }
        }
      }
    }
    poses[id] = pinPose(layout, best);
  });
  return poses;
}

// Each move is relative to the initial contact, never the previous frame.
export function dragPin(layout, start, { dx, dy }, knob) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return pinPose(layout, start);
  if (!knob) return pinPose(layout, { ...start, x: start.x + dx, y: start.y + dy });
  const x = knob.x + dx, y = knob.y + dy;
  const d = Math.hypot(x, y), radius = Math.hypot(knob.x, knob.y);
  const turn = d < 5 ? 0 : Math.atan2(y, x) - Math.atan2(knob.y, knob.x);
  return pinPose(layout, { ...start, size: start.size * d / radius, angle: start.angle + turn * 180 / Math.PI });
}

export const ticketRatio = 0.665;

// Both views address the same collection slots, at different scales.
export function gridLayout({ bookWidth, bookHeight, shellWidth = bookWidth + 30 }) {
  const columns = 2;
  const shift = 5; // Centre the grid on the paper to the right of the spine.
  const gap = bookWidth < 300 ? 6 : 8;
  const viewport = bookHeight - 8;
  const usable = Math.min(bookWidth, shellWidth - 30);
  const width = Math.floor(Math.min((usable - gap) / columns, (viewport / 2 - gap) * ticketRatio));
  return { columns, gap, shift, width, height: width / ticketRatio, viewport };
}

export function gridTarget(size, count, x, y, offset) {
  const { columns, width, height, gap, viewport } = size;
  if (![x, y, offset].every(Number.isFinite) || x < 0 || y < 0 ||
      x >= columns * (width + gap) - gap || y >= viewport) return null;
  const column = Math.floor((x + gap / 2) / (width + gap));
  const index = Math.floor((y + offset) / (height + gap)) * columns + column;
  return index < count ? index : null;
}

function pocketEnd(height) {
  return Math.round(height * 0.012);
}

export function stackedLayout({ bookWidth, albumWidth = bookWidth, bookHeight, slots }) {
  const end = pocketEnd(bookHeight);
  const width = albumWidth;
  const total = bookHeight - end * 2;
  const height = total / slots;
  const cardWidth = Math.min(width - 36, total * 0.57);
  const exposed = Math.min(64, Math.round(height * 0.68));
  return { end, width, height, slots, total, cardWidth, cardHeight: cardWidth / ticketRatio, exposed };
}

// Rotate the existing horizontal hide around its centre.
// Swapping the bounds before rotating preserves the sewn edges and perforation.
export function quarterTurn(width, height, angle) {
  return {
    width: height, height: width,
    left: (width - height) / 2, top: (height - width) / 2,
    transform: [{ rotate: angle }],
  };
}
