// Each offset is relative to the first beat, in ms. The final success cue
// includes its own system rhythm. Start it only after the two impacts.
const patterns = {
  snap:  [[0, 'heavy'],  [90, 'rigid']],
  close: [[0, 'rigid'],  [125, 'heavy']],
  lift:  [[0, 'medium'], [110, 'heavy']],
  flip:  [[0, 'rigid'],  [85, 'medium']],
  award: [[0, 'heavy'],  [110, 'rigid'], [260, 'success']],
};

// SDK 58 Expo Go exposes ExpoHaptics through the native module registry.
// Standalone builds use the same beats with the project's UIKit driver.
export function createFeedback(cutout, haptics) {
  if (typeof cutout?.feedback === 'function') return style => cutout.feedback(style);
  if (typeof haptics?.impactAsync !== 'function' ||
      typeof haptics.notificationAsync !== 'function') return null;

  return style => style === 'success'
    ? haptics.notificationAsync('success')
    : haptics.impactAsync(style);
}

// Haptics must never interrupt a save, navigation, or the animation itself.
export async function playFeedback(feedback, style) {
  try {
    await feedback(style);
  } catch {
    // An unavailable device or module degrades to visual feedback only.
  }
}

export function createPulsePlayer(feedback, isActive) {
  let timer = null;
  function cancel() {
    clearTimeout(timer);
    timer = null;
  }

  function play(kind, delay = 0) {
    cancel();
    const beats = patterns[kind];
    if (!feedback || !Array.isArray(beats) || !isActive()) return;

    // Schedule one beat at a time so a busy JS thread won't bunch taps together.
    function beat(index) {
      timer = null;
      if (!isActive()) return;
      const [at, style] = beats[index];
      void playFeedback(feedback, style);
      const next = beats[index + 1];
      if (next) timer = setTimeout(() => beat(index + 1), next[0] - at);
    }
    if (delay > 0) timer = setTimeout(() => beat(0), delay);
    else beat(0);
  }
  return { play, cancel };
}
