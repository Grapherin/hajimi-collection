import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Action, Header } from './Controls';
import { color, Layer, material, Pin, serif, Ticket } from './Ticket';
import { move, range, useProgress } from './motion';
import { indexPlaces } from './places';
import { EncounterMap, hasEncounterMap } from './EncounterMap';
import { privacySections, publisher, supportSections } from './notice';

export function AwardBanner({ awards, motion, onPress }) {
  const entry = useProgress(0);
  const { reduced, pulse, cancel } = motion;
  // A motion preference change can restart the entry animation, not the reward.
  const onUnlock = useRef(pulse);
  useEffect(() => {
    onUnlock.current('award', 100);
    return cancel;
  }, [cancel]);
  useEffect(() => move(entry, 1, reduced ? 100 : 600), [entry, reduced]);
  const style = {
    opacity: range(entry, [0, 0.5], [0, 1]),
    transform: reduced ? [] : [
      { translateY: range(entry, [0, 0.6], [8, 0]) },
      { scale: range(entry, [0, 0.5, 0.72, 1], [0.9, 1.025, 1, 1]) },
    ],
  };
  return (
    <Animated.View style={style}>
      <Pressable accessibilityRole="button" accessibilityLabel="查看新徽章" style={s.banner} onPress={onPress}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color.lip }]} pointerEvents="none" />
        <Pin id={awards[0].id} size={68} />
        <View style={s.grow}>
          <Text style={s.bannerSmall}>{awards.length > 1 ? '获得 ' + awards.length + ' 枚新徽章' : '获得新徽章'}</Text>
          <Text style={s.bannerName} numberOfLines={1}>{awards.map(a => a.name).join('、')}</Text>
        </View>
        <Text style={s.view}>查看 ›</Text>
      </Pressable>
    </Animated.View>
  );
}

const samples = [
  ['snap', '打开'], ['close', '合上'], ['lift', '抽卡'], ['flip', '翻面'], ['award', '获章'],
];

function Settings({ prefs, onChange, motion, busy, onSection }) {
  const { available, pulse, cancel } = motion;
  useEffect(() => cancel, [cancel]);
  const controls = [
    ['reduced', '减少动态', '以淡入淡出代替开合、抽卡和翻转。系统开启减弱动态效果时，始终尊重系统设置。'],
    ['haptics', '触感反馈', !available ? '当前版本未加载触感模块，仍可使用所有收藏功能。'
      : prefs.haptics ? '试试双拍触感，获章时还有第三段。试按不会改变收藏。' : '已关闭钱包、卡片和徽章的触感。'],
  ];
  return (
    <View style={s.settings}>
      {controls.map(([id, label, hint]) => (
        <View key={id} style={s.setting}>
          <View style={s.row}>
            <Text style={s.label}>{label}</Text>
            <Switch accessibilityLabel={label} disabled={busy || (id === 'haptics' && !available)}
              value={prefs[id] && (id !== 'haptics' || available)}
              trackColor={{ true: color.primary }} onValueChange={value => onChange({ [id]: value })} />
          </View>
          <Text style={s.hint}>{hint}</Text>
          {id === 'haptics' && available && prefs.haptics && (
            <View style={s.samples}>
              {samples.map(([kind, title]) => (
                <Pressable key={kind} accessibilityRole="button" accessibilityLabel={'试试' + title + '触感'}
                  onPress={() => pulse(kind)} disabled={busy}
                  style={({ pressed }) => [s.sample, pressed && s.sampleDown]}>
                  <Text style={s.sampleText}>{title}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ))}
      <View style={s.setting}>
        <Text style={s.label}>关于本机收藏</Text>
        <Text style={s.hint}>照片在本机处理。收藏的抠图、文字和徽章记录保存在应用内。应用不提供云端同步，卸载前请保留自己的照片。系统备份取决于设备设置。</Text>
        {['相遇地点', '隐私政策', '使用帮助'].map(label => (
          <Action key={label} label={label} secondary onPress={() => onSection(label)} disabled={busy} />
        ))}
      </View>
    </View>
  );
}

function PinPicker({ badges, pins, busy, onChange }) {
  const [chosen, setChosen] = useState(pins);
  const earned = badges.filter(item => item.earned);
  const toggle = id => setChosen(prev => prev.includes(id) ? prev.filter(key => key !== id) : [...prev, id]);
  const full = chosen.length === earned.length;
  return (
    <View style={s.detail}>
      <View style={s.row}>
        <Text style={s.label} maxFontSizeMultiplier={1.2}>已选 {chosen.length} / {earned.length} 枚</Text>
        <Pressable accessibilityRole="button" disabled={busy} style={s.mark}
          onPress={() => setChosen(full ? [] : [...new Set([...chosen, ...earned.map(b => b.id)])])}>
          <Text style={s.markText}>{full ? '全部摘下' : '全选'}</Text>
        </Pressable>
      </View>
      <Text style={s.hint}>轻点选中或摘下。保存后，点钱包上的“布置封面”就能调整小猫和徽章的位置、大小和角度。</Text>
      <View style={s.choices}>
        {earned.map(({ id, name }) => {
          const index = chosen.indexOf(id);
          return (
            <Pressable key={id} accessibilityRole="button" disabled={busy}
              accessibilityLabel={(index < 0 ? '选择' : '摘下') + name} accessibilityState={{ selected: index >= 0 }}
              onPress={() => toggle(id)} style={[s.choice, index >= 0 && s.chosen]}>
              <Pin id={id} size={53} />
              {index >= 0 && <View style={s.serial}>
                <Text style={s.serialText} allowFontScaling={false}>{index + 1}</Text>
              </View>}
              <Text style={s.state} maxFontSizeMultiplier={1.2}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
      <Action label="保存到封面" disabled={busy} onPress={() => onChange({ pins: chosen })} />
    </View>
  );
}

function BadgeTray({ title, items, pins, onSelect }) {
  return (
    <>
      <View style={[s.row, s.trayHeading]}>
        <Text style={s.label}>{title}</Text>
        <Text style={s.hint}>已获得 {items.filter(item => item.earned).length} / {items.length} 枚</Text>
      </View>
      <View style={s.tray}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color.lip }]} pointerEvents="none" />
        <View style={s.pad}>
          {items.map(item => {
            const state = item.earned ? pins.includes(item.id) ? '佩戴中' : '已获得'
              : item.cards.length + ' / ' + item.goal + ' ' + item.unit;
            return (
              <Pressable accessibilityRole="button" key={item.id} onPress={() => onSelect(item.id)}
                accessibilityLabel={'查看徽章' + item.name + '，' + state}
                style={({ pressed }) => [s.cell, pressed && { opacity: 0.72 }]}>
                <Pin id={item.id} locked={!item.earned} size={76} />
                <Text style={s.label} maxFontSizeMultiplier={1.2}>{item.name}</Text>
                <Text style={s.state}>{state}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </>
  );
}

function Places({ tickets, place, onPlace, onCard, onMap, linked }) {
  const supported = hasEncounterMap();
  const groups = useMemo(() => indexPlaces(tickets), [tickets]);
  const current = groups.find(group => group.name === place);
  if (current) return (
    <View style={s.detail}>
      <Text style={s.summary}>{current.name}{linked && current.cards.length > 1 ? ' · 其他相遇' : ''}</Text>
      {current.cards.filter(card => card.number !== linked?.number).map(card => (
        <View key={card.number} style={s.row}>
          <Pressable accessibilityRole="button" onPress={() => onCard(card)} style={[s.source, s.placeCard]}>
            <Text style={s.sourceName} numberOfLines={1}>{card.name}</Text>
            <Text style={s.date}>{card.date}  ›</Text>
          </Pressable>
          {supported && (
            <Pressable style={s.mark} accessibilityRole="button" onPress={() => onMap({ ticket: card })}
              accessibilityLabel={'标记第' + card.number + '次相遇'}>
              <Text style={s.markText}>标记</Text>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
  return (
    <View style={s.detail}>
      <Text style={s.hint}>按你填写的地点名称归类。同名地点放在一起，仅在本机查看，不读取定位。</Text>
      {!groups.length && <Text style={s.label}>收藏第一张卡后，地点会出现在这里。</Text>}
      {supported && groups.length > 0 && <Action secondary label="相遇地图" onPress={() => onMap({})} />}
      {groups.map(group => (
        <Pressable key={group.name} accessibilityRole="button" onPress={() => onPlace(group.name)} style={s.source}>
          <Text style={s.sourceName}>{group.name}</Text>
          <Text style={s.date}>{group.count} 只猫 · {group.cards.length} 次  ›</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function CollectionPanel({ panel, badges, catCount, tickets, prefs, pins, onChange, onClose, uriFor, motion, busy }) {
  const [id, setId] = useState(panel.id);
  const [source, setSource] = useState(null);
  const linked = panel.type === 'location' ? panel.ticket : null;
  const [section, setSection] = useState(linked ? '相遇地点' : null);
  const publicPage = section === '隐私政策' ? publisher.privacyUrl : publisher.supportUrl;
  const [place, setPlace] = useState(linked ? linked.place.trim() : null);
  const [mapTarget, setMapTarget] = useState(null);
  const current = badges.find(b => b.id === id);
  const settings = panel.type === 'settings';
  const worn = pins.includes(id);
  const [editingPins, setEditingPins] = useState(false);
  function back() {
    if (busy) return;
    if (editingPins) setEditingPins(false);
    else if (mapTarget) setMapTarget(null);
    else if (source) setSource(null);
    else if (linked) onClose();
    else if (place) setPlace(null);
    else if (section) setSection(null);
    else if (current && !panel.id) setId(null);
    else onClose();
  }
  const title = editingPins ? '批量佩戴' : source ? '相遇纪念卡' : section || (settings ? '钱包设置' : current ? '徽章详情' : '徽章盒');
  return (
    <Modal presentationStyle="pageSheet" animationType={motion.reduced ? 'fade' : 'slide'} onRequestClose={back}>
      <View style={s.root}>
        <Layer source={material.paper} style={{ opacity: 0.56 }} />
        {mapTarget ? (
          <EncounterMap tickets={tickets} ticket={mapTarget.ticket} onClose={() => setMapTarget(null)}
            motion={motion} uriFor={uriFor} />
        ) : <ScrollView key={source?.number ?? (place ? 'place-detail' : title)} contentInsetAdjustmentBehavior="always"
          contentContainerStyle={s.sheet}>
          <Header title={title} back={editingPins || source || section || (current && !panel.id) ? '返回' : '关闭'}
            onBack={back} disabled={busy} />
          {editingPins ? (
            <PinPicker badges={badges} pins={pins} busy={busy} onChange={onChange} />
          ) : source ? (
            <Ticket ticket={source} uri={uriFor(source)} motion={motion} />
          ) : section === '相遇地点' ? (
            <>
              {linked && <View style={s.detail}>
                <Text style={s.label}>{linked.name} · 记录 #{linked.number} · {linked.date} {linked.time}</Text>
                {hasEncounterMap() ? (
                  <>
                    <Action label="标记这次相遇" onPress={() => setMapTarget({ ticket: linked })} />
                    <Action secondary label="相遇地图" onPress={() => setMapTarget({})} />
                  </>
                ) : <Text style={s.hint}>当前可按地点回看。标记区域需要支持地图的 iPhone 版本。</Text>}
              </View>}
              <Places linked={linked} tickets={tickets} place={place} onPlace={setPlace} onCard={setSource} onMap={setMapTarget} />
            </>
          ) : section ? (
            <View style={s.settings}>
              {(section === '隐私政策' ? privacySections : supportSections).map(([label, body]) => (
                <View style={s.setting} key={label}>
                  <Text style={s.label}>{label}</Text>
                  <Text style={s.hint}>{body}</Text>
                </View>
              ))}
              {!!publisher.name && <Text style={s.hint}>{publisher.name}</Text>}
              {!!publisher.contact && <Text selectable style={s.hint}>{publisher.contact}</Text>}
              {!!publisher.effectiveDate && <Text style={s.hint}>生效日期 {publisher.effectiveDate}</Text>}
              {publicPage.startsWith('https://') && (
                <Action secondary label={'在浏览器中查看' + section}
                  onPress={() => Linking.openURL(publicPage).catch(() => {
                    Alert.alert('暂时无法打开网页', '仍可在这里阅读本机版本。');
                  })} />
              )}
            </View>
          ) : settings ? (
            <Settings prefs={prefs} onChange={onChange} motion={motion} busy={busy}
              onSection={setSection} />
          ) : current ? (
            <View style={s.detail}>
              <View style={s.preview}>
                <View style={[StyleSheet.absoluteFill, { backgroundColor: color.lip }]} pointerEvents="none" />
                <View style={s.largePin}>
                  <Pin id={id} size={126} locked={!current.earned} />
                </View>
              </View>
              <Text style={s.headline}>{current.name}</Text>
              <Text style={s.rule}>{current.rule}</Text>
              <Text style={s.progress}>{current.earned
                ? (worn ? '佩戴中' : '已获得')
                : current.cards.length + ' / ' + current.goal + ' ' + current.unit}</Text>
              {current.earned && (
                <>
                  <Action label={worn ? '摘下徽章' : '佩戴到钱包'} disabled={busy}
                    onPress={() => onChange({ pins: worn ? pins.filter(key => key !== id) : [...pins, id] })} />
                  <Text style={s.hint}>{worn ? '摘下后仍会保存在徽章盒里。' : '可同时佩戴多枚，已有的徽章会留在封面上。'}</Text>
                  <Text style={s.sources}>{current.category === 'cats' ? '每只猫的第一张卡' : '那时的相遇'}</Text>
                  {current.cards.map(item => (
                    <Pressable key={item.number} accessibilityRole="button" onPress={() => setSource(item)} style={s.source}>
                      <Text style={s.sourceName} numberOfLines={1}>{item.name} · {item.place}</Text>
                      <Text style={s.date}>{item.date}  ›</Text>
                    </Pressable>
                  ))}
                </>
              )}
            </View>
          ) : (
            <>
              <Text style={s.summary}>已收藏 {catCount} 只猫 · {badges.filter(b => b.earned).length} 枚徽章</Text>
              <Text style={s.hint}>按猫咪档案计数。手动关联的相遇算作同一只猫，未关联的卡各算一只。</Text>
              {badges.some(b => b.earned) && (
                <View style={s.arrange}>
                  <Action label={'批量佩戴 · 已戴 ' + pins.length + ' 枚'} onPress={() => setEditingPins(true)} disabled={busy} />
                </View>
              )}
              <BadgeTray title="猫咪收藏" items={badges.filter(b => b.category === 'cats')} pins={pins} onSelect={setId} />
              <BadgeTray title="相遇纪念" items={badges.filter(b => b.category !== 'cats')} pins={pins} onSelect={setId} />
              <Text style={s.footer}>轻点徽章，查看来历和佩戴方式</Text>
            </>
          )}
        </ScrollView>}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.background },
  sheet: { width: '100%', maxWidth: 458, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 48 },
  settings: { gap: 15 },
  setting: { backgroundColor: color.paper, borderRadius: 19, padding: 19, gap: 10 },
  samples: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sample: { flexGrow: 1, minWidth: 46, minHeight: 46, borderRadius: 13, paddingHorizontal: 6,
    alignItems: 'center', justifyContent: 'center', backgroundColor: color.background },
  sampleDown: { backgroundColor: color.line, transform: [{ scale: 0.96 }] },
  sampleText: { color: color.primary, fontWeight: '600', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hint: { fontSize: 14, color: color.muted, lineHeight: 22 },
  label: { fontFamily: serif, fontSize: 17, fontWeight: '600', color: color.ink, letterSpacing: 1 },
  banner: { minHeight: 108, paddingHorizontal: 22, paddingVertical: 16, gap: 14, flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1, gap: 6 },
  bannerSmall: { fontSize: 13, color: color.ink },
  bannerName: { fontSize: 20, color: color.ink, fontWeight: '600', letterSpacing: 1, fontFamily: serif },
  view: { color: color.ink, fontSize: 15 },
  arrange: { marginTop: 14 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { width: '31%', paddingVertical: 12, gap: 7, borderRadius: 15, alignItems: 'center',
    borderWidth: 1.5, borderColor: color.line, backgroundColor: color.paper },
  chosen: { borderColor: '#708159', backgroundColor: '#EDF1DD' },
  serial: { position: 'absolute', top: 4, right: 4, backgroundColor: '#52603D', width: 21, height: 21,
    borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  serialText: { fontSize: 12, color: '#FFFFFF', fontWeight: '700' },
  trayHeading: { marginTop: 22, marginBottom: 8, flexWrap: 'wrap' },
  tray: { paddingHorizontal: '5.8%', paddingVertical: 22, shadowColor: '#614239', shadowOpacity: 0.16,
    shadowRadius: 11, shadowOffset: { width: 2, height: 9 } },
  pad: { overflow: 'hidden', borderRadius: 15, backgroundColor: '#FFF9E9', flexDirection: 'row', flexWrap: 'wrap',
    paddingVertical: 6, borderWidth: 1.5, borderColor: color.edge },
  cell: { width: '50%', minHeight: 138, paddingVertical: 9, alignItems: 'center', justifyContent: 'center', gap: 3 },
  state: { fontSize: 12, color: color.ink, fontWeight: '600' },
  summary: { marginBottom: 8, fontSize: 20, fontWeight: '600', color: color.ink },
  footer: { textAlign: 'center', marginTop: 9, fontSize: 13, color: color.muted },
  detail: { gap: 13 },
  preview: { aspectRatio: 1.4, width: '95%', alignSelf: 'center', transform: [{ rotate: '-4deg' }], marginVertical: 16 },
  largePin: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
  headline: { fontFamily: serif, fontWeight: '600', color: color.ink, fontSize: 27, letterSpacing: 2, textAlign: 'center' },
  rule: { color: color.ink, textAlign: 'center', fontSize: 16 },
  progress: { marginBottom: 12, textAlign: 'center', color: color.muted },
  sources: { fontSize: 17, fontWeight: '600', marginTop: 18, color: color.ink },
  source: { flexDirection: 'row', minHeight: 50, gap: 8, alignItems: 'center', borderBottomWidth: 1, borderColor: color.line },
  sourceName: { flex: 1, color: color.primary, fontSize: 15 },
  placeCard: { flex: 1 },
  mark: { minWidth: 52, minHeight: 46, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  markText: { fontSize: 15, color: color.primary, fontWeight: '600' },
  date: { color: color.muted, fontSize: 14 },
});
