import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CatMark } from './CatMarks';
import { catKey, ticketColor } from './collection';
import { MiniFront, SlotPhoto, useRoll } from './CollectionViews';
import { color, Layer, material } from './Materials';

import { move, range, useProgress } from './motion';

import { stackedLayout } from './walletLayout';
import { pocketCount, rollLanding } from './slotOrder';

// Printed on the album, independent of the card inside or the visible scroll window.
const sleeveColors = ['#FFEDB5', '#FFCCB9', '#FCDADD', '#D1E8F0', color.lip];

function FirstPocket({ active, onPick, automatic, width }) {
  return (
    <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="添加第一张纪念卡"
      accessibilityHint={automatic ? '拍照、从相册选择或导入透明 PNG' : '仅支持导入透明 PNG'}
      disabled={!active} onPress={onPick}>
      <View style={s.blank}>
        <View style={s.invitation}>
          <View style={s.plusRing}><Text style={s.plus} allowFontScaling={false}>＋</Text></View>
          <Text style={[s.first, { fontSize: Math.min(22, width * 0.085) }]}
            maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit>第一格，留给谁？</Text>
          <Text style={s.hint} maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit>
            {automatic ? '拍照或从相册选图' : '请导入透明 PNG'}
          </Text>
          <Text style={s.hint} maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit>
            {automatic ? '也可导入透明 PNG' : '暂不支持自动抠图'}
          </Text>
        </View>
      </View>
      <View style={s.firstLip} />
      <View style={s.private}>
        <Text style={s.privateText} maxFontSizeMultiplier={1.15}>仅保存在本机</Text>
      </View>
    </Pressable>
  );
}

// Keep the responder stable while a pointer crosses other pockets and React
// re-renders the selected row. Never transfer a gesture to another ticket.
function Handle({ testID, style, enabled, start, track, finish, children }) {
  const latest = useRef(null);
  latest.current = { enabled, start, track, finish };
  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => latest.current.enabled &&
      g.numberActiveTouches === 1 && Math.hypot(g.dx, g.dy) >= 6,
    onPanResponderGrant: (_, g) => latest.current.start(g),
    onPanResponderMove: (_, g) => latest.current.track(g),
    onPanResponderRelease: (_, g) => latest.current.finish(g),
    onPanResponderTerminate: (_, g) => latest.current.finish(g, true),
    onPanResponderTerminationRequest: () => true,
  }), []);
  return <View testID={testID} style={style} {...responder.panHandlers}>{children}</View>;
}

function Pocket({ ticket, uri, marks, index, size, selected, picked, active, carried, showAdd, last,
  onPick, onMark, onDrop, reveal, extract, motion, handle }) {
  const lift = useProgress(0);
  const raised = selected && !carried;
  useEffect(() => {
    if (motion.reduced) lift.setValue(raised ? 1 : 0);
    else return move(lift, raised ? 1 : 0, 155);
  }, [raised, motion.reduced, lift]);

  const { height } = size;
  const portraitWidth = Math.round(Math.min(size.width * 0.37, height * 1.14));
  const lip = height - 3;
  // Move the *hit area* with the exposed edge. A transformed child alone
  // can be painted over the preceding pocket but fail hit-testing there.
  const extra = raised ? 21 : 0;
  const liftBy = 21;
  const other = picked && !selected;
  const label = other ? '移至第' + (index + 1) + '格，已有卡片' :
    carried ? '插回第' + (index + 1) + '格' :
    selected ? '抽出第' + ticket.number + '号卡片' : ticket ? '露出第' + ticket.number + '号卡片' : '';
  const tap = () => other ? onDrop(index) : selected ? extract(index) : reveal(ticket);
  return (
    <View testID={ticket ? undefined : 'empty-pocket-' + (index + 1)}
      pointerEvents="box-none"
      style={[s.row, { top: index * height - (index ? extra : 0), height: height + extra,
        zIndex: 1 }]}>
      <Animated.View testID={'sleeve-' + (index + 1)} pointerEvents="none" style={[s.sleeve, {
        backgroundColor: sleeveColors[index % sleeveColors.length],
        top: index ? extra - 3 : height * 0.2, height: height + (last ? 10 : 40),
        transform: [{ translateY: range(lift, [0, 1], [0, index ? -liftBy : -12]) }, { rotate: '-2.4deg' }],
      }]}>
        {ticket && !carried && <View style={[s.medallion, { width: portraitWidth, height: portraitWidth }]} />}
        <Layer source={material.paper} style={s.grain} />
      </Animated.View>
      {ticket ? (
        <Handle style={[s.body, { height: (selected ? height : Math.max(44, lip)) + extra }]}
          enabled={active && selected && !carried} testID={'slot-' + ticket.number} {...handle(index, 'edge')}>
          <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!active}
            accessibilityHint={other ? '交换前需确认' : ticket.name + '，' + ticket.date + '。轻点选中再拖动，也可查看详情或选格'}
            onPress={tap} style={StyleSheet.absoluteFill}>
            {carried ? <Text style={s.returnText} maxFontSizeMultiplier={1.1}>放回原格</Text> :
              <Animated.View pointerEvents="none" style={[s.paper, { top: index ? extra : 0, height: height + 24,
                transform: [{ translateY: range(lift, [0, 1], [0, index ? -liftBy : -5]) }] }]}>
                <View style={[s.caption, { height: height - 4 }]}>
                  <View style={{ top: (index ? -4 : 7) + (height + 5) * 0.12 }}>
                    <SlotPhoto key={ticket.number} ticket={ticket} uri={uri} width={portraitWidth} height={height + 5} pocket />
                  </View>
                  <View style={[s.meta, index === 0 && { top: raised ? 0 : 14 }]}>
                    <Text style={[s.name, { fontSize: Math.min(26, Math.round(size.width * 0.073)) }]} numberOfLines={1}
                      adjustsFontSizeToFit maxFontSizeMultiplier={1.14}>{ticket.name}</Text>
                    <Text style={s.code} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.08}>
                      No. {String(catKey(ticket)).padStart(2,'0')}
                    </Text>
                  </View>
                </View>
                {raised && <Text style={[s.place, { left: portraitWidth + 9, top: height - (index ? 14 : 26) }]} numberOfLines={1} maxFontSizeMultiplier={1.1}>
                  {ticket.place}  ·  {ticket.date}
                </Text>}
              </Animated.View>}
          </Pressable>
        </Handle>
      ) : (picked || showAdd) && (
        <Pressable accessibilityRole="button" disabled={!active} style={s.empty}
          testID={picked ? undefined : 'add-pocket-' + (index + 1)}
          accessibilityLabel={picked ? '移至空格' + (index + 1) : '在空卡槽制卡'}
          onPress={() => picked ? onDrop(index) : onPick()}>
          <Text style={s.addText} maxFontSizeMultiplier={1.2}>{picked ? '放到这里' : '＋ 添加猫卡'}</Text>
        </Pressable>
      )}
      {ticket && !carried && (
        <Pressable testID={'tag-' + ticket.number} accessibilityRole="button"
          accessibilityLabel={'试选第' + ticket.number + '号卡的猫咪标签'}
          disabled={!active} onPress={() => onMark(ticket)}
          style={({ pressed }) => [s.tag, { top: height * (index ? 0.18 : 0.27), left: portraitWidth + 4 },
            pressed && { opacity: 0.6 }]}>
          {marks[catKey(ticket)] ? <CatMark id={marks[catKey(ticket)]} size={26} /> :
            <View style={s.accents}>{[-26, 9, 44].map((angle,i) =>
              <View key={angle} style={[s.stroke, { backgroundColor: ticketColor(ticket),
                top: i === 1 ? 1 : i === 2 ? 10 : 3, transform: [{ rotate: angle + 'deg' }] }]} />)}</View>}
        </Pressable>
      )}
    </View>
  );
}

const clamp = (a, v, b) => Math.max(a, Math.min(v, b));

export function WalletPockets({ layout, marks, album, onMark, positions, active, automatic, onPick, picked, select,
  onDrop, onHandling, motion, uriFor, onOpen }) {
  const { cards } = album;
  const { albumWidth, bookHeight, slots } = layout;
  const size = useMemo(() => stackedLayout({ albumWidth, bookHeight, slots }), [albumWidth, bookHeight, slots]);
  const capacity = pocketCount(cards.length, cards.filter(Boolean).length, slots);
  // A short roll should never scroll its last cat completely out of reach.
  const count = picked ? capacity : Math.min(capacity, slots + cards.length - 1);
  const roll = useRoll(positions, 'album', count, size.height, size.total);
  const inlay = useRef(null);
  const drag = useRef(null);
  const [free, setFree] = useState(null);
  const [holding, setHolding] = useState(false);
  const [hover, setHover] = useState(null);
  const x = useProgress(0);
  const y = useProgress(0);
  const origin = picked ? cards.findIndex(t => t?.number === picked.number) : -1;
  const floating = origin >= 0 && free === picked.number;
  const show = origin >= 0 && (floating || holding);
  const homeX = (size.width - size.cardWidth) / 2;
  const homeY = i => clamp(0, (i + 0.5) * size.height - roll.offset.current - size.cardHeight / 2, size.total - size.cardHeight);

  function reveal(ticket) {
    motion.pulse('lift');
    select(ticket);
  }
  function open(ticket) {
    motion.pulse('lift');
    const index = cards.indexOf(ticket);
    let done = false;
    const finish = origin => {
      if (done) return;
      done = true;
      clearTimeout(fallback);
      onOpen(ticket, origin);
    };
    const fallback = setTimeout(() => finish(), 120);
    inlay.current?.measureInWindow?.((left, top, width) => finish(width > 0 ? {
      x: left + width / 2, y: top + size.height * (index + 0.5) - roll.offset.current, width: floating ? size.cardWidth : size.height,
    } : undefined));
  }
  function extract(index) {
    if (floating) { setFree(null); select(null); return; }
    x.setValue(homeX); y.setValue(homeY(index));
    setFree(cards[index].number);
    motion.pulse('lift');
  }
  function start(from, kind, g) {
    if (!active || drag.current || !cards[from]) return;
    const ticket = cards[from];
    const d = { from, ticket, floating: kind === 'free',
      offset: roll.offset.current, home: homeY(from),
      x: size.width / 2, y: (from + 0.5) * size.height - roll.offset.current };
    drag.current = d;
    // The finger may be near either end of a long, loose card. Use the actual
    // touch in the wallet, not the centre of its artwork, as the drop point.
    inlay.current?.measureInWindow?.((left, top, width, height) => {
      if (drag.current !== d || !Number.isFinite(g.x0) || !Number.isFinite(g.y0) ||
          Math.abs(width - size.width) > 2 || Math.abs(height - size.total) > 2) return;
      d.x = g.x0 - left;
      d.y = g.y0 - top;
    });
    if (!d.floating) reveal(ticket);
    onHandling(true);
    setHolding(true);
    track(g);
  }
  function track(g) {
    const d = drag.current;
    if (!d) return;
    if (g.numberActiveTouches !== 1 || !Number.isFinite(g.dx) || !Number.isFinite(g.dy)) return finish(g, true);
    const point = rollLanding({ ...d, dx: g.dx, dy: g.dy }, size, roll.offset.current, count);
    // Dwell near an edge to reach an off-screen destination. A quick
    // release uses the current row. Never scroll the loose portrait itself.
    const py = d.y + g.dy;
    const direction = py >= 0 && py < 28 ? -1 : py <= size.total && py > size.total - 28 ? 1 : 0;
    d.last = { dx: g.dx, dy: g.dy, numberActiveTouches: 1 };
    if (direction !== d.direction) {
      clearTimeout(d.timer);
      d.direction = direction;
      if (direction) d.timer = setTimeout(function advance() {
        if (drag.current !== d) return;
        const next = clamp(0, roll.offset.current + direction * size.height / 6, roll.max);
        if (next === roll.offset.current) return;
        roll.scrollTo(next);
        track(d.last);
        d.timer = setTimeout(advance, 60);
      }, 340);
    }
    x.setValue(clamp(-8, homeX + g.dx, homeX * 2 + 8));
    y.setValue(clamp(-size.end - 12, d.home + g.dy, size.total - size.cardHeight + size.end + 12));
    setHover(point.action === 'move' ? point.row : point.action === 'cancel' ? null : d.from);
  }
  function finish(g, cancelled = false) {
    const d = drag.current;
    if (!d) return;
    clearTimeout(d.timer);
    drag.current = null;
    setHolding(false);
    setHover(null);
    onHandling(false);
    const result = cancelled || !active ? { action: 'cancel' } : rollLanding({ ...d, dx: g.dx, dy: g.dy }, size, roll.offset.current, count);
    if (result.action === 'pull') {
      x.setValue(homeX); y.setValue(homeY(d.from));
      setFree(d.ticket.number);
      return;
    }
    setFree(null);
    if (result.action === 'move') onDrop(result.row, d.ticket);
    else select(null);
  }
  function handle(index, kind) {
    return { start: g => start(index, kind, g), track, finish };
  }
  useEffect(() => {
    if (active && origin >= 0) return;
    if (drag.current) { clearTimeout(drag.current.timer); onHandling(false); }
    drag.current = null;
    setFree(null);
    setHolding(false);
    setHover(null);
  }, [active, origin, onHandling]);
  useEffect(() => {
    setFree(null);
    setHolding(false);
    setHover(null);
    return () => {
      if (drag.current) { clearTimeout(drag.current.timer); onHandling(false); }
      drag.current = null;
    };
  }, [size, onHandling]);
  const rows = Array.from({ length: Math.max(0, roll.end - roll.first) }, (_, i) => i + roll.first);
  if (origin >= 0 && !rows.includes(origin)) rows.push(origin);
  const hole = cards.indexOf(null);
  const nextPocket = hole < 0 ? cards.length : hole;
  const portrait = show && <MiniFront ticket={picked} uri={uriFor(picked)} width={size.cardWidth} />;
  const frame = [s.carry, { width: size.cardWidth, height: size.cardHeight,
    transform: [{ translateX: x }, { translateY: y }] }];
  return (
    <View ref={inlay} testID="slot-inlay" collapsable={false}
      style={[s.inlay, { left: 0, top: size.end, width: size.width, height: size.total }]}>
      {!cards.length && <View style={s.lining} pointerEvents="none" />}
      {cards.length ? (
        <ScrollView {...roll.props} style={StyleSheet.absoluteFill} scrollEnabled={active && !show}
          removeClippedSubviews={false} showsVerticalScrollIndicator={false}>
          <View style={{ height: size.height * count, overflow: 'hidden' }}>
            {rows.map(i => !picked && i >= cards.length && i !== nextPocket ? (
              // Keep the blank area scrollable. Only draw the extra drop targets during a move.
              <View key={i} testID={'empty-pocket-' + (i + 1)}
                style={[s.row, { top: i * size.height, height: size.height }]} />
            ) : (
              <Pocket key={i} index={i} ticket={cards[i]} marks={marks}
                uri={cards[i] ? uriFor(cards[i]) : null} selected={i === origin} picked={picked}
                size={size} active={active} carried={show && i === origin} motion={motion}
                last={!picked && i === cards.length}
                showAdd={i === nextPocket} onPick={onPick}
                onMark={ticket => { select(null); onMark(ticket); }} onDrop={onDrop}
                reveal={reveal} extract={extract} handle={handle} />
            ))}
          </View>
        </ScrollView>
      ) : <FirstPocket active={active} onPick={onPick} automatic={automatic} width={size.width} />}
      {!cards.length && <View pointerEvents="none" style={s.rim} />}
      {show && <Animated.View testID="portrait-in-hand" pointerEvents={floating ? 'auto' : 'none'} style={frame}>
        {floating ? (
          <Handle enabled={active} style={StyleSheet.absoluteFill} testID="carry-card" {...handle(origin, 'free')}>
            <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button"
              accessibilityLabel={'打开第' + picked.number + '号卡详情'} onPress={() => open(picked)}>
              {portrait}
            </Pressable>
          </Handle>
        ) : portrait}
      </Animated.View>}
      {holding && hover !== null && hover !== origin && (
        <View pointerEvents="none" style={[s.target, { top: clamp(0, hover * size.height - roll.offset.current, size.total - size.height), height: size.height },
          cards[hover] && s.occupied]}>
          <Text style={s.targetText} maxFontSizeMultiplier={1.1}>
            第 {hover + 1} 格 · {cards[hover] ? '松手确认交换' : '松手放入'}
          </Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  inlay: { position: 'absolute', zIndex: 0, overflow: 'hidden' },
  lining: { ...StyleSheet.absoluteFill, backgroundColor: color.lip, borderRadius: 19,
    backgroundImage: 'linear-gradient(105deg, #C4E661, #DCFA89 32%, #D7FA78 78%, #CBE96D)' },
  rim: { ...StyleSheet.absoluteFill, zIndex: 5, borderRadius: 19, borderWidth: 2.4, borderColor: color.ink,
    boxShadow: 'inset 2px 3px 5px rgba(47,55,15,0.17)' },
  row: { position: 'absolute', width: '100%' },
  body: { position: 'absolute', width: '100%', top: 0 },
  paper: { position: 'absolute', left: 0, right: 0 },
  caption: { paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, top: 3, paddingLeft: 32, paddingRight: 5 },
  tag: { position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  accents: { flexDirection: 'row', gap: 4, height: 34, transform: [{ rotate: '15deg' }] },
  stroke: { width: 4, height: 14, borderRadius: 4 },
  name: { flex: 1, fontWeight: '800', color: color.ink },
  place: { position: 'absolute', right: 12, textAlign: 'right', color: color.ink, fontWeight: '600', fontSize: 12 },
  sleeve: { position: 'absolute', left: 1, right: 5, overflow: 'hidden',
    borderWidth: 1.85, borderColor: color.ink, borderRadius: 25,
    boxShadow: '2px 2px 0px #38382E, 0px -3px 5px rgba(53,37,14,0.13), inset 0px 3px 0px rgba(255,255,255,0.40)' },
  medallion: { position: 'absolute', left: 12, top: 4, backgroundColor: 'rgba(255,253,239,0.55)', borderRadius: 100 },
  grain: { opacity: 0.24, mixBlendMode: 'multiply' },
  returnText: { textAlign: 'center', marginTop: 6, color: '#435635', fontSize: 14 },
  code: { maxWidth: '46%', fontSize: 14, fontWeight: '600', color: '#595548', fontVariant: ['tabular-nums'] },
  target: { position: 'absolute', zIndex: 25, width: '100%', borderWidth: 2, borderRadius: 6,
    borderColor: '#376650', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 3 },
  targetText: { color: '#FFFBEA', backgroundColor: '#435635', paddingHorizontal: 10,
    paddingVertical: 3, fontSize: 12, borderRadius: 9, overflow: 'hidden' },
  occupied: { borderColor: '#BC6B38' },
  empty: { ...StyleSheet.absoluteFill, top: '19%', bottom: '8%', alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 14, color: '#435635', fontWeight: '600' },
  carry: { position: 'absolute', left: 0, top: 0, zIndex: 20, shadowRadius: 8,
    shadowOffset: { width: 1, height: 5 }, shadowOpacity: 0.34, shadowColor: '#37241F' },
  blank: { position: 'absolute', top: '6%', left: '9%', width: '82%', height: '85%',
    backgroundColor: color.paper, borderRadius: 15, borderColor: color.ink, borderWidth: 1.5, transform: [{ rotate: '-3deg' }] },
  invitation: { position: 'absolute', top: '6%', height: '68%', left: '6%', right: '6%',
    justifyContent: 'center', alignItems: 'center' },
  plusRing: { width: 48, height: 48, borderRadius: 24, borderColor: 'black', borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  plus: { color: 'black', fontSize: 26, fontWeight: '300' },
  first: { color: color.ink, fontWeight: '600', marginBottom: 8 },
  hint: { fontSize: 13, lineHeight: 20, color: color.muted, textAlign: 'center' },
  firstLip: { position: 'absolute', left: -8, right: -8, top: '65%', height: '42%', backgroundColor: color.lip, transform: [{ rotate: '-3deg' }], borderTopWidth: 1.5, borderColor: color.ink },
  private: { position: 'absolute', top: '77%', bottom: '3%', width: '100%', alignItems: 'center', justifyContent: 'center' },
  privateText: { fontSize: 13, color: '#394936', letterSpacing: 2 },
});
