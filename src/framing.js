// Percentages of the ticket artwork keep the same composition in a thumbnail.
export const originalFrame = { zoom: 100, x: 0, y: 0 };

export function validFrame(frame) {
  return frame != null && Number.isInteger(frame.zoom) && frame.zoom >= 100 && frame.zoom <= 200 &&
    Number.isInteger(frame.x) && Math.abs(frame.x) <= 30 &&
    Number.isInteger(frame.y) && Math.abs(frame.y) <= 30;
}

export const stageAspect = 1.25;
export const portraitAspect = 0.94;

// [canvas width, canvas height, padded left, top, width, height], in pixels.
export function validCrop(crop) {
  if (!Array.isArray(crop) || crop.length !== 6 || !crop.every(Number.isInteger)) return false;
  const [w, h, left, top, width, height] = crop;
  return w <= 16384 && h <= 16384 && left >= 0 && top >= 0 &&
    width > 0 && height > 0 && left + width <= w && top + height <= h;
}

export function frameStyle({ zoom, x, y } = originalFrame, crop, aspect = stageAspect, compactPrint = false) {
  const fitPrint = compactPrint && zoom === 100 && x === 0 && y === 0 && validCrop(crop);
  let width = (fitPrint ? 0.99 : 0.91) * zoom;
  let height = (fitPrint ? 1 : 0.89) * zoom;
  let centerX = 0.5, centerY = 0.5;
  if (validCrop(crop)) {
    const [w, h, left, top, cw, ch] = crop;
    // Fit the padded bounds to the card. The original pixels stay available
    // to the full-size viewer. Limit the native view size for extreme inputs.
    const scale = Math.min(width * aspect / cw, height / ch, 1200 / Math.max(w, h));
    width = w * scale / aspect;
    height = h * scale;
    centerX = (left + cw / 2) / w;
    centerY = (top + ch / 2) / h;
  }
  const percent = (value) => Number(value.toFixed(2)) + '%';
  return {
    position: 'absolute',
    width: percent(width),
    height: percent(height),
    left: percent(50 - width * centerX + x),
    top: percent(50 - height * centerY + y),
  };
}

// Normalised to the original image, never to the slot or the ticket frame.
export function validFocus(p) {
  return p?.version === 1 && Number.isFinite(p.x) && p.x >= 0 && p.x <= 1 &&
    Number.isFinite(p.y) && p.y >= 0 && p.y <= 1 && Number.isInteger(p.zoom) && p.zoom >= 1 && p.zoom <= 5;
}

function bounds(crop, image) {
  if (validCrop(crop)) return crop;
  const { width, height } = image ?? {};
  return width > 0 && height > 0 && Number.isFinite(width + height)
    ? [width, height, 0, 0, width, height] : [1, 1, 0, 0, 1, 1];
}

// Fit the non-transparent bounds without guessing where the cat's face is.
// Preserve canvas offsets so a cutout on one side of a wide photo stays intact.
export function coverWindow(crop, image, size, peek) {
  const [w, h, left, top, cw, ch] = bounds(crop, image);
  const scale = Math.min(size * (0.88 + 0.18 * peek) / cw,
    size * (0.89 + 0.32 * peek) / ch, 12 * size / Math.max(w, h));
  const centre = (size - ch * scale) / 2;
  const atLip = size * 0.96 - ch * scale;
  return { width: w * scale, height: h * scale,
    left: size / 2 - (left + cw / 2) * scale,
    top: centre + (atLip - centre) * peek - top * scale };
}

export function headWindow(crop, image, focus, width, height, round = false) {
  const [w, h, left, top, cw, ch] = bounds(crop, image);
  if (!validFocus(focus)) {
    const point = { version: 1, x: (left + cw / 2) / w, y: (top + ch / 2) / h, zoom: 1 };
    const fit = round ? Math.min(width, height) * 0.97 / Math.hypot(cw, ch)
      : Math.min(width * 0.95 / cw, height * 0.82 / ch);
    const scale = Math.min(fit, 12 * width / Math.max(w, h));
    return { point, style: { width: w * scale, height: h * scale,
      left: width / 2 - point.x * w * scale, top: height / 2 - point.y * h * scale } };
  }
  // Keep the exact placement and magnification of existing manual previews.
  const point = focus;
  const scale = Math.min(12 * width / Math.max(w, h),
    Math.max(width / w, height / h, height / (Math.max(cw, ch) * [0, 1, 0.7, 0.51, 0.36, 0.22][point.zoom])));
  return { point, style: { width: w * scale, height: h * scale,
    left: width / 2 - point.x * w * scale, top: height / 2 - point.y * h * scale } };
}
