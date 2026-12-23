import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { isRunningInExpoGo, requireNativeView, requireOptionalNativeModule } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createMomentStore, inlinePair, LimitedPhotoError, MomentError, movieDuration, pickMoment, recoverMoment } from './moments';

const store = createMomentStore(AsyncStorage, { Directory, File, Paths });
const ios = Platform.OS === 'ios';
function resolveViewer() {
  try {
    if (ios && requireOptionalNativeModule('EncounterLivePhoto')?.inlineVersion?.() === 1) {
      return { View: requireNativeView('EncounterLivePhoto') };
    }
    if (ios && isRunningInExpoGo?.() && requireOptionalNativeModule('ExpoLivePhoto')) {
      return { View: requireNativeView('ExpoLivePhoto'), go: true };
    }
  } catch { /* Older binaries and Expo Go retain the original still. */ }
  return null;
}
const Viewer = resolveViewer();
const readDuration = uri => movieDuration(new File(uri), FileMode.ReadOnly);

function recoveryReader() {
  if (!ios) return null;
  try {
    const local = requireOptionalNativeModule('EncounterLivePhoto');
    if (local?.selectedPair) return {
      getPermissionsAsync: ImagePicker.getMediaLibraryPermissionsAsync,
      requestPermissionsAsync: ImagePicker.requestMediaLibraryPermissionsAsync,
      getAssetInfoAsync: id => local.selectedPair(id),
    };
    const library = isRunningInExpoGo?.() && requireOptionalNativeModule('ExpoMediaLibrary');
    if (library?.getAssetInfoAsync && library.getPermissionsAsync && library.requestPermissionsAsync) return library;
  } catch { /* The original single-selection flow still works. */ }
  return null;
}

// Expo Go 58 exposes the ExpoLivePhoto view. It expects two file URLs,
// while our signed iOS build resolves two private filenames in Swift.
function InlineScene({ pair, record, onError }) {
  const ref = useRef(null);
  const started = useRef(false);
  const source = useMemo(() => ({ photoUri: record.stillUri, pairedVideoUri: record.movieUri }),
    [record.stillUri, record.movieUri]);
  const Player = Viewer.View;
  if (!Viewer.go) return <Player pair={pair} style={s.fill} pointerEvents="none" onPairError={onError} />;
  async function playOnce() {
    if (!ref.current || started.current) return;
    started.current = true;
    try { await ref.current.startPlayback('full'); }
    catch { if (ref.current) onError(); }
  }
  return <Player ref={ref} style={s.fill} pointerEvents="none" source={source}
    isMuted contentFit="contain" useDefaultGestureRecognizer={false}
    onLoadComplete={playOnce} onLoadError={onError} />;
}

export function useLiveBack(number, active, reduced) {
  const [record, setRecord] = useState(undefined);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [readError, setReadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [failed, setFailed] = useState(null);
  const [unreadable, setUnreadable] = useState(null);
  const gate = useRef(false);
  const current = useRef(null);
  useEffect(() => {
    if (!number || !ios) return;
    current.current = number;
    setReadError(false);
    setPending(null);
    setRecord(undefined);
    let mounted = true;
    store.load(number).then(value => {
      if (mounted) setRecord(value);
    }, () => { if (mounted) setReadError(true); });
    const change = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => { mounted = false; current.current = null; change.remove(); };
  }, [number, revision]);

  async function run(task) {
    if (gate.current || current.current !== number) return;
    gate.current = true;
    setBusy(true);
    try {
      await task();
    } catch (error) {
      if (current.current === number) Alert.alert('卡背实况照片', error instanceof MomentError ?
        error.message : '未能完成操作。请检查照片权限、文件是否已下载和本机空间。');
    } finally {
      setBusy(false);
      gate.current = false;
    }
  }

  function preview(next) {
    if (!next || current.current !== number) return;
    setUnreadable(null);
    setPending(next);
  }
  function askRecovery(asset, reader) {
    if (current.current !== number) return;
    if (!asset.assetId) throw new MomentError('系统没有给出这张照片的标识。请在本机「实况照片」相簿选择带 LIVE 标记的原片。');
    Alert.alert('补读这张实况？', '选择器只返回了静态图。可在本机查找这张照片的配对片段。若系统询问，请选「有限访问」并勾选同一张照片。无需开放整个相册，不下载或上传。', [
      { text: '取消', style: 'cancel' },
      { text: '补读实况', onPress: () => run(async () => {
        try {
          preview(await recoverMoment(asset, reader, readDuration));
        } catch (error) {
          if (!(error instanceof LimitedPhotoError) || !reader.presentPermissionsPickerAsync) throw error;
          if (current.current !== number) return;
          Alert.alert('尚未允许读取这张照片', error.message, [
            { text: '取消', style: 'cancel' },
            { text: '调整所选照片', onPress: () => run(() => reader.presentPermissionsPickerAsync()) },
          ]);
        }
      }) },
    ]);
  }
  function choose() {
    return run(async () => {
      const reader = recoveryReader();
      preview(await pickMoment(ImagePicker, 'livePhoto', readDuration,
        reader ? asset => askRecovery(asset, reader) : undefined));
    });
  }
  function save(selection) {
    return run(async () => {
      const result = await store.commit(number, record?.id ?? null, selection);
      if (current.current !== number) return;
      if (!result.cleaned) Alert.alert('卡背已更新', '部分旧副本未能清理。');
      setRecord(undefined);
      setPending(null);
      setRevision(n => n + 1);
    });
  }
  function remove() {
    Alert.alert('从卡背移除实况照片？', '只移除这张卡的实况副本，保留相册原件、猫卡、故事和地图。', [
      { text: '取消', style: 'cancel' },
      { text: '移除', style: 'destructive', onPress: () => save(null) },
    ]);
  }
  if (!ios || !number || (record && record.number !== number)) return {};
  const uri = pending?.still.uri ?? record?.stillUri;
  const broken = !!uri && unreadable === uri;
  const pair = inlinePair(record, { settled: active, active: foreground && !busy, reduced, pending });
  const missing = !!record && !record.stillUri;
  const staticOnly = !Viewer || !record?.available || reduced || failed === record?.id;
  const scene = uri && !broken ? (
    <View pointerEvents="none" style={s.mount}>
      <Image source={{ uri }} resizeMode="contain" style={s.fill} accessibilityLabel="相遇时的原场景"
        fadeDuration={0} onError={() => setUnreadable(uri)} />
      {pair && !staticOnly && (
        <InlineScene key={pair} pair={pair} record={record} onError={() => setFailed(record.id)} />
      )}
    </View>
  ) : null;

  function control(label, onPress, disabled = false) {
    return (
      <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={onPress} style={s.button}>
        <Text style={[s.label, disabled && s.muted]}>{label}</Text>
      </Pressable>
    );
  }
  const note = pending ? (broken ? '无法读取所选原图，请取消后重选。' :
    '确认后' + (record ? '会替换这张卡的旧实况。' : '会保存到本机。') + '原件可能含声音和位置元数据。') :
    readError ? '无法读取卡背记录，原数据已保留。' :
    broken || missing ? '实况原图暂不可用，仍可阅读故事。' :
    record && !record.available ? '配对资源不完整，已显示原图。' :
    record && failed === record.id ? '实况播放失败，已保留原图和配对片段。' :
    record && reduced ? '已开启减少动态，当前显示实况原图。' :
    record && staticOnly ? '当前版本仅显示实况原图，配对片段已保留。' : '';
  const tools = (
    <View style={s.tools}>
      {!!note && <Text style={s.hint}>{note}</Text>}
      {busy ? <Text style={s.hint}>正在处理实况照片…</Text> : readError ?
        control('重新读取', () => setRevision(n => n + 1)) :
        record !== undefined && (
          <View style={s.row}>
            {pending ? (
              <>
                {control('取消', () => setPending(null))}
                {control(record ? '确认替换' : '保存到卡背', () => save(pending), broken)}
              </>
            ) : (
              <>
                {control(record ? '更换实况照片' : '＋ 添加实况照片', choose)}
                {!!record && control('移除', remove)}
              </>
            )}
          </View>
        )}
    </View>
  );
  return { scene, tools, pending: !!pending };
}

const s = StyleSheet.create({
  mount: { ...StyleSheet.absoluteFill, overflow: 'hidden', backgroundColor: '#F2E8DA', borderRadius: 2 },
  fill: { position: 'absolute', width: '100%', height: '100%', left: 0, top: 0 },
  tools: { alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  button: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  label: { fontSize: 15, fontWeight: '600', color: '#171815' },
  muted: { opacity: 0.5 },
  hint: { color: '#58584D', fontSize: 14, textAlign: 'center', lineHeight: 20, paddingHorizontal: 10 },
});
