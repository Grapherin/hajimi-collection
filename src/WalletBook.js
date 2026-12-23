import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Animated, AppState, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { chooseSource } from './Controls';
import { color, Icon, Layer, material, Pin, walletFinish } from './Materials';
import { CoverPins } from './CoverPins';
import { CoverTicket } from './CoverArt';
import { EncounterMap } from './EncounterMap';
import { coverFraction, slotRoll, walletSwipe } from './slotOrder';
import { move, range, useProgress } from './motion';
import { gridLayout } from './walletLayout';
import { CardGrid, CollectionBar, pages } from './CollectionViews';
import { WalletPockets } from './WalletPockets';

const sides = ['album', 'grid', 'stickers', 'map'];

// Limit the projected top and bottom corners to the space outside the page.
function hingePerspective({ shellWidth, shellHeight, top, bottom }) {
  const lift = Math.max(1, Math.min(top - 1, bottom - 2));
  return (shellWidth + 8) * (1 + (shellHeight + 14) / (2 * lift));
}

// The boards, cut paper, controls and contents share the same hinge.
// Only the page underneath settles into view as the top one turns away.
function Sheet({ side, reveal }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View testID={side + '-edge'} style={[s.board, reveal && {
        opacity: range(reveal, [0.18, 0.92], [0, 1]),
      }]} />
      <View style={s.ply} />
      <View style={s.sheet}>
        <Layer source={material.paper} style={s.grain} />
        <View style={s.gutter} />
        <View style={s.spine} />
      </View>
    </View>
  );
}

function LeafLighting({ value }) {
  return (
    <>
      <Animated.View pointerEvents="none" style={[s.shade, s.curl, {
        opacity: range(value, [0, 0.35, 0.82, 1], [0, 0.63, 1, 0]),
      }]} />
      <Animated.View pointerEvents="none" style={[s.edgeShade, {
        opacity: range(value, [0, 0.18, 0.56, 1], [0, 0.5, 0.82, 0]),
      }]} />
    </>
  );
}

function Cover({ progress, reduced, open, disabled, onOpen, layout, decor, children }) {
  const perspective = hingePerspective(layout);
  const cover = reduced ? { opacity: range(progress, [0, 1], [1, 0]) } : {
    opacity: range(progress, [0.89, 1], [1, 0]),
    transformOrigin: 'left center',
    transform: [{ perspective }, { rotateY: range(progress, [0, 0.5, 1], ['0deg', '-60deg', '-90deg']) }],
  };
  return (
    <>
      <Animated.View testID="cover-face" style={[s.face, cover]} pointerEvents={open || disabled ? 'none' : 'auto'}
        accessibilityElementsHidden={open || disabled} importantForAccessibility={open || disabled ? 'no-hide-descendants' : 'auto'}>
        <Sheet side="cover" />
        <View style={s.clip}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onOpen} disabled={disabled || decor.editing} accessible={!decor.editing}
            accessibilityLabel="轻点封面打开钱包" accessibilityRole="button" />
          <CoverPins {...decor} enabled={!open && !disabled} layout={layout}>{children}</CoverPins>
        </View>
        {!reduced && <LeafLighting value={progress} />}
      </Animated.View>
    </>
  );
}

function StickerPage({ badges, onBadges, decorate, layout }) {
  const earned = badges.filter(b => b.earned);
  const locked = badges.filter(b => !b.earned);
  const size = Math.min(layout.bookWidth * 0.34, Math.max(65, (layout.bookHeight - 216) / 3));
  return (
    <View style={s.tray}>
      <View style={s.row}>
        <Text style={s.title} maxFontSizeMultiplier={1.16}>我的徽章</Text>
        <Text style={s.count}>{earned.length} / {badges.length}</Text>
      </View>
      <ScrollView nestedScrollEnabled testID="sticker-roll" showsVerticalScrollIndicator={false} style={{ flex: 1, minHeight: 0 }}>
        {!earned.length && <Text style={s.tip}>收下第一张猫卡，解锁「初见」</Text>}
        <View style={s.stickers}>
          {[...earned, ...locked].map(item => (
            <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.name + (item.earned ? '，已解锁' : '，查看取得条件')}
              onPress={() => onBadges(item.id)} style={({ pressed }) => [s.sticker, pressed && s.pressed]}>
              <Pin size={size} id={item.id} locked={!item.earned} />
              <View style={s.pinCaption}>
                {!item.earned && <Icon name="lock" size={14} tint={color.muted} />}
                <Text style={[s.pinName, !item.earned && s.locked]} maxFontSizeMultiplier={1.14}
                  numberOfLines={1} adjustsFontSizeToFit>{item.name}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <View style={s.row}><WalletButton label="布置封面" secondary onPress={decorate} /></View>
    </View>
  );
}

function WalletButton({ label, secondary, disabled, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [s.button, s.grow,
        secondary ? walletFinish.biscuit : walletFinish.berry, pressed && s.pushed]}>
      <Text style={[s.buttonLabel, !secondary && s.light]} maxFontSizeMultiplier={1.16}
        adjustsFontSizeToFit numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function PageArrow({ label, back, disabled, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [s.button, s.utility, pressed && s.pressed]}>
      <Icon name="chevron" tint={walletFinish.ink} size={27} style={back && s.reverse} />
    </Pressable>
  );
}

export function WalletBook({
  tickets, positions, onMark, opened, setOpened, layout, onSettings, onBadges, worn, pinPoses, onSaveCover, catCount, portraits,
  marks, page, setPage, badges, cover, candidates, onLocation, handling, automatic, onPick, busy, uriFor, onOpen, motion, layoutRaw, onMove, onHandling,
  editing, setEditing,
}) {
  const album = useMemo(() => slotRoll(tickets, layoutRaw), [tickets, layoutRaw]);
  const gridSize = gridLayout(layout);
  const grid = page === 1;
  const [picked, select] = useState(null);
  const [tracking, setTracking] = useState(false);
  const dragging = useRef(false);
  const slide = useProgress(0);
  const [target, setTarget] = useState(null);
  const [flipping, setFlipping] = useState(false);
  const [sorting, setSorting] = useState(false);
  const armed = useRef(false);
  const intent = useRef(null);
  const pinEditing = useRef(false);
  const recent = useRef(0);
  const progress = useProgress(opened ? 1 : 0);
  const [settledOpen, setSettledOpen] = useState(opened);
  const turning = settledOpen !== opened;
  const disabled = busy || turning || tracking || flipping;
  const { reduced, pulse } = motion;
  const mapTouch = useRef(false);
  const turn = useCallback((destination, commit = true, fromGesture = false) => {
    if (!fromGesture) slide.setValue(destination > page ? 0 : 1);
    setTarget(destination);
    setFlipping(true);
    select(null);
    setSorting(false);
    move(slide, (destination > page) === commit ? 1 : 0, reduced ? 95 : 230, () => {
      if (commit) setPage(destination);
      setTarget(null);
      setFlipping(false);
    });
  }, [reduced, setPage, page, slide]);
  const hinge = useMemo(() => {
    const width = layout.shellWidth;
    const finish = (g, cancelled) => {
      if (!dragging.current) return;
      dragging.current = false;
      recent.current = Date.now();
      onHandling(false);
      if (typeof intent.current === 'number') {
        const delta = intent.current > page ? -g.dx : g.dx;
        turn(intent.current, !cancelled && delta > width * 0.17, true);
        setTracking(false);
        return;
      }
      const next = cancelled || (opened ? g.dx : -g.dx) < width * 0.29 ? opened : !opened;
      if (next === opened) {
        move(progress, opened ? 1 : 0, 170, () => setTracking(false));
      } else {
        setTracking(false);
        setOpened(next);
      }
    };
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: () => { if (!dragging.current) intent.current = null; return false; },
      onMoveShouldSetPanResponderCapture: (_, g) => {
        if (pinEditing.current || editing || mapTouch.current || busy || turning || flipping || sorting || picked || armed.current || intent.current === 'vertical') return false;
        if (Math.abs(g.dy) > 7 && Math.abs(g.dy) >= Math.abs(g.dx)) {
          intent.current = 'vertical';
          return false;
        }
        const next = walletSwipe({ opened, page, grid, sorting, picked }, g);
        intent.current = next;
        return next != null;
      },
      onPanResponderGrant() {
        dragging.current = true;
        progress.stopAnimation();
        if (typeof intent.current === 'number') {
          slide.setValue(intent.current > page ? 0 : 1);
          setTarget(intent.current);
        }
        setTracking(true);
        onHandling(true);
      },
      onPanResponderMove(_, g) {
        if (!dragging.current) return;
        if (g.numberActiveTouches !== 1) return finish(g, true);
        if (typeof intent.current === 'number') {
          if (!reduced) slide.setValue(coverFraction(intent.current < page, g.dx, width));
          return;
        }
        progress.setValue(coverFraction(opened, g.dx, width));
      },
      onPanResponderRelease: (_, g) => finish(g, false),
      onPanResponderTerminate: (_, g) => finish(g, true),
      onPanResponderTerminationRequest: () => true,
    });
  }, [busy, turning, flipping, reduced, picked, opened, grid, page, editing, turn, slide, sorting, layout.shellWidth, onHandling, progress, setOpened]);
  useEffect(() => () => {
    dragging.current = false;
    onHandling(false);
    progress.stopAnimation();
  }, [onHandling, progress]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') return;
      motion.cancel();
      select(null);
      if (dragging.current) {
        dragging.current = false;
        onHandling(false);
        setTracking(false);
        setTarget(null);
        progress.setValue(opened ? 1 : 0);
      }
    });
    return () => listener.remove();
  }, [opened, grid, progress, slide, onHandling, motion.cancel]);
  useEffect(() => { select(null); armed.current = false; }, [grid]);
  useEffect(() => {
    if (!opened || busy) { select(null); armed.current = false; }
    if (!opened || !grid) setSorting(false);
    if (busy) {
      dragging.current = false;
      onHandling(false);
      setTracking(false);
    }
  }, [busy, opened, grid, onHandling]);
  useEffect(() => {
    if (!turning) {
      progress.setValue(opened ? 1 : 0);
      return;
    }
    pulse(opened ? 'snap' : 'close', opened ? 60 : 125);
    return move(progress, opened ? 1 : 0, reduced ? 100 : opened ? 420 : 280,
      () => setSettledOpen(opened), Easing.linear);
  }, [opened, turning, progress, reduced, pulse]);
  useEffect(() => {
    if (!opened && !turning) setPage(0);
    mapTouch.current = false;
  }, [opened, turning, page, setPage]);
  useEffect(() => () => slide.stopAnimation(), [slide]);
  const pick = () => { if (!disabled) chooseSource(automatic, onPick); };
  const toggle = () => { if (!pinEditing.current && !disabled && Date.now() - recent.current > 120) setOpened(!opened); };
  function drop(index, card = picked) {
    if (disabled || !card) return;
    const occupant = album.cards[index];
    if (occupant?.number === card.number) return;
    if (!album.valid || layoutRaw === undefined) {
      Alert.alert('暂时不能移动', '无法读取卡位，原有记录已保留。');
      return;
    }
    const target = index;
    const commit = () => {
      select(null);
      return onMove(card, target, occupant);
    };
    if (!occupant) return commit();
    Alert.alert('这一格已有卡片', '交换第 ' + card.number + ' 号与第 ' + occupant.number + ' 号的位置？两张都会保留。', [
      { text: '取消', style: 'cancel', onPress: () => select(null) }, { text: '交换位置', onPress: commit },
    ]);
  }
  const paper = { width: layout.bookWidth, height: layout.bookHeight, top: 106, alignSelf: 'center', position: 'absolute' };
  const pageMoving = target != null;
  const cards = album.cards;
  const gridCards = (picked || sorting) && cards.length % 2 &&
    cards.length < catCount + 16 ? [...cards, null] : cards;
  const movingCover = turning || (tracking && !pageMoving);
  const reveal = pageMoving ? slide : movingCover ? progress : null;
  const underneath = reveal && !reduced ? {
    transformOrigin: 'left center',
    transform: [{ scaleX: range(reveal, [0, 0.5, 1], [0.943, 0.972, 1]) }],
  } : null;
  const leaf = reduced ? { opacity: range(slide, [0, 1], [1, 0]) } : {
    transformOrigin: 'left center',
    transform: [{ perspective: hingePerspective(layout) }, { rotateY: range(slide,
      [0, 0.1, 0.25, 0.5, 0.75, 1], ['0deg', '-25deg', '-41deg', '-60deg', '-75deg', '-90deg']) }],
  };
  const chooseView = value => {
    if (value !== page && !disabled && !sorting && !handling && !picked) turn(value);
  };
  const decorate = () => {
    if (disabled) return;
    setEditing(true);
    setOpened(false);
  };
  const decor = { worn, saved: pinPoses, save: onSaveCover, guard: pinEditing, editing: editing && !movingCover,
    setEditing, onHandling, portraits, cover, badges, candidates, uriFor };
  function controls(index, depth) {
    const front = index < 0;
    const shortCover = front && layout.shellHeight < 660;
    const side = front ? 'cover' : sides[index];
    return (
      <>
        <View testID={side + '-header'} style={[s.topBar, front && { top: shortCover ? 12 : layout.shellHeight * 0.035 }]}>
          <CollectionBar shellWidth={layout.shellWidth} shortCover={shortCover} cover={front} page={index}
            sorting={sorting} disabled={disabled || handling || !!picked}
            count={tickets.length ? catCount + ' 只猫  ·  ' + tickets.length + ' 次相遇' : '把遇见的猫，收进口袋'}
            onSort={() => setSorting(v => !v)} onSettings={onSettings} onBadges={() => onBadges()} onChange={chooseView} />
        </View>
        {front ? <CoverTicket width={layout.shellWidth} depth={depth} disabled={disabled}
          decorate={decorate} open={toggle} /> :
        <View testID={side + '-footer'} style={[s.bottomBar, sorting && !picked && s.dim]}>
          {picked ? (
            <View style={s.row}>
              <WalletButton label="查看详情" disabled={disabled} onPress={() => onOpen(picked)} />
              <WalletButton secondary label="取消移动" disabled={disabled} onPress={() => select(null)} />
            </View>
          ) : (
            <View style={s.row}>
              <PageArrow back label={index ? '返回' + pages[index-1] : '合上钱包'} disabled={disabled || sorting}
                onPress={index ? () => chooseView(index-1) : toggle} />
              <WalletButton label="＋ 记一次相遇" onPress={pick} disabled={disabled || sorting} />
              {index < pages.length-1 ? <PageArrow label={'前往' + pages[index+1]} onPress={() => chooseView(index+1)}
                disabled={disabled || sorting} /> : <View style={s.utility} />}
            </View>
          )}
        </View>}
      </>
    );
  }
  function renderPage(index, folding) {
    const active = !disabled && opened && index === page;
    return (
      <Animated.View key={index} testID={['album-leaf','grid-face','stickers-face','map-face'][index]}
        style={[s.face, folding ? leaf : underneath]} pointerEvents={active ? 'auto' : 'none'}
        accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}>
        <Sheet side={sides[index]} reveal={!folding && !reduced && reveal} />
        <View testID={sides[index] + '-content'} style={[paper, index === 0 && {
          top: 115, left: 13, width: layout.albumWidth,
        }, index === 1 && {
          left: (layout.shellWidth - layout.bookWidth) / 2 + gridSize.shift,
        }]}>
          {index === 0 ? (
            <WalletPockets key={'album-' + layout.bookWidth + '-' + layout.bookHeight + '-' + layout.slots}
              marks={marks} onMark={onMark} positions={positions} layout={layout} album={album} onOpen={onOpen} uriFor={uriFor}
              picked={grid ? null : picked} select={select} onDrop={drop} onHandling={onHandling}
              motion={motion} active={active} onPick={pick} automatic={automatic} />
          ) : index === 1 ? (
            <CardGrid key={'grid-' + layout.bookWidth + '-' + layout.bookHeight} size={gridSize} positions={positions}
              tickets={gridCards} onOpen={onOpen} picked={grid ? picked : null} select={select}
              onDrop={drop} sorting={sorting} onHandling={onHandling} armed={armed}
              uriFor={uriFor} disabled={!active} />
          ) : index === 2 ? (
            <StickerPage {...{ badges, onBadges, decorate, layout }} />
          ) : <EncounterMap embedded tickets={tickets} uriFor={uriFor} onOpen={onOpen} mapTouch={mapTouch}
              onLocation={onLocation} motion={motion} />}
        </View>
        {controls(index)}
        {folding && !reduced && <LeafLighting value={slide} />}
        {!folding && !reduced && reveal && <Animated.View pointerEvents="none" style={[s.shade, {
          opacity: range(reveal, [0, 0.45, 1], [0.32, 0.13, 0]),
        }]} />}
      </Animated.View>
    );
  }
  return (
    <View style={{ paddingTop: layout.top, paddingBottom: layout.bottom + 6 }}>
      <View testID="wallet-book" style={[s.book, { width: layout.shellWidth, height: layout.shellHeight }]} {...hinge.panHandlers}>
        {(opened || movingCover) && (
          <View testID="wallet-inside" style={s.inside} pointerEvents={disabled ? 'none' : 'auto'}
            accessibilityElementsHidden={disabled} importantForAccessibility={disabled ? 'no-hide-descendants' : 'auto'}>
            {renderPage(pageMoving ? Math.max(page, target) : page, false)}
            {pageMoving && renderPage(Math.min(page, target), true)}
          </View>
        )}
        {(!opened || movingCover) && (
          <Cover decor={decor} open={opened} progress={progress} layout={layout}
            reduced={reduced} disabled={disabled} onOpen={toggle}>
            {depth => controls(-1, depth)}
          </Cover>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  topBar: { position: 'absolute', top: 14, left: 29, right: 12, zIndex: 1004 },
  bottomBar: { position: 'absolute', left: 19, right: 14, bottom: 13, zIndex: 1004 },
  inside: { ...StyleSheet.absoluteFill, zIndex: 0 },
  face: { ...StyleSheet.absoluteFill, zIndex: 0, backfaceVisibility: 'hidden' },
  clip: { ...StyleSheet.absoluteFill, left: 3, right: 3, bottom: 3, overflow: 'hidden', borderRadius: 18 },
  reverse: { transform: [{ rotate: '180deg' }] },
  dim: { opacity: 0.4 },
  button: { height: 45, alignItems: 'center', justifyContent: 'center', borderRadius: 25 },
  grow: { flex: 1 },
  utility: { width: 44 },
  buttonLabel: { color: color.ink, fontWeight: '700', fontSize: 16, textAlign: 'center', letterSpacing: 0.3 },
  light: { color: color.paper },
  book: { alignSelf: 'center', right: 4 },
  board: { position: 'absolute', left: 8, right: -8, top: 5, bottom: -5, borderRadius: 22,
    backgroundColor: '#C2DA81', borderWidth: 1.8, borderColor: color.ink,
    boxShadow: '1px 2px 0px #25251F, 1px 6px 10px rgba(65,48,25,0.15)' },
  ply: { position: 'absolute', left: 4, right: -4, top: 2, bottom: -2, borderRadius: 21,
    backgroundColor: '#F3E7CD', borderWidth: 1.2, borderColor: '#6C644E' },
  sheet: { ...StyleSheet.absoluteFill, borderRadius: 21, backgroundColor: color.paper,
    borderColor: color.ink, borderWidth: 2.2, overflow: 'hidden' },
  grain: { opacity: 0.23, mixBlendMode: 'multiply' },
  gutter: { position: 'absolute', left: 11, width: 14, top: 0, bottom: 0,
    backgroundImage: 'linear-gradient(90deg, rgba(91,68,24,0.10), rgba(91,68,24,0.05) 38%, rgba(91,68,24,0))' },
  spine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 12, backgroundColor: color.lip,
    backgroundImage: 'linear-gradient(90deg, #B8D476, #E4F6AC 25%, #CEE988 74%, #BBD27F)',
    borderRightColor: color.ink, borderRightWidth: 1.4 },
  shade: { ...StyleSheet.absoluteFill, zIndex: 1100, backgroundColor: color.ink, borderRadius: 21 },
  edgeShade: { position: 'absolute', top: 19, bottom: 14, right: -35, width: 27,
    backgroundImage: 'linear-gradient(90deg, rgba(51,38,18,0.26), rgba(51,38,18,0))' },
  curl: { backgroundColor: 'transparent', overflow: 'hidden',
    backgroundImage: 'linear-gradient(90deg, rgba(58,42,20,0.16), rgba(255,251,217,0.13) 38%, rgba(66,49,27,0.05) 68%, rgba(57,43,23,0.34))' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  pushed: { transform: [{ translateY: 2 }], boxShadow: '0px 0px 0px transparent' },
  tray: { flex: 1, minHeight: 0, height: '100%', overflow: 'hidden', marginHorizontal: 12, paddingVertical: 6, gap: 8 },
  title: { flex: 1, fontWeight: '800', fontSize: 21, color: color.ink },
  count: { fontSize: 15, fontWeight: '600', color: color.muted, fontVariant: ['tabular-nums'] },
  tip: { color: color.muted, marginVertical: 14, textAlign: 'center' },
  stickers: { flexDirection: 'row', flexWrap: 'wrap' },
  sticker: { width: '50%', alignItems: 'center', justifyContent: 'center', paddingBottom: 12 },
  pinCaption: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  pinName: { fontSize: 14, fontWeight: '600', color: color.ink, flexShrink: 1 },
  locked: { color: color.muted, fontWeight: '500' },
});
