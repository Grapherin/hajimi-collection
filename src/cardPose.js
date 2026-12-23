// Normalized displacement. Begin horizontally so the scroll view still owns
// a vertical gesture. Once claimed, both axes follow a single finger.
const clamp = n => Math.max(-1, Math.min(1, n));

export function canTilt({ dx, dy, numberActiveTouches }) {
  return numberActiveTouches === 1 && Number.isFinite(dx) && Number.isFinite(dy) &&
    Math.abs(dx) >= 9 && Math.abs(dx) > Math.abs(dy) * 1.15;
}

export function cardPose(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { x: 0, y: 0, gloss: 0 };
  const x = clamp(dx / 115);
  const y = clamp(dy / 105);
  return { x, y, gloss: Math.min(1, Math.hypot(x, y) * 1.5) };
}

// Optional synchronous adapter, supplied only after a native multiview
// renderer and a separate local source have been validated. Never infer
// depth from a transparent cutout, Live Photo or video.
export function spatialLayer(provider, number) {
  if (!provider || !Number.isSafeInteger(number) || number <= 0) return null;
  try {
    const source = provider.sourceFor(number);
    if (source?.kind !== 'multiview' || !Array.isArray(source.views) || source.views.length < 2 ||
        new Set(source.views).size !== source.views.length ||
        !source.views.every(uri => typeof uri === 'string' && /^file:\/\/\/[^?#]+$/.test(uri)) ||
        !provider.Renderer || provider.canRender(source) !== true) return null;
    return { Renderer: provider.Renderer, source };
  } catch {
    return null;
  }
}
