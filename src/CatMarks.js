import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { color } from './Materials';

const ink = '#442F30', white = '#FFFDF5', dark = '#34303C', apricot = '#F6A04C';
const blue = '#497EAA', grey = '#9AA4AF';

// Marks describe a look chosen by the person, never an inferred breed.
// Each pattern shares the same silhouette, outline and eye line.
export const marks = [
  { id: 'black', name: '黑猫', base: dark, eyes: '#FFD866' },
  { id: 'white', name: '白猫', base: white, eyes: '#397C72', blush: true },
  { id: 'gray', name: '灰猫', base: grey },
  { id: 'orange', name: '橘猫', base: apricot, stripe: '#AB5129' },
  { id: 'tabby', name: '狸花', base: '#B18A65', stripe: '#533C35', chin: '#FCE0AE' },
  { id: 'calico', name: '三花', base: white, left: apricot, right: dark, split: true },
  { id: 'cow', name: '奶牛', base: white, left: dark, patch: dark, eyes: ink },
  { id: 'tortie', name: '玳瑁', base: '#493639', right: '#BE6436', flecks: apricot, eyes: '#FFE578' },
  { id: 'point', name: '重点色', base: '#F8E2C3', left: '#69473A', right: '#69473A', mask: '#765044', eyes: '#9DE3FC' },
  { id: 'doll', name: '布偶风', base: '#A38677', eyes: '#81DDFE', blaze: white },
  { id: 'tux', name: '黑白礼服', base: dark, blaze: white, eyes: '#BBE294' },
  { id: 'ginger', name: '橘白', base: apricot, blaze: white },
  { id: 'blueWhite', name: '蓝白', base: '#778BA6', blaze: white },
  { id: 'silver', name: '银虎斑', base: '#D9DEE3', stripe: '#667182', chin: white, eyes: blue },
  { id: 'dilute', name: '淡三花', base: white, left: '#A2B5C8', right: '#F0B171', split: true },
];
const plain = { base: '#F9E1A5', blush: true };
export function CatMark({ id, size = 24 }) {
  const mark = marks.find(item => item.id === id) ?? plain;
  const { base, left, right, split, stripe, patch, flecks, mask, eyes, chin, blaze, blush } = mark;
  const inset = (size - 40) / 2;
  const spot = (x, y, width, height, fill, rotate = 0) => (
    <View style={{ position: 'absolute', left: x, top: y, width, height, borderRadius: 20,
      backgroundColor: fill, transform: [{ rotate: rotate + 'deg' }] }} />
  );
  const ear = (x, fill, angle) => (
    <View style={[s.ear, { left: x, backgroundColor: fill ?? base, transform: [{ rotate: angle }] }]}>
      <View style={s.innerEar} />
    </View>
  );
  return (
    <View pointerEvents="none" accessible={false} style={{ width: size, height: size }}>
      <View testID={'mark-' + (mark.id ?? 'plain')} style={[s.art,
        { left: inset, top: inset, transform: [{ scale: size / 40 }] }]}>
        {ear(3, left, '32deg')}{ear(22, right, '-32deg')}
        <View style={[s.face, { backgroundColor: base }]}>
          {split && <>{spot(-6, -9, 22, 20, left, 10)}{spot(20, -10, 22, 26, right, -26)}</>}
          {patch && <>{spot(-5, -2, 20, 21, patch)}{spot(28, 16, 13, 12, patch)}</>}
          {flecks && <>{spot(17, -6, 13, 17, flecks, 28)}{spot(-4, 6, 10, 11, '#CA6937')}
            {spot(22, 19, 9, 8, flecks)}{spot(3, -2, 8, 7, flecks)}</>}
          {stripe && <>{spot(15, -5, 5, 14, stripe)}{spot(7, -6, 4, 13, stripe, -22)}
            {spot(24, -6, 4, 13, stripe, 22)}{spot(-5, 14, 10, 3, stripe, 14)}{spot(30, 14, 10, 3, stripe, -14)}</>}
          {mask && spot(3, 5, 29, 22, mask)}
          {blaze && <View style={[s.blaze, { backgroundColor: blaze }]} />}
          {chin && spot(8, 15, 19, 15, chin)}
          {blush && <>{spot(3, 15, 6, 3, '#F1A38B')}{spot(26, 15, 6, 3, '#F1A38B')}</>}
          {spot(7, 10, 4.5, 6.5, patch ? '#F7D25D' : eyes ?? ink)}
          {spot(23.5, 10, 4.5, 6.5, eyes ?? ink)}
          {spot(15, 15, 5, 3.5, eyes && !blaze && !chin && !blush && !patch ? '#FFB294' : '#9B4E42')}
        </View>
      </View>
    </View>
  );
}

export function MarkChoices({ ticket, selected, onChoose, onClose }) {
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={s.shade}>
        <View style={s.panel}>
          <Text style={s.title} numberOfLines={1}>给{ticket.name}试个标签</Text>
          <Text style={s.note}>按外观手选。已关联的同一只猫共用，重开应用后复位。</Text>
          <ScrollView style={s.scroll} contentContainerStyle={s.choices}>
            {marks.map(({ id, name }) => (
              <Pressable accessibilityRole="button" key={id} accessibilityLabel={'试用' + name}
                accessibilityState={{ selected: selected === id }} onPress={() => onChoose(id)} style={s.cell}>
                <View style={[s.option, selected === id && s.chosen]}>
                  <CatMark id={id} size={40} />
                  <Text maxFontSizeMultiplier={1.15} style={s.name}>{name}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
          <View style={s.actions}>
            <Pressable accessibilityRole="button" style={s.action} onPress={() => onChoose(null)}>
              <Text style={s.link}>恢复默认</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={s.action} onPress={onClose}>
              <Text style={s.link}>取消</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  art: { position: 'absolute', width: 40, height: 40 },
  ear: { position: 'absolute', top: 4, width: 15, height: 16, borderRadius: 2.5,
    borderWidth: 2.4, borderColor: ink, alignItems: 'center' },
  innerEar: { backgroundColor: '#EB9683', borderRadius: 2, width: 7, height: 8, marginTop: 1 },
  face: { position: 'absolute', top: 9, width: 40, height: 29.5, borderWidth: 2.4, borderColor: ink,
    borderRadius: 14, overflow: 'hidden' },
  blaze: { position: 'absolute', left: 5, top: 11, width: 25, height: 25, borderRadius: 5,
    transform: [{ rotate: '45deg' }] },
  shade: { flex: 1, backgroundColor: 'rgba(45,32,31,0.44)', alignItems: 'center', justifyContent: 'center' },
  panel: { maxWidth: 395, width: '91%', maxHeight: '86%', backgroundColor: '#FFF9ED',
    borderRadius: 24, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8 },
  title: { color: color.ink, fontSize: 20, textAlign: 'center', fontWeight: '600' },
  note: { color: color.muted, fontSize: 13, lineHeight: 19, marginVertical: 10, textAlign: 'center' },
  scroll: { flexShrink: 1 },
  choices: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '33.33%', padding: 3 },
  option: { borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingVertical: 6, gap: 3,
    backgroundColor: '#F3EAD9' },
  chosen: { backgroundColor: '#C9DDB9' },
  name: { color: color.ink, fontSize: 14 },
  actions: { flexDirection: 'row', justifyContent: 'space-evenly' },
  action: { minHeight: 46, paddingHorizontal: 10, justifyContent: 'center' },
  link: { fontSize: 15, fontWeight: '600', color: color.primary },
});
