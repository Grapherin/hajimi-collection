import { Image, View } from 'react-native';

// Small local illustrations. Availability is always derived from the collection.
const decals = {
  moon: require('../assets/meow/ink-moon.png'),
  window: require('../assets/meow/ink-window.png'),
  cats4: require('../assets/meow/ink-cats4.png'),
  rings: require('../assets/meow/ink-rings.png'),
  letter: require('../assets/meow/ink-letter.png'),
  walk: require('../assets/meow/ink-walk.png'),
  laurel: require('../assets/meow/ink-laurel.png'),
  cats10: require('../assets/meow/ink-cats10.png'),
  cats20: require('../assets/meow/ink-cats20.png'),
  cats50: require('../assets/meow/ink-cats50.png'),
};

export function Pin({ id, size, locked }) {
  if (!decals[id]) return null;
  return (
    <View pointerEvents="none" style={{ width: size, height: size, opacity: locked ? 0.32 : 1 }}>
      <Image source={decals[id]} resizeMode="contain" accessible={false} fadeDuration={0}
        style={{ width: size, height: size, shadowColor: '#753B14', shadowOpacity: 0.19,
          shadowOffset: { width: 0, height: 1.6 }, shadowRadius: 1.2 }} />
      {size >= 94 && (id === 'window' || id === 'cats4') && (
        <View style={{ position: 'absolute', left: size * (id === 'window' ? 0.79 : 0.025),
          top: size * (id === 'window' ? 0.008 : 0.18), transform: [{ rotate: id === 'window' ? '36deg' : '-34deg' }] }}>
          {[-1,0,1].map(i => <View key={i} style={{ position: 'absolute',
            left: size * 0.083 * i, top: size * (i ? 0.055 : 0.018),
            width: size * 0.032, height: size * 0.115, backgroundColor: id === 'window' ? '#FFBE00' : '#181914',
            borderRadius: 7, transform: [{ rotate: i * 22 + 'deg' }] }} />)}
        </View>
      )}
    </View>
  );
}
