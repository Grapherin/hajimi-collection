import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { frameStyle, portraitAspect, stageAspect } from './framing';
import { move, range, useProgress } from './motion';
import { Layer, material, color } from './Materials';
import { catKey, ticketColor } from './collection';
import { ticketNumber } from './wallet';
import { CardReflection, useCardInspection } from './CardInspection';
import { spatialLayer } from './cardPose';
import { useLiveBack } from './LivePhotoBack';
export { color, Icon, Layer, material, Pin, serif } from './Materials';


export function Artwork({ uri, frame, crop, compact, review, tile, portrait = true, onReady, onFailure }) {
  const [failed, setFailed] = useState(null);
  const aspect = tile && portrait ? 0.846 : portrait ? portraitAspect : stageAspect;
  // The unadjusted small print uses the full safe bounds. Respect manual framing.
  const placement = frameStyle(frame, crop, aspect, !!tile);
  const large = parseFloat(placement.width) > 250 || parseFloat(placement.height) > 250;
  return (
    <View style={[s.stage, { aspectRatio: aspect }, review && s.review]}>
      {review && <Layer source={material.velvet} style={{ opacity: 0.36 }} />}
      {failed === uri ? (
        <Text style={s.missing}>{compact ? '缺图' : '暂时无法显示这张抠图'}</Text>
      ) : (
        <View style={[!compact && !large && s.subject, placement]}>
          {!compact && !large && !review && (
            <Image accessible={false} source={{ uri }} resizeMode="contain" fadeDuration={0}
              style={[s.layer, s.dieCut]} />
          )}
          <Image
            accessibilityLabel="猫咪抠图" source={{ uri }} resizeMode="contain" fadeDuration={0}
            onLoad={() => onReady?.(uri)}
            onError={() => { setFailed(uri); onFailure?.(uri); }}
            style={s.layer}
          />
        </View>
      )}
    </View>
  );
}

function Cut({ bottom = false, compact = false }) {
  const d = compact ? 45 : 38;
  return <View pointerEvents="none" style={[s.cut, compact && s.notch, { width: d, height: d, borderRadius: d / 2,
    alignSelf: 'center', [bottom ? 'bottom' : 'top']: -d / 2 }]} />;
}

export function Front({ ticket, uri, onReady, onFailure, pose, effects, compact, printWidth = 320 }) {
  const spatial = pose && spatialLayer(effects.spatial, ticket.number);
  const Reflection = effects?.Reflection ?? CardReflection;
  const image = <Artwork key={uri} uri={uri} crop={ticket.crop} frame={ticket.frame}
    portrait={!!ticket.portrait} tile={compact} onReady={onReady} onFailure={onFailure} />;
  const backgroundColor = ticketColor(ticket);
  return (
    <View style={[s.frame, { backgroundColor, borderColor: color.ink }, compact && s.small]}>
      <View pointerEvents="none" style={[s.sun, compact && s.miniSun]} />
      <Layer source={material.paper} style={s.printGrain} />
      <Cut compact={compact} />
      {!compact && (
        <View style={s.caption}>
          <Text adjustsFontSizeToFit maxFontSizeMultiplier={1.08} numberOfLines={1} style={s.name}>{ticket.name}</Text>
          <Text style={s.date} maxFontSizeMultiplier={1.13}>No. {ticketNumber(catKey(ticket))}</Text>
        </View>
      )}
      <View style={[s.illustration, compact && s.tileArt]}>
        {spatial ? <spatial.Renderer source={spatial.source} pose={pose} fallback={image} /> : image}
        {pose && <Reflection pose={pose} />}
      </View>
      {compact ? (
        <View style={s.miniStub}>
          <View style={s.perforation} />
          <Text allowFontScaling={false} style={s.miniName} numberOfLines={1} adjustsFontSizeToFit>{ticket.name}</Text>
          <Text allowFontScaling={false} style={[s.miniCode, { fontSize: Math.max(26, 12 * 320 / printWidth) }]}
            numberOfLines={1} adjustsFontSizeToFit>{printWidth < 136 ? '' : 'No. '}{String(catKey(ticket)).padStart(2, '0')}</Text>
        </View>
      ) : (
        <>
          <View style={s.stub}>
            <View style={{ flex: 1 }}>
              <Text style={s.meta} maxFontSizeMultiplier={1.12}>相遇地点</Text>
              <Text style={s.info} maxFontSizeMultiplier={1.1} adjustsFontSizeToFit numberOfLines={1}>{ticket.place}</Text>
            </View>
            <View style={s.bar} />
            <View style={{ flex: 1 }}>
              <Text style={s.meta} maxFontSizeMultiplier={1.12}>{ticket.catId ? '本次相遇' : '初次相遇'}</Text>
              <Text style={s.info} maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>{ticket.date.slice(5).replace('-', '.')}</Text>
            </View>
          </View>
          <Cut bottom />
        </>
      )}
    </View>
  );
}

function Reverse({ ticket, uri, visits, scene, onVisit, onLocation }) {
  const records = visits?.length ? visits : [ticket];
  const other = records.find(t => t.number !== ticket.number);
  const rows = other ? records.filter(t => t.number === ticket.number || t.number === other.number) : [ticket];
  return (
    <View style={[s.frame, { borderColor: ticketColor(ticket), backgroundColor: color.paper }]}>
      <View style={s.sceneHead}>
        <Text style={s.sceneName} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1}>{ticket.name}</Text>
        <Text style={s.date} maxFontSizeMultiplier={1.1}>{records.length} 次相遇</Text>
      </View>
      <View style={[s.print, !scene && { backgroundColor: ticketColor(ticket) }]}>
        {scene || <View style={{ width: '51%' }}>
          <Artwork compact uri={uri} frame={ticket.frame} crop={ticket.crop} portrait={!!ticket.portrait} />
        </View>}
      </View>
      <View style={s.sceneNote}>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.05} style={s.sceneStory}>
          {ticket.note || '这次相遇，留在了照片里。'}
        </Text>
      </View>
      <View style={s.times}>
        {rows.map(t => (
          <Pressable key={t.number} accessibilityRole="button" disabled={!onVisit || t === ticket}
            onPress={() => onVisit(t)} style={[s.time, t.number === ticket.number && s.chosen]}>
            <View style={[s.dot, t === ticket && { backgroundColor: ticketColor(ticket), borderColor: color.ink }]} />
            <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.08}
              style={[s.timeText, t === ticket && s.activeTime]}>
              {t.date.slice(5).replace('-', '.')}　{t.time ?? '—'}　{t.place}
            </Text>
          </Pressable>
        ))}
        {onLocation && <Pressable accessibilityRole="button" style={s.location} onPress={onLocation}>
          <Text numberOfLines={1} style={s.link} maxFontSizeMultiplier={1.1}>查看相遇地点  →</Text>
        </Pressable>}
      </View>
      <Cut /><Cut bottom />
    </View>
  );
}

// The two paper faces turn independently, with a hard visibility switch edge-on.
export function Ticket({ ticket, uri, motion, previous, onReady, onFailure, disabled, origin, effects, draft, covered, visits, onVisit, onLocation, initialBack = false }) {
  const [back, setBack] = useState(initialBack);
  const [settled, setSettled] = useState(initialBack);
  const turn = useProgress(initialBack ? 1 : 0);
  const draw = useProgress(origin ? 0 : 1);
  const lock = useRef(false);
  const [offset, setOffset] = useState(null);
  const anchor = useRef(null);
  const { reduced, pulse, cancel } = motion;
  const live = useLiveBack(draft ? null : ticket.number, back && settled && !covered, reduced);
  const pose = useCardInspection(!!effects && !disabled && !reduced, lock);
  useEffect(() => () => { turn.stopAnimation(); draw.stopAnimation(); cancel(); }, [turn, draw, cancel]);

  function measure() {
    if (!origin || offset) return;
    anchor.current?.measureInWindow?.((x, y, w, h) => {
      if (!w || !h) return;
      setOffset({ x: origin.x - x - w / 2, y: origin.y - y - h / 2, scale: origin.width / (w || 1) });
    });
  }
  useEffect(() => {
    if (!origin) return;
    if (offset || reduced) return move(draw, 1, reduced ? 90 : 210);
    // An unavailable native measure must never leave the detail invisible.
    const timer = setTimeout(() => setOffset({ x: 0, y: 16, scale: 0.94 }), 120);
    return () => clearTimeout(timer);
  }, [offset, origin, reduced, draw]);

  function flip() {
    if (disabled || lock.current) return;
    pose?.reset();
    lock.current = true;
    pulse('flip', 110);
    setSettled(false);
    setBack(!back);
    move(turn, back ? 0 : 1, reduced ? 80 : 300, () => {
      lock.current = false;
      setSettled(!back);
    });
  }
  function faceStyle(reverse) {
    const opacity = range(turn, reduced ? [0, 1] : [0.498, 0.502], reverse ? [0, 1] : [1, 0]);
    if (reduced) return { opacity };
    return { opacity, transform: [
      { perspective: 1050 }, { rotateY: range(turn, [0, 1], reverse ? ['-180deg', '0deg'] : ['0deg', '180deg']) },
    ] };
  }
  const flipLabel = back ? '翻到正面' : '翻到背面';
  const longStory = ticket.name.length > 7 || ticket.place.length > 10 ||
    ticket.note.length > 18 || ticket.note.includes('\n');
  const entry = offset && !reduced ? [
    { translateX: range(draw, [0, 1], [offset.x, 0]) },
    { translateY: range(draw, [0, 1], [offset.y, 0]) },
    { scale: range(draw, [0, 1], [offset.scale, 1]) },
  ] : [];
  return (
    <View>
      <View ref={anchor} testID="ticket-anchor" collapsable={false} style={s.ticket} onLayout={measure}>
        <Animated.View {...pose?.handlers}
          style={[StyleSheet.absoluteFill, { transform: pose ? [...entry, ...pose.transform] : entry, opacity: draw }]}>
          <Pressable accessible={false} style={StyleSheet.absoluteFill}
            onPress={() => { if (!pose?.suppressTap()) flip(); }} disabled={disabled}>
            <Animated.View pointerEvents={back ? 'none' : 'auto'} accessibilityElementsHidden={back} importantForAccessibility={back ? 'no-hide-descendants' : 'auto'}
              style={[s.face, faceStyle(false)]}>
              <Front ticket={ticket} uri={uri} onReady={onReady} onFailure={onFailure} pose={pose} effects={effects} />
            </Animated.View>
            <Animated.View pointerEvents={!back ? 'none' : 'auto'} accessibilityElementsHidden={!back} importantForAccessibility={!back ? 'no-hide-descendants' : 'auto'}
              style={[s.face, faceStyle(true)]}>
              <Reverse ticket={ticket} uri={uri} visits={draft ? null : visits} onVisit={onVisit} onLocation={onLocation} scene={live.scene} />
            </Animated.View>
          </Pressable>
        </Animated.View>
      </View>
      <Pressable accessibilityRole="button" disabled={disabled} onPress={flip} style={s.flip}>
        <Text style={s.flipArrow}>⇄</Text><Text style={s.flipText}>{flipLabel}</Text>
      </Pressable>
      {back && (longStory || previous) && (
        <View style={s.transcript}>
          {longStory && <Text style={s.transcriptTitle}>{ticket.name}  ·  {ticket.place}</Text>}
          {longStory && !!ticket.note && <Text style={s.transcriptBody}>{ticket.note}</Text>}
          {previous && <Text style={s.transcriptBody}>上次见到它在{previous.place}。</Text>}
        </View>
      )}
      {back && !!effects && !covered && live.tools}
      {pose && !back && <Text style={s.dragHint}>左右拖动卡片，松手回正</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, borderRadius: 21, overflow: 'hidden', borderWidth: 2 },
  small: { borderRadius: 28, borderWidth: 3.2 },
  sun: { position: 'absolute', left: '11%', width: '78%', aspectRatio: 1, top: '23%',
    borderRadius: 200, backgroundColor: 'rgba(255,250,233,0.34)' },
  miniSun: { left: '8%', width: '84%', top: '15%' },
  printGrain: { opacity: 0.24, mixBlendMode: 'multiply' },
  notch: { borderWidth: 3.2, zIndex: 2 },
  cut: { position: 'absolute', backgroundColor: color.paper, borderWidth: 2, borderColor: color.ink },
  caption: { position: 'absolute', top: '4%', height: '13%', left: '5%', right: '5%',
    flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, fontSize: 37, fontWeight: '800', letterSpacing: 0.5, color: color.ink },
  date: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'], color: color.ink },
  illustration: { position: 'absolute', left: '3%', top: '17%', width: '94%', height: '61%',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tileArt: { left: '3%', width: '94%', top: '7.5%', height: '72%' },
  stub: { position: 'absolute', left: 0, right: 0, top: '78%', bottom: 0, flexDirection: 'row',
    paddingHorizontal: '6%', paddingBottom: '3%', alignItems: 'center', gap: 14, backgroundColor: color.paper,
    borderTopWidth: 1.6, borderColor: color.ink, borderStyle: 'dashed' },
  meta: { fontSize: 13, fontWeight: '500', color: color.muted, letterSpacing: 0.6 },
  info: { fontSize: 24, fontWeight: '800', color: color.ink, marginTop: 3 },
  bar: { width: 1, height: '59%', backgroundColor: color.line },
  miniStub: { position: 'absolute', top: '80.5%', left: 0, bottom: 0, right: 0,
    backgroundColor: color.paper, paddingTop: 3,
    paddingHorizontal: '8%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  perforation: { position: 'absolute', top: 0, left: '3%', right: '3%', borderColor: '#625E50',
    borderTopWidth: 2.6, borderStyle: 'dashed' },
  miniName: { fontSize: 38, color: color.ink, fontWeight: '800', flexShrink: 1 },
  miniCode: { color: color.muted, fontWeight: '600', maxWidth: '46%', fontVariant: ['tabular-nums'] },
  sceneHead: { position: 'absolute', top: '4%', height: '11%', left: '5%', right: '5%',
    flexDirection: 'row', alignItems: 'center', gap: 8 },
  sceneName: { color: color.ink, fontSize: 30, fontWeight: '900', flex: 1 },
  print: { position: 'absolute', top: '16%', left: '5%', right: '5%', height: '39%',
    justifyContent: 'center', alignItems: 'center', backgroundColor: '#F3EDD9', borderRadius: 12, overflow: 'hidden' },
  sceneNote: { position: 'absolute', left: '6%', right: '6%', top: '55%', height: '12%',
    justifyContent: 'center', borderBottomWidth: 1, borderStyle: 'dashed', borderColor: color.ink, overflow: 'hidden' },
  sceneStory: { color: color.ink, fontWeight: '600', fontSize: 16, lineHeight: 20 },
  times: { position: 'absolute', left: '5%', right: '5%', top: '68%', bottom: '3%' },
  time: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 9, borderRadius: 9 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: '#969383' },
  timeText: { flex: 1, fontSize: 15, color: color.muted, fontWeight: '500', fontVariant: ['tabular-nums'] },
  activeTime: { color: color.ink, fontWeight: '700' },
  chosen: { backgroundColor: '#F2EEDD' },
  location: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  link: { color: color.spark, fontWeight: '800', fontSize: 16 },
  dragHint: { textAlign: 'center', color: color.muted, fontSize: 13, paddingBottom: 5 },
  layer: { position: 'absolute', width: '100%', height: '100%', left: 0, top: 0 },
  stage: { width: '100%', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  review: { backgroundColor: '#D9F98A', borderRadius: 14, width: '72%', alignSelf: 'center' },
  subject: { shadowColor: '#392132', shadowOpacity: 0.17, shadowRadius: 4, shadowOffset: { width: 1, height: 4 } },
  dieCut: { tintColor: '#FFFDF8', transform: [{ scale: 1.005 }] },
  missing: { color: color.ink, fontSize: 13 },
  ticket: { width: '98%', alignSelf: 'center', aspectRatio: 0.665, maxWidth: 370 },
  face: { ...StyleSheet.absoluteFill, backfaceVisibility: 'hidden' },
  flip: { backgroundColor: color.ink, borderRadius: 25, minHeight: 46, flexDirection: 'row', paddingHorizontal: 32,
    alignItems: 'center', justifyContent: 'center', alignSelf: 'center', gap: 10, marginVertical: 11 },
  flipArrow: { fontSize: 25, color: color.paper },
  flipText: { fontSize: 17, fontWeight: '800', color: color.paper },
  transcript: { padding: 16, gap: 8 },
  transcriptTitle: { fontSize: 17, fontWeight: '700', color: color.ink },
  transcriptBody: { color: color.ink, fontSize: 16, lineHeight: 24 },
});
