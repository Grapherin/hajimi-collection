import { useEffect, useMemo, useRef } from 'react';
import { Animated, PanResponder, StyleSheet } from 'react-native';
import { canTilt, cardPose } from './cardPose';
import { move, range, useProgress } from './motion';

export function useCardInspection(enabled, flipping) {
  const horizontal = useProgress(0);
  const vertical = useProgress(0);
  const intensity = useProgress(0);
  const dragging = useRef(false);
  const release = useRef(0);
  const pose = useMemo(() => {
    const axes = [horizontal, vertical, intensity];
    function stop() { axes.forEach(axis => axis.stopAnimation()); }
    function reset() {
      stop();
      dragging.current = false;
      axes.forEach(axis => axis.setValue(0));
    }
    function finish() {
      if (!dragging.current) return;
      dragging.current = false;
      release.current = Date.now();
      axes.forEach(axis => move(axis, 0, 210));
    }
    const pan = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => enabled && !flipping.current && canTilt(g),
      onPanResponderGrant() {
        stop();
        dragging.current = enabled && !flipping.current;
      },
      onPanResponderMove(_, g) {
        if (!dragging.current) return;
        if (g.numberActiveTouches !== 1) return finish();
        const next = cardPose(g.dx, g.dy);
        horizontal.setValue(next.x);
        vertical.setValue(next.y);
        intensity.setValue(next.gloss);
      },
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
      onPanResponderTerminationRequest: () => true,
    });
    const along = (axis, min, max) => range(axis, [-1, 1], [min, max]);
    return {
      reset,
      handlers: pan.panHandlers,
      suppressTap: () => dragging.current || Date.now() - release.current < 120,
      horizontal, vertical, intensity,
      transform: [
        { perspective: 920 },
        { translateX: along(horizontal, -6, 6) }, { translateY: along(vertical, -5, 5) },
        { rotateX: along(vertical, '11deg', '-11deg') },
        { rotateY: along(horizontal, '-16deg', '16deg') },
      ],
      parallax: { transform: [
        { translateX: along(horizontal, 8, -8) }, { translateY: along(vertical, 6, -6) },
      ] },
    };
  }, [enabled, flipping, horizontal, vertical, intensity]);
  useEffect(() => () => pose.reset(), [pose]);
  return enabled ? pose : null;
}

// A moving highlight confined to the illustration. No permanent overlay,
// shader, camera or sensor. The original cat and all type remain untouched.
export function CardReflection({ pose }) {
  return (
    <Animated.View accessible={false} pointerEvents="none" style={[s.band, {
      opacity: range(pose.intensity, [0, 1], [0, 0.23]),
      transform: [
        { translateX: range(pose.horizontal, [-1, 1], [-135, 135]) },
        { translateY: range(pose.vertical, [-1, 1], [-20, 20]) },
        { rotate: '-18deg' },
      ],
    }]} />
  );
}

const s = StyleSheet.create({
  band: { position: 'absolute', top: '-34%', left: '33%', width: '34%', height: '168%',
    backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.24) 35%, rgba(255,255,255,0.88) 53%, rgba(255,255,255,0) 100%)' },
});
