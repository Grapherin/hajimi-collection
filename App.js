import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, BackHandler, Keyboard, Platform, Pressable, ScrollView,
  SafeAreaView, StatusBar, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { createWallet, localDate, localTime, validEncounter } from './src/wallet';
import { createPhotos, PhotoError } from './src/photos';
import { color, Ticket } from './src/Ticket';
import { Action, chooseSource, Editor, Header, InspectCutout, Privacy } from './src/Controls';
import { ThumbnailEditor } from './src/CollectionViews';
import { CatMark, MarkChoices } from './src/CatMarks';
import { WalletBook } from './src/WalletBook';
import { AwardBanner, CollectionPanel } from './src/Badges';
import { walletBadges, catGroups, catKey, coverSelection, withComposition, earnedNow, preferences, prefKey, timeline, wornBadges, withPins, withPinPoses } from './src/collection';
import { useMotion } from './src/motion';
import { createFeedback } from './src/haptics';
import { slotRoll, createSlotStore } from './src/slotOrder';
import { walletLayout } from './src/walletLayout';

const wallet = createWallet(AsyncStorage, { Directory, File, Paths });
const slots = createSlotStore(AsyncStorage);
const native = Platform.OS === 'ios' ? requireOptionalNativeModule('CatCutout') : null;
const feedback = Platform.OS === 'ios'
  ? createFeedback(native, requireOptionalNativeModule('ExpoHaptics'))
  : null;
const photos = createPhotos(ImagePicker, { File, FileMode, Paths }, native);
const cardEffects = { spatial: null };

export default function App() {
  const window = useWindowDimensions();
  const { width, height } = window;
  const layout = walletLayout(window, Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : null);
  const pageSize = layout.slots;
  // Session-only style review. No breed inference or change to a saved ticket.
  const [marks, setMarks] = useState({});
  const [markFor, setMarkFor] = useState(null);
  const [page, setPage] = useState(0);
  const grid = page === 1;
  const [decorating, setDecorating] = useState(false);
  const positions = useRef({ grid: 0, album: 0 });
  const [tickets, setTickets] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [screen, setScreen] = useState('collection');
  const [detail, setDetail] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loadedUri, setLoadedUri] = useState(null);
  const [busy, setBusy] = useState('');
  const [opened, setOpened] = useState(false);
  const [layoutRaw, setLayoutRaw] = useState(null);
  const [handling, setHandling] = useState(false);
  const [panel, setPanel] = useState(null);
  const [prefs, setPrefs] = useState(preferences);
  const locked = useRef(false);
  const selectionRevision = useRef(0);
  const motion = useMotion(prefs, feedback);
  const groups = useMemo(() => catGroups(tickets ?? []), [tickets]);
  const badges = useMemo(() => walletBadges(tickets ?? []), [tickets]);
  const worn = wornBadges(prefs, badges);
  const uri = draft?.selection.uris[draft.index];
  const ready = !!uri && uri === loadedUri;
  const container = [
    s.container,
    {
      paddingHorizontal: width < 360 ? 12 : 16,
      paddingTop: 12,
      paddingBottom: Platform.OS === 'android' ? 74 : 36,
    },
  ];

  async function load() {
    setLoadFailed(false);
    try {
      const rows = await wallet.load();
      // Broken appearance settings should never hide a readable wallet.
      try {
        const options = preferences(await AsyncStorage.getItem(prefKey));
        setPrefs(options);
      } catch {
        Alert.alert('未能读取偏好', '已暂用默认设置，原有卡片不受影响。');
      }
      try { setLayoutRaw(await slots.load()); }
      catch { setLayoutRaw(undefined); }
      setTickets(rows);
    } catch {
      setLoadFailed(true);
    }
  }
  useEffect(() => { load(); }, []);

  async function relocate(ticket, target, occupant) {
    if (locked.current || panel) return;
    locked.current = true;
    setBusy('正在保存卡位…');
    try {
      if (layoutRaw === undefined) throw new Error();
      const next = await slots.move(tickets, layoutRaw, ticket.number, target, occupant?.number ?? null, pageSize);
      setLayoutRaw(next);
      motion.pulse('lift');
    } catch {
      Alert.alert('卡位未更新', '原有收藏已保留。请重新打开钱包检查位置后再试。');
    } finally {
      locked.current = false;
      setBusy('');
    }
  }

  async function changePreferences(changes) {
    if (locked.current) return;
    if ('pin' in changes) return;
    const next = 'composition' in changes ? withComposition(prefs, changes.composition, badges, tickets)
      : 'pins' in changes ? withPins(prefs, changes.pins, badges)
      : 'pinPoses' in changes ? withPinPoses(prefs, changes.pinPoses, badges) : { ...prefs, ...changes };
    if (!next) { Alert.alert('无法保存布置', '请重新选择可用的小猫和已解锁的徽章。'); return false; }
    locked.current = true;
    setBusy('正在保存设置…');
    try {
      await AsyncStorage.setItem(prefKey, JSON.stringify(next));
      setPrefs(next);
      if ('pins' in changes) {
        setPanel(null);
        setDetail(null);
        setOpened(false);
        setScreen('collection');
      }
      return true;
    } catch {
      Alert.alert('未能保存设置', '已保留原来的设置，请稍后重试。');
      return false;
    } finally {
      locked.current = false;
      setBusy('');
    }
  }

  async function pick(source) {
    if (locked.current) return;
    locked.current = true;
    motion.cancel();
    Keyboard.dismiss();
    setBusy('选择图片…');
    try {
      const selection = await photos.pick(source, setBusy);
      if (!selection) return;
      photos.release(draft?.selection);
      setLoadedUri(null);
      const now = new Date();
      setDraft({
        name: '', place: '', note: '', date: localDate(now), time: localTime(now), ...draft,
        revision: ++selectionRevision.current,
        selection, index: 0, checked: false, frame: undefined, crop: selection.crop, catId: undefined,
      });
      setScreen('edit');
    } catch (error) {
      Alert.alert('未能添加图片', error instanceof PhotoError
        ? error.message
        : '请确认图片可在本机读取，或检查相机权限后重试。');
    } finally {
      locked.current = false;
      setBusy('');
    }
  }

  function back() {
    if (locked.current) return;
    Keyboard.dismiss();
    motion.cancel();
    if (screen === 'collection') {
      if (handling) return;
      if (decorating) setDecorating(false);
      else if (page > 0) setPage(page - 1);
      else setOpened(false);
    } else if (screen === 'preview') {
      setScreen('edit');
    } else if (screen === 'edit') {
      Alert.alert('放弃这张纪念票？', '尚未收藏的内容将被清除。', [
        { text: '继续制作', style: 'cancel' },
        { text: '放弃', style: 'destructive', onPress: () => {
          photos.release(draft.selection);
          setDraft(null);
          setScreen('collection');
        } },
      ]);
    } else {
      setDetail(null);
      setScreen('collection');
    }
  }

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'collection' && !opened && !decorating) return locked.current;
      back();
      return true;
    });
    return () => listener.remove();
  });

  async function save() {
    if (locked.current || !draft?.checked || !ready || !validEncounter(draft.date, draft.time)) return;
    locked.current = true;
    setBusy('正在收藏…');
    try {
      const next = await wallet.save(tickets, draft, uri);
      let layout = layoutRaw;
      if (layout === null && next[0].catId == null) {
        try {
          layout = await slots.initialize(tickets);
          setLayoutRaw(layout);
        } catch {
          // The encounter is already committed, so never offer a duplicate save.
          Alert.alert('猫卡已保存', '未能保存卡槽顺序，本次先按最新相遇排列。');
        }
      }
      setTickets(next);
      setDetail({ ticket: next[0], awards: earnedNow(badges, walletBadges(next)) });
      const cards = slotRoll(next, layout).cards;
      const index = cards.findIndex(t => t?.number === catKey(next[0]));
      positions.current.album = Math.max(0, index + 2 - pageSize);
      positions.current.grid = Math.max(0, Math.floor(index / 2));
      setOpened(true);
      setDraft(null);
      setScreen('saved');
      photos.release(draft.selection);
    } catch {
      Alert.alert('收藏失败', '这张票还在预览中。请检查本机剩余空间后重试，或返回编辑重新选图。');
    } finally {
      locked.current = false;
      setBusy('');
    }
  }

  function correctLink(ticket) {
    const restore = ticket.catId == null;
    const parent = ticket.catId ?? ticket.priorCatId;
    Alert.alert(restore ? '恢复原猫卡关联？' : '这次遇见的是另一只猫？',
      (restore ? '把本次记录放回第 ' + parent + ' 号猫卡。' : '本次相遇将单独显示为一张猫卡，之后可恢复原关联。') +
      '照片、地点和实况都保留。档案与徽章进度会按关联重新计算。', [
      { text: '取消', style: 'cancel' },
      { text: restore ? '恢复关联' : '分开记录', onPress: async () => {
        if (locked.current) return;
        locked.current = true;
        setBusy('正在更新关联…');
        try {
          const next = await wallet.toggleLink(tickets, ticket.number);
          setTickets(next);
          setDetail({ ticket: next.find(t => t.number === ticket.number) });
        } catch {
          Alert.alert('未更改关联', '记录已更新、关联有冲突或本机写入失败。请重新打开钱包核对。');
        } finally { locked.current = false; setBusy(''); }
      } },
    ]);
  }

  function onFailure(failedUri) {
    if (failedUri !== uri) return;
    setLoadedUri(null);
    Alert.alert('图片无法显示', '请返回编辑并更换图片，确认猫咪主体可以完整显示。');
  }

  function content() {
    if (!tickets) {
      return (
        <View style={s.center}>
          {loadFailed ? (
            <>
              <Text style={s.failure}>暂时无法读取钱包</Text>
              <Text style={s.hint}>已保留原有记录，请稍后重试。</Text>
              <Action label="重新读取" icon="ticket" onPress={load} />
            </>
          ) : <ActivityIndicator size="large" color={color.primary} />}
        </View>
      );
    }
    if (screen === 'collection') {
      function openCard(ticket, origin) {
        if (locked.current || panel) return;
        setDetail({ ticket, origin });
        setScreen('detail');
      }
      return (
        <WalletBook marks={marks} layout={layout} page={page} setPage={setPage} positions={positions.current} onMark={setMarkFor}
          onSettings={() => setPanel({ type: 'settings' })} handling={handling}
          layoutRaw={layoutRaw} onMove={relocate} onHandling={setHandling}
          tickets={tickets} opened={opened} setOpened={setOpened}
          onPick={pick} automatic={photos.automatic} busy={!!busy || !!panel} uriFor={wallet.uriFor} motion={motion}
          worn={worn} catCount={groups.size} portraits={coverSelection(tickets, prefs.cover)}
          candidates={Array.from(groups.values(), rows => rows[0])} badges={badges} cover={prefs.cover}
          editing={decorating} setEditing={setDecorating} onLocation={ticket => setPanel({ type: 'location', ticket })}
          pinPoses={prefs.pinPoses} onSaveCover={composition => changePreferences({ composition })}
          onBadges={id => setPanel({ type: 'badges', id })} onOpen={openCard}
        />
      );
    }

    const editing = screen === 'edit';
    const preview = screen === 'preview';
    const title = editing ? '记一次相遇' : preview ? '票券预览' : screen === 'saved' ? '已收入本机钱包' : '相遇纪念卡';
    const ticket = preview ? {
      number: (tickets[0]?.number ?? 0) + 1, date: draft.date,
      name: draft.name.trim(), place: draft.place.trim(), note: draft.note.trim(),
      frame: draft.frame, crop: draft.crop, catId: draft.catId, portrait: true,
    } : detail?.ticket;
    const visits = ticket ? timeline(groups.get(catKey(ticket)) ?? []) : [];
    const previous = ticket && visits.find(t => t.number !== ticket.number &&
      (t.date < ticket.date || (t.date === ticket.date && t.time && t.time < (ticket.time ?? draft?.time))));
    const image = preview ? uri : ticket && wallet.uriFor(ticket);
    return (
      <>
        <Header title={title} back={editing ? '取消' : preview ? '编辑' : page === 3 ? '地图' : grid ? '猫卡' : '卡册'}
          onBack={back} disabled={!!busy}
          onReplace={editing || preview ? () => chooseSource(photos.automatic, pick) : undefined} />
        {editing ? (
          <Editor key={draft.revision}
            draft={draft} ready={ready} disabled={!!busy} groups={groups} uriFor={wallet.uriFor}
            onChange={(changes) => setDraft(prev => ({ ...prev, ...changes }))}
            onReady={setLoadedUri} onFailure={onFailure}
            onPreview={() => { Keyboard.dismiss(); setScreen('preview'); }}
          />
        ) : (
          <>
            <Ticket key={ticket.number} ticket={ticket} uri={image} motion={motion} visits={visits}
              onLocation={preview ? undefined : () => setPanel({ type: 'location', ticket })}
              onVisit={preview ? undefined : t => setDetail({ ticket: t, back: true })} initialBack={detail?.back} origin={detail?.origin} previous={previous}
              draft={preview} covered={!!panel || !!markFor} effects={!preview && !panel ? cardEffects : undefined}
              disabled={!!busy} onReady={preview ? setLoadedUri : undefined} onFailure={preview ? onFailure : undefined} />
            {preview ? (
              <View style={s.save}>
                <Text style={s.hint}>{draft.date} {draft.time} · {draft.catId ? '记到第 ' + draft.catId + ' 号猫卡' : '新建猫卡'}</Text>
                <Action icon="ticket" label={busy || '收入钱包'} onPress={save} loading={!!busy} disabled={!ready} />
                <Privacy />
              </View>
            ) : (
              <>
                {!!detail.awards?.length && (
                  <AwardBanner awards={detail.awards} motion={motion}
                    onPress={() => setPanel({ type: 'badges', id: detail.awards.length === 1 ? detail.awards[0].id : null })} />
                )}
                <View style={s.timeline}>
                  <Text style={s.markLabel}>第 {catKey(ticket)} 号猫卡 · {visits.length} 次相遇</Text>
                  {visits.map(t => (
                    <Pressable accessibilityRole="button" key={t.number} disabled={!!busy}
                      accessibilityLabel={'查看相遇记录' + t.number + '，' + t.date + ' ' + (t.time ?? '未记时分') + '，' + t.place}
                      accessibilityState={{ selected: t.number === ticket.number }}
                      onPress={() => setDetail({ ticket: t })}
                      style={[s.visit, t.number === ticket.number && s.current]}>
                      <Text style={s.markLabel}>{t.date}  {t.time ?? '未记时分'}</Text>
                      <Text style={s.visitPlace} numberOfLines={1}>{t.place} · 记录 #{t.number}</Text>
                    </Pressable>
                  ))}
                </View>
                <View style={s.inspect}>
                  <InspectCutout uri={image} disabled={!!busy} />
                  <View style={s.returnButton}>
                    <Action secondary label={grid ? '返回猫卡' : '放回钱包'} onPress={back} disabled={!!busy} />
                  </View>
                </View>
                <Action secondary label={'相遇地点 · ' + ticket.place}
                  onPress={() => setPanel({ type: 'location', ticket })} />
                <Pressable accessibilityRole="button" disabled={!!busy || !!panel} style={s.chooseMark}
                  onPress={() => setMarkFor(ticket)}>
                  <CatMark id={marks[catKey(ticket)]} />
                  <Text style={s.markLabel}>试选猫咪标签</Text>
                </Pressable>
                {!ticket.catId && <ThumbnailEditor key={ticket.number} ticket={ticket} uri={image} disabled={!!busy || !!panel} />}
                {(ticket.catId || (ticket.priorCatId && visits.length === 1)) && (
                  <Pressable accessibilityRole="button" style={s.chooseMark} disabled={!!busy}
                    onPress={() => correctLink(ticket)}>
                    <Text style={s.markLabel}>{ticket.catId ? '认错了，分开这次相遇' : '恢复这次相遇的原关联'}</Text>
                  </Pressable>
                )}
              </>
            )}
          </>
        )}
      </>
    );
  }

  return (
    <View style={s.root}>
      <StatusBar barStyle="dark-content" />
      {screen === 'collection' && tickets ? (
        <SafeAreaView testID="wallet-safe-area" style={s.walletContainer}>
          {content()}
        </SafeAreaView>
      ) : (
        <SafeAreaView style={{ flex: 1 }} testID="sheet-safe-area">
          <ScrollView style={screen === 'collection' ? undefined : { marginHorizontal: 11, marginTop: layout.top + 1, marginBottom: layout.bottom + 1, borderRadius: 16 }}
            key={detail ? screen + '-' + detail.ticket.number : screen} contentInsetAdjustmentBehavior="never" automaticallyAdjustKeyboardInsets
            bounces={screen !== 'collection'}
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            contentContainerStyle={[container, screen !== 'collection' && s.sheet]}>
            {content()}
          </ScrollView>
        </SafeAreaView>
      )}
      {markFor && <MarkChoices ticket={markFor} selected={marks[catKey(markFor)]}
        onClose={() => setMarkFor(null)} onChoose={id => {
          setMarks(prev => ({ ...prev, [catKey(markFor)]: id }));
          setMarkFor(null);
        }} />}
      {panel && (
        <CollectionPanel panel={panel} badges={badges} catCount={groups.size} tickets={tickets}
          prefs={prefs} pins={worn.map(item => item.id)} onChange={changePreferences}
          onClose={() => setPanel(null)} uriFor={wallet.uriFor} motion={motion} busy={!!busy} />
      )}
      {!!busy && screen !== 'preview' && !panel && (
        <View style={s.overlay}>
          <View style={s.progress}>
            <ActivityIndicator color={color.primary} />
            <Text style={s.hint} accessibilityLiveRegion="polite">{busy}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { borderRadius: 19, borderWidth: 1.5,
    borderColor: color.ink, backgroundColor: color.paper, boxShadow: '4px 3px 0 #D7FA78, 5px 4px 0 #171815' },
  root: { flex: 1, backgroundColor: color.background },
  walletContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { width: '100%', maxWidth: 496, alignSelf: 'center', flexGrow: 1 },
  save: { gap: 13, marginTop: 10 },
  timeline: { marginVertical: 10, gap: 5 },
  visit: { minHeight: 52, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: color.paper },
  current: { backgroundColor: color.lip },
  visitPlace: { fontSize: 13, color: color.muted, marginTop: 3 },
  inspect: { flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'center',
    flexWrap: 'wrap', gap: 12, marginTop: 10 },
  chooseMark: { minHeight: 46, alignItems: 'center', flexDirection: 'row', gap: 7, justifyContent: 'center' },
  markLabel: { color: color.primary, fontSize: 15, fontWeight: '600' },
  returnButton: { width: '47%', minWidth: 132 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  failure: { color: color.ink, fontSize: 21, fontWeight: '700', textAlign: 'center' },
  hint: { color: color.muted, textAlign: 'center', fontSize: 15 },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: '#30231D33' },
  progress: { gap: 12, alignItems: 'center', backgroundColor: color.paper, borderRadius: 18, padding: 24 },
});
