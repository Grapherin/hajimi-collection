import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, UIManager, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRunningInExpoGo, requireNativeView, requireOptionalNativeModule } from 'expo';
import { Action, Header } from './Controls';
import { SlotPhoto } from './CollectionViews';
import { catKey, ticketColor } from './collection';
import { color, Ticket } from './Ticket';
import { createPinStore, eventCell, findFootprints, gridTouch, initialMapRegion, mapGroups, mapScene } from './mapPins';

const store = createPinStore(AsyncStorage);
const listeners = new Set();
let MapView;
function provider() {
  if (Platform.OS !== 'ios') return null;
  try {
    if (requireOptionalNativeModule('EncounterMap')?.gridVersion?.() === 1) return 'wallet';
    if (isRunningInExpoGo?.() && UIManager?.hasViewManagerConfig?.('RNMapsMapView') &&
        UIManager.hasViewManagerConfig('RNMapsMarker')) return 'go';
  } catch { /* Fall back to the local place list on other clients. */ }
  return null;
}

export function hasEncounterMap() { return !!provider(); }

function supportsProjection() {
  try { return provider() === 'wallet' && requireOptionalNativeModule('EncounterMap')?.markerVersion?.() === 1; }
  catch { return false; }
}

// These two native views are part of the iOS Expo Go binary. Load the
// bindings only after the user has opted into an online map for this visit.
function goMapView() {
  const AppleMap = require('./native/GoMapNativeComponent').default;
  const Pin = require('./native/GoPinNativeComponent').default;
  if (!AppleMap || !Pin) throw new Error('Missing Apple map view');
  return function GoAppleMap({ scene, style, onPickArea, onOpenArea, onMapReady, onMapFailure }) {
    const model = useMemo(() => JSON.parse(scene), [scene]);
    const initial = useRef(initialMapRegion(model)).current;
    const span = useRef(initial.latitudeDelta);
    const ready = useRef(false);
    const fail = useRef(onMapFailure);
    fail.current = onMapFailure;
    useEffect(() => {
      const timer = setTimeout(() => { if (!ready.current) fail.current(); }, 18000);
      return () => clearTimeout(timer);
    }, []);
    function loaded() {
      ready.current = true;
      onMapReady();
    }
    const proposal = model.proposal?.join(',');
    const markers = model.dots.filter(([lat, lon]) => lat + ',' + lon !== proposal);
    if (model.proposal) markers.push(model.proposal);
    return (
      <AppleMap testID="go-apple-map" style={style} initialRegion={initial} scrollEnabled zoomEnabled
        showsUserLocation={false} followsUserLocation={false} pitchEnabled={false} rotateEnabled={false}
        onMapReady={loaded}
        onRegionChangeComplete={e => {
          span.current = e.nativeEvent?.region?.latitudeDelta;
          if (!ready.current) loaded();
        }}
        onLongPress={e => {
          if (!model.editing) return;
          const cell = gridTouch(e.nativeEvent?.coordinate, span.current);
          if (cell) onPickArea({ nativeEvent: cell });
        }}>
        {markers.map(([latE2, lonE2]) => {
          const key = latE2 + ',' + lonE2;
          return <Pin key={key} identifier={key} coordinate={{ latitude: latE2 / 100, longitude: lonE2 / 100 }}
            pinColor={key === proposal || key === model.focus?.join(',') ? '#EF6B24' : '#59743D'}
            onPress={() => { if (!model.editing) onOpenArea({ nativeEvent: { latE2, lonE2 } }); }} />;
        })}
      </AppleMap>
    );
  };
}

function MapStub({ item, uriFor, onPress, onMark, pinned, select }) {
  const when = [item.date, item.time, '记录 #' + item.number].filter(Boolean).join(' · ');
  return (
    <View style={s.stub} testID={'visit-' + item.number}>
      <Pressable style={s.stubMain} accessibilityRole="button" accessibilityLabel={select ?
        '标记' + item.name + '的相遇，' + when : '查看' + item.name + '在' + item.place + '的相遇'}
        accessibilityHint={select ? undefined : when}
        onPress={onPress}>
        <View style={[s.thumb, { backgroundColor: ticketColor(item) }]}>
          <SlotPhoto ticket={item} uri={uriFor(item)} width={46} height={46} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.title} numberOfLines={1}>{item.name} · {item.place}</Text>
          <Text style={s.sub} numberOfLines={2}>{select ? when : [item.date, item.time].filter(Boolean).join('  ')}</Text>
        </View>
        {!onMark && <Text style={s.title}>›</Text>}
      </Pressable>
      {onMark && <Pressable accessibilityRole="button" onPress={onMark} style={s.place}
        accessibilityLabel={(pinned ? '查看标记' : '编辑地点') + '，' + item.name + '，' + when}>
        <Text style={s.linkText}>{pinned ? '看标记' : '地点'} ›</Text>
      </Pressable>}
    </View>
  );
}

function Magnifier() {
  return <View accessible={false} style={s.lens}><View style={s.handle} /></View>;
}

function Footprints({ tickets, pins, uriFor, select, search, onOpen, onLocate, onCancel }) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => findFootprints(tickets, query), [tickets, query]);
  const cats = new Set(results.map(catKey)).size;
  return (
    <ScrollView nestedScrollEnabled automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      style={s.list} contentContainerStyle={s.listContent} testID="places-roll">
      {select && <View style={s.row}>
        <Text style={s.title}>选择要标记的相遇</Text>
        <Pressable accessibilityRole="button" style={s.cancel} onPress={onCancel}>
          <Text style={s.linkText}>取消选择</Text>
        </Pressable>
      </View>}
      <View style={s.search}>
        <Magnifier />
        <TextInput testID="footprint-search" accessibilityLabel="搜索猫咪或地点" value={query} autoFocus={search}
          onChangeText={setQuery} placeholder="猫名、地点或日期" placeholderTextColor={color.muted}
          autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" style={s.field} />
      </View>
      <Text style={s.summary}>{cats} 只猫  ·  {results.length} 次相遇</Text>
      {!results.length && <Text style={s.hint}>{tickets.length ? '没有找到这次相遇，试试其他名字或日期。' :
        '记下第一次相遇，地点就会出现在这里。'}</Text>}
      {results.map(item => <MapStub key={item.number} item={item} uriFor={uriFor} select={select}
        pinned={pins?.has(item.number)} onPress={() => onOpen(item)}
        onMark={onLocate && (() => onLocate(item))} />)}
    </ScrollView>
  );
}

function VisitTray({ selected, regionCount, hasVisits, uriFor, onOpen, onClear, onChoose }) {
  if (!selected) {
    const caption = regionCount ? regionCount + ' 个区域 · 点标记回看' :
      hasVisits ? '还没有标记' : '先记一次相遇，再来标记地点。';
    return (
      <View testID="map-overview" style={s.overview}>
        <Text style={s.caption}>{caption}</Text>
        {hasVisits && <Pressable accessibilityLabel="选择相遇并标记" accessibilityRole="button"
          onPress={onChoose} style={s.add}>
          <Text style={s.addText}>＋ 标记相遇</Text>
        </Pressable>}
      </View>
    );
  }
  return (
    <View style={s.tray}>
      <View style={s.row}>
        <Text style={s.summary}>这个区域  ·  {selected.cards.length} 次相遇</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="收起区域相遇" style={s.close}
          onPress={onClear}><Text style={s.closeText}>×</Text></Pressable>
      </View>
      <ScrollView nestedScrollEnabled testID="places-roll" key={selected.cell.join(',')} style={s.visits}>
        {selected.cards.map(item => <MapStub key={item.number} item={item} uriFor={uriFor}
          onPress={() => onOpen(item)} />)}
      </ScrollView>
    </View>
  );
}

// Only coarse grid cells and screen points cross the bridge. Resolve local
// photos here, after projection, without exposing a URI or ID to the map.
function MapSurface({ scene, onPickArea, onOpenArea, onMapFailure, onMapReady, groups, selected, uriFor, mapTouch, editing, onSearch, onOverview }) {
  const [points, setPoints] = useState([]);
  const projection = !editing && supportsProjection();
  const unlock = () => { if (mapTouch) mapTouch.current = false; };
  useEffect(() => unlock, [mapTouch]);
  return (
    <View style={s.map} onTouchStart={() => { if (mapTouch) mapTouch.current = true; }} onTouchEnd={unlock} onTouchCancel={unlock}>
      <MapView style={StyleSheet.absoluteFill} scene={scene}
        {...(projection ? { onProjection: e => setPoints(e.nativeEvent.points ?? []) } : {})}
        onPickArea={onPickArea} onOpenArea={onOpenArea} onMapFailure={onMapFailure} onMapReady={onMapReady} />
      {projection && points.map(([latE2,lonE2,x,y]) => {
        const key = latE2 + ',' + lonE2;
        const group = groups.get(key);
        if (!group || !Number.isFinite(x + y)) return null;
        const t = group.cards[0];
        const chosen = group === selected;
        const width = chosen ? 54 : 44;
        const edge = chosen ? ticketColor(t) : color.ink;
        return <Pressable key={key} testID={'area-' + t.number} accessibilityRole="button"
          accessibilityLabel={t.name + '所在区域，' + group.cards.length + '次相遇'}
          onPress={() => onOpenArea({ nativeEvent: { latE2, lonE2 } })}
          style={[s.marker, { left: x + '%', top: y + '%', marginLeft: -width / 2, marginTop: -width - 5,
            width, height: width, zIndex: chosen ? 3 : 1 }]}>
          <View style={[s.point, { backgroundColor: edge }]} />
          <View style={[s.round, { borderColor: edge }]}>
            <SlotPhoto ticket={t} uri={uriFor(t)} width={width-5} height={width-5} />
          </View>
          {group.cards.length > 1 && <View style={s.counter}>
            <Text style={s.counterText} maxFontSizeMultiplier={1.3}>{group.cards.length}</Text>
          </View>}
        </Pressable>;
      })}
      {!editing && <View style={s.tools}>
        <Pressable style={s.tool} accessibilityLabel="搜索相遇" accessibilityRole="button" onPress={onSearch}>
          <Magnifier />
        </Pressable>
        <View style={s.divider} />
        <Pressable style={s.tool} accessibilityLabel="显示全部标记" accessibilityRole="button" onPress={onOverview}>
          <View style={s.frame}><View style={s.dot} /></View>
        </Pressable>
      </View>}
    </View>
  );
}

export function EncounterMap({ tickets, ticket: linked, uriFor, motion, onClose, embedded, onOpen, onLocation, mapTouch }) {
  const [editing, setEditing] = useState(null);
  const [choosing, setChoosing] = useState(false);
  const ticket = linked ?? editing;
  const [pins, setPins] = useState(null);
  const [readError, setReadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState(false);
  const [proposal, setProposal] = useState(null);
  const [area, setArea] = useState(null);
  const [mode, setMode] = useState('map');
  const [revision, setRevision] = useState(0);
  const [card, setCard] = useState(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    store.load().then(value => { if (active) setPins(value); },
      () => { if (active) setReadError(true); });
    listeners.add(setPins);
    return () => { active = false; listeners.delete(setPins); };
  }, [retry]);
  const groups = useMemo(() => pins ? mapGroups(tickets, pins) : new Map(), [tickets, pins]);
  const current = ticket && pins?.get(ticket.number);
  const selected = area && groups.get(area.join(','));
  const trails = mode !== 'map';

  // Both native maps take their initial viewport at mount. Reframe only
  // on explicit navigation, never during a pan or a manual point change.
  function showArea(cell) {
    setMode('map');
    setArea(cell);
    setError(false);
    setRevision(n => n + 1);
  }

  function locate(item) {
    const cell = pins?.get(item.number);
    if (cell && hasEncounterMap()) showArea(cell);
    else if (onLocation) onLocation(item);
    else { setMode('map'); setEditing(item); setArea(null); }
  }

  function enable() {
    // Registration alone does not mount an MKMapView. Only this explicit
    // action can start a map session. Consent is not saved across sessions.
    try {
      const source = provider();
      if (!source) throw new Error();
      MapView ??= source === 'go' ? goMapView() : requireNativeView('EncounterMap');
      if (!MapView) throw new Error();
      setEnabled(true);
    } catch {
      Alert.alert('当前版本无法打开地图', '仍可按手填地点回看纪念卡。');
    }
  }

  function endEdit(cell = null) {
    setEditing(null);
    setProposal(null);
    setChoosing(false);
    setArea(cell);
  }

  async function persist(cell) {
    if (!ticket || !pins || lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      const updated = await store.save(ticket.number, cell);
      for (const update of listeners) update(updated);
      if (linked) onClose();
      else endEdit(cell);
    } catch {
      Alert.alert('标记未保存', '请稍后重试。原有收藏不受影响。');
    } finally {
      setSaving(false);
      lock.current = false;
    }
  }

  function remove() {
    Alert.alert('移除这次相遇的标记？', '只移除地图标记，保留纪念卡和手填地点。', [
      { text: '取消', style: 'cancel' },
      { text: '移除标记', style: 'destructive', onPress: () => persist(null) },
    ]);
  }

  function pick(event) {
    if (!ticket || lock.current || error) return;
    if (event.nativeEvent?.zoomIn) {
      setProposal(null);
      Alert.alert('请先放大地图', '找到相遇的大致区域，再长按选点。');
      return;
    }
    setProposal(eventCell(event));
  }

  function openArea(event) {
    const cell = eventCell(event);
    if (!ticket && cell && groups.has(cell.join(','))) setArea(cell);
  }

  const openTicket = embedded ? onOpen : setCard;
  const supported = hasEncounterMap();
  const title = card ? '相遇纪念卡' : ticket ? '标记相遇' : '相遇地图';
  return (
    <View style={[s.root, embedded && s.embedded]}>
      {!embedded && <View style={s.header}>
        <Header title={title} back="返回" disabled={saving}
          onBack={() => { if (!lock.current) card ? setCard(null) : editing || choosing ? endEdit() : onClose(); }} />
      </View>}
      {card && (
        <ScrollView contentContainerStyle={s.content}>
          <Ticket ticket={card} uri={uriFor(card)} motion={motion} />
        </ScrollView>
      )}
      <View style={[s.body, card && s.hidden]}>
        {!ticket && !choosing && (
          <View style={s.switcher}>
            {['相遇地图', '我的足迹'].map((label, index) => {
              const active = index === (trails ? 1 : 0);
              return <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: active }}
                style={[s.switchTab, active && s.activeTab]} onPress={() => {
                  if (!active) setMode(index ? 'trails' : 'map');
                }}>
                <Text style={[s.tabText, active && s.activeText]}>{label}</Text>
              </Pressable>;
            })}
          </View>
        )}
        {trails ? (
          <Footprints tickets={tickets} pins={supported ? pins : null} uriFor={uriFor} search={mode === 'search'}
            onOpen={openTicket} onLocate={supported || onLocation ? locate : undefined} />
        ) : (
          <View style={s.body} pointerEvents={choosing ? 'none' : 'auto'} accessibilityElementsHidden={choosing}
            importantForAccessibility={choosing ? 'no-hide-descendants' : 'auto'}>
            {enabled && <MapSurface key={revision} groups={groups} selected={selected} mapTouch={mapTouch}
              uriFor={uriFor} editing={!!ticket} scene={mapScene(groups, current ?? area, proposal, !!ticket)}
              onPickArea={pick} onOpenArea={openArea} onSearch={() => setMode('search')} onOverview={() => showArea(null)}
              onMapFailure={() => setError(true)} onMapReady={() => setError(false)} />}
            {enabled && !ticket && !error ? (
              <VisitTray selected={selected} regionCount={groups.size} hasVisits={tickets.length > 0}
                uriFor={uriFor} onOpen={openTicket} onChoose={() => setChoosing(true)} onClear={() => setArea(null)} />
            ) : (
              <ScrollView key={ticket?.number ?? (enabled ? 'map' : 'places')}
                nestedScrollEnabled testID="places-roll" style={enabled ? s.footer : s.list}
                contentContainerStyle={[s.content, embedded && { paddingHorizontal: 2, paddingBottom: 8 }]}>
                {ticket && <Text style={s.title}>{ticket.name} · {ticket.place} · {ticket.date} {ticket.time}</Text>}
                {readError ? (
                  <>
                    <Text style={s.hint}>暂时无法读取地图标记。已保留原数据，你仍可查看钱包。</Text>
                    <Action label="重试读取" onPress={() => { setReadError(false); setRetry(n => n + 1); }} />
                  </>
                ) : !pins ? <Text style={s.hint}>正在读取本机标记…</Text> : !supported ? (
                  <Text style={s.hint}>当前客户端没有可用的地图组件，仍可按手填地点回看。请使用支持地图的 iPhone 版本。</Text>
                ) : !enabled ? (
                  <View style={s.consent}>
                    <Text style={s.title}>{ticket ? current ? '此卡已有标记' : '给这一次相遇选个区域'
                      : selected ? '查看这个区域的 ' + selected.cards.length + ' 次相遇' : '我的地图 · ' + groups.size + ' 个区域'}</Text>
                    <Text style={s.hint}>联网加载 Apple 地图，中国大陆由高德提供地图服务。服务方可能获知浏览区域和网络信息。离开钱包地图页后会再次询问。</Text>
                    <Text style={s.hint}>不申请定位，不发送照片、名称或备注。手选位置按 0.01° 网格近似保存，仅留在本机。请避开住所和敏感地点。</Text>
                    <Action label="本次加载地图" disabled={saving} onPress={enable} />
                  </View>
                ) : (
                  <>
                    {error && (
                      <>
                        <Text style={s.hint}>底图加载遇到问题，请检查网络或返回按地点查看。标记仍在本机。</Text>
                        <Action label="重新加载" secondary disabled={saving}
                          onPress={() => { setError(false); endEdit(); setEnabled(false); }} />
                      </>
                    )}
                    {ticket && (
                      <>
                        <Text style={s.hint}>{proposal ? '已按 0.01° 网格取整，南北约 1.1 公里，东西宽度随纬度变化。仅在本机保存近似位置，不分享。长按可重选。'
                          : '双指放大，长按选取大致区域。返回会放弃未保存的选点。'}</Text>
                        <Action label={current ? '更新标记' : '保存标记'} loading={saving}
                          disabled={error || !proposal || saving} onPress={() => { if (proposal) persist(proposal); }} />
                        {!!editing && <Action secondary disabled={saving} label="取消标记" onPress={() => endEdit()} />}
                      </>
                    )}
                  </>
                )}
                {embedded && !enabled && !supported && tickets.map(item => (
                  <MapStub key={item.number} item={item} uriFor={uriFor}
                    onPress={() => openTicket(item)} onMark={() => onLocation(item)} />
                ))}
                {!!current && <Action secondary disabled={saving} label="移除本机标记" onPress={remove} />}
              </ScrollView>
            )}
          </View>
        )}
        {choosing && <View style={s.chooser}>
          <Footprints tickets={tickets} uriFor={uriFor} select onCancel={() => setChoosing(false)}
            onOpen={item => {
              setEditing(item);
              setChoosing(false);
              setArea(null);
              if (pins.has(item.number)) setRevision(n => n + 1);
            }} />
        </View>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, paddingTop: 16 },
  header: { paddingHorizontal: 20 },
  body: { flex: 1, minHeight: 0, overflow: 'hidden' },
  hidden: { display: 'none' },
  embedded: { minHeight: 0, overflow: 'hidden', paddingTop: 6, marginHorizontal: 8 },
  map: { flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: 18, backgroundColor: '#F1EDD8',
    borderWidth: 1.6, borderColor: color.ink },
  switcher: { flexDirection: 'row', alignSelf: 'center', width: '100%', maxWidth: 360, padding: 3,
    backgroundColor: '#EEE8D9', borderRadius: 27, marginBottom: 9 },
  switchTab: { flex: 1, minHeight: 44, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  activeTab: { backgroundColor: color.lip, borderColor: color.ink, borderWidth: 1.5, boxShadow: '0px 1.5px 0px #25251F' },
  tabText: { fontSize: 16, color: color.muted, fontWeight: '600' },
  activeText: { color: color.ink, fontWeight: '800' },
  tools: { position: 'absolute', zIndex: 4, top: 10, right: 10, backgroundColor: color.paper, borderRadius: 23,
    borderColor: color.ink, borderWidth: 1.5, boxShadow: '0px 2px 0px #25251F' },
  tool: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: color.line, marginHorizontal: 8 },
  lens: { width: 15, height: 15, marginRight: 3, marginBottom: 3, borderRadius: 8, borderWidth: 2, borderColor: color.ink },
  handle: { position: 'absolute', right: -7, bottom: -4, width: 8, height: 2.5, borderRadius: 2,
    transform: [{ rotate: '45deg' }], backgroundColor: color.ink },
  frame: { width: 19, height: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 2,
    borderRadius: 5, borderColor: color.ink, borderStyle: 'dashed' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: color.ink },
  consent: { backgroundColor: color.paper, gap: 12, padding: 14, borderRadius: 18, borderWidth: 1.5, borderColor: color.ink },
  list: { flex: 1, minHeight: 0 },
  listContent: { paddingHorizontal: 5, paddingBottom: 18 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, marginVertical: 6,
    borderWidth: 1.4, borderColor: color.ink, borderRadius: 24, backgroundColor: color.paper },
  field: { flex: 1, minHeight: 44, color: color.ink, fontSize: 16, paddingVertical: 6, backgroundColor: 'transparent' },
  summary: { color: color.muted, fontSize: 14, fontWeight: '700', marginVertical: 6, flexShrink: 1 },
  chooser: { ...StyleSheet.absoluteFill, backgroundColor: color.paper },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  cancel: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 5 },
  tray: { maxHeight: '39%', paddingLeft: 4, marginTop: 2 },
  visits: { flexShrink: 1, flexGrow: 0, minHeight: 0 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 25, fontWeight: '600', color: color.ink },
  overview: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, minHeight: 56,
    paddingLeft: 4, paddingVertical: 6 },
  caption: { flex: 1, color: color.muted, fontSize: 14, fontWeight: '600' },
  add: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: color.ink, borderRadius: 24 },
  addText: { fontSize: 15, fontWeight: '700', color: color.paper },
  stub: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, gap: 6,
    borderBottomWidth: 1, borderColor: color.line },
  stubMain: { flexDirection: 'row', flex: 1, gap: 10, alignItems: 'center' },
  thumb: { borderRadius: 23, overflow: 'hidden' },
  marker: { position: 'absolute', alignItems: 'center' },
  counter: { position: 'absolute', top: 0, right: -5, minWidth: 20, minHeight: 20, borderRadius: 12,
    backgroundColor: color.lip, borderWidth: 1.5, borderColor: color.ink, justifyContent: 'center', alignItems: 'center' },
  counterText: { fontSize: 12, color: color.ink, fontWeight: '800', paddingHorizontal: 3 },
  point: { position: 'absolute', bottom: -3, width: 13, height: 13, transform: [{ rotate: '45deg' }] },
  round: { borderRadius: 32, overflow: 'hidden', borderWidth: 2.5,
    backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  sub: { color: color.muted, fontSize: 14, fontWeight: '500', marginTop: 3 },
  linkText: { color: color.ink, fontSize: 14, fontWeight: '600' },
  place: { minWidth: 56, minHeight: 46, paddingLeft: 8, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderColor: color.line },
  footer: { flexGrow: 0, maxHeight: '45%' },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 42, gap: 12 },
  hint: { fontSize: 15, lineHeight: 22, color: color.muted },
  title: { fontSize: 17, fontWeight: '600', color: color.ink, flexShrink: 1 },
});
