import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Image, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Front, color } from './Ticket';
import { Icon, walletFinish } from './Materials';
import { gridTarget, ticketRatio } from './walletLayout';
import { headWindow, validCrop, validFocus } from './framing';
import { useProgress } from './motion';
import { CatMark } from './CatMarks';

export const pages = ['卡册', '猫卡', '收藏', '地图'];

export function CollectionBar({ cover, page, shellWidth, shortCover, onChange, onSettings, onBadges, disabled, sorting, onSort, count }) {
  return (
    <>
      <View style={[s.header, cover && !shortCover && { height: 51 }]}>
        <View style={s.bookTitle} accessible accessibilityRole="header" accessibilityLabel="相遇录">
          <Image source={require('../assets/meow/ink-title.png')} accessible={false} resizeMode="contain" fadeDuration={0}
            style={{ width: Math.min(shellWidth * (cover ? 0.47 : 0.365), shellWidth - (page === 1 ? 176 : 136)),
              height: cover && !shortCover ? 56 : 44 }} />
        </View>
        {page === 1 && <Pressable style={s.side} onPress={onSort} disabled={disabled} accessibilityRole="button">
          <Text maxFontSizeMultiplier={1.1} style={s.link}>{sorting ? '完成' : '整理'}</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel="设置" disabled={disabled} onPress={onSettings} style={s.side}>
          <Icon name="gear" size={30} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="徽章" disabled={disabled} onPress={onBadges} style={s.side}>
          <Icon name="award" size={30} />
        </Pressable>
      </View>
      {cover ? <Text style={[s.count, shortCover && { marginTop: 5, fontSize: 17 }]} maxFontSizeMultiplier={1.14}
        numberOfLines={1} adjustsFontSizeToFit>{count}</Text> :
        <View style={s.tabs}>
          {pages.map((label, index) => (
            <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: index === page }}
              disabled={disabled || sorting} onPress={() => onChange(index)} style={[s.tab, sorting && page !== index && s.dim]}>
              {index === page && <View pointerEvents="none" style={s.current} />}
              <Text maxFontSizeMultiplier={1.15} style={[s.tabName, index === page && s.selectedTab]}>{label}</Text>
            </Pressable>
          ))}
        </View>}
    </>
  );
}

// Shared by the grid and loose card. Use the same face and aspect ratio as
// details and scale both axes together, without changing the stored photo.
export function MiniFront({ ticket, uri, width, compact = false }) {
  const inset = (width - 320) / 2;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 320, height: 320 / ticketRatio,
      left: inset, top: inset / ticketRatio, transform: [{ scale: width / 320 }] }}>
      <Front ticket={ticket} uri={uri} compact={compact} printWidth={width} />
    </View>
  );
}

// Keep independent fractional row positions in the mounted App, not in any
// saved ticket. Only mount a small band of rows around the visible leather.
export function useRoll(positions, id, count, stride, viewport) {
  const max = Math.max(0, count * stride - viewport);
  const clamp = value => Math.max(0, Math.min(max, value));
  const ref = useRef(null);
  const offset = useRef(clamp(positions[id] * stride));
  const span = Math.ceil(viewport / stride);
  const [block, setBlock] = useState(() => Math.floor(offset.current / (span * stride)));
  const first = Math.max(0, (block - 1) * span);
  const end = Math.min(count, (block + 3) * span);
  function remember(y) {
    offset.current = clamp(y);
    positions[id] = offset.current / stride;
    const band = Math.floor(positions[id] / span);
    if (band !== block) setBlock(band);
  }
  function scrollTo(y) {
    remember(y);
    ref.current?.scrollTo?.({ y: offset.current, animated: false });
  }
  const initial = useRef({ x: 0, y: offset.current });
  return {
    first, end, offset, scrollTo, max,
    props: {
      ref, testID: id + '-roll', nestedScrollEnabled: true, directionalLockEnabled: true,
      bounces: false, scrollEventThrottle: 16, contentInsetAdjustmentBehavior: 'never',
      contentOffset: initial.current, onContentSizeChange: () => scrollTo(positions[id] * stride),
      onScroll: e => remember(e.nativeEvent.contentOffset.y),
    },
  };
}

function Tile({ index, left, top, ticket, size, uri, selected, lifted, enabled, disabled, target,
  onTap, onHold, start, track, finish, lockScroll, choosing }) {
  const latest = useRef(null);
  latest.current = { enabled, start, track, finish };
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => latest.current.enabled && g.numberActiveTouches === 1 &&
      Math.hypot(g.dx, g.dy) >= 6,
    onPanResponderGrant: (_, g) => latest.current.start(g),
    onPanResponderMove: (_, g) => latest.current.track(g),
    onPanResponderRelease: (_, g) => latest.current.finish(g),
    onPanResponderTerminate: () => latest.current.finish(null),
    onPanResponderTerminationRequest: () => false,
  }), []);
  return (
    <View testID={ticket ? 'tile-' + ticket.number : undefined} {...pan.panHandlers}
      onTouchStart={enabled ? () => lockScroll(true) : undefined}
      onTouchEnd={() => lockScroll(false)} onTouchCancel={() => lockScroll(false)}
      style={[{ width: size.width, height: size.height, position: 'absolute', left, top },
        ticket && !lifted && s.tileShadow]}>
      <Pressable testID={ticket ? 'grid-' + ticket.number : 'gap-' + index} accessibilityRole="button"
        accessibilityState={{ selected }} accessibilityLabel={ticket ?
          '第' + ticket.number + '号猫卡，' + ticket.name + '，' + ticket.date : '网格空位' + (index + 1)}
        accessibilityHint={selected ? '拖到目标位置，或轻点取消选择' : choosing ? '轻点选择目标位置' :
          enabled ? '直接拖动，或轻点选中后再点目标位置' : '轻点看详情，长按拖动。也可点整理后依次点两张卡'}
        disabled={disabled} onPress={onTap} onLongPress={onHold} delayLongPress={330}
        style={({ pressed }) => [StyleSheet.absoluteFill, s.item, pressed && s.pressed]}>
        {ticket && !lifted && <MiniFront compact ticket={ticket} uri={uri} width={size.width} />}
        {(!ticket || selected || target) && <View pointerEvents="none"
          style={[StyleSheet.absoluteFill, s.outline, (selected || target) && s.highlight]} />}
      </Pressable>
    </View>
  );
}

export function CardGrid({ size, tickets, positions, onOpen, uriFor, disabled, picked, select,
  onDrop, sorting, onHandling, armed }) {
  const { columns, width, height, gap } = size;
  const stride = height + gap;
  const rows = Math.ceil(tickets.length / columns);
  const viewport = rows === 2 ? Math.min(size.viewport, rows * stride) : size.viewport;
  const roll = useRoll(positions, 'grid', rows, stride, viewport);
  const area = useRef(null);
  const drag = useRef(null);
  const [target, setTarget] = useState(null);
  const [moving, setMoving] = useState(false);
  // Reserve a draggable tile before the native scroll view starts panning.
  // Leave the gaps and unselected destinations available for scrolling.
  const [reserved, lockScroll] = useState(false);
  const x = useProgress(0), y = useProgress(0);
  const source = picked ? tickets.indexOf(picked) : -1;
  const left = i => (i % columns) * (width + gap);
  const top = i => Math.floor(i / columns) * stride + gap / 2;
  // Window coordinates match the destination ticket, even inside a scrolled grid.
  const opening = useRef(null);
  useEffect(() => () => {
    clearTimeout(opening.current);
    opening.current = null;
  }, [disabled, sorting]);
  function openTile(ticket, i) {
    if (opening.current !== null || disabled || sorting) return;
    const finish = origin => {
      if (opening.current !== timer) return;
      clearTimeout(timer);
      opening.current = null;
      onOpen(ticket, origin);
    };
    const timer = setTimeout(() => finish(), 120);
    opening.current = timer;
    area.current?.measureInWindow?.((x0, y0, w, h) => {
      if (!Number.isFinite(x0 + y0 + w + h) || w <= 0 || h <= 0) return finish();
      finish({ x: x0 + left(i) + width / 2, y: y0 + top(i) - roll.offset.current + height / 2, width });
    });
  }
  function start(i, g) {
    if (drag.current || !tickets[i] || disabled) return;
    const d = { i, ticket: tickets[i], x: left(i), y: top(i) - roll.offset.current };
    d.fingerX = d.x + width / 2;
    d.fingerY = d.y + height / 2;
    drag.current = d;
    area.current?.measureInWindow?.((a, b, w, h) => {
      if (drag.current !== d || !Number.isFinite(g.x0) || !Number.isFinite(g.y0) ||
          Math.abs(w - columns * width - gap) > 2 || Math.abs(h - viewport) > 2) return;
      d.fingerX = g.x0 - a;
      d.fingerY = g.y0 - b;
    });
    armed.current = false;
    select(d.ticket);
    onHandling(true);
    setMoving(true);
    track(g);
  }
  function hit(d, g) {
    return gridTarget(size, tickets.length, d.fingerX + g.dx, d.fingerY + g.dy, roll.offset.current);
  }
  function track(g) {
    const d = drag.current;
    if (!d) return;
    if (g.numberActiveTouches !== 1 || !Number.isFinite(g.dx + g.dy)) return finish(null);
    x.setValue(d.x + g.dx); y.setValue(d.y + g.dy);
    setTarget(hit(d, g));
    const py = d.fingerY + g.dy;
    const dir = py >= 0 && py < 30 ? -1 : py <= viewport && py > viewport - 30 ? 1 : 0;
    d.last = { dx: g.dx, dy: g.dy };
    if (dir === d.dir) return;
    d.dir = dir;
    clearTimeout(d.timer);
    if (dir) d.timer = setTimeout(function advance() {
      if (drag.current !== d) return;
      const pos = roll.offset.current;
      roll.scrollTo(pos + dir * 12);
      if (pos === roll.offset.current) return;
      setTarget(hit(d, d.last));
      d.timer = setTimeout(advance, 50);
    }, 340);
  }
  function finish(g) {
    const d = drag.current;
    if (!d) return;
    clearTimeout(d.timer);
    drag.current = null;
    lockScroll(false);
    setMoving(false);setTarget(null);onHandling(false);
    const at = g && !disabled ? hit(d, g) : null;
    if (at !== null && at !== d.i) onDrop(at, d.ticket);
    else select(null);
  }
  useEffect(() => {
    if (!picked) armed.current = false;
    if (disabled || (!sorting && !picked)) lockScroll(false);
    if (!picked || disabled) finish(null);
  }, [picked, disabled, armed, sorting]);
  useEffect(() => () => {
    armed.current = false;
    if (drag.current) { clearTimeout(drag.current.timer); drag.current = null; onHandling(false); }
  }, [armed, onHandling]);
  if (!tickets.length) return (
    <View style={s.body}>
      <View style={s.empty}>
        <CatMark size={48} />
        <Text style={s.title}>第一张猫卡，留给谁？</Text>
        <Text style={s.note}>记录相遇后，在这里看完整猫卡。{'\n'}也可以切到卡册，亲手整理它们。</Text>
      </View>
    </View>
  );
  const indexes = Array.from({length: Math.max(0, Math.min(tickets.length, roll.end * columns) - roll.first * columns)},
    (_, i) => roll.first * columns + i);
  if (source >= 0 && !indexes.includes(source)) indexes.push(source);
  return (
    <View style={[s.grid, { height: viewport, width: columns * width + gap,
      top: 4 + Math.min(16, (size.viewport - viewport) / 2) }]} testID="grid-area" ref={area} collapsable={false}>
      <ScrollView {...roll.props} style={StyleSheet.absoluteFill} scrollEnabled={!disabled && !moving && !reserved}>
        <View style={{ height: Math.max(viewport, rows * stride) }}>
          {indexes.map(i => {
            const ticket = tickets[i];
            return <Tile key={ticket?.number ?? 'empty-' + i} index={i} left={left(i)} top={top(i)}
              ticket={ticket} size={size} uri={ticket && uriFor(ticket)} selected={source === i} target={target === i}
              lifted={moving && source === i} disabled={disabled || (!ticket && !picked)}
              enabled={!disabled && !!ticket && (picked ? source === i : sorting)}
              lockScroll={lockScroll} choosing={!!picked}
              onHold={ticket && !picked && !sorting ? () => { armed.current = true; lockScroll(true); select(ticket); } : undefined}
              onTap={() => {
                if (source === i) select(null);
                else if (picked) onDrop(i, picked);
                else if (sorting) select(ticket);
                else openTile(ticket, i);
              }}
              start={g => start(i, g)} track={track} finish={finish} />;
          })}
        </View>
      </ScrollView>
      {moving && picked && (
        <Animated.View testID="grid-in-hand" pointerEvents="none" style={[s.item, { position: 'absolute',
          width, height, left: 0, top: 0, transform: [{ translateX: x }, { translateY: y }] }]}>
          <MiniFront ticket={picked} uri={uriFor(picked)} width={width} />
        </Animated.View>
      )}
    </View>
  );
}

const focusKey = ticket => '@meow-pass/head-v1/' + ticket.number;

function useHead(ticket) {
  const [focus, setFocus] = useState(null);
  const [ready, setReady] = useState(false);
  const [image, setImage] = useState(() => validCrop(ticket.crop) ?
    { width: ticket.crop[0], height: ticket.crop[1] } : { width: 1, height: 1 });
  useEffect(() => {
    let current = true;
    AsyncStorage.getItem(focusKey(ticket)).then(raw => {
      const value = raw === null ? null : JSON.parse(raw);
      if (current && (value === null || validFocus(value))) {
        setFocus(value);
        setReady(true);
      }
    }).catch(() => {}); // Unknown versions or broken storage stay untouched.
    return () => { current = false; };
  }, [ticket.number]);
  function loaded({ nativeEvent: { source } }) {
    if (validCrop(ticket.crop) || !source?.width || !source.height) return;
    if (source.width !== image.width || source.height !== image.height) {
      setImage({ width: source.width, height: source.height });
    }
  }
  return { image, focus, setFocus, ready, loaded };
}

function HeadImage({ uri, ticket, width, height, state, pocket = false, round = false }) {
  const [failed, setFailed] = useState(false);
  const { style } = headWindow(ticket.crop, state.image, state.focus, width, height, round);
  return (
    <View pointerEvents="none" style={[s.thumb, { width, height }, pocket && {
      // Overscan into the following pocket without changing the user's focal point.
      height: height * 1.24, borderRadius: state.focus ? width * 0.56 : 6,
    }]}>
      {failed ? <Text style={s.note}>缺图</Text> :
        <Image testID={'thumb-' + ticket.number} source={{ uri }} resizeMode="contain" fadeDuration={0}
          style={[s.image, style]} onLoad={state.loaded} onError={() => setFailed(true)} />}
    </View>
  );
}

export function SlotPhoto({ uri, ticket, height, width, pocket = false }) {
  const state = useHead(ticket);
  return <HeadImage pocket={pocket} round={!pocket} uri={uri} ticket={ticket} height={height} width={width} state={state} />;
}

export function ThumbnailEditor({ ticket, uri, disabled }) {
  const state = useHead(ticket);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const { width, height } = state.image;
  const scale = 205 / Math.max(width, height);
  const w = width * scale, h = height * scale;
  const { point } = headWindow(ticket.crop, state.image, draft, 64, 56);
  const busy = saving || disabled;
  async function save() {
    if (!state.ready || lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      await AsyncStorage.setItem(focusKey(ticket), JSON.stringify(draft));
      state.setFocus(draft);
      setEditing(false);
    } catch { Alert.alert('猫头预览未保存', '原照片和之前的预览均已保留，请稍后再试。'); }
    finally { lock.current = false; setSaving(false); }
  }
  if (!editing) return (
    <Pressable style={s.editLink} accessibilityRole="button" disabled={busy} onPress={() => {
      setDraft(state.focus); setEditing(true);
    }}>
      <Text style={s.link}>调整卡册猫头</Text>
    </Pressable>
  );
  function button(label, run, locked = false) {
    return <Pressable accessibilityRole="button" disabled={busy || locked} style={[s.side, locked && s.dim]} onPress={run}>
      <Text style={s.link}>{label}</Text>
    </Pressable>;
  }
  return (
    <View style={s.editor}>
      <Text style={s.note}>点猫脸中心，调整卡册和地图缩略图。复位可显示整只猫。</Text>
      <Pressable testID="focus-centre" accessibilityLabel="选取猫脸中心" disabled={busy} style={{ width: w, height: h }}
        onPress={({ nativeEvent: { locationX, locationY } }) => {
          const value = { ...point, x: locationX / w, y: locationY / h, zoom: draft?.zoom ?? 3 };
          if (validFocus(value)) setDraft(value);
        }}>
        <Image pointerEvents="none" source={{ uri }} resizeMode="contain" style={StyleSheet.absoluteFill} onLoad={state.loaded} />
        <View pointerEvents="none" style={[s.focus, { left: point.x * w - 8, top: point.y * h - 8 }]} />
      </Pressable>
      <View style={s.actions}>
        {button('缩小', () => setDraft({ ...point, zoom: point.zoom - 1 }), point.zoom <= 1)}
        <HeadImage uri={uri} ticket={ticket} width={63} height={56} state={{ ...state, focus: draft }} />
        {button('放大', () => setDraft({ ...point, zoom: point.zoom + 1 }), point.zoom >= 5)}
      </View>
      {!state.ready && <Text style={s.note}>暂时无法读取设置，保留原预览。</Text>}
      <View style={s.actions}>
        {button('取消', () => setEditing(false))}
        {button('复位', () => setDraft(null))}
        {button('保存预览', save, !state.ready)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  header: { height: 44, flexDirection: 'row', alignItems: 'center' },
  bookTitle: { flex: 1, justifyContent: 'center' },
  count: { marginTop: 9, color: color.muted, fontSize: 16, fontWeight: '600',
    letterSpacing: 0.65, fontVariant: ['tabular-nums'] },
  tabs: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -5, marginTop: 3 },
  tab: { minWidth: 52, height: 44, justifyContent: 'center', alignItems: 'center' },
  current: { position: 'absolute', left: 1, right: 2, bottom: 9, height: 11, backgroundColor: color.lip,
    borderRadius: 5, transform: [{ rotate: '-4deg' }] },
  tabName: { fontSize: 17, color: color.muted, fontWeight: '500', letterSpacing: 1 },
  selectedTab: { color: walletFinish.ink, fontWeight: '800' },
  side: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  link: { fontSize: 15, fontWeight: '600', color: color.primary },
  body: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  grid: { position: 'absolute', alignSelf: 'center' },
  outline: { borderWidth: 1, borderRadius: 9, borderColor: '#BFA888', backgroundColor: '#DFCFBC55' },
  highlight: { borderWidth: 3, borderColor: '#719765', backgroundColor: '#C3D78144' },
  tileShadow: { borderRadius: 14, boxShadow: '0px 2px 0px #34332B' },
  item: { overflow: 'hidden' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.975 }] },
  dim: { opacity: 0.32 },
  empty: { gap: 10, alignItems: 'center' },
  title: { fontSize: 21, fontWeight: '600', color: color.ink },
  note: { textAlign: 'center', color: color.muted, lineHeight: 21, fontSize: 14 },
  thumb: { overflow: 'hidden', borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  image: { position: 'absolute' },
  editLink: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  editor: { paddingVertical: 16, backgroundColor: '#F4ECDD', borderRadius: 16, gap: 14, alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 17, alignItems: 'center' },
  focus: { position: 'absolute', borderWidth: 2, borderColor: '#FFFDF4', borderRadius: 8, width: 16, height: 16,
    boxShadow: '0px 0px 2px rgba(58,32,25,0.9)' },
});
