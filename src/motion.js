import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';
import { createPulsePlayer } from './haptics';

export function useProgress(start) {
  const value = useRef(null);
  if (!value.current) value.current = new Animated.Value(start);
  return value.current;
}

export const range = (value, inputRange, outputRange) =>
  value.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });

export function move(value, toValue, duration, complete, easing = Easing.inOut(Easing.cubic)) {
  const animation = Animated.timing(value, { toValue, duration, easing, useNativeDriver: true });
  animation.start(({ finished }) => { if (finished) complete?.(); });
  return () => animation.stop();
}

export function useMotion(options, feedback) {
  const [systemReduced, setSystemReduced] = useState(true);
  const { play, cancel } = useMemo(
    () => createPulsePlayer(feedback, () => AppState.currentState === 'active'),
    [feedback],
  );
  useEffect(() => {
    let waiting = true;
    const pref = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      waiting = false;
      setSystemReduced(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (waiting) setSystemReduced(value);
    }).catch(() => {});
    const active = AppState.addEventListener('change', (state) => {
      if (state !== 'active') cancel();
    });
    return () => { waiting = false; pref.remove(); active.remove(); cancel(); };
  }, [cancel]);
  const reduced = systemReduced || options.reduced;
  const enabled = options.haptics && !!feedback;
  const pulse = useCallback((kind, delay = 0) => {
    if (!enabled) return cancel();
    // Reduced motion skips the animation lead-in, preserving the beat spacing.
    play(kind, reduced ? 0 : delay);
  }, [enabled, play, cancel, reduced]);
  useEffect(() => cancel, [cancel, pulse]);
  return { reduced, pulse, cancel, available: !!feedback };
}
