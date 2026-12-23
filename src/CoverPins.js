import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { color, Pin } from './Materials';
import { arrangePins, dragPin, pinFrame, pinInset, pinPose, pocketDepth, portraitPose } from './walletLayout';

import { catKey, catSticker } from './collection';
import { CoverCat, PaperPocket } from './CoverArt';

function Tool({ label, action, primary, quiet, description }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={description || label} onPress={action}
      style={({ pressed }) => [s.tool, quiet && s.quiet, primary && s.primary, pressed && s.pressed]}>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={[s.label, primary && s.white]}>{label}</Text>
    </Pressable>
  );
}

function Grip({ id, label, enabled, style, gestures, tap, children }) {
  const latest = useRef();
  latest.current = { enabled, gestures };
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: () => latest.current.enabled,
    onPanResponderGrant: () => latest.current.gestures.start(),
    onPanResponderMove: (e, g) => latest.current.gestures.move(g, e),
    onPanResponderRelease: (_, g) => latest.current.gestures.end(g),
    onPanResponderTerminate: () => latest.current.gestures.cancel(),
    onPanResponderTerminationRequest: () => false,
    onPanResponderStart: (e, g) => {
      if (g.numberActiveTouches > 1) latest.current.gestures.move(g, e);
    },
  }), []);
  return (
    <View testID={id} style={[s.grip, style]} {...responder.panHandlers}>
      <Pressable style={s.target} accessibilityRole="button" accessibilityLabel={label}
        onPress={tap} disabled={!enabled}>{children}</Pressable>
    </View>
  );
}

function handleOffset(layout, frame, bearing, others) {
  const height = layout.shellHeight - pinInset - 105;
  const radius = frame.size / 2 + 23;
  // Start on the side with room for a full finger target, even at a corner.
  const dx = frame.x + radius + 24 > layout.shellWidth ? -1 : 1;
  const dy = frame.y + radius + 24 > height ? -1 : 1;
  const initial = Math.atan2(dy, dx);
  const offset = angle => ({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
  const fits = v => frame.x + v.x >= 22 && frame.x + v.x <= layout.shellWidth - 22 &&
    frame.y + v.y >= 22 && frame.y + v.y <= height - 22;
  if (Number.isFinite(bearing) && fits(offset(bearing))) return offset(bearing);
  for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
    const v = offset(initial + turn * Math.PI / 4);
    if (fits(v) && others.every(p => Math.hypot(p.x - frame.x - v.x, p.y - frame.y - v.y) > p.size / 2 + 19)) return v;
  }
  return offset(initial);
}

function inFront(poses, id, pose) {
  const next = { ...poses };
  delete next[id];
  next[id] = pose;
  return next;
}

function defaults(layout, badges, cats, saved, cover) {
  const ids = badges.map(b => b.id);
  const pins = arrangePins(layout, ids, saved);
  const poses = {};
  cats.forEach((ticket, i) => {
    const key = catSticker(ticket.number);
    poses[key] = cover?.poses[key] ?? portraitPose(layout, i, cats.length);
  });
  Object.assign(poses, pins);
  for (const id of cover?.layers ?? []) {
    if (poses[id]) { const p = poses[id]; delete poses[id]; poses[id] = p; }
  }
  return poses;
}

function vector(touches) {
  if (touches?.length !== 2) return null;
  const [a, b] = touches;
  if (Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY) < 5) return null;
  return { x: b.pageX - a.pageX, y: b.pageY - a.pageY };
}

export function CoverPins({ worn, saved, save, enabled, layout, guard, editing, setEditing, onHandling,
  portraits, cover, badges, candidates, uriFor, children }) {
  const [edit, setEdit] = useState(null);
  const [missing, setMissing] = useState([]);
  const [tab, setTab] = useState('徽章');
  const [fine, setFine] = useState(false);
  const touch = useRef(null);
  const base = useMemo(() => defaults(layout, worn, portraits, saved, cover), [layout, worn, portraits, saved, cover]);
  const poses = editing && edit ? edit.poses : base;
  const layers = Object.keys(poses);
  const cats = [...portraits, ...candidates].filter((t,i,all) => all.findIndex(c=>c.number===t.number)===i);
  const available = badges.filter(b => b.earned);
  const options = [
    ...available,
    ...cats.map(ticket => ({ id: catSticker(ticket.number), name: ticket.name, ticket })),
  ];
  const items = new Map(options.map(t => [t.id,t]));
  const activeCats = layers.map(id => items.get(id)?.ticket).filter(Boolean);
  // Keep the original low lip under existing layouts where a higher one
  // would hide an intentionally low badge or a repositioned photo.
  const depth = layers.reduce((height, id) => {
    const { y, size } = pinFrame(layout, poses[id]);
    const room = layout.shellHeight - pinInset - y;
    const edge = items.get(id)?.ticket ? room + size * 0.14 : room - size / 2 - 18;
    return Math.min(height, Math.max(109, edge));
  }, pocketDepth(layout));
  const selected = editing && edit?.id && poses[edit.id] ? edit.id : null;
  const current = selected && pinFrame(layout, poses[selected]);
  const knob = current && handleOffset(layout, current, edit.bearing,
    layers.filter(id => id !== selected).map(id => pinFrame(layout, poses[id])));
  function select(id) {
    if (editing && enabled && !touch.current) {
      setTab(items.get(id)?.ticket ? '小猫' : '徽章');
      setEdit({ id, poses: inFront(poses, id, poses[id]) });
    }
  }
  function finish() {
    setEdit(null);
    setFine(false);
    guard.current = false;
    setEditing(false);
  }
  function cancelTouch() {
    if (!touch.current) return;
    setEdit(touch.current.previous);
    touch.current = null;
    onHandling(false);
  }
  useEffect(() => {
    if (!editing) { setEdit(null); setFine(false); }
    guard.current = editing;
  }, [editing, guard]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') cancelTouch();
    });
    return () => {
      sub.remove();
      if (touch.current) onHandling(false);
      touch.current = null;
      guard.current = false;
    };
  }, [guard, onHandling]);

  function move(g, event) {
    const a = touch.current;
    if (!a) return;
    const v = vector(event?.nativeEvent?.touches);
    if (g.numberActiveTouches > 1 && !v) return cancelTouch();
    if (a.pinch && !v) return;
    if (v && !a.pinch) {
      a.pinch = v;
      a.frame = pinFrame(layout, poses[a.id]);
      return;
    }
    if (!v && !a.moved && Math.hypot(g.dx, g.dy) < 4) return;
    a.moved = true;
    const delta = v ? { dx: v.x - a.pinch.x, dy: v.y - a.pinch.y } : g;
    const pose = dragPin(layout, a.frame, delta, a.pinch || a.handle);
    const bearing = a.handle ? Math.atan2(a.handle.y + g.dy, a.handle.x + g.dx) : undefined;
    setEdit({ id: a.id, poses: inFront(a.poses, a.id, pose), bearing });
  }

  function gestures(id, handle) {
    return {
      start() {
        if (touch.current || !enabled || !editing) return;
        setTab(items.get(id)?.ticket ? '小猫' : '徽章');
        touch.current = { id, handle, frame: pinFrame(layout, poses[id]), poses, previous: edit };
        onHandling(true);
      },
      move,
      end(g) {
        const a = touch.current;
        if (!a) return;
        if (a.moved && !a.pinch) move({ ...g, numberActiveTouches: 1 });
        touch.current = null;
        onHandling(false);
        if (!a.moved) select(a.id);
      },
      cancel: cancelTouch,
    };
  }
  function toggle(item) {
    if (touch.current || !enabled) return;
    const id = item.id;
    const next = { ...poses };
    if (poses[id]) {
      delete next[id];
      setEdit({ id: null, poses: next });
      setFine(false);
    } else {
      if (item.ticket) {
        for (const cat of activeCats) {
          if (cat.photo === item.ticket.photo || catKey(cat) === catKey(item.ticket)) delete next[catSticker(cat.number)];
        }
      }
      const savedPlace = item.ticket ? cover?.poses[id] : saved?.[id];
      next[id] = savedPlace ?? { x: 0.5, y: item.ticket ? 0.78 : 0.36, angle: 0, size: item.ticket ? 0.38 : 0.31 };
      setEdit({ id, poses: next });
    }
  }
  async function commit() {
    if (!enabled || touch.current) return;
    const pins = [...new Set([...worn.map(b => b.id), ...layers])].filter(id => poses[id] && !items.get(id)?.ticket);
    const chosen = activeCats.map(t => t.number);
    if (await save({ pins, cats: chosen, poses })) finish();
  }
  const adjust = changes => setEdit({ id: selected,
    poses: inFront(poses, selected, pinPose(layout, { ...current, ...changes })) });
  const catalog = tab === '徽章' ? available : options.filter(item => item.ticket && !missing.includes(item.id));
  const entry = items.get(selected);
  const cycle = options.filter(item => !!item.ticket === !!entry?.ticket && poses[item.id]).map(item => item.id);
  return (
    <>
      {activeCats.some(t => !missing.includes(catSticker(t.number))) && <View testID="cover-garden" pointerEvents="none" />}
      {layers.map(id => {
        const item = items.get(id);
        if (!item || (missing.includes(id) && !editing)) return null;
        const { x, y, angle, size } = pinFrame(layout, poses[id]);
        const right = layout.shellWidth - x - size / 2;
        const top = pinInset + y - size / 2;
        // The pocket is a mask only at the lip. Lift or rotate a photo to show the full cutout.
        const gap = layout.shellHeight - depth - top - size + (0.5 * layout.shellWidth - x) * 0.065;
        const peek = Math.max(0, 1 - Math.max(0, gap - 0.19 * size) / (size * 0.24) - Math.abs(angle) / 22);
        const hit = Math.max(44, size);
        const level = id === selected ? 1000 : 1 + layers.indexOf(id) * 2;
        return (
          <PinLayer key={id} item={item} size={size} angle={angle} right={right} top={top} uriFor={uriFor}
            fail={() => setMissing(old => old.includes(id) ? old : [...old,id])}
            selected={selected === id} level={level} peek={peek}>
            {editing && <Grip id={'pin-drag-' + id} label={'调整' + item.name + (item.ticket ? '小猫' : '徽章')} enabled={enabled}
              style={{ width: hit, height: hit, left: x - hit / 2, top: pinInset + y - hit / 2, zIndex: level + 1 }}
              gestures={gestures(id)} tap={() => select(id)} />}
          </PinLayer>
        );
      })}
      {!editing && !layers.length && !candidates.length && <View pointerEvents="none" style={s.invite}>
        <Text style={s.star} allowFontScaling={false}>✳</Text>
        <Text style={s.heading} maxFontSizeMultiplier={1.1}>第一格，留给谁？</Text>
      </View>}
      {!editing && <View pointerEvents="none" style={s.front}><PaperPocket height={depth} /></View>}
      {current && (
        <Grip id="pin-knob" label="缩放并旋转" enabled={enabled} gestures={gestures(selected, knob)}
          style={{ left: current.x + knob.x - 22, top: pinInset + current.y + knob.y - 22, zIndex: 1003 }}
          tap={() => setFine(!fine)}>
          <View pointerEvents="none" style={s.knob}>
            <Text style={s.arrow} allowFontScaling={false}>↗</Text>
          </View>
        </Grip>
      )}
      {editing ? <>
        <View style={[s.row, s.header]}>
          <Tool quiet label="取消" action={finish} />
          <Text style={s.heading} numberOfLines={1} maxFontSizeMultiplier={1.12}>布置封面</Text>
          <Tool primary label="完成" description="保存" action={commit} />
        </View>
        <View style={s.footer}>
          <View style={s.row}>
            {['徽章','小猫'].map(k => <Tool key={k} quiet label={k} primary={!fine && k===tab}
              action={() => { setTab(k); setFine(false); }} />)}
            {current && <Tool quiet label={fine ? '返回' : '微调'} action={() => setFine(!fine)} />}
            {current && <Tool quiet label="移除" description={'移除' + entry.name} action={() => toggle(entry)} />}
            <Tool quiet label="重排" description="恢复默认排列" action={() => setEdit({ id: selected,
              poses: defaults(layout, [...new Set([...worn.map(b => b.id), ...layers])].filter(k => poses[k]).map(k => items.get(k)).filter(t => !t.ticket), activeCats) })} />
          </View>
          {fine && current ? <View style={s.row}>
            <Tool label="缩小" action={() => adjust({ size: current.size - 6 })} />
            <Tool label="放大" action={() => adjust({ size: current.size + 6 })} />
            <Tool label="左转" action={() => adjust({ angle: current.angle - 15 })} />
            <Tool label="右转" action={() => adjust({ angle: current.angle + 15 })} />
            <Tool label="换一枚" action={() => select(cycle[(cycle.indexOf(selected) + 1) % cycle.length])} />
          </View> : catalog.length ? (
            <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} style={{ height: 57 }}>
              {catalog.map(item => (
                <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: !!poses[item.id] }}
                  accessibilityLabel={(poses[item.id] ? '选中' : '添加') + item.name}
                  onPress={() => poses[item.id] ? select(item.id) : toggle(item)} style={s.choice}>
                  {item.ticket ? <CoverCat ticket={item.ticket} uriFor={uriFor} size={48} /> : <Pin id={item.id} size={51} />}
                  <Text allowFontScaling={false} style={s.plus}>{poses[item.id] ? '✓' : '+'}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : <Text style={s.tip}>收藏猫卡后，就可以布置这里了</Text>}
        </View>
      </> : children(depth)}
    </>
  );
}

function PinLayer({ item, size, angle, right, top, selected, level, children, uriFor, fail, peek }) {
  const { id, ticket } = item;
  return (
    <>
      {selected && <View pointerEvents="none" style={[s.ring, {
        top: top - 4, right: right - 4, width: size + 8, height: size + 8, zIndex: level,
        transform: [{ rotate: angle + 'deg' }],
      }]} />}
      <View pointerEvents="none" testID={ticket ? 'cover-cat-' + ticket.number : 'cover-badge-' + id}
        style={[s.pin, { top, right, zIndex: level, transform: [{ rotate: angle + 'deg' }] }]}>
        {ticket ? <CoverCat peek={peek} ticket={ticket} uriFor={uriFor} size={size} onFailure={fail} /> : <Pin id={id} size={size} />}
      </View>
      {children}
    </>
  );
}

const s = StyleSheet.create({
  grip: { position: 'absolute', width: 44, height: 44 },
  target: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  invite: { position: 'absolute', left: '18%', right: '16%', top: '32%', height: '29%',
    paddingTop: 12, paddingBottom: 16, borderRadius: 16, justifyContent: 'center', alignItems: 'center',
    borderStyle: 'dashed', borderColor: color.muted, borderWidth: 1.6, transform: [{ rotate: '-5deg' }] },
  star: { color: '#F44228', fontSize: 51, textAlign: 'center', flexGrow: 1 },
  front: { ...StyleSheet.absoluteFill, zIndex: 1002 },
  pin: { position: 'absolute' },
  ring: { position: 'absolute', borderRadius: 9, borderWidth: 1.5, borderColor: color.primary, borderStyle: 'dashed' },
  knob: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: color.primary, borderWidth: 2, borderColor: color.paper },
  arrow: { fontSize: 21, fontWeight: '800', color: color.paper },
  row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  header: { position: 'absolute', top: 6, left: 16, right: 16, zIndex: 1005 },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 12, paddingBottom: 4, zIndex: 1005,
    backgroundColor: color.paper, borderColor: color.ink, borderTopWidth: 1.5 },
  heading: { flex: 2, color: color.ink, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  choice: { width: 67, height: 56, alignItems: 'center', justifyContent: 'center' },
  plus: { position: 'absolute', right: 2, bottom: 3, width: 18, lineHeight: 16, borderRadius: 9, borderWidth: 1, overflow: 'hidden',
    borderColor: color.ink, backgroundColor: color.paper, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  tip: { lineHeight: 55, textAlign: 'center', color: color.muted, fontSize: 14 },
  tool: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAF4E0', borderRadius: 22 },
  quiet: { backgroundColor: 'transparent' },
  primary: { backgroundColor: color.primary },
  label: { color: color.primary, fontWeight: '700', fontSize: 14 },
  white: { color: color.paper },
  pressed: { opacity: 0.65 },
});
