// In-memory React Native stand-ins and synthetic records only.
const { harness, mods } = require('./preview-live-back.cjs');
const assert = require('node:assert/strict');
const globals = `
const registry={${mods}};
let snapshot;
const dims={width:390,height:844,fontScale:1}, masks=new Map(),PNG=new Uint8Array(10);
const frame=0,running=false,cancelAnimationFrame=()=>{},schedule=()=>{},esc=String,lake=()=>'<scene/>';
`;
async function flows() {
  const order='@meow-pass/slots-v1';
  const roll=id=>q('ScrollView',p=>p.testID===id+'-roll');
  async function bottom(id) {
    roll(id).onScroll({nativeEvent:{contentOffset:{y:8000}}});await flush();
  }
  const pin='@meow-pass/mapkit-manual-e2-v1', pair='@meow-pass/moment-v1/1';
  const tickets=[1,2,3].map(n=>({number:n,name:'样本'+n,place:'湖边',date:'2026-11-01',
    note:'小路',photo:'cat-'+n+'-111.png',portrait:true})).reverse();
  data.set(WALLET,JSON.stringify(tickets));
  data.set(pin,JSON.stringify({format:'mapkit-manual-e2-v1',pins:[[1,0,0]]}));
  const resource=ext=>{const name='1-321.'+ext;files.set('file:///docs/meow-moments/'+name,PNG);return {name,bytes:10}};
  data.set(pair,JSON.stringify({version:1,kind:'livePhoto',id:321,number:1,duration:3000,still:resource('heic'),movie:resource('mov')}));
  const originals=[...data];
  const headKey='@meow-pass/head-v1/1';
  storage.setItem=async(k,v)=>{assert([order,headKey].includes(k));data.set(k,v)};
  mod.expo.requireNativeView=id=>id==='EncounterMap'?'TestMap':'SceneMock';
  mod.expo.requireOptionalNativeModule=id=>id==='EncounterLivePhoto'?{inlineVersion:()=>1}:id==='EncounterMap'?{gridVersion:()=>1}:null;
  for (const [width,height,fontScale] of [[320,568,1],[375,667,1.25],[390,844,1],[430,932,1.4]]) {
    Object.assign(dims,{width,height,fontScale});
    data.delete(order);data.delete(headKey);
    await start();
    assert(!tree.some(n=>n.props.accessibilityRole==='tab'));
    await press('打开钱包');await press('猫卡');
    const draws=timings.filter(t=>t===210).length;
    await press('第1号猫卡，样本1，2026-11-01');
    txt('相遇纪念卡');
    assert.equal(timings.filter(t=>t===210).length,draws+1,'detail animates from tapped grid tile');
    await press('试选猫咪标签');
    const available=tree.filter(n=>n.props.accessibilityLabel?.startsWith('试用'));
    assert.equal(available.length,15);
    assert.equal(new Set(available.map(n=>n.props.accessibilityLabel)).size,15);
    await press('试用布偶风');
    assert(tree.some(n=>n.props.testID==='mark-doll'));
    await press('调整卡册猫头');
    btn('选取猫脸中心').onPress({nativeEvent:{locationX:36,locationY:43}});render();
    await press('保存预览');
    const focus=data.get(headKey);
    assert.equal(JSON.parse(focus).x,36/205);
    await press('返回猫卡');await press('卡册');
    await press('试选第1号卡的猫咪标签');await press('试用橘白');
    assert(tree.some(n=>n.props.testID==='mark-ginger'));
    assert(!tree.some(n=>n.props.testID==='carry-card'));btn('合上钱包');
    await press('合上钱包');
    const {walletLayout,stackedLayout}=load('./src/walletLayout');
    const size=stackedLayout(walletLayout(dims));
    const h=size.height;
    const drag=async(id,dx,dy,terminate=false)=>{
      const g={dx,dy,x0:110,numberActiveTouches:1};
      const p=q('View',p=>p.testID===(id||'wallet-book'));
      p.onStartShouldSetPanResponderCapture?.();
      assert(p.onMoveShouldSetPanResponderCapture?.(null,g),id||'book');
      p.onPanResponderGrant(null,g);p.onPanResponderMove(null,g);render();
      if (id) {
        txt('No. ');
        assert(tree.some(n=>n.type==='Image'&&n.props.accessibilityLabel==='猫咪抠图'));
      }
      if(terminate)p.onPanResponderTerminate(null,g);else p.onPanResponderRelease(null,g);
      await flush();
    };
    const loose=()=>tree.some(n=>n.props.testID==='carry-card');
    await drag(undefined,-size.width*0.45,0,true);
    btn('打开钱包');await drag(undefined,-182,0);txt('样本1');
    const tabs=()=>tree.filter(n=>n.props.accessibilityRole==='tab').map(n=>[textOf(n.props.children),n.props.accessibilityState.selected]);
    assert.deepEqual(tabs(),[['卡册',true],['猫卡',false],['收藏',false],['地图',false]]);
    await drag(undefined,-90,0,true);btn('合上钱包');
    await drag(undefined,-90,0);btn('第1号猫卡，样本1，2026-11-01');
    assert.deepEqual(tabs(),[['卡册',false],['猫卡',true],['收藏',false],['地图',false]]);
    await drag(undefined,90,0,true);btn('返回卡册');
    await drag(undefined,90,0);btn('合上钱包');
    await press('前往猫卡');await press('整理');
    const {width:cardWidth,height:cardHeight,gap}=load('./src/walletLayout').gridLayout(walletLayout(dims));
    const toGap={dx:cardWidth+gap,dy:0,numberActiveTouches:1};
    const moveTile=async(number,g)=>{
      const tile=q('View',p=>p.testID==='tile-'+number);
      assert(tile.onMoveShouldSetPanResponderCapture(null,g));
      tile.onPanResponderGrant(null,{...g,dx:0,dy:0});await flush();
      tile.onPanResponderMove(null,g);await flush();
      tile.onPanResponderRelease(null,g);await flush();
      assert(!dialog && !btn('完成').disabled);
    };
    await moveTile(1,{...toGap,dx:0,dy:cardHeight+gap*2});
    assert(!data.has(order),'outside drop');
    await moveTile(1,toGap);
    assert.deepEqual(JSON.parse(data.get(order)).slots,[3,2,null,1]);
    await moveTile(1,{...toGap,dx:-toGap.dx});
    assert.deepEqual(JSON.parse(data.get(order)).slots,[3,2,1]);
    for(const [k,v] of originals)assert.equal(data.get(k),v);
    await press('完成');await press('返回卡册');
    assert.deepEqual(tabs(),[['卡册',true],['猫卡',false],['收藏',false],['地图',false]]);
    data.delete(order);await start();await press('打开钱包');
    assert(!q('View',p=>p.testID==='slot-1').onMoveShouldSetPanResponderCapture(null,{dx:0,dy:90,numberActiveTouches:1}));
    await press('露出第1号卡片');await drag('slot-1',-45,0,true);
    assert(!data.has(order)&&!loose());btn('合上钱包');
    await press('露出第1号卡片');txt('湖边');
    await drag('slot-1',0,-18);assert(loose());txt('放回原格');
    await drag('carry-card',51,2);assert(!loose()&&!data.has(order));
    await press('露出第1号卡片');await drag('slot-1',-68,0);await press('取消移动');assert(!loose()&&!data.has(order));
    await press('露出第1号卡片');await drag('slot-1',-22,-h);
    assert.equal(dialog[2][0].text,'取消');dialog[2][0].onPress();dialog=null;await flush();
    assert(!data.has(order));btn('合上钱包');
    await press('露出第1号卡片');await press('抽出第1号卡片');assert(loose());
    await press('插回第3格');assert(!loose()&&!data.has(order));
    await press('露出第1号卡片');await drag('slot-1',0,-4*h);assert(!data.has(order));
    await press('露出第1号卡片');await drag('slot-1',-68,0);await drag('carry-card',39,h);
    assert.deepEqual(JSON.parse(data.get(order)).slots,[3,2,null,1]);
    await new Promise(resolve=>setTimeout(resolve,125)); // cover suppresses accidental release taps
    await press('合上钱包');await press('打开钱包');
    await press('露出第1号卡片');await press('移至第2格，已有卡片');
    assert.equal(dialog[2][1].text,'交换位置');await dialog[2][1].onPress();dialog=null;await flush();
    assert.deepEqual(JSON.parse(data.get(order)).slots,[3,1,null,2]);
    const freeSlot=size.slots===4?3:size.slots;
    await press('露出第1号卡片');await press('移至空格'+freeSlot);
    assert.equal(JSON.parse(data.get(order)).slots[freeSlot-1],1);
    await start();await press('打开钱包');
    assert(!tree.some(n=>n.props.testID==='mark-ginger'));
    const img=q('Image',p=>p.testID==='thumb-1');
    assert(img.source.uri.endsWith('/cat-1-111.png'));
    assert.equal(data.get(headKey),focus);
    const ids=tree.filter(n=>n.props.accessibilityLabel?.startsWith('露出第')).map(n=>n.props.accessibilityLabel);
    assert.deepEqual(ids,(freeSlot===3?[3,1,2]:[3,2,1]).map(n=>'露出第'+n+'号卡片'));
    await press('猫卡');
    const visible=tree.filter(n=>/^grid-\d+$/.test(n.props.testID)).map(n=>n.props.testID);
    assert.deepEqual(visible,(freeSlot===3?[3,1,2]:[3,2,1]).map(n=>'grid-'+n));
    await press('卡册');
    await press('露出第1号卡片');await press('查看详情');
    assert(!tree.some(n=>n.type==='SceneMock'));await press('翻到背面');
    assert(tree.some(n=>n.type==='SceneMock'));assert(!tree.some(n=>n.type==='Modal'));
    await press('相遇地点 · 湖边');await press('标记这次相遇');txt('此卡已有标记');
    for(const [k,v] of originals)assert.equal(data.get(k),v);
    console.log('PASS',width,height,fontScale,size.slots,'slots: cover, swipe and raised edge pull, return, cancel, occupied, swap, last slot, reopen, live back & pin');
  }

  for (const [width,height,fontScale] of [[320,568,1],[375,667,1.25],[390,844,1],[430,932,1.4]]) {
    Object.assign(dims,{width,height,fontScale});
    const many=Array.from({length:13},(_,i)=>({...tickets.at(-1),number:13-i,
      name:'测试'+(13-i),photo:'cat-'+(13-i)+'-111.png'}));
    many.unshift({...many[12],number:14,catId:1,date:'2026-11-21',time:'17:40',place:'小巷',photo:'cat-14-111.png'});
    data.set(WALLET,JSON.stringify(many));data.delete(order);
    const before=[...data];
    await start();
    const layout=load('./src/walletLayout'), book=layout.walletLayout(dims);
    const sleeveColor=n=>Object.assign({},...q('AnimatedView',p=>p.testID==='sleeve-'+n).style).backgroundColor;
    await press('打开钱包');
    const cycle=[1,2,3,4,5].map(sleeveColor);
    assert.equal(new Set(cycle).size,5);
    assert.equal(sleeveColor(6),cycle[0]);
    await press('猫卡');
    assert(!tree.some(n=>n.props.testID==='grid-14'));
    const grid=layout.gridLayout(book);
    const gesture={dx:grid.width+grid.gap,dy:0,numberActiveTouches:1};
    const tile13=()=>q('View',p=>p.testID==='tile-13');
    assert(!tile13().onMoveShouldSetPanResponderCapture(null,gesture));
    await press('整理');
    assert(btn('返回卡册').disabled && btn('卡册').disabled);
    const hinge=q('View',p=>p.testID==='wallet-book');
    for (const g of [gesture,{...gesture,dx:-90},{...gesture,dx:0,dy:grid.height+grid.gap}]) {
      hinge.onStartShouldSetPanResponderCapture();
      assert(!hinge.onMoveShouldSetPanResponderCapture(null,g));
      const p=tile13();
      p.onTouchStart();await flush();
      assert(!roll('grid').scrollEnabled);
      assert(p.onMoveShouldSetPanResponderCapture(null,g));
      p.onPanResponderGrant(null,g);p.onPanResponderMove(null,g);await flush();
      assert(tree.some(n=>n.props.testID==='grid-in-hand'));
      if(g.dx>0) {
        p.onTouchEnd();p.onPanResponderRelease(null,g);await flush();
        assert(dialog[1].includes('13')&&dialog[1].includes('12'));
        dialog[2][0].onPress();dialog=null;
      } else {
        p.onTouchCancel();p.onPanResponderTerminate(null,g);
      }
      await flush();
      assert(!data.has(order)&&roll('grid').scrollEnabled);btn('完成');
    }
    await press('第13号猫卡，测试13，2026-11-01');
    await press('第12号猫卡，测试12，2026-11-01');
    assert(dialog[1].includes('13')&&dialog[1].includes('12'));
    dialog[2][0].onPress();dialog=null;await flush();
    assert(!data.has(order));await press('完成');
    const tile=q('Pressable',p=>p.testID==='grid-13');
    tile.onLongPress();await flush();
    const tilePan=q('View',p=>p.testID==='tile-13');
    assert(tilePan.onMoveShouldSetPanResponderCapture(null,gesture));
    tilePan.onPanResponderGrant(null,gesture);await flush();
    assert(tree.some(n=>n.props.testID==='grid-in-hand'));
    tilePan.onPanResponderRelease(null,gesture);await flush();
    assert(!data.has(order));await dialog[2][1].onPress();dialog=null;await flush();
    assert.deepEqual(JSON.parse(data.get(order)).slots.slice(0,3),[14,12,13]);
    await start();await press('打开钱包');await press('猫卡');
    assert.deepEqual(tree.filter(n=>/^grid-\d+$/.test(n.props.testID)).slice(0,2).map(n=>n.props.testID),['grid-12','grid-13']);
    await bottom('grid');
    await press('第1号猫卡，测试1，2026-11-01');
    txt('2 次相遇');txt('未记时分');
    await press('试选猫咪标签');await press('试用黑猫');
    await press('查看相遇记录14，2026-11-21 17:40，小巷');
    assert(tree.some(n=>n.props.testID==='mark-black'));
    assert(tree.some(n=>n.props.source?.uri?.endsWith('cat-14-111.png')));
    await press('翻到背面');assert(!tree.some(n=>n.type==='SceneMock'));
    await press('查看相遇记录1，2026-11-01 未记时分，湖边');
    await press('翻到背面');assert(tree.some(n=>n.type==='SceneMock'));
    await press('返回猫卡');assert(roll('grid').contentOffset.y>0);
    await press('卡册');assert.equal(roll('album').contentOffset.y,0);
    assert.deepEqual([1,2,3,4,5].map(sleeveColor),cycle,'swapping cats does not recolor sleeves');
    await press('露出第13号卡片');await bottom('album');
    assert.equal(sleeveColor(14),cycle[3],'empty sleeve stays in sequence after scroll');
    await press('移至空格14');
    const slots=JSON.parse(data.get(order)).slots;
    assert.equal(slots.at(-1),13);
    assert.equal(new Set(slots.filter(Boolean)).size,14);
    assert.equal(slots[0],14);
    await press('猫卡');assert(roll('grid').contentOffset.y>0);
    await press('卡册');assert(roll('album').contentOffset.y>0);
    await start();await press('打开钱包');await bottom('album');
    assert(!tree.some(n=>n.props.testID==='sleeve-15'),'no extra sleeves while browsing');
    await press('露出第13号卡片');
    assert.deepEqual([13,14,15,16].map(sleeveColor),[cycle[2],cycle[3],cycle[4],cycle[0]],'cycle after drop and reload');
    await press('取消移动');
    assert(!tree.some(n=>n.props.testID==='sleeve-15'),'spare targets collapse after cancel');
    for(const id of [1,13]){
      assert(q('Image',p=>p.testID==='thumb-'+id).source.uri.endsWith('/cat-'+id+'-111.png'));
    }
    await press('露出第1号卡片');await press('查看详情');await press('翻到背面');
    assert(tree.some(n=>n.type==='SceneMock'));
    await press('相遇地点 · 湖边');await press('标记这次相遇');txt('此卡已有标记');
    for(const [k,v] of before)assert.equal(data.get(k),v);
    console.log('PASS',width,'slots',book.slots,'independent rolls, long move, linked marks, photos, focus, pin, Live Photo after reload');
  }
  storage.setItem=async(k,v)=>data.set(k,v);
  data.clear();files.set(src,fixture);
  File.prototype.copy=async function(destination){ files.set(destination.uri, files.get(this.uri).slice()); };
  await start();
  for(const [date,time,place] of [['2026-12-18','08:15','湖边'],['2026-12-21','17:40','小巷']]){
    if(!tree.some(n=>n.props.accessibilityRole==='tab'))await press('打开钱包');
    await press('记一次相遇');await dialog[2].find(x=>x.text==='从文件导入透明 PNG').onPress();
    dialog=null;await flush();ready();
    if(rows().length){await press('又见面了');await press('踏雪 · 1 次')}
    else input('猫咪称呼','踏雪');
    input('相遇日期',date);input('相遇时分',time);input('相遇地点',place);
    await press('已确认猫咪完整');await press('预览纪念票');ready();await press('收入钱包');
    await press('放回钱包');
  }
  const log=rows();assert.equal(log[0].catId,1);
  await start();await press('打开钱包');
  assert.equal(tree.filter(n=>/^slot-\d+$/.test(n.props.testID)).length,1);
  await press('猫卡');await press('第1号猫卡，踏雪，2026-12-18');
  txt('2 次相遇');await press('查看相遇记录2，2026-12-21 17:40，小巷');
  await press('认错了，分开这次相遇');await dialog[2][1].onPress();await flush();
  assert.equal(rows()[0].catId,undefined);
  await press('恢复这次相遇的原关联');await dialog[2][1].onPress();await flush();
  assert.deepEqual(rows(),log);
  console.log('PASS 18/21 editor, manual identity, time, one cat card after reload, detach + restore');

  // A legacy wallet without a manual order starts with one cat and two encounters.
  data.delete(order);
  await start();await press('打开钱包');
  const addRow=n=>q('Pressable',p=>p.testID==='add-pocket-'+n);
  for(let n=2;n<=12;n++){
    addRow(n);
    await press('在空卡槽制卡');
    await dialog[2].find(x=>x.text==='从文件导入透明 PNG').onPress();
    dialog=null;await flush();ready();
    input('猫咪称呼','新猫'+n);input('相遇地点','花园');
    input('相遇日期','2026-12-22');input('相遇时分','17:40');
    await press('已确认猫咪完整');await press('预览纪念票');ready();
    await press('收入钱包');await press('放回钱包');
    q('View',p=>p.testID==='slot-'+(n+1));
    addRow(n+1);
    assert(!tree.some(node=>node.props.testID==='sleeve-'+(n+2)));
    assert.equal(tree.filter(node=>node.props.testID?.startsWith('add-pocket-')).length,1);
  }
  await start();await press('打开钱包');
  const ordered=()=>tree.filter(n=>/^slot-\d+$/.test(n.props.testID)).map(n=>n.props.testID);
  assert.deepEqual(ordered().slice(0,4),['slot-1','slot-3','slot-4','slot-5']);
  await bottom('album');addRow(13);
  assert.deepEqual(ordered().slice(-3),['slot-11','slot-12','slot-13']);
  assert.equal(rows().length,13);
  assert.deepEqual(rows().slice(-2),log);
  console.log('PASS automatic album growth through 12 cards, 13 encounters, next empty pocket and reload');

  // Only the appearance preference may change, never the underlying log or its attachments.
  const {pinInset}=load('./src/walletLayout');
  const badgeIds=()=>tree.map(n=>n.props.testID).filter(id=>id?.startsWith('cover-badge-')).map(id=>id.slice(12));
  for (const [width,height,fontScale] of [[320,568,1],[375,667,1.25],[390,844,1],[430,932,1.4]]) {
    Object.assign(dims,{width,height,fontScale});
    data.clear();
    const all=Array.from({length:51},(_,i)=>({...tickets[0],number:51-i,photo:'cat-'+(51-i)+'-111.png',
      date:'2026-11-'+String(1+i%28).padStart(2,'0'),...(i===0?{catId:1}:{})}));
    data.set(WALLET,JSON.stringify(all));data.set(pin,'pin-fixture');data.set(pair,'pair-fixture');
    data.set(order,JSON.stringify({version:1,slots:all.map(t=>t.number)}));
    const original=[...data];
    const legacy=JSON.stringify({pin:'moon',reduced:false,haptics:false});
    data.set(PREF,legacy);
    storage.setItem=async(k,v)=>{assert.equal(k,PREF);if(failPrefs)throw Error('full');data.set(k,v)};
    await start();assert.deepEqual(badgeIds(),['moon']);assert.equal(data.get(PREF),legacy);
    await press('徽章');await press('四猫小队');await press('佩戴到钱包');
    assert.deepEqual(badgeIds(),['moon','cats4']);
    await start();assert.deepEqual(badgeIds(),['moon','cats4']);
    await press('徽章');await press('批量佩戴');await press('全选');txt('已选 10 / 10 枚');
    await press('返回');await press('关闭');assert.deepEqual(badgeIds(),['moon','cats4']);
    await press('徽章');await press('批量佩戴');await press('全选');
    failPrefs=true;await press('保存到封面');assert.equal(dialog[0],'未能保存设置');dialog=null;
    assert.deepEqual(badgeIds(),['moon','cats4']);failPrefs=false;
    await press('保存到封面');await start();
    const full=badgeIds();assert.equal(full.length,10);assert.equal(new Set(full).size,10);
    assert.deepEqual(full.slice(0,2),['moon','cats4']);
    await press('打开钱包');await press('合上钱包');assert.deepEqual(badgeIds(),full);
    await press('徽章');await press('四猫小队');await press('摘下徽章');await start();
    assert.deepEqual(badgeIds(),full.filter(id=>id!=='cats4'));
    await press('徽章');await press('批量佩戴');await press('全选');await press('全部摘下');
    await press('选择猫咪小镇');await press('选择初见');await press('保存到封面');await start();
    assert.deepEqual(badgeIds(),['cats50','moon']);
    const initial=data.get(PREF);
    const handle=id=>q('View',p=>p.testID===id);
    const shape=()=>{
      const el=handle('cover-badge-moon');
      const style=Object.assign({},...el.style);
      return {right:style.right,top:style.top,size:el.children.props.size,angle:style.transform[0].rotate};
    };
    const baseShape=shape();
    assert(!tree.some(n=>n.props.testID==='pin-drag-moon'),'locked until explicit edit');
    await press('布置封面');
    const shift={dx:-24,dy:40,numberActiveTouches:1};
    const drag=handle('pin-drag-moon');
    assert.ok(drag.onStartShouldSetPanResponderCapture());
    drag.onPanResponderGrant();
    assert.equal(handle('wallet-book').onMoveShouldSetPanResponderCapture(null,{...shift,dx:-150}),false);
    drag.onPanResponderMove(null,shift);render();
    assert.ok(Math.abs(shape().top-baseShape.top-shift.dy)<0.001);
    assert.ok(Math.abs(shape().right-baseShape.right+shift.dx)<0.001);
    drag.onPanResponderMove(null,{...shift,dy:-1000});render();
    assert.ok(Math.abs(shape().top - (pinInset+7))<0.001,'stops at the top inset');
    drag.onPanResponderStart(null,{numberActiveTouches:2});render();
    assert.deepEqual(shape(),baseShape);
    await press('调整初见徽章');await press('微调');await press('放大');await press('左转');
    const edited=shape();
    assert.equal(edited.angle,(parseFloat(baseShape.angle)-15)+'deg');
    assert.ok(Math.abs(edited.size-baseShape.size-6)<0.001);
    await press('换一枚');btn('移除猫咪小镇');await press('换一枚');btn('移除初见');
    assert.equal(data.get(PREF),initial);
    failPrefs=true;await press('保存');assert.equal(dialog[0],'未能保存设置');dialog=null;
    assert.equal(data.get(PREF),initial);assert.deepEqual(shape(),edited);
    failPrefs=false;await press('保存');await start();
    const poses=opts().pinPoses;
    assert.deepEqual(shape(),edited);
    assert.deepEqual(Object.keys(poses),['cats50','moon']);
    await press('布置封面');await press('调整初见徽章');await press('重排');assert.deepEqual(shape(),baseShape);
    await press('取消');assert.deepEqual(shape(),edited);
    await press('布置封面');await press('调整猫咪小镇徽章');await press('微调');await press('右转');await press('缩小');await press('保存');
    assert.deepEqual(opts().pinPoses.moon,poses.moon);
    assert.notDeepEqual(opts().pinPoses.cats50,poses.cats50);
    await press('打开钱包');await press('合上钱包');assert.deepEqual(shape(),edited);
    await press('徽章');await press('批量佩戴');await press('摘下猫咪小镇');await press('摘下初见');
    await press('保存到封面');await start();assert.deepEqual(badgeIds(),[]);
    assert.equal(JSON.parse(data.get(PREF)).haptics,false);
    assert.deepEqual(opts().pinPoses.moon,poses.moon);
    await press('徽章');await press('初见');await press('佩戴到钱包');await start();
    assert.deepEqual(badgeIds(),['moon']);assert.deepEqual(shape(),edited);
    for(const [k,v] of original)assert.equal(data.get(k),v);
    console.log('PASS',width,'legacy pin, all 10, drag, multi-touch cancel, resize, angle, failed save, retry, clear, re-wear, reload, untouched records');
  }
  // Only synthetic in-memory URIs. A missing portrait must never change a
  // profile, its ticket number or the layout of the actual collection.
  const profiles=tickets.map((t,i)=>({...t,crop:[[400,760,8,12,384,730],[1100,630,0,0,1100,630],undefined][i]}));
  const latest={...profiles[2],number:4,catId:profiles[2].number,photo:'cat-4-111.png'};
  const records=JSON.stringify([latest,...profiles]);
  for(const [width,height,fontScale] of [[320,568,1],[390,844,1],[430,932,1.4]]){
    data.clear();Object.assign(dims,{width,height,fontScale});
    await start();
    btn('设置');btn('徽章');btn('打开钱包');
    q('SafeAreaView',p=>p.testID==='wallet-safe-area');
    assert(!tree.some(n=>n.type==='ScrollView'),'no outer scroll offset on the closed wallet');
    const footer=()=>Object.assign({},...q('View',p=>p.testID==='cover-footer').style);
    assert(footer().height>=44);
    assert(q('View',p=>p.testID==='cover-pocket').pointerEvents==='none');
    const shown=()=>tree.filter(n=>n.props.testID?.startsWith('cover-cat-')).map(n=>n.props.testID);
    assert.deepEqual(shown(),[]);
    data.set(WALLET,records);
    for(const t of [latest,...profiles])files.set('file:///docs/meow-pass/'+t.photo,PNG);
    await start();
    assert.deepEqual(shown(),['cover-cat-4','cover-cat-3','cover-cat-2']);
    for(const n of [4,3,2]){
      q('Image',p=>p.source?.uri?.endsWith('cat-'+n+'-111.png')&&p.onError).onError();
      await flush();assert(!shown().includes('cover-cat-'+n));
    }
    assert(!tree.some(n=>n.props.testID==='cover-garden'));
    await press('打开钱包');btn('露出第1号卡片');btn('试选第1号卡的猫咪标签');
    q('SafeAreaView',p=>p.testID==='wallet-safe-area');
    const lastSheet=Object.assign({},...q('AnimatedView',p=>p.testID==='sleeve-4').style);
    const blank=Object.assign({},...q('View',p=>p.testID==='empty-pocket-4').style);
    assert(lastSheet.height <= blank.height + 12,'the add pocket must not fill the scroll buffer');
    txt('01');txt('02');txt('03');
    await press('猫卡');btn('整理');btn('返回卡册');
    assert.equal(data.get(WALLET),records);
    await start();assert.equal(shown().length,3);
    console.log('PASS',width,'empty cover, latest portrait per cat, missing images, compact numbers, reload');
    assert(!tree.some(n=>n.props.testID==='pin-drag-cat-4'));
    await press('布置封面');await press('小猫');
    assert(!tree.some(n=>n.props.testID==='cover-footer'||n.props.testID==='cover-pocket'));
    const grip=q('View',p=>p.testID==='pin-drag-cat-4');
    const initialSize=Object.assign({},...grip.style).width;
    const two=(x,y)=>({nativeEvent:{touches:[{pageX:30,pageY:30},{pageX:x+30,pageY:y+30}]}});
    const g={dx:0,dy:0,numberActiveTouches:2};
    grip.onPanResponderGrant();grip.onPanResponderStart(two(100,0),g);
    grip.onPanResponderMove(two(0,70),g);render();
    grip.onPanResponderRelease(two(0,70),g);render();
    await press('保存');await start();
    const pose=opts().cover.poses['cat-4'];
    const coverWidth=load('./src/walletLayout').walletLayout(dims).shellWidth;
    assert(Math.abs(pose.angle-90)<0.01 && Math.abs(pose.size*coverWidth/initialSize-.70)<.002);
    assert(footer().height>=44);
    await press('布置封面');await press('小猫');await press('调整样本1小猫');
    await press('移除样本1');await press('取消');assert.equal(shown().length,3);
    await press('布置封面');await press('小猫');await press('调整样本1小猫');
    await press('移除样本1');await press('保存');await start();assert.equal(shown().length,2);
    await press('布置封面');await press('小猫');await press('添加样本1');await press('保存');await start();
    assert(shown().includes('cover-cat-4'));
    assert.equal(data.get(WALLET),records);
    console.log('PASS',width,'two-finger cat transform, cancel, remove and re-add, exact photo reload');
  }
  data.clear();
  for(const [key,value] of originals)data.set(key,value);
  mod.expo.requireOptionalNativeModule=id=>id==='EncounterMap'?{gridVersion:()=>1,markerVersion:()=>1}:
    id==='EncounterLivePhoto'?{inlineVersion:()=>1}:null;
  await start();await press('打开钱包');await press('收藏');txt('我的徽章');
  await press('前往地图');btn('本次加载地图');
  assert(!tree.some(n=>n.type==='TestMap'));
  await press('本次加载地图');
  const native=q('TestMap',()=>true);
  assert(!/样本|湖边|png|heic|mov|file:/.test(native.scene));
  native.onProjection({nativeEvent:{points:[[0,0,50,55],[1,0,22,40]]}});render();
  assert.equal(tree.filter(n=>n.props.testID?.startsWith('area-')).length,1);
  await press('样本1所在区域，1次相遇');await press('查看样本1在湖边的相遇');
  txt('相遇纪念卡');await press('地图');btn('本次加载地图');
  assert(!tree.some(n=>n.type==='TestMap'));
  for(const [key,value] of originals)assert.equal(data.get(key),value);
  console.log('PASS map consent, synthetic projection, card, back, no auto-reload or mutation');

  const repeat={...tickets[2],number:4,catId:1,date:'2026-11-21',time:'17:40',place:'小巷',photo:'cat-4-111.png'};
  data.set(WALLET,JSON.stringify([repeat,...tickets]));
  data.set(pin,JSON.stringify({format:'mapkit-manual-e2-v1',pins:[[1,0,0],[4,0,0],[2,2,4]]}));
  const visits=()=>tree.filter(n=>n.props.testID?.startsWith('visit-')).map(n=>n.props.testID);
  const scene=()=>JSON.parse(q('TestMap',()=>true).scene);
  const beforeMap=[...data];
  for(const [width,height,fontScale] of [[320,568,1],[375,667,1.25],[390,844,1],[430,932,1.4]]){
    Object.assign(dims,{width,height,fontScale});
    await start();await press('打开钱包');await press('地图');await press('我的足迹');
    assert(!tree.some(n=>n.type==='TestMap'));
    assert.deepEqual(visits(),['visit-4','visit-3','visit-2','visit-1']);
    btn('编辑地点，样本3，2026-11-01 · 记录 #3');
    input('搜索猫咪或地点','未知');txt('没有找到这次相遇');
    input('搜索猫咪或地点','样本1 11-21');assert.deepEqual(visits(),['visit-4']);
    await press('查看标记，样本1，2026-11-21 · 17:40 · 记录 #4');
    assert(!tree.some(n=>n.type==='TestMap'));await press('本次加载地图');
    assert.deepEqual(scene().focus,[0,0]);assert.deepEqual(visits(),['visit-4','visit-1']);
    await press('收起区域相遇');await press('搜索相遇');
    input('搜索猫咪或地点','样本2');await press('查看标记，样本2，2026-11-01 · 记录 #2');
    assert.deepEqual(scene().focus,[2,4]);assert.deepEqual(visits(),['visit-2']);
    await press('显示全部标记');assert.equal(scene().focus,null);assert.deepEqual(visits(),[]);
    await press('选择相遇并标记');input('搜索猫咪或地点','小巷');assert.deepEqual(visits(),['visit-4']);
    await press('取消选择');assert.equal(scene().editing,false);
    q('TestMap',()=>true).onOpenArea({nativeEvent:{latE2:0,lonE2:0}});await flush();
    await press('查看样本1在湖边的相遇');txt('相遇纪念卡');await press('翻到背面');
    assert(tree.some(n=>n.type==='SceneMock'));
    for(const [key,value] of beforeMap)assert.equal(data.get(key),value);
    console.log('PASS',width,'offline search, consent, area focus, overview, cancel and two encounters to original live back');
  }
  for(const [key,value] of originals)data.set(key,value);

  // Exercise the Go adapters with stand-ins only. No MapKit requests or photos.
  mod.expo.isRunningInExpoGo=()=>true;
  let reads=0;
  const library={
    getPermissionsAsync:async()=>({granted:true,accessPrivileges:'limited'}),
    requestPermissionsAsync:assert.fail,
    getAssetInfoAsync:async(id,options)=>{
      assert.equal(id,'sample-only');assert.equal(options.shouldDownloadFromNetwork,false);reads++;
      return {id,pairedVideoAsset:{uri:'file:///cache/synthetic.MOV',mediaType:'pairedVideo',duration:2.95}};
    },
  };
  mod.expo.requireOptionalNativeModule=id=>id==='ExpoLivePhoto'?{}:id==='ExpoMediaLibrary'?library:null;
  mod.expo.requireNativeView=id=>{assert.equal(id,'ExpoLivePhoto');return 'GoLiveView'};
  mod['react-native'].UIManager={hasViewManagerConfig:id=>['RNMapsMapView','RNMapsMarker'].includes(id)};
  mod['./native/GoMapNativeComponent']={default:'GoMap'};
  mod['./native/GoPinNativeComponent']={default:'GoPin'};
  // Install before the app imports the ImagePicker namespace.
  const selection={type:'image',uri:'file:///cache/synthetic.HEIC',assetId:'sample-only'};
  mod['expo-image-picker'].launchImageLibraryAsync=async()=>({canceled:false,assets:[selection]});
  storage.setItem=async(k,v)=>{assert.equal(k,pin);data.set(k,v)};
  data.delete(pin);
  const go=()=>q('GoMap',()=>true);
  const beginMap=async()=>{
    await start();await press('打开钱包');await press('地图');
    assert(!tree.some(n=>n.type==='GoMap'));
    await press('本次加载地图');go().onMapReady();await flush();
    assert.equal(go().showsUserLocation,false);
    assert.equal(go().followsUserLocation,false);
  };
  await beginMap();
  assert.equal(go().initialRegion.latitudeDelta,48);
  const mark=async()=>{
    await press('选择相遇并标记');await press('标记样本1的相遇，2026-11-01 · 记录 #1');
  };
  const longPress=()=>go().onLongPress({nativeEvent:{coordinate:{latitude:2.12459,longitude:-3.2349}}});
  await mark();longPress();await flush();assert(btn('保存标记').disabled);
  assert.equal(dialog[0],'请先放大地图');
  go().onRegionChangeComplete({nativeEvent:{region:{latitudeDelta:.2}}});
  longPress();await flush();txt('0.01°');
  assert(!data.has(pin));await press('取消标记');assert(!data.has(pin));
  await mark();longPress();await flush();await press('保存标记');
  assert.deepEqual(JSON.parse(data.get(pin)).pins,[[1,212,-323]]);
  await beginMap();
  const markProps=q('GoPin',p=>p.identifier==='212,-323');
  assert.deepEqual(markProps.coordinate,{latitude:2.12,longitude:-3.23});
  assert(!/样本|湖边|file:/.test(JSON.stringify(markProps)));
  markProps.onPress();await flush();await press('查看样本1在湖边的相遇');
  assert(!tree.some(n=>n.type==='GoLiveView'));await press('翻到背面');
  const player=q('GoLiveView',()=>true);
  assert.deepEqual(player.source,{photoUri:'file:///docs/meow-moments/1-321.heic',pairedVideoUri:'file:///docs/meow-moments/1-321.mov'});
  assert(player.isMuted && !player.useDefaultGestureRecognizer);
  const plays=[];player.ref.current={startPlayback:mode=>plays.push(mode)};
  await player.onLoadComplete();await player.onLoadComplete();assert.deepEqual(plays,['full']);
  player.onLoadError();await flush();txt('实况播放失败');assert(!tree.some(n=>n.type==='GoLiveView'));
  assert.equal(data.get(pair),new Map(originals).get(pair));
  assert.equal(data.get(WALLET),new Map(originals).get(WALLET));
  await press('更换实况照片');
  assert.match(dialog[0],/补读/);assert.equal(reads,0);
  assert.equal(data.get(pair),new Map(originals).get(pair));
  files.set(selection.uri,new Uint8Array(120));files.set('file:///cache/synthetic.MOV',new Uint8Array(421));
  File.prototype.copy=async function(dest){
    assert(dest.uri.startsWith('file:///docs/meow-moments/'));
    files.set(dest.uri,files.get(this.uri).slice());
  };
  storage.setItem=async(k,v)=>{assert.equal(k,pair);data.set(k,v)};
  await dialog[2][1].onPress();await flush();assert.equal(reads,1);txt('确认替换');await press('取消');
  assert.equal(data.get(pair),new Map(originals).get(pair));
  await press('更换实况照片');await dialog[2][1].onPress();await flush();await press('确认替换');await flush();
  const updated=JSON.parse(data.get(pair));
  assert.equal(updated.duration,2950);
  assert.equal(updated.still.bytes,120);assert.equal(updated.movie.bytes,421);
  assert.equal(q('GoLiveView',()=>true).source.photoUri,'file:///docs/meow-moments/'+updated.still.name);
  await start();await press('打开钱包');await press('露出第1号卡片');await press('查看详情');await press('翻到背面');
  assert.equal(q('GoLiveView',()=>true).source.pairedVideoUri,'file:///docs/meow-moments/'+updated.movie.name);
  assert.deepEqual(JSON.parse(data.get(pin)).pins,[[1,212,-323]]);
  assert.equal(data.get(WALLET),new Map(originals).get(WALLET));
  console.log('PASS simulated Go card back: missing clip guidance, pick pair, cancel, replace, reload with map intact');
  mod['react-native'].UIManager.hasViewManagerConfig=()=>false;
  await start();await press('打开钱包');await press('地图');txt('当前客户端没有可用的地图组件');
  console.log('PASS simulated Expo Go views: opt-in, empty map, zoom guard, cancel, mark, reload, pin to cat, silent Live Photo once, fallback');
}
const { PNG } = require('pngjs');
const picture = new PNG({ width: 240, height: 240, fill: true });
picture.data.fill(255, 240 * 80, 240 * 720);
new Function('assert','fixture',globals+harness+'\nreturn ('+flows.toString()+')()')(assert,PNG.sync.write(picture))
  .catch(e=>{console.error(e.stack);process.exitCode=1});
