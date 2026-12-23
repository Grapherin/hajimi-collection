import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { color, Layer, material } from './Materials';
import { coverWindow, validCrop } from './framing';
import { coverTicket } from './walletLayout';

// Leave a little paper below the portrait. The pocket hides only the decorative
// copy, never the card photo. User placement is stored on the full artwork area.
export function CoverCat({ ticket, uriFor, size, onFailure, peek = 0 }) {
  const [image, setImage] = useState(null);
  const frame = coverWindow(ticket.crop, image, size, peek);
  return (
    <View style={{ width: size, height: size }}>
      <Image source={{ uri: uriFor(ticket) }} accessible={false} fadeDuration={0} resizeMode="contain"
        style={[{ position: 'absolute' }, frame]} onError={onFailure}
        onLoad={({ nativeEvent: { source } }) => {
          if (!validCrop(ticket.crop) && source?.width && source.height &&
            (source.width !== image?.width || source.height !== image?.height)) {
            setImage({ width: source.width, height: source.height });
          }
        }} />
    </View>
  );
}

export function PaperPocket({ height }) {
  return (
    <View pointerEvents="none" testID="cover-pocket" style={[s.pocket, { height: height + 26 }]}>
      <Layer source={material.paper} style={s.grain} />
      <View style={s.seam} />
      <View style={s.tab}>
        <View style={s.pad} />
        {[-1, 0, 1].map(i => <View key={i} style={[s.toe, {
          top: i ? 9 : 6, left: 14 + 7 * i, transform: [{ rotate: (i * 25) + 'deg' }],
        }]} />)}
      </View>
    </View>
  );
}

// Two separate touch targets on one perforated ticket. Keep the decorative
// cuts out of the responder chain so a horizontal swipe still turns the cover.
export function CoverTicket({ width, depth, disabled, decorate, open }) {
  const { height, inset, bottom, compact } = coverTicket(width, depth);
  return (
    <View testID="cover-footer" style={[s.ticket, { height, bottom, left: inset, right: inset }]}>
      <View style={s.print}>
        <Layer source={material.paper} style={s.grain} />
        <Pressable accessibilityRole="button" accessibilityLabel="布置封面" disabled={disabled}
          onPress={decorate} style={({ pressed }) => [s.action, s.edit, pressed && s.pressed]}>
          <View pointerEvents="none" style={s.pencil}>
            <View style={s.lead} />
            <View style={s.eraser} />
          </View>
          <Text style={[s.label, compact && { fontSize: 14 }]} adjustsFontSizeToFit
            numberOfLines={1} maxFontSizeMultiplier={1.15}>布置封面</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="打开钱包" disabled={disabled}
          onPress={open} style={({ pressed }) => [s.action, s.open, pressed && s.pressed]}>
          <Text style={[s.label, s.title, compact && { fontSize: 17 }]} adjustsFontSizeToFit
            numberOfLines={1} maxFontSizeMultiplier={1.15}>打开钱包</Text>
          <View pointerEvents="none" style={[s.disc, compact && { width: 31, height: 31 }]}>
            <View style={s.shaft} />
            <View style={s.point} />
          </View>
        </Pressable>
      </View>
      <View pointerEvents="none" style={s.perforation}>
        <View style={s.cut} />
        <View style={s.tear}>
          {Array.from({ length: 7 }, (_, i) => <View key={i} style={s.dash} />)}
        </View>
        <View style={[s.cut, s.lowerCut]} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pocket: { position: 'absolute', bottom: -26, left: -12, right: -12, overflow: 'hidden',
    backgroundColor: color.lip, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderTopColor: color.ink, borderTopWidth: 2.5, transform: [{ rotate: '-3.7deg' }],
    boxShadow: '0px -4px 8px rgba(47,42,22,0.20), inset 0px 4px 0px #E7F7B5' },
  seam: { position: 'absolute', top: 11, left: 16, right: 16, height: 1,
    borderTopColor: '#718846', borderTopWidth: 1.5, borderStyle: 'dashed' },
  tab: { position: 'absolute', alignSelf: 'center', top: -2, width: 37, height: 31,
    borderRadius: 5, backgroundColor: '#F65C3A', borderWidth: 2, borderColor: color.ink,
    boxShadow: '0px 2px 0px rgba(65,60,25,0.22)' },
  pad: { position: 'absolute', top: 14, left: 10, width: 13, height: 9, borderRadius: 6, backgroundColor: color.paper },
  toe: { position: 'absolute', width: 5, height: 6, borderRadius: 3, backgroundColor: color.paper },
  grain: { opacity: 0.24, mixBlendMode: 'multiply' },
  ticket: { position: 'absolute', zIndex: 1004, borderRadius: 14, backgroundColor: color.ink,
    boxShadow: '1px 3px 0px #25251F, 1px 6px 6px rgba(54,68,22,0.14)' },
  print: { flex: 1, flexDirection: 'row', borderRadius: 14, borderWidth: 2,
    overflow: 'hidden', backgroundColor: color.paper, borderColor: color.ink },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 6 },
  edit: { width: '42%' },
  open: { flex: 1, gap: 12 },
  pressed: { backgroundColor: '#FCE7A0' },
  label: { fontSize: 16, fontWeight: '600', color: color.ink, flexShrink: 1 },
  title: { fontSize: 20, fontWeight: '800', letterSpacing: 0.5 },
  pencil: { height: 8, width: 19, borderWidth: 1.8, borderColor: color.ink,
    backgroundColor: '#FFD555', borderRadius: 2, transform: [{ rotate: '-45deg' }] },
  eraser: { width: 4, height: '100%', backgroundColor: '#F65C3A', alignSelf: 'flex-end', borderLeftWidth: 1.5, borderLeftColor: color.ink },
  lead: { position: 'absolute', height: 6, width: 6, left: -4, top: -1,
    transform: [{ rotate: '45deg' }], backgroundColor: color.ink },
  disc: { width: 38, height: 38, borderRadius: 22, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  shaft: { width: 17, height: 2.5, backgroundColor: color.paper, borderRadius: 2 },
  point: { position: 'absolute', width: 11, height: 11, borderColor: color.paper, borderRightWidth: 2.5,
    borderTopWidth: 2.5, transform: [{ translateX: 2 }, { rotate: '45deg' }] },
  perforation: { position: 'absolute', top: -1, bottom: -3, left: '42%', marginLeft: -9, width: 18, alignItems: 'center' },
  tear: { flex: 1, alignItems: 'center', justifyContent: 'space-evenly' },
  dash: { height: 3, width: 1.5, borderRadius: 1, backgroundColor: '#918C75' },
  cut: { width: 18, height: 10, borderWidth: 2, borderTopWidth: 0, borderBottomLeftRadius: 9, borderBottomRightRadius: 9,
    borderColor: color.ink, backgroundColor: color.lip },
  lowerCut: { height: 12, transform: [{ rotate: '180deg' }] },
});
