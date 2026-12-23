import { Image, Platform, StyleSheet } from 'react-native';
export { Pin } from './BadgePin';

export const color = {
  background: '#F7F1E4', paper: '#FFFAED', ink: '#25251F', primary: '#25251F',
  muted: '#646155', line: '#DBD7C7', hide: '#FFFAED', lip: '#CEE988',
  edge: '#25251F', thread: '#FFFFFF', sky: '#8ACBFF', spark: '#AC3C28',
};

export const walletFinish = {
  ink: color.ink,
  biscuit: { backgroundColor: color.paper, borderColor: color.ink, borderWidth: 1.7,
    boxShadow: '0px 2px 0px #25251F' },
  berry: { backgroundColor: color.ink, borderColor: color.ink, borderWidth: 1.8,
    boxShadow: '0px 2px 0px #716B53' },
};
export const serif = Platform.OS === 'ios' ? 'Georgia' : 'serif';
export const material = {
  paper: require('../assets/atelier/paper.jpg'),
  velvet: require('../assets/atelier/velvet.jpg'),
};
const icons = {
  gear: require('../assets/meow/ink-gear.png'), award: require('../assets/meow/ink-award.png'),
  ticket: require('../assets/meow/ticket.png'), camera: require('../assets/meow/camera.png'),
  album: require('../assets/meow/album.png'), folder: require('../assets/meow/folder.png'),
  chevron: require('../assets/meow/chevron.png'), lock: require('../assets/meow/lock.png'),
  check: require('../assets/meow/check.png'), zoom: require('../assets/meow/zoom.png'),
};
const blend = Platform.OS === 'ios' || (Platform.OS === 'android' && Platform.Version >= 29);

export function Layer({ source, style }) {
  return <Image accessible={false} pointerEvents="none" source={source} resizeMode="stretch"
    fadeDuration={0} style={[s.layer, source === material.paper && s.grain, style]} />;
}

export function Icon({ name, size = 20, tint, style }) {
  return <Image accessible={false} source={icons[name]} resizeMode="contain"
    style={[{ width: size, height: size, tintColor: tint }, style]} />;
}

const s = StyleSheet.create({
  layer: { position: 'absolute', width: '100%', height: '100%', left: 0, top: 0 },
  grain: blend ? { mixBlendMode: 'soft-light' } : {},
});
