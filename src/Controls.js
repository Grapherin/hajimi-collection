import { useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { Artwork, color, Icon } from './Ticket';
import { originalFrame, validFrame } from './framing';
import { ticketColor } from './collection';
import { validEncounter } from './wallet';

export function Action({ icon, label, onPress, secondary, disabled, loading, paired }) {
  const tint = secondary ? color.primary : '#FFFFFF';
  return (
    <Pressable
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      onPress={onPress}
      style={({ pressed }) => [
        s.action, paired && s.paired, secondary && s.secondary, disabled && s.disabled, pressed && s.pressed,
      ]}
    >
      {loading ? <ActivityIndicator color={tint} /> : icon && <Icon name={icon} size={21} tint={tint} />}
      <Text style={[s.label, { color: tint }]} maxFontSizeMultiplier={1.25}
        adjustsFontSizeToFit={paired} numberOfLines={paired ? 1 : undefined}>{label}</Text>
    </Pressable>
  );
}

export function Header({ title, back, onBack, onReplace, disabled, right, onRight }) {
  return (
    <View style={s.header}>
      <Pressable
        accessibilityRole="button" onPress={onBack} disabled={disabled}
        style={({ pressed }) => [s.back, pressed && s.pressed]}
      >
        {back !== '设置' && <Icon name="chevron" size={19} tint={color.primary} style={s.reverse} />}
        <Text style={s.link}>{back}</Text>
      </Pressable>
      <View style={{ flexShrink: 1, alignItems: 'center' }}>
        <Text accessibilityRole="header" style={s.heading} maxFontSizeMultiplier={1.2}>{title}</Text>
      </View>
      <View style={s.end}>
        {(onReplace || onRight) && (
          <Pressable accessibilityRole="button" onPress={onReplace || onRight} disabled={disabled} style={s.replace}>
            <Text style={s.link}>{onReplace ? '换图' : right}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function Privacy() {
  return (
    <View style={s.privacy}>
      <Icon name="lock" size={15} tint={color.muted} />
      <Text style={s.hint}>仅保存在本机</Text>
    </View>
  );
}

export function InspectCutout({ uri, disabled }) {
  const [visible, setVisible] = useState(false);
  const [light, setLight] = useState(false);
  const [size, setSize] = useState(null);
  const [failed, setFailed] = useState(false);
  const close = () => setVisible(false);
  const ink = { color: light ? color.ink : '#FFFFFF' };
  return (
    <>
      <Pressable
        accessibilityRole="button" style={s.next} disabled={disabled}
        onPress={() => { setFailed(false); setVisible(true); }}
      >
        <Icon name="zoom" size={17} tint={color.primary} />
        <Text style={s.smallLink}>放大查看</Text>
      </Pressable>
      {visible && (
        <Modal animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={close}>
          <View style={[s.viewer, { backgroundColor: light ? '#FAFAFA' : '#1F1C18' }]}>
            <View style={s.toolbar}>
              <Pressable accessibilityRole="button" onPress={close} style={s.next}>
                <Text style={[s.link, ink]}>关闭</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setLight(!light)} style={s.next}>
                <Text style={[s.link, ink]}>{light ? '换深色底' : '换浅色底'}</Text>
              </Pressable>
            </View>
            <ScrollView
              style={s.zoomArea}
              minimumZoomScale={1} maximumZoomScale={5}
              contentInsetAdjustmentBehavior="never"
              onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
            >
              {size && !failed && (
                <Image
                  accessibilityLabel="完整猫咪抠图" source={{ uri }} resizeMode="contain"
                  style={size} onError={() => setFailed(true)}
                />
              )}
            </ScrollView>
            <Text style={[s.hint, ink]}>
              {failed ? '无法显示这张抠图' : Platform.OS === 'ios' ? '双指缩放，查看轮廓细节' : '可切换底色查看轮廓'}
            </Text>
          </View>
        </Modal>
      )}
    </>
  );
}

export function chooseSource(automatic, onPick) {
  const choices = [
    { text: '从相册导入透明 PNG', onPress: () => onPick('png') },
    { text: '从文件导入透明 PNG', onPress: () => onPick('file') },
    { text: '取消', style: 'cancel' },
  ];
  if (automatic) {
    choices.unshift(
      { text: '拍照抠图', onPress: () => onPick('camera') },
      { text: '相册抠图', onPress: () => onPick('photo') },
    );
  }
  Alert.alert('选择猫咪图片', undefined, choices);
}

export function Sources({ automatic, onPick, busy }) {
  return (
    <View style={s.pair}>
      <Action
        paired icon={automatic ? 'camera' : 'album'} label={automatic ? '拍照抠图' : '从相册导入'}
        onPress={() => onPick(automatic ? 'camera' : 'png')} disabled={!!busy}
      />
      <Action
        paired secondary icon={automatic ? 'album' : 'folder'} label={automatic ? '相册抠图' : '从文件导入'}
        onPress={() => onPick(automatic ? 'photo' : 'file')} disabled={!!busy}
      />
    </View>
  );
}

const directions = [
  ['向左移动', 'x', -2, '180deg'],
  ['向右移动', 'x', 2, '0deg'],
  ['向上移动', 'y', -2, '-90deg'],
  ['向下移动', 'y', 2, '90deg'],
];

function FrameControls({ frame = originalFrame, onChange }) {
  function adjust(label, field, delta, child) {
    const next = { ...frame, [field]: frame[field] + delta };
    const disabled = !validFrame(next);
    return (
      <Pressable
        key={label} accessibilityRole="button" accessibilityLabel={label}
        disabled={disabled} accessibilityState={{ disabled }}
        onPress={() => onChange({ frame: next, checked: false })}
        style={({ pressed }) => [s.step, disabled && s.disabled, pressed && s.pressed]}
      >
        {child}
      </Pressable>
    );
  }

  return (
    <View style={s.adjustments}>
      <View style={s.adjustRow}>
        {adjust('缩小猫咪', 'zoom', -10, <Text style={s.sign}>−</Text>)}
        <Text style={s.scale}>{frame.zoom}%</Text>
        {adjust('放大猫咪', 'zoom', 10, <Text style={s.sign}>+</Text>)}
        <Pressable
          accessibilityRole="button" style={s.reset}
          onPress={() => onChange({ frame: undefined, checked: false })}
        >
          <Text style={s.smallLink}>还原</Text>
        </Pressable>
      </View>
      <View style={s.adjustRow}>
        {directions.map(([label, field, delta, rotate]) => adjust(label, field, delta,
          <Icon name="chevron" tint={color.primary} size={19} style={{ transform: [{ rotate }] }} />
        ))}
      </View>
    </View>
  );
}

export function Editor({
  draft, onChange, onPreview, onReady, onFailure, disabled, ready, groups, uriFor,
}) {
  const name = useRef(null);
  const place = useRef(null);
  const note = useRef(null);
  const [adjusting, setAdjusting] = useState(false);
  const [linking, setLinking] = useState(false);
  const { selection, index, checked } = draft;
  const uri = selection.uris[index];
  const count = selection.uris.length;
  const fields = [
    { field: 'name', label: '猫咪称呼', placeholder: '给它取个名字', max: 16, ref: name, next: place },
    { field: 'place', label: '相遇地点', placeholder: '比如，街角的面包店', max: 36, ref: place, next: note },
    { field: 'note', label: '一句备注', placeholder: '记下它当时的样子（选填）', max: 80, ref: note },
  ];

  function preview() {
    if (!validEncounter(draft.date, draft.time)) {
      Alert.alert('请核对相遇时间', '请输入有效日期与 24 小时制时间，例如 2026-12-18 和 09:30。');
      return;
    }
    if (!draft.name.trim()) return name.current?.focus();
    if (!draft.place.trim()) return place.current?.focus();
    if (!checked) {
      Alert.alert('请先检查抠图', '确认猫咪轮廓完整、背景已去除后，勾选图片下方的确认项。');
      return;
    }
    onPreview();
  }

  return (
    <View style={s.form}>
      <View style={s.review}>
        <Artwork review key={uri} uri={uri} frame={draft.frame} crop={draft.crop} onReady={onReady} onFailure={onFailure} />
        <View style={s.selector}>
          <InspectCutout key={uri} uri={uri} disabled={disabled || !ready} />
          <Pressable
            style={s.next} accessibilityRole="button" disabled={disabled || !ready}
            accessibilityState={{ expanded: adjusting }} onPress={() => setAdjusting(!adjusting)}
          >
            <Text style={s.smallLink}>{adjusting ? '收起调整' : '调整构图'}</Text>
          </Pressable>
        </View>
        {selection.crop && (
          <View style={s.selector}>
            <Text style={s.hint}>{draft.crop ? '已收起透明留白' : '保留原画布'}</Text>
            <Pressable
              style={s.next} accessibilityRole="button" disabled={disabled}
              onPress={() => onChange({ crop: draft.crop ? undefined : selection.crop, frame: undefined, checked: false })}
            >
              <Text style={s.smallLink}>{draft.crop ? '使用原画布' : '自动去留白'}</Text>
            </Pressable>
          </View>
        )}
        {selection.generated && count > 1 && (
          <View style={s.selector}>
            <Text style={s.hint}>本机抠图</Text>
            <Pressable
              style={s.next} accessibilityRole="button" disabled={disabled}
              onPress={() => onChange({ index: (index + 1) % count, frame: undefined, catId: undefined, checked: false })}
            >
              <Text style={s.smallLink}>切换主体 {index + 1}/{count}</Text>
              <Icon name="chevron" tint={color.primary} size={17} />
            </Pressable>
          </View>
        )}
        {adjusting && ready && (
          <FrameControls frame={draft.frame} onChange={onChange} />
        )}
        {selection.generated && (
          <Text style={s.reviewHint}>如果连周围的物品也抠了进来，点「换图」重选照片或导入透明 PNG。</Text>
        )}
        <Pressable
          accessibilityRole="checkbox" accessibilityState={{ checked }}
          onPress={() => onChange({ checked: !checked })} disabled={disabled || !ready}
          style={s.confirm}
        >
          <View style={[s.checkbox, checked && s.checked]}>
            {checked && <Icon name="check" tint="#FFFFFF" size={15} />}
          </View>
          <Text style={s.confirmText}>已确认猫咪完整，背景已去除</Text>
        </Pressable>
      </View>
      {groups.size > 0 && (
        <>
          <View style={s.pair}>
            <Pressable accessibilityRole="button" accessibilityLabel="以前见过它？" disabled={disabled}
              style={[s.mode, draft.catId != null && s.chosen]} onPress={() => setLinking(true)}>
              <Text style={s.fieldLabel}>又见面了</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={disabled}
              style={[s.mode, draft.catId == null && s.chosen]} onPress={() => onChange({ catId: undefined })}>
              <Text style={s.fieldLabel}>初次相遇</Text>
            </Pressable>
          </View>
          <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false}>
            {Array.from(groups, ([id, list]) => {
              const card = list.at(-1);
              return (
                <Pressable key={id} style={s.pickCat} disabled={disabled} accessibilityRole="button"
                  accessibilityLabel={'关联第' + id + '号猫卡，' + card.name} accessibilityState={{ selected: draft.catId === id }}
                  onPress={() => onChange({ catId: id, name: card.name })}>
                  <View style={[s.avatar, draft.catId === id && { borderColor: ticketColor(card) }]}>
                    <Artwork uri={uriFor(card)} compact crop={card.crop} />
                  </View>
                  <Text style={s.smallLink} numberOfLines={1}>{card.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}
      {linking && (
        <Modal presentationStyle="pageSheet" animationType="fade" onRequestClose={() => setLinking(false)}>
          <View style={[s.viewer, { padding: 22, backgroundColor: color.background }]}>
            <Header title="同一只猫" back="取消" onBack={() => setLinking(false)} />
            <Text style={s.hint}>按照片和地点确认，选中后本次相遇会记在原卡里。同名不会自动关联。</Text>
            <Pressable accessibilityRole="button" style={s.next} onPress={() => {
              onChange({ catId: undefined }); setLinking(false);
            }}><Text style={s.link}>暂不关联</Text></Pressable>
            <ScrollView>
              {Array.from(groups, ([id, list]) => (
                <Pressable accessibilityRole="button" key={id} style={s.groupButton} onPress={() => {
                  onChange({ catId: id, name: list.at(-1).name });
                  setLinking(false);
                }}>
                  <View style={{ width: 72 }}>
                    <Artwork uri={uriFor(list[0])} crop={list[0].crop} frame={list[0].frame}
                      portrait={!!list[0].portrait} compact />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={s.fieldLabel}>{list[0].name} · {list.length} 次</Text>
                    <Text style={s.smallLink}>{list[0].date}  {list[0].place}</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Modal>
      )}
      <View style={s.inputs}>
        <View style={s.field}>
          <Text style={s.fieldLabel}>相遇时间 · 当地时间，可补记</Text>
          <View style={s.pair}>
            <TextInput accessibilityLabel="相遇日期" value={draft.date} editable={!disabled}
              placeholder="YYYY-MM-DD" maxLength={10} style={[s.input, { flex: 1.6 }]}
              onChangeText={date => onChange({ date })} />
            <TextInput accessibilityLabel="相遇时分" value={draft.time} editable={!disabled}
              placeholder="HH:mm" maxLength={5} style={[s.input, { flex: 1 }]}
              onChangeText={time => onChange({ time })} />
          </View>
          {draft.catId != null && <Text style={s.smallLink}>记录到第 {draft.catId} 号猫卡，保留之前的照片和地点。</Text>}
        </View>
        {fields.map(({ field, label, placeholder, max, ref, next }, i) => (
          <View key={field} style={[s.field, s.separator]}>
            <View style={s.fieldHeader}>
              <Text style={s.fieldLabel}>{label}</Text>
              <Text style={s.counter}>{draft[field].length}/{max}</Text>
            </View>
            <TextInput
              accessibilityLabel={label}
              ref={ref}
              editable={!disabled}
              placeholder={placeholder}
              placeholderTextColor="#686454"
              selectionColor={color.primary}
              value={draft[field]}
              maxLength={max}
              onChangeText={(value) => onChange({ [field]: value })}
              returnKeyType={next ? 'next' : 'done'}
              submitBehavior={next ? 'submit' : 'blurAndSubmit'}
              onSubmitEditing={() => next?.current?.focus()}
              multiline={!next}
              style={s.input}
            />
          </View>
        ))}
      </View>
      <Action icon="ticket" label="预览纪念票" disabled={disabled || !ready} onPress={preview} />
    </View>
  );
}

const s = StyleSheet.create({
  mode: { flex: 1, borderWidth: 1.5, borderColor: color.ink, borderRadius: 26, alignItems: 'center', justifyContent: 'center', minHeight: 46 },
  chosen: { backgroundColor: color.lip },
  avatar: { width: 60, height: 60, borderRadius: 30, overflow: 'hidden', backgroundColor: '#FAF3DE', borderWidth: 3, borderColor: color.line },
  pickCat: { width: 72, alignItems: 'center', gap: 4 },
  action: {
    minHeight: 52, borderRadius: 28, gap: 8, alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 13, backgroundColor: color.primary,

  },
  secondary: { backgroundColor: color.paper, borderColor: color.ink, borderWidth: 1.4 },
  label: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.985 }] },
  disabled: { opacity: 0.48 },
  header: { marginBottom: 17, flexDirection: 'row', alignItems: 'center', minHeight: 46 },
  heading: { fontSize: 22, fontWeight: '900', letterSpacing: 1, textAlign: 'center', color: color.ink },
  end: { flex: 1, alignItems: 'flex-end' },
  back: { flex: 1, marginLeft: -4, minHeight: 44, alignItems: 'center', flexDirection: 'row', gap: 2 },
  replace: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  reverse: { transform: [{ rotate: '180deg' }] },
  link: { fontSize: 16, color: color.primary, fontWeight: '600' },
  smallLink: { fontSize: 14, color: color.primary, fontWeight: '600' },
  pair: { flexDirection: 'row', gap: 12 },
  paired: { flex: 1 },
  privacy: { flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 13, lineHeight: 19, color: color.muted, textAlign: 'center' },
  form: { gap: 11 },
  groupButton: { backgroundColor: color.paper, flexDirection: 'row', padding: 15, gap: 14,
    alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, marginBottom: 3 },
  viewer: { flex: 1, paddingTop: Platform.OS === 'android' ? 40 : 10, paddingBottom: 48 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 22 },
  zoomArea: { flex: 1, marginVertical: 14, marginHorizontal: 12 },
  review: { padding: 12, paddingBottom: 3, borderRadius: 21, backgroundColor: color.paper },
  reviewHint: { color: color.muted, fontSize: 13, lineHeight: 19, marginHorizontal: 5, marginBottom: 10 },
  adjustments: { padding: 6, backgroundColor: color.background, borderRadius: 14, marginBottom: 10 },
  adjustRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  step: { minWidth: 48, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  sign: { fontSize: 23, color: color.primary, fontWeight: '600' },
  scale: { color: color.ink, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  reset: { minWidth: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  selector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 5, marginTop: 4 },
  next: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 5 },
  confirm: { flexDirection: 'row', gap: 9, minHeight: 48, alignItems: 'center', paddingHorizontal: 5, borderTopWidth: 1, borderColor: color.line },
  checkbox: { height: 21, width: 21, borderRadius: 7, borderWidth: 1.5, borderColor: '#A38C78', justifyContent: 'center', alignItems: 'center' },
  checked: { backgroundColor: color.primary, borderColor: color.primary },
  confirmText: { color: color.ink, fontSize: 14, lineHeight: 21, flexShrink: 1 },
  inputs: { paddingHorizontal: 18, borderRadius: 20, backgroundColor: color.paper },
  field: { paddingTop: 14, paddingBottom: 9 },
  fieldHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  separator: { borderTopWidth: 1, borderColor: color.line },
  fieldLabel: { fontSize: 14, color: color.ink, fontWeight: '600' },
  counter: { fontSize: 12, color: color.muted, fontVariant: ['tabular-nums'] },
  input: { fontSize: 16, minHeight: 42, paddingHorizontal: 0, paddingVertical: 9, color: color.ink },
});
