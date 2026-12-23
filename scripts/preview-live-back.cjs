// Local fixtures only. Optional --snow reads one explicitly authorised public test PNG. Run at the project root with node. Reload resets memory.
const fs=require('fs'), http=require('http'), babel=require('@babel/core'), path=require('path')
// DOM stand-ins for the project components. Never imported by the mobile app.
const harness = String.raw`const data=new Map(),files=new Map(),timings=[],haptics=[];
const src='file:///cache/pattern.png';
files.set(src, PNG);
let native=false,dialog,fail=false,failPrefs=false,cancel=false,cache,App,tree=[],pool,active,queue,dirty,seen,omitMeasure=false;
const WALLET='@meow-pass/wallet-v1', PREF='@meow-pass/atelier-v1';
const storage={async getItem(k){return data.get(k)||null},async setItem(k,v){
 if((k===WALLET&&fail)||(k===PREF&&failPrefs)) throw Error('write');
 assert([PREF,WALLET].includes(k));data.set(k,v);
}};
class Directory {constructor(p,n){this.uri=p.uri+n+'/'}create(){}}
class File {
 constructor(base,n){this.uri=n?base.uri+n:base}
 get exists(){return files.has(this.uri)}
 get size(){return files.get(this.uri)?.length||0}
 async bytes(){return files.get(this.uri)}
 open(){ const b=files.get(this.uri);return {offset:0, async readBytes(n){let p=this.offset;this.offset+=n;return b.subarray(p,this.offset)},close(){}}}
 async copy(dest){const b=files.get(this.uri);assert.equal(b,PNG);assert(dest.uri.startsWith('file:///docs/meow-pass/'));files.set(dest.uri,b)}
 delete(){assert.notEqual(this.uri,src);files.delete(this.uri)}
 static async pickFileAsync(){return cancel?{canceled:true}:{canceled:false,result:new File(src)}}
}
function hook(fn){const k=active.i++;return active.slots[k]??(active.slots[k]=fn())}
const changed=(a,b)=>!a||!b||a.length!==b.length||a.some((e,i)=>e!==b[i]);
const react={
 useState(x){const h=hook(()=>({value:typeof x==='function'?x():x}));h.set??=v=>{const value=typeof v==='function'?v(h.value):v; if(!Object.is(h.value,value)){h.value=value;dirty=true;schedule()}};return [h.value,h.set]},
 useMemo(fn,deps){const h=hook(()=>({}));if(changed(deps,h.deps)){h.value=fn();h.deps=deps}return h.value},
 useCallback(fn,deps){return react.useMemo(()=>fn,deps)},
 useRef(x){return hook(()=>({current:x}))},
 useEffect(fn,deps){const h=hook(()=>({}));if(changed(deps,h.deps)){h.deps=deps;queue.push(()=>{h.cleanup?.();h.cleanup=fn()})}}
};
class Value {constructor(v){this.v=v}setValue(v){this.v=v} stopAnimation(){cancelAnimationFrame(this.timer)}interpolate(spec){assert.equal(spec.inputRange.length,spec.outputRange.length);const x=spec.inputRange,y=spec.outputRange;
 const i=x.findIndex(t=>t>=this.v); if(!i)return y[0];if(i<0)return y[y.length-1];
 const a=parseFloat(y[i-1]),b=parseFloat(y[i]);
 const z=a+(b-a)*(this.v-x[i-1])/(x[i]-x[i-1]);
 return typeof y[i]==='string'?z+'deg':z}}
const Animated={View:'AnimatedView',Value,timing(v,c){assert(c.useNativeDriver);timings.push(c.duration);return{start(done){if(!running){v.v=c.toValue;done?.({finished:true});return}if(frame && c.duration===420){v.v=frame;return}const b=performance.now(),a=v.v; function tick(now){const q=Math.max(0,Math.min(1,(now-b)/Math.max(1,c.duration)));v.v=a+(c.toValue-a)*q;schedule();if(q<1)v.timer=requestAnimationFrame(tick);else done?.({finished:true})}v.timer=requestAnimationFrame(tick)},stop(){v.stopAnimation()}}}};
const jsx=(type,props={},key)=>({type,props,key}),mod={
  react,'react/jsx-runtime':{jsx,jsxs:jsx,Fragment:'Fragment'},
  'react-native':{Platform:{OS:'ios'},StyleSheet:{create:v=>v,absoluteFill:{position:'absolute',top:0,left:0,right:0,bottom:0}},useWindowDimensions:()=>dims,Keyboard:{dismiss(){}},Animated,PanResponder:{create:options=>({panHandlers:options})},Alert:{alert:(...v)=>dialog=v},AppState:{currentState:'active',addEventListener:()=>({remove(){}})},AccessibilityInfo:{addEventListener:()=>({remove(){}}),isReduceMotionEnabled:async()=>false},Easing:{out:x=>x,inOut:x=>x,linear:x=>x,quad:x=>x,cubic:x=>x},...Object.fromEntries('Image Text View Switch TextInput StatusBar ActivityIndicator ScrollView Pressable Modal'.split(' ').map(s=>[s,s]))},
  'expo-file-system':{File,Directory,FileMode:{ReadOnly:'r'},Paths:{document:{uri:'file:///docs/'},cache:{uri:'file:///cache/'}}},
  'expo-image-picker':{UIImagePickerPreferredAssetRepresentationMode:{Current:'current'},async launchImageLibraryAsync(){return cancel?{canceled:true}:{assets:[{uri:src}]}},async launchCameraAsync(){return {assets:[{uri:'file:///cache/camera.jpg'}]}},async requestCameraPermissionsAsync(){return{granted:true}}},
  expo:{requireOptionalNativeModule:()=>native?{isAvailable:()=>true, feedback:async e=>haptics.push(e),async extract(){const uris=['file:///cache/meow-a.png','file:///cache/meow-b.png'];for(const u of uris)files.set(u,PNG);return uris}}:null},
  '@react-native-async-storage/async-storage':storage
};
// The browser shell reserves simulated top and bottom insets on <section>.
mod['react-native'].SafeAreaView='SafeAreaView'
function load(name,base=''){
 if(mod[name])return mod[name]
 let file=(base+name).split('/').reduce((result,part)=>{if(part==='..')result.pop();else if(part!=='.')result.push(part);return result},[]).join('/')
 if(/\.(png|jpg)$/.test(file))return file
 if(!file.endsWith('.js'))file+='.js'
 if(cache[file])return cache[file]
 const res={};cache[file]=res
 registry[file](res,n=>load(n,file.slice(0,file.lastIndexOf('/')+1)));return res
}
function expand(v,addr=''){
 if(v==null||typeof v==='boolean')return '';
 if(Array.isArray(v))return v.map((n,i)=>expand(n,addr+'.'+i)).join('');
 if(typeof v!=='object')return esc(v);
 const k=addr+':'+(v.type?.name||v.type)+':'+(v.key??'');
 if(typeof v.type==='function'){seen.add(k);if(!pool.has(k))pool.set(k,{slots:[]});active=pool.get(k);active.i=0;return expand(v.type(v.props),k)}
 tree.push(v);
 if(v.props.ref)v.props.ref.current={measureInWindow:f=>{
   if(v.props.testID==='ticket-anchor'&&running&&typeof document!=='undefined'){
     // The destination is mounted by paint() after the component pass.
     return requestAnimationFrame(()=>{
       const b=screen.querySelector('[data-id="ticket-anchor"]')?.getBoundingClientRect()
       const m=main.getBoundingClientRect(), k=m.width/dims.width
       if(b&&k>0)f((b.left-m.left)/k,(b.top-m.top)/k,b.width/k,b.height/k)
     })
   }
   if(['slot-inlay','grid-area'].includes(v.props.testID)&&typeof document!=='undefined'){
     const b=screen.querySelector('[data-id="'+v.props.testID+'"]')?.getBoundingClientRect()
     const m=main.getBoundingClientRect(), k=m.width/dims.width
     if(b)return f((b.left-m.left)/k,(b.top-m.top)/k,b.width/k,b.height/k)
   }
   f(40,140,275,380)
 },scrollTo:({y})=>{
   if(typeof document==='undefined')return
   const el=screen.querySelector('[data-id="'+v.props.testID+'"]')
   if(el)el.scrollTop=y
 },focus:()=>{}};
 if(v.props.onLayout&&v.props.collapsable===false)queue.push(v.props.onLayout);
 if(v.props.onLayout&&v.type==='ScrollView'&&v.props.maximumZoomScale===5)queue.push(()=>{if(!tree.some(e=>e.props.accessibilityLabel==='完整猫咪抠图'))v.props.onLayout({nativeEvent:{layout:{width:dims.width,height:dims.height-190}}})});
 const {props:p,type:t}=v,style=typeof p.style==='function'?p.style({pressed:false}):p.style;
 const index=tree.length-1;if(t==='StatusBar'||(t==='Modal'&&p.visible===false))return '';
 if(t==='Fragment')return expand(p.children,k);
 const s=Object.assign({},...[style,t==='ScrollView'&&p.contentContainerStyle].flat(4).filter(Boolean));
 if(t==='ScrollView'&&s.marginHorizontal&&s.width==='100%')s.width='calc(100% - '+2*s.marginHorizontal+'px)';
 const css=[];if(p.onPanResponderMove)css.push('touch-action:none');if(p.pointerEvents==='none')css.push('pointer-events:none'); if(t==='Modal')css.push('position:fixed;inset:0;z-index:60');
 for(let [key,val] of Object.entries(s)){
  if(!val&&val!==0)continue;
  if(val instanceof Value)val=val.v;
  if(key==='transform')val=val.map(x=>Object.entries(x).map(([a,b])=>a+'('+(b instanceof Value?b.v:b)+(/^(translate|perspective)/.test(a)?'px':'')+')').join(' ')).join(' ');
  if(key==='fontSize')val*=p.allowFontScaling===false?1:Math.min(dims.fontScale,p.maxFontSizeMultiplier||Infinity);
  if(key==='fontFamily')val='Georgia,"Microsoft Yahei",serif';
  if(key==='fontVariant')val=val.join(' ');
  if(key==='flex')val=String(val);
  if(key.endsWith('Vertical')||key.endsWith('Horizontal'))key=key.replace('Vertical','Block').replace('Horizontal','Inline');
  if(typeof val==='number'&&!['opacity','zIndex','flexShrink','flexGrow','aspectRatio'].includes(key))val+='px';
  css.push(key.replace(/[A-Z]/g,a=>'-'+a.toLowerCase())+':'+val);
 }
 if(s.shadowRadius)css.push('filter:drop-shadow('+s.shadowOffset.width+'px '+s.shadowOffset.height+'px '+s.shadowRadius+'px '+s.shadowColor+Math.round(s.shadowOpacity*255).toString(16).padStart(2,'0')+')');
 if(s.textShadowRadius)css.push('text-shadow:'+s.textShadowOffset.width+'px '+s.textShadowOffset.height+'px '+s.textShadowRadius+'px '+s.textShadowColor);
 if(t==='SceneMock')return lake(true)
 if(t==='Image'){
  if(p.accessibilityLabel==='相遇时的原场景')return lake(false)
  const number=Number(p.source?.uri?.match(/cat-(\d+)-500\.png$/)?.[1]||0)
  const sample=typeof studioAssets!=='undefined'&&p.source?.uri ? studioAssets[number]||studioAssets[2] : null
  if(sample){
    const {left,width}=sample
    if(s.tintColor)css.push('filter:brightness(0) invert(1)')
    return '<svg aria-hidden="true" style=\''+css.join(';')+';overflow:hidden;pointer-events:none\' viewBox="'+left+' 0 '+width+' 724"><image width="2172" height="724" href="/studio-fixture.png"/></svg>'
  }
  const src=typeof p.source==='object'?
    (typeof snowDemo!=='undefined'&&snowDemo&&(number===1||number===4)?'/snow-test.png':'/pattern.png'):'/'+p.source;
  if(number&&src==='/pattern.png'&&!s.tintColor)css.push('filter:hue-rotate('+((number-1)*78)+'deg)')
  if(s.tintColor && typeof p.source==='object')css.push('filter:brightness(0) invert(1)');
  if(s.tintColor && typeof p.source==='string'){
    const k='--mask-'+p.source.split('/').pop().split('.')[0];masks.set(k,'url(/'+p.source+')');
    return '<div style=\''+css.join(';')+';background-color:'+s.tintColor+';mask:var('+k+') center / 100% 100% no-repeat;\'></div>';
  }
  return '<img style=\''+css.join(';')+';object-fit:'+(p.resizeMode==='contain'?'contain':'fill')+'\' src="'+src+'">';
 }
 if(t==='Text')css.push('white-space:pre-wrap');
 if(t==='Text' && p.adjustsFontSizeToFit)css.push('text-overflow:ellipsis');
 if(t==='View' && p.testID==='slot-inlay')css.push('isolation:isolate');
 if(p.numberOfLines>1)css.push('display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;-webkit-line-clamp:'+p.numberOfLines);
 if(p.numberOfLines===1)css.push('white-space:nowrap;text-overflow:ellipsis;overflow:hidden');
 const attrs=' data-id="'+esc(p.testID||'')+'" data-n="'+index+'" aria-label="'+esc(p.accessibilityLabel||'')+'"'
 if(t==='Switch')return '<button class="switch '+(p.value?'on':'')+'" '+attrs+' '+(p.disabled?'disabled':'')+'></button>'
 if(t==='TextInput')return '<input autocomplete="off" '+attrs+' style="'+css.join(';')+'" placeholder="'+esc(p.placeholder||'')+'" value="'+esc(p.value||'')+'" maxlength="'+(p.maxLength||80)+'">'
 if(t==='ScrollView'&&p.horizontal)css.push('flex-direction:row;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;touch-action:pan-x')
 else if(t==='ScrollView')css.push('overflow-x:hidden;overflow-y:'+(p.scrollEnabled===false?'hidden':'auto')+';min-height:0;flex-shrink:1;scrollbar-width:none;overscroll-behavior:contain')
 if(t==='Pressable'&&!p.disabled)css.push('cursor:pointer')
 return '<div class="'+t+'" '+attrs+' '+(t==='Pressable'&&!p.disabled?'role="button" tabindex="0"':'')+' style=\''+css.join(';')+'\'>'+expand(p.children,k)+'</div>';
}
function render(){
 let loops=0;
 do{
 assert(++loops<20,'unstable');tree=[];queue=[];dirty=false;seen=new Set();snapshot=expand(jsx(App));
 for(let [id,h] of pool)if(!seen.has(id)){h.slots.forEach(s=>s.cleanup?.());pool.delete(id)}
 queue.forEach(f=>f());
 }while(dirty)
}
async function flush(){await new Promise(r=>setImmediate(r));render();await new Promise(r=>setImmediate(r));render()}
function textOf(v){if(Array.isArray(v))return v.map(textOf).join('');if(v==null||typeof v==='boolean')return '';return typeof v==='object'?textOf(v.props?.children):String(v)}
function q(type,p){let o=tree.slice().reverse().find(e=>e.type===type&&p(e.props));if(!o)throw Error('Missing '+type+' '+p+' // '+tree.filter(e=>e.type==='Text').map(e=>textOf(e.props.children)).join(' | '));return o.props}
function txt(t){q('Text',p=>textOf(p.children).includes(t))}
function btn(t){return q('Pressable',p=>(p.accessibilityLabel===t||textOf(p.children).includes(t))&&p.onPress)}
async function press(t){const b=btn(t);assert(!b.disabled,t+' disabled');await b.onPress();await flush()}
function ready(){tree.find(v=>v.type==='Image'&&v.props.onLoad&&v.props.accessibilityLabel==='猫咪抠图').props.onLoad();render()}
function input(k,v){q('TextInput',p=>p.accessibilityLabel===k).onChangeText(v);render()}
async function start(){cache={};pool=new Map();App=load('./App').default;render();await flush()}
const rows=()=>JSON.parse(data.get(WALLET)||'[]'),opts=()=>JSON.parse(data.get(PREF)||'{}');
`
const list=fs.readFileSync('.easignore','utf8').split(/\r?\n/).filter(v=>/^!\/[^!]+\.[a-z]+$/.test(v)).map(v=>v.slice(2))
const assets=new Set(list.filter(f=>/^assets\/(atelier|meow)\//.test(f)))
const modules=list.filter(f=>f==='App.js'||/^src\/\w+\.js$/.test(f))
let mods=modules.map(file=>JSON.stringify(file)+':(exports,require)=>{\n'+babel.transformFileSync(file,{babelrc:false,configFile:false,plugins:[['@babel/plugin-transform-react-jsx',{runtime:'automatic'}],'@babel/plugin-transform-modules-commonjs']}).code+'\n}').join(',\n')
const head=String.raw`<!DOCTYPE html><html lang="zh-CN"><meta charset=utf-8><title>相遇录 · 猫卡与卡册</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box;min-width:0}body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#e7dfd2;color:#452f3b;font-family:"Microsoft Yahei",sans-serif;gap:clamp(30px,7vw,116px)}
aside{width:250px;line-height:1.85;font-size:14px;color:#6e5760}h1{font-size:29px;letter-spacing:2px;margin:3px 0 15px;color:#42283c}
aside b{font-size:13px;color:#73634c}aside p{margin:12px 0}button{font:inherit;background:#fffaf1;color:#58374f;border-radius:14px;padding:9px 14px;cursor:pointer;border:0}button:hover{background:#fff}
aside button:first-child{background:#62435c;color:white}footer{display:flex;gap:6px;margin:22px 0;flex-wrap:wrap}
.studio{background:#eeeadd}
.studio aside{color:#474a39}.studio aside button.current{background:#151614}.studio aside strong,.studio h1{color:#171815}
.studio aside button{background:#fffbf4;color:#57323a;padding:8px 12px}
.studio aside button.current{background:#151614;color:#fffbf4}
.studio aside strong,.studio h1{color:#151614}
.overview{display:grid;grid-template-columns:repeat(3,auto);justify-content:center;align-items:start;gap:34px 22px;padding:32px 0 28px}
.overview small{grid-column:1/-1}
@media(max-width:580px){.overview{grid-template-columns:repeat(2,auto)}}
@media(max-width:360px){.overview{grid-template-columns:auto}}
@media(max-width:590px){.studio aside b{display:none}.studio footer{justify-content:center;margin:0 auto}.studio aside button{padding:7px 9px}}
.overview aside{display:none}
.overview a{display:flex;flex-direction:column;align-items:center;color:#57323a;text-decoration:none;font-weight:600;gap:20px}
.overview a:hover{color:#99482a}
.overview small{flex:0 0 100%;text-align:center;color:#795d54;font-size:13px}
article{position:relative}main{width:390px;height:844px;border-radius:39px;box-shadow:0 16px 55px #52453638,0 0 0 6px #fff9ed;background:#FAF5EA;overflow:hidden;position:absolute;transform-origin:0 0}
main:before{content:'';display:var(--notch);position:absolute;top:16px;border-radius:14px;background:#47343c;width:76px;height:6px;left:calc(50% - 38px)}
section{position:absolute;display:flex;flex-direction:column;inset:39px 0 0;overflow:hidden}
section *{border:0 solid;min-width:0}section div{display:flex;position:relative;flex-shrink:0;flex-direction:column}
img{position:relative;flex-shrink:0;pointer-events:none}.Text{display:block;font:14px/1.26 "Microsoft Yahei",sans-serif}
section{user-select:none}.Pressable:active{filter:brightness(.95)}.switch{flex:none;position:relative;width:48px;height:28px;background:#dbcfc1;border-radius:15px}.switch.on{background:#97ad72}.switch:after{content:'';width:24px;height:24px;position:absolute;left:2px;top:2px;border-radius:50%;background:white}.switch.on:after{left:22px}input{font:16px "Microsoft Yahei";outline-color:#975f82}
dialog{background:#fff9ed;border:none;padding:24px;border-radius:20px;max-width:310px;color:#452f3b}dialog::backdrop{background:#251a2647}dialog button{display:block;width:100%;margin-top:8px;background:#f2e8dc}
@media(max-width:730px){body{flex-direction:column;gap:12px}aside{width:96%;display:flex;justify-content:space-between;align-items:center;padding:0 8px}aside p,h1{display:none}aside b{font-size:11px}footer{margin:0}aside button{font-size:12px;padding:8px}}
</style><body>
<aside><b id="source">本机合成演示 · 无真实地图</b><h1>猫卡与卡册</h1>
<p>左滑打开钱包，再左滑看猫卡。右滑返回。也可以用页签和底部箭头。</p>
<footer><button onclick="location.href='/?demo'">钱包</button><button onclick="location.href='/?grid'">整卡</button><button onclick="location.href='/?pages'">多卡</button><button onclick="location.href='/?icons'">标签</button></footer>
<p><strong>封面</strong>　点「布置封面」后，拖动小猫和徽章。<br><strong>卡册</strong>　点猫头抬卡，再拖到目标格。<br><strong>猫卡</strong>　点开看故事，长按拖动整理。</p>
<p>外侧按钮重置示例。试用时在钱包里翻页即可保留调整。实况和地图均为模拟。</p>
</aside>
<article><main><section></section></main></article><dialog></dialog>
<script>
(async()=>{
const setImmediate=f=>setTimeout(f,0), assert=b=>{if(!b)throw Error('check')};assert.ok=assert;assert.equal=(a,b)=>assert(a===b);assert.notEqual=(a,b)=>assert(a!==b)
const query=new URLSearchParams(location.search)
const mode='?'+(query.keys().next().value||'demo')
const studioAssets={}
const studio=mode==='?studio'
if(studio){
 document.body.classList.add('studio')
 document.getElementById('source').textContent='合成猫与地图 · 仅本地演示'
 document.querySelector('h1').textContent='猫咪钱包'
 const bar=document.querySelector('footer')
 bar.replaceChildren()
 for(const [v,title] of [['cover','封面'],['album','卡册'],['grid','猫卡'],['stickers','收藏'],['map','地图'],['all','九屏']]){
   const b=document.createElement('button');b.textContent=title
   if(v===(query.get('view')||'cover'))b.className='current'
   b.onclick=()=>{query.delete('turn');query.delete('at');query.set('view',v);location.search=query.toString()}
   bar.append(b)
 }
}
const snowDemo=SNOW_ENABLED&&['?grid','?open','?demo','?pages','?icons'].includes(mode)
if(snowDemo)document.getElementById('source').textContent='公开雪地猫测试图 · 其余为合成示例'
const [width,height,fontScale]=({320:[320,568,1],375:[375,667,1.25],430:[430,932,1.4]})[query.get('size')]||[390,844,1]
const dims={width,height,fontScale},masks=new Map(),frame=0;
let snapshot,pending=false,running=false;
function esc(t){return String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')}
const main=document.querySelector('main'),article=document.querySelector('article'),screen=document.querySelector('section'),overlay=document.querySelector('dialog');
main.style.width=width+'px';main.style.height=height+'px'
screen.style.top=(height<700?20:width===430?59:47)+'px'
screen.style.bottom=(height<700?0:34)+'px'
main.style.setProperty('--notch',height<700?'none':'block')
function fit(){const k=Math.min(1,(innerWidth>730?innerWidth-338:innerWidth-26)/width,(innerHeight-(innerWidth>730?40:88))/height);main.style.transform='scale('+k+')';article.style.width=k*width+'px';article.style.height=k*height+'px'}
fit();addEventListener('resize',fit);
const PNG=new Uint8Array(await (await fetch('/pattern.png')).arrayBuffer())
const registry={`+mods+'};\n'

const tail=String.raw`
function schedule(){if(running&&!pending){pending=true;requestAnimationFrame(()=>{pending=false;paint()})}}
// A drag can span many animation frames. Keep the pressable, scroll container
// and capture target alive instead of detaching the whole tree on each move.
const frameTemplate=document.createElement('template')
function reconcile(parent,description){
 const next=Array.from(description.childNodes)
 for(let i=0;i<next.length;i++){
   const before=parent.childNodes[i], after=next[i]
   if(!before){parent.append(after);continue}
   if(before.isEqualNode(after))continue
   if(before.nodeType!==1||before.nodeName!==after.nodeName||before.className!==after.className||
     before.dataset.id!==after.dataset.id||before.namespaceURI!==document.documentElement.namespaceURI){
     before.replaceWith(after);continue
   }
   for(const key of before.getAttributeNames())if(!after.hasAttribute(key))before.removeAttribute(key)
   for(const key of after.getAttributeNames()){
     const value=after.getAttribute(key)
     if(before.getAttribute(key)!==value)before.setAttribute(key,value)
   }
   reconcile(before,after)
 }
 while(parent.childNodes.length>next.length)parent.lastChild.remove()
}
function paint(){
const scrolls=new Map(Array.from(screen.querySelectorAll('.ScrollView'),(el,i)=>[el.dataset.id||i,el.scrollTop]))
render()
for(const n of tree)if(n.type==='Image'&&n.props.onLoad)n.props.onLoad({nativeEvent:{source:{width:3000,height:2000}}})
if(dirty)render()
for(const [k,val] of masks)main.style.setProperty(k,val)
const key=tree.find(v=>v.type==='ScrollView')?.key||'';
const liveSearch=document.activeElement?.dataset?.id==='footprint-search'
if(document.activeElement?.tagName!=='INPUT'||liveSearch){
 if(drag||liveSearch){
   frameTemplate.innerHTML=snapshot
   reconcile(screen,frameTemplate.content)
 }else screen.innerHTML=snapshot
}
screen.querySelectorAll('.ScrollView').forEach((el,i)=>{
 const p=tree[+el.dataset.n]?.props, prev=screen.dataset.key===key?scrolls.get(el.dataset.id||i):null
 el.scrollTop=prev??p?.contentOffset?.y??0
 if(p?.onScroll)el.onscroll=()=>{if(el.isConnected)p.onScroll({nativeEvent:{contentOffset:{y:el.scrollTop}}})}
})
screen.dataset.key=key;
if(dialog&&!overlay.open){
const [title,message,choices]=dialog;dialog=null;
overlay.innerHTML='<strong>'+esc(title)+'</strong><p>'+esc(message||(title==='选择猫咪图片'?'本机演示只使用合成图形。':''))+'</p>';
for(const o of choices||[{text:'好'}]){
 const b=document.createElement('button');b.textContent=o.text;b.onclick=async()=>{overlay.close();await o.onPress?.();schedule()};overlay.append(b)
}
overlay.showModal()
}
}
screen.addEventListener('click',async e=>{
if(suppressClick&&e.detail){suppressClick=false;return}
const el=e.target.closest('[role=button],.switch');if(!el)return;
let p=tree[+el.dataset.n]?.props;if(!p||p.disabled)return;
if(p.testID==='focus-centre'){
 const r=el.getBoundingClientRect(),k=main.getBoundingClientRect().width/dims.width
 p.onPress({nativeEvent:{locationX:(e.clientX-r.left)/k,locationY:(e.clientY-r.top)/k}});schedule();return
}
if(p.onValueChange)await p.onValueChange(!p.value);else await p.onPress?.();schedule()
})
screen.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='DIV')e.target.click()})
screen.addEventListener('input',e=>tree[+e.target.dataset.n]?.props.onChangeText?.(e.target.value))
screen.addEventListener('focusout',e=>{if(e.target.tagName==='INPUT')setTimeout(schedule,110)})
const readInterpolation=Value.prototype.interpolate
Value.prototype.interpolate=function(spec){return {toString:()=>String(readInterpolation.call(this,spec))}}
let drag=null, suppressClick=false
function stopDrag(){
 const current=drag;drag=null
 if(!current)return
 clearTimeout(current.timer)
 current.tile?.onTouchCancel?.()
 if(current.p)current.p.onPanResponderTerminate?.(null,{})
 suppressClick=!!current.p||current.edge||current.scrolling
 schedule()
}
screen.addEventListener('pointerdown',e=>{
 if(drag){if(drag.id!==e.pointerId)stopDrag();return}
 suppressClick=false
 if(e.button!==0||e.isPrimary===false)return
 const list=[]
 for(let el=e.target;el&&el!==screen;el=el.parentElement){
   const p=tree[+el.dataset.n]?.props
   if(p?.onPanResponderRelease)list.push(p)
 }
 if(!list.length)return
 const edge=list.some(p=>/^(slot-\d+|tile-\d+|carry-card|pin-drag-[\w-]+|pin-knob)$/.test(p.testID||''))
 const el=e.target.closest('[role=button]')
 const press=el&&tree[+el.dataset.n]?.props
 const roll=e.target.closest('[data-id$="-roll"]')
 const startCapture=[...list].reverse().find(obj=>obj.onStartShouldSetPanResponderCapture?.())
 drag={roll:roll?.dataset.id,offset:roll?.scrollTop,edge,press,list,id:e.pointerId,x:e.clientX,y:e.clientY,scale:main.getBoundingClientRect().width/dims.width}
 if(startCapture){
   drag.p=startCapture
   drag.p.onPanResponderGrant?.(e,trace(e))
 }
 drag.tile=list.find(p=>/^tile-\d+$/.test(p.testID||''))
 if(e.pointerType==='touch')drag.tile?.onTouchStart?.()
 if(press?.onLongPress&&!press.disabled){
   const initial=drag
   drag.timer=setTimeout(()=>{
    if(drag!==initial||drag.p||drag.scrolling)return
    drag.held=true;press.onLongPress();schedule()
   },press.delayLongPress)
 }
 // Keep capture on the stable root even when an animation replaces the
 // original DOM child under a touch. Synthetic pointers have no OS capture.
 if(edge&&e.isTrusted)screen.setPointerCapture(e.pointerId)
})
function trace(e){
 return {dx:(e.clientX-drag.x)/drag.scale,dy:(e.clientY-drag.y)/drag.scale,
  y0:(drag.y-main.getBoundingClientRect().top)/drag.scale,x0:(drag.x-main.getBoundingClientRect().left)/drag.scale,numberActiveTouches:1}
}
screen.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.id)return
 const g=trace(e)
 if(Math.hypot(g.dx,g.dy)>=6)clearTimeout(drag.timer)
 if(!drag.p&&!drag.scrolling){
  drag.p=[...drag.list].reverse().find(h=>h.onMoveShouldSetPanResponderCapture?.(e,g))||
    drag.list.find(h=>h.onMoveShouldSetPanResponder?.(e,g))
  if(!drag.p&&drag.roll&&Math.abs(g.dy)>6&&Math.abs(g.dy)>=Math.abs(g.dx))drag.scrolling=true
  if(!drag.p&&!drag.scrolling)return
  if(!drag.edge&&e.isTrusted)screen.setPointerCapture(e.pointerId)
  drag.p?.onPanResponderGrant?.(e,g)
 }
 if(drag.scrolling){
  const el=screen.querySelector('[data-id="'+drag.roll+'"]')
  if(el&&el.style.overflowY!=='hidden'){
   el.scrollTop=drag.offset-g.dy
   el.onscroll?.()
  }
  return
 }
 drag.p.onPanResponderMove?.(e,g);schedule()
})
window.addEventListener('pointerup',e=>{
 if(drag?.id!==e.pointerId)return
 const {p,edge,press,scrolling,held}=drag,g=trace(e)
 clearTimeout(drag.timer)
 drag.tile?.onTouchEnd?.()
 drag=null;suppressClick=!!p||edge||scrolling||Math.hypot(g.dx,g.dy)>=7
 if(scrolling)return
 if(p)p.onPanResponderRelease(e,g)
 else if(!held&&edge&&press&&!press.disabled&&Math.hypot(g.dx,g.dy)<7)press.onPress?.()
 schedule()
})
window.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)stopDrag()})
screen.addEventListener('lostpointercapture',e=>{if(e.target===screen&&drag?.id===e.pointerId)stopDrag()})
window.addEventListener('blur',stopDrag)
window.addEventListener('keydown',e=>{if(e.key==='Escape')stopDrag()})
function lake(moving) {
 if(studio&&HAS_STUDIO_FIXTURE)return '<svg width="100%" height="100%" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:0;pointer-events:none" role="img" aria-label="合成场景示意">'+
 '<rect width="800" height="600" fill="#FFE2A5"/><path d="M0 374L800 308V600H0" fill="#DBB28A"/><path fill="#9BA990" d="M65 0H335V348L65 369Z"/><path fill="#56705A" d="M83 0H117V362H83ZM148 34H306V313H148Z"/><path fill="#FDF0CC" d="M160 55H297V198H160Z"/><path fill="#8B9561" d="M723 0H800V326L689 333Z"/>'+
 '<path fill="#F8D9AF" d="M0 534L608 335L800 318V471L535 600H0Z"/><ellipse cx="410" cy="483" rx="169" ry="20" fill="#593E3944"/>'+
 '<svg x="243" y="88" width="310" height="423" viewBox="540 0 484 724" overflow="hidden"><image width="2172" height="724" href="/studio-fixture.png"/></svg>'+
 '<g fill="#9C5F29">'+(moving?'<animateTransform attributeName="transform" type="translate" values="0 0;70 263;140 450" dur="3s" fill="freeze"/>':'')+'<path d="M603 40Q610 79 659 54Q638 28 603 40M54 71Q76 105 111 91Q102 66 54 71"/></g><text x="585" y="560" font-size="31" fill="#271D16">场景示意</text></svg>'
 const sky=moving?'day':'static';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600" style="position:absolute;width:100%;height:100%;inset:0;pointer-events:none" role="img" aria-label="'+(moving?'合成场景动效 · 非真实实况':'相遇时的原场景')+'">'+
 '<defs><linearGradient id="'+sky+'" x2="0" y2="1"><stop stop-color="#82B6C3"/><stop offset=".45" stop-color="#FAD4A0"/><stop offset=".7" stop-color="#FBBA8D"/><stop offset="1" stop-color="#A5B9AC"/></linearGradient></defs>'+
 '<rect width="800" height="600" fill="url(#'+sky+')" />'+
 '<circle cx="561" cy="205" r="82" fill="#ffefbe"/><circle cx="561" cy="205" r="69" fill="#fff6d8"/>'+
 '<g fill="#fff5df" opacity=".82">'+(moving?'<animateTransform attributeName="transform" type="translate" values="0 0;70 0" dur="3s" fill="freeze"/>':'')+
 '<path d="M56 127q106 -8 124 -17c32 -33 80 -36 107 -4q60 -18 124 21zM443 212q37 -16 98 -15q72 -44 118 -4q70 -4 91 19z"/></g>'+
 '<path fill="#a9adb1" d="M0 199 Q112 183 300 293T670 283L800 216V350H0Z"/>'+
 '<path fill="#788C84" d="M0 212Q110 197 257 306L420 345Q550 335 675 263T800 257V405H0Z"/>'+
 '<path fill="#BA9992" d="M0 383L0 311Q230 289 339 322T800 314V387Z"/>'+
 '<path fill="#F9DCA7" d="M0 352H800V455H0Z"/><path fill="#91B1AD" d="M0 359H800V600H0Z"/>'+
 '<path fill="#6D908E" d="M-25 375Q150 377 367 422L650 433L400 442L0 401ZM800 375L610 420L820 411Z"/>'+
 '<path fill="#FBE1AB" d="M494 360h123l-40 15 65 5-129 8 90 7-154 5 109 9-26 4 119 5-93 12-58 9 71 5-135 1 102-18-70-8 37-9-51-5 90-15-69-12Z"/>'+
 '<g fill="none" stroke="#FFF1BD" stroke-width="5" stroke-linecap="round">'+(moving?'<animateTransform attributeName="transform" type="translate" values="0 0;34 0;0 0" dur="3s" fill="freeze"/>':'')+
 '<path d="M38 387h63M271 406h46M430 397h71M530 426h70M601 412h32M512 453h150M721 387h50M68 414h90"/></g>'+
 '<path fill="#455E53" d="M0 435Q154 386 392 485T800 434V600H0Z"/><path fill="#304741" d="M0 511 Q213 407 383 504T800 480V600H0Z"/>'+
 '<g stroke="#FFF2CC" stroke-width="3" fill="none"><path d="M230 288L303 520L350 305M302 214L303 520"/></g>'+
 '<g>'+(moving?'<animateTransform attributeName="transform" type="translate" values="0 0;-19 -11;5 2;0 0" dur="3s" fill="freeze"/>':'')+
 '<circle cx="230" cy="288" r="84" fill="#ea9269"/><circle cx="350" cy="305" r="74" fill="#92ac74"/><circle cx="302" cy="214" r="54" fill="#f0c654"/></g>'+
 '<g fill="none" stroke="#4D5143" stroke-linecap="round" stroke-width="5">'+(moving?'<animateTransform attributeName="transform" type="translate" values="0 0;116 -32;195 -15" dur="3s" fill="freeze"/>':'')+
 '<path d="M344 103q18 -3 24 10q7 -18 26 -17M406 82q11 -8 19 7q2 -12 18 -13"/></g>'+
 '<g fill="#F3D694">'+Array.from({length:23},(_,i)=>'<circle cx="'+(12+i*43%797)+'" cy="'+(510+(i*71)%89)+'" r="'+(3+i%5)+'"/>').join('')+'</g></svg>'
}
const picture={uri:'file:///cache/sample.jpg',type:'livePhoto',pairedVideoAsset:{type:'pairedVideo',uri:'file:///cache/sample.mov',duration:2000}}
function TestGrid({scene,onOpenArea,onPickArea,onProjection}){
 const {editing,dots,proposal}=JSON.parse(scene)
 const h=jsx, ev=(a,b)=>({nativeEvent:{latE2:a,lonE2:b}})
 const coords=dims.width<=340?[[58,40],[39,78],[19,42],[73,84]]:[[62,40],[30,66],[22,32],[74,78]]
 react.useEffect(()=>{
   if(studio&&!editing&&onProjection)onProjection({nativeEvent:{points:dots.map(([a,b])=>[a,b,...coords[a*2+b]])}})
 },[scene])
 if(studio&&!editing)return h('View',{style:{position:'absolute',left:0,right:0,top:0,bottom:0,backgroundColor:'#F2EBD9',overflow:'hidden'},children:[
   ...[[5,12,33,25],[62,8,37,40],[13,58,29,21],[65,58,20,33]].map(([x,y,w,v])=>h('View',{style:{position:'absolute',left:x+'%',top:y+'%',width:w+'%',height:v+'%',backgroundColor:'#c2e2b9',borderRadius:12,transform:[{rotate:'-15deg'}]}})),
   ...[11,31,48,71,88].map((x,i)=>h('View',{style:{position:'absolute',left:x+'%',top:'-25%',width:6,height:'150%',backgroundColor:'#fffdf4',transform:[{rotate:i%2?'-15deg':'9deg'}]}})),
   ...[13,34,48,74,89].map((y,i)=>h('View',{style:{position:'absolute',left:'-30%',top:y+'%',height:i===3?12:6,width:'160%',backgroundColor:'#fffdf4',transform:[{rotate:i%2?'15deg':'-25deg'}]}})),
   h('View',{style:{position:'absolute',height:'170%',width:'120%',left:'52%',top:'-28%',borderLeftWidth:28,borderRadius:'44%',borderColor:'#92cafa',transform:[{rotate:'22deg'}]}}),
   h('Text',{style:{position:'absolute',bottom:6,left:6,fontSize:12,color:'#222',padding:5,borderRadius:9,backgroundColor:'#fffaef'},children:'示意地图 · 合成位置 · 不联网'})
 ]})
 const options=editing?[[0,0],[0,1],[1,0],[1,1]]:dots
 return h('View',{style:{flex:1,backgroundColor:'#eae8d7',padding:14,justifyContent:'center',gap:16},children:[
   h('Text',{style:{fontSize:15,textAlign:'center',color:'#594638'},children:'本机模拟网格 · 无底图 · 不联网'}),
   h('View',{style:{flexDirection:'row',justifyContent:'center',flexWrap:'wrap',gap:7},children:options.map(([a,b,n])=>h('Pressable',{
     style:{backgroundColor:proposal?.join()===a+','+b?'#f4c57f':'#fcf8ed',width:'44%',borderRadius:14,padding:13},
     onPress:()=>editing?onPickArea(ev(a,b)):onOpenArea(ev(a,b)),
     children:h('Text',{style:{fontSize:18,textAlign:'center'},children:'区域 '+(a*2+b+1)+(editing?'':' · '+n+' 次')})},a+','+b))}),
   h('Text',{style:{fontSize:13,textAlign:'center'},children:editing?'点击格子模拟长按。仅用于测试。':'点数字查看合成卡片。'})
 ]})
}
mod.expo.requireOptionalNativeModule=name=>name==='EncounterLivePhoto'&&mode!=='?still'?{inlineVersion:()=>1}:name==='EncounterMap'?{gridVersion:()=>1,markerVersion:()=>studio?1:0}:null
mod.expo.requireNativeView=name=>name==='EncounterLivePhoto'?'SceneMock':TestGrid
storage.setItem=async(k,v)=>data.set(k,v)
storage.removeItem=async k=>data.delete(k)
File.prototype.copy=async function(out){files.set(out.uri,files.get(this.uri).slice())}
const oldPick=mod['expo-image-picker'].launchImageLibraryAsync
mod['expo-image-picker'].launchImageLibraryAsync=async opts=>opts.mediaTypes?.includes('livePhotos')?{assets:[picture]}:oldPick(opts)
for(const f of [picture,picture.pairedVideoAsset])files.set(f.uri,new TextEncoder().encode('mock'))
if(mode!=='?empty'){
files.set('file:///docs/meow-pass/cat-1-500.png',PNG)
data.set(WALLET,JSON.stringify([{number:1,name:'测试卡',place:'湖边小径',note:'晚风吹过，三只气球一起晃了晃。',photo:'cat-1-500.png',portrait:true,crop:[3000,2000,465,165,2010,1680],date:'2026-12-18'}]))
if(studio||['?grid','?demo','?open','?pages','?touchcheck','?gestures','?inspect','?icons','?pins','?pincheck',''].includes(mode)){
 const base=JSON.parse(data.get(WALLET))[0]
 const names=['杏仁','小满','米粒','芝麻','南瓜','云朵','元宝','糯米','布丁','柚子','圆圆']
 const samples=names.slice(0,(mode==='?pages'||mode==='?gestures')?11:['?touchcheck','?inspect'].includes(mode)?3:4).map((name,i)=>({...base,number:i+1,name,
   photo:'cat-'+(i+1)+'-500.png',date:'2026-12-'+(18+i),place:['湖边小径','梧桐巷','小花园'][i%3],note:i?'合成示例 · 没有实况照片':base.note}))
 if(mode==='?pins'){
   for(let n=5;n<=51;n++)samples.push({...base,number:n,name:'样例'+n,photo:'cat-'+n+'-500.png',
     date:'2026-12-'+String(n%28+1).padStart(2,'0')})
 }
 if(['?gestures','?pins','?demo','?pincheck'].includes(mode))Object.assign(samples[3],{catId:1,time:'17:40',place:'梧桐巷'})
 if(studio){
   // One local, generated contact sheet. Display a separate viewBox per fixture
   // without changing the test image or involving the native photo library.
   const cats=[
     ['橘子',0,460,239,123,12,'在路口伸了个懒腰。',24,416],
     ['芝麻',540,484,144,190,14,'白手套踩过了落叶。',8,416],
     ['小满',1110,456,244,175,15,'坐在长椅旁看我。',44,375],
     ['云朵',1640,532,259,149,16,'像一小团蓬松的云。',36,462],
   ]
   for(const [i,cat] of [0,1,2,3,2,1,0].entries()){
     const [name,left,width,x,y,day,note,cropX,cropW]=cats[cat],number=i+1
     const date='2026-12-'+(i<4?day:[18,21,22][i-4])
     samples[i]={...base,name,number,note:i===5?'今天它先向我走来。':note,date,time:i===1?'14:08':i<4?'10:35':'16:25',
       place:['湖边小径','梧桐巷','小花园','白石路'][cat],photo:'cat-'+number+'-500.png',
       crop:[width,724,cropX,0,cropW,700],...(i>=4?{catId:cat+1}:{})}
     if(query.has('focused'))data.set('@meow-pass/head-v1/'+number,JSON.stringify({version:1,x:x/width,y:y/724,zoom:4}))
     if(HAS_STUDIO_FIXTURE)studioAssets[number]={left,width}
   }
 }
 if(snowDemo)for(const t of samples.filter(t=>[1,4].includes(t.number))){
   t.name='踏雪';t.crop=[3000,2000,526,97,2463,1848]
   t.time=t.number===1?'08:15':'17:40'
   if(t.number===4)t.place='梧桐巷'
   if(t.number===4)t.catId=1
   data.set('@meow-pass/head-v1/'+t.number,JSON.stringify({version:1,x:.30,y:.245,zoom:4}))
 }
 for(const t of samples)files.set('file:///docs/meow-pass/'+t.photo,PNG)
 data.set('@meow-pass/slots-v1',JSON.stringify({version:1,slots:samples.map(t=>t.number)}))
 data.set(WALLET,JSON.stringify(samples.reverse()))
}
const pins=studio?['moon','window','cats4']:mode==='?pins'?['moon','cats4','letter','window','rings','laurel','cats10','cats20','cats50','walk']:
  ['?demo','?pincheck'].includes(mode)?['moon','window','rings','letter']:['moon']
// A previously arranged example. The regular app only reads user preferences.
const pinPoses=mode==='?demo'?{
 moon:{x:.205,y:.385,size:.211,angle:-14}, window:{x:.395,y:.55,size:.159,angle:9},
 rings:{x:.765,y:.5,size:.242,angle:11},letter:{x:.817,y:.175,size:.147,angle:-8}
}:undefined
data.set(PREF,JSON.stringify({pin:pins.at(-1),pins,pinPoses}))
data.set('@meow-pass/mapkit-manual-e2-v1',JSON.stringify({format:'mapkit-manual-e2-v1',pins:studio?[[1,0,0],[2,1,0],[3,0,1],[4,1,1],[6,1,0]]:[[1,0,0]]}))
if(mode!=='?story'){
 const number=studio?6:1
 const resource=ext=>{const name=number+'-400.'+ext;files.set('file:///docs/meow-moments/'+name,new Uint8Array(8));return {name,bytes:8}}
 data.set('@meow-pass/moment-v1/'+number, JSON.stringify({version:1,number,id:400,kind:'livePhoto',still:resource('jpg'),movie:resource('mov'),duration:3000}))
}
}
await start()
async function studioView(view){
 if(view==='cover')return
 if(view==='edit'){
   await press('布置封面')
   await press('调整四猫小队徽章')
   return
 }
 await press('打开钱包')
 if(view==='stickers')await press('收藏')
 if(view==='map'){
   await press('地图')
   if(query.get('tab')==='trails')await press('我的足迹')
   else if(query.get('tab')!=='start'){
     await press('本次加载地图')
     if(query.get('area')==='1')await press('芝麻所在区域，2次相遇')
   }
 }
 if(view==='record'){
   await press('记一次相遇')
   const pick=dialog[2].find(x=>x.text==='从文件导入透明 PNG')
   dialog=null
   await pick.onPress()
   await flush()
   ready()
   await press('关联第2号猫卡，芝麻')
   input('相遇地点','梧桐巷')
   return
 }
 if(['grid','ticket','story'].includes(view))await press('猫卡')
 if(['ticket','story'].includes(view)){
   await press('第2号猫卡，芝麻，2026-12-14')
   if(view==='story'){await press('查看相遇记录6，2026-12-21 16:25，梧桐巷');await press('翻到背面')}
 }
}
// Capture each view from the same in-memory wallet and component tree.
// The comparison tiles link back to the fully interactive previews.
if(studio&&query.get('view')==='all'){
 removeEventListener('resize',fit)
 const slides=document.createDocumentFragment()
 const shots=[]
 for(const [view,label] of [
    ['cover','封面'],['album','卡册'],['grid','猫卡'],
    ['ticket','纪念票'],['story','相遇记录'],['map','地图示意'],
    ['record','记一次相遇'],['stickers','徽章收藏'],['edit','布置封面']]){
   await start()
   await studioView(view)
   paint()
   const a=document.createElement('a'), copy=article.cloneNode(true)
   copy.inert=true
   const options=new URLSearchParams(query);options.set('view',view)
   a.href='/?'+options.toString()
   a.append(copy,label+'  ›')
   shots.push(copy)
   slides.append(a)
 }
 document.body.classList.add('overview')
 article.replaceWith(slides)
 const note=document.createElement('small')
 note.textContent='本机组件预览 · AI 合成猫 · 点击任一屏试用'
 document.body.append(note)
 function compareSize(){
   const columns=innerWidth<=360?1:innerWidth<=580?2:3
   const scale=Math.min(.94,(innerWidth-22*(columns+1))/(width*columns))
   for(const el of shots){
     el.style.width=width*scale+'px';el.style.height=height*scale+'px'
     el.querySelector('main').style.transform='scale('+scale+')'
   }
 }
 compareSize();window.scrollTo(0,0);addEventListener('resize',compareSize)
 return
}
if(studio)await studioView(query.get('view')||'cover')
if(['?grid','?open','?touchcheck','?pages'].includes(mode))await press('打开钱包')
if(mode==='?grid')await press('猫卡')
if(mode==='?icons'){
 await press('打开钱包');await press('试选第1号卡的猫咪标签')
}
if(mode==='?back'||mode==='?still'||mode==='?story'){
 await press('打开钱包')
 await press('露出第1号卡片');await press('查看详情')
 running=true;paint();await press('翻到背面')
}
running=true;paint()
// Optional browser-only integration check. Synthetic touch pointers use the
// same DOM hit-test and handlers as a physical pointer. No device events or
// external requests. This is separate from the regular interactive demo.
async function checkTouch(){
 const status=document.createElement('output')
 status.style='position:fixed;top:0;left:0;background:white;z-index:30;padding:6px'
 document.body.append(status)
 const rect=id=>screen.querySelector('[data-id="'+id+'"]')?.getBoundingClientRect()
 const next=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 const key='@meow-pass/slots-v1', initial=data.get(key)
 const send=(type,x,y,number=11)=>{
   const node=type==='pointerdown'?document.elementFromPoint(x,y):screen
   node.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:number,isPrimary:true,
     clientX:x,clientY:y,button:0,buttons:type==='pointerup'?0:1}))
 }
 const edge=()=>{const r=rect('slot-3');return [r.x+r.width*.22,r.y+18*scale]}
 const scale=main.getBoundingClientRect().width/dims.width
 const assertView=(v,info)=>{if(!v)throw Error(info)}
 try {
   const albumEl=()=>screen.querySelector('[data-id="album-roll"]')
   const dragPocket=async (row,dy)=>{
     const pocket=rect('empty-pocket-'+row),area=rect('slot-inlay')
     const x=pocket.left+pocket.width*.37,y=pocket.top+pocket.height*.52
     assertView(y>area.top&&y<area.bottom&&document.elementFromPoint(x,y).closest('[data-id="empty-pocket-'+row+'"]'),'blank origin '+row)
     send('pointerdown',x,y);send('pointermove',x+2,y+dy*scale);await next()
     send('pointerup',x+2,y+dy*scale);await next()
     assertView(!overlay.open&&!rect('portrait-in-hand')&&!rect('grid-area')&&initial===data.get(key),'blank scroll only')
   }
   if(mode==='?pincheck'){
     const origin=data.get(PREF), records=[...data].filter(([key])=>key!==PREF)
     const mid=id=>{const r=rect(id);assertView(r,id);return [r.x+r.width/2,r.y+r.height/2]}
     const draw=async(id,dx,dy,cancel=false)=>{
       const [x,y]=mid(id)
       assertView(document.elementFromPoint(x,y)?.closest('[data-id="'+id+'"]'),id+' hit')
       send('pointerdown',x,y)
       for(const t of [.25,.55,1]){
         send('pointermove',x+dx*scale*t,y+dy*scale*t)
         await next()
         assertView(!rect('album-roll'),'opened while dragging')
       }
       send(cancel?'pointercancel':'pointerup',x+dx*scale,y+dy*scale)
       await next()
     }
     await press('布置封面');await next()
     const id='pin-drag-letter', here=()=>mid(id), a=here()
     await draw(id,-120,-64,true)
     assertView(!rect('pin-knob')&&Math.hypot(here()[0]-a[0],here()[1]-a[1])<1,'cancel')
     await draw(id,-120,-64)
     const b=here()
     assertView(Math.abs((a[0]-b[0])/scale-120)<2&&Math.abs((a[1]-b[1])/scale-64)<2,'follow finger')
     const initialSize=rect(id).width
     const turnKnob=async()=>{
       const [kx,ky]=mid('pin-knob')
       const x=(kx-b[0])/scale,y=(ky-b[1])/scale
       // Rotate the radial vector by -30 degrees, lengthen by 40%.
       await draw('pin-knob',1.4*(x*Math.cos(Math.PI/6)+y/2)-x,1.4*(y*Math.cos(Math.PI/6)-x/2)-y)
     }
     await turnKnob()
     assertView(rect(id).width>initialSize+4*scale&&data.get(PREF)===origin,'size preview')
     await press('取消');await next()
     await press('布置封面');await next()
     assertView(data.get(PREF)===origin&&Math.abs(here()[0]-a[0])<1,'discard')
     await draw(id,-120,-64)
     await turnKnob()
     await press('保存');await next()
     const saved=opts().pinPoses.letter
     assertView(saved.angle < -5&&!rect('pin-knob'),'rotation persisted')
     await start();await press('布置封面');await next()
     assertView(Math.abs(here()[0]-b[0])<1&&Math.abs(here()[1]-b[1])<1,'reload pose')
     await draw(id,1000,1000)
     const r=rect('wallet-book'), c=here()
     assertView(c[0]<r.right&&c[1]<r.bottom-105*scale,'safe bounds')
     await press('微调');await press('换一枚');await next()
     await press('取消');await next()
     await press('打开钱包');await new Promise(r=>setTimeout(r,490));await next()
     assertView(rect('album-roll')&&records.every(([key,v])=>data.get(key)===v),'album and records')
     status.textContent='PASS pin touch, release, rotate, resize, cancel, bounds, save/reload, album'
     return
   }
   if(mode==='?inspect'||studio&&query.has('turn')){
     const direction=query.get('turn')||'open'
     const fraction=Math.max(0.05,Math.min(.95,Number(query.get('at'))||.50))
     if(direction!=='open'){await press('打开钱包');await new Promise(r=>setTimeout(r,500))}
     if(['back','grid'].includes(direction)){await press('猫卡');await new Promise(r=>setTimeout(r,300))}
     await next()
     const book=rect('wallet-book')
     const reverse=direction==='back'||direction==='close'
     const x=reverse?book.left+book.width*.08:book.right-book.width*.08
     const y=book.top+book.height*.44
     send('pointerdown',x,y)
     send('pointermove',x+book.width*.85*(reverse?1-fraction:-fraction),y)
     await next()
     status.textContent='分帧检查 · '+direction+' '+Math.round(fraction*100)+'%'
     return
   }
   if(mode==='?gestures'){
     const settle=async ms=>{await new Promise(r=>setTimeout(r,ms));await next()}
     const mid=id=>{const r=rect(id);assertView(r,id);return [r.x+r.width/2,r.y+r.height/2]}
     const swipe=async(a,dx,dy,delay=300)=>{
       const b=[a[0]+dx*scale,a[1]+dy*scale]
       send('pointerdown',...a);send('pointermove',...b);await next();send('pointerup',...b);await settle(delay)
     }
     const tap=async id=>{const a=mid(id);send('pointerdown',...a);send('pointerup',...a);await next()}
     const cover=rect('wallet-book')
     const half=[cover.right-30*scale,cover.top+cover.height/2]
     send('pointerdown',...half);send('pointermove',half[0]-cover.width*.425,half[1]);await next()
     assertView(rect('album-roll')&&rect('wallet-book'),'half-open')
     const attached=(parent,id)=>screen.querySelector('[data-id="'+parent+'"] [data-id="'+id+'"]')
     // A half-turned sheet must compress the header, controls and cut edge as a unit.
     // The underlay owns a different edge and can never leave a fixed stack at the right.
     function bound(face,side){
       const leaf=rect(face), bounds=screen.getBoundingClientRect()
       assertView(leaf.top>=bounds.top-1&&leaf.bottom<=bounds.bottom+1,side+' page clipped during turn')
       for(const part of ['header','footer','edge',...(side==='cover'?[]:['content'])]){
         const el=attached(face,side+'-'+part), box=el?.getBoundingClientRect()
         assertView(box&&getComputedStyle(el).opacity==='1',side+' '+part+' missing during turn')
         assertView(box.width>leaf.width*.72&&box.width<leaf.width*1.06&&box.right<leaf.right+9*scale,
           side+' '+part+' detached from sheet')
         if(part==='edge'){
           assertView(box.right>=leaf.right&&box.right<cover.right-60*scale,side+' edge did not turn')
           assertView(box.top>=bounds.top-1&&box.bottom<=bounds.bottom+1,side+' edge clipped during turn')
         }
       }
     }
     bound('cover-face','cover')
     assertView(attached('album-leaf','album-header')&&attached('album-leaf','album-footer'),'cover controls on faces')
     send('pointercancel',...half);await settle(220)
     assertView(!rect('album-roll'),'cover cancel')
     await swipe(half,-162,0,480)
     assertView(rect('slot-1')&&!rect('slot-4'),'open & one cat')
     const tail=albumEl().scrollHeight-albumEl().clientHeight
     await swipe(mid('slot-3'),0,-tail-10)
     assertView(Math.abs(albumEl().scrollTop-tail)<2,'long roll end')
     await dragPocket(13,103)
     assertView(albumEl().scrollTop<tail-80,'scroll from long roll blank')
     const empty=rect('empty-pocket-12')
     await swipe([empty.left+30*scale,rect('slot-inlay').bottom-36*scale],0,tail+20)
     assertView(albumEl().scrollTop<2,'long roll start')
     const rollTop=id=>screen.querySelector('[data-id="'+id+'-roll"]').scrollTop
     await swipe(mid('slot-3'),4,-110)
     const albumY=rollTop('album')
     assertView(albumY>70&&!rect('portrait-in-hand'),'album scroll')
     const a=mid('slot-5')
     send('pointerdown',...a);send('pointermove',a[0]-cover.width*.425,a[1]);await next()
     const partial=rect('album-leaf')
     bound('album-leaf','album')
     assertView(partial&&partial.width>cover.width*.45&&partial.width<cover.width*.55,'hinged leaf')
     assertView(!rect('cover-face')&&attached('album-leaf','album-header')&&attached('grid-face','grid-header')&&
       attached('album-leaf','album-footer')&&attached('grid-face','grid-footer'),'inner controls stay on faces')
     send('pointerup',a[0]-cover.width*.425,a[1]);await settle(260)
     assertView(rect('grid-area')&&!rect('slot-1'),'grid')
     await swipe(mid('tile-3'),2,-115)
     assertView(rollTop('grid')>80&&!rect('grid-in-hand'),'grid scroll')
     await swipe(mid('tile-3'),0,160)
     const first=mid('tile-1'),second=mid('tile-2')
     const third=mid('tile-3')
     const originals=[...data].filter(([id])=>id!==key)
     send('pointerdown',...second);send('pointermove',second[0]-cover.width*.425,second[1]);await next()
     bound('grid-face','grid')
     send('pointerup',second[0]-cover.width*.425,second[1]);await settle(300)
     assertView(rect('stickers-face')&&rect('sticker-roll'),'stickers next')
     const header=[cover.left+cover.width*.65,cover.top+34*scale]
     await swipe(header,-125,0)
     assertView(rect('map-face')&&(rect('places-roll')||rect('map-overview')),'map next')
     await swipe(header,-100,0)
     assertView(rect('map-face')&&!rect('grid-face'),'last page has no forward turn')
     await swipe(header,125,0)
     assertView(rect('stickers-face'),'stickers back')
     await swipe(header,125,0)
     assertView(rect('grid-area')&&!rect('slot-1'),'grid back')
     await press('整理');await next()
     const gutter=[cover.left+10*scale,cover.top+cover.height/2]
     await swipe(gutter,160,0)
     assertView(rect('grid-area')&&!rect('slot-1')&&btn('完成'),'sort owns page')
     for(const [from,to] of [[first,second],[second,first],[first,third]]){
       send('pointerdown',...from);await next();send('pointermove',...to);await next()
       const hand=rect('grid-in-hand')
       assertView(hand&&Math.abs(hand.left+hand.width/2-to[0])<3&&Math.abs(hand.top+hand.height/2-to[1])<3,'direct card drag')
       assertView(!rect('slot-1')&&rollTop('grid')===0,'no turn or scroll during sort')
       send('pointercancel',...to);await next()
       assertView(!rect('grid-in-hand')&&data.get(key)===initial,'cancel direct sort')
     }
     send('pointerdown',...first);send('pointermove',...second);await next()
     send('pointerup',...second);await next()
     assertView(overlay.open&&data.get(key)===initial,'direct drag waits for consent')
     overlay.querySelectorAll('button')[1].click();await settle(120)
     assertView(btn('完成')&&JSON.parse(data.get(key)).slots.slice(0,2).join(',')==='2,1','sort stays active')
     await tap('tile-2');await tap('tile-1')
     assertView(overlay.open,'tap alternative')
     overlay.querySelectorAll('button')[1].click();await settle(120)
     assertView(data.get(key)===initial,'restore order by tapping')
     await press('完成');await next()
     send('pointerdown',...first);await settle(410)
     send('pointermove',...second);await next()
     const ghost=rect('grid-in-hand')
     assertView(ghost&&ghost.left>first[0]&&Math.abs(ghost.width/ghost.height-.665)<.01,'grid follows')
     send('pointercancel',...second);await next()
     assertView(!rect('grid-in-hand')&&data.get(key)===initial,'grid cancel')
     send('pointerdown',...first);await settle(390)
     send('pointermove',...second);send('pointerup',...second);await next()
     assertView(overlay.open&&data.get(key)===initial,'grid confirm')
     overlay.querySelectorAll('button')[1].click();await settle(100)
     assertView(JSON.parse(data.get(key)).slots.slice(0,2).join(',')==='2,1','shared order')
     const back=mid('tile-2')
     send('pointerdown',...back);send('pointermove',back[0]+cover.width*.425,back[1]);await next()
     const reverse=rect('album-leaf')
     bound('album-leaf','album')
     assertView(reverse&&Math.abs(reverse.width-partial.width)<3,'backward face')
     send('pointerup',back[0]+cover.width*.425,back[1]);await settle(300)
     assertView(rect('slot-1')&&!rect('grid-area'),'back one step')
     assertView(Math.abs(rollTop('album')-albumY)<3,'album position')
     const book=rect('wallet-book')
     await swipe([book.left+10*scale,book.top+book.height/2],145,0,360)
     assertView(!rect('album-roll'),'spine close')
     await start();await press('打开钱包');await settle(510)
     assertView(rect('slot-2').top<rect('slot-1').top&&!rect('slot-4'),'reloaded album')
     assertView(originals.every(([k,v])=>data.get(k)===v),'records, maps and attachments')
     status.textContent='PASS · 开合 / 顺向翻页 / 纵滑 / 整理锁页 / 横纵拖卡 / 点击 / 取消 / 交换 / 重开与关联'
     return
   }
   const stride=rect('empty-pocket-4').height/scale
   const visible=Math.round(albumEl().clientHeight/stride)
   const max=albumEl().scrollHeight-albumEl().clientHeight
   assertView(Math.abs(max-2*stride)<2,'short roll two extra slots')
   await dragPocket(visible,-3*stride)
   assertView(Math.abs(albumEl().scrollTop-max)<2,'blank scroll to end')
   await dragPocket(visible+1,3*stride)
   assertView(albumEl().scrollTop<2,'blank scroll to start')
   await dragPocket(4,-stride)
   assertView(Math.abs(albumEl().scrollTop-stride)<2,'drag on add pocket')
   await dragPocket(visible,stride+5)
   const a=edge()
   send('pointerdown',...a);send('pointerup',...a)
   await new Promise(r=>setTimeout(r,240));await next()
   const [x,y]=edge()
   assertView(y<a[1]-15*scale,'raised edge')
   send('pointerdown',x,y);send('pointermove',x,y-12*scale);await next()
   const first=rect('portrait-in-hand')
   assertView(first&&Math.abs(first.width/first.height-.665)<.005,'portrait')
   send('pointermove',x+19*scale,y+12*scale);await next()
   const last=rect('portrait-in-hand')
   assertView(last.x-first.x>12*scale&&last.y-first.y>12*scale,'finger tracking')
   send('pointercancel',x,y);await next()
   assertView(!rect('portrait-in-hand')&&initial===data.get(key),'cancel')
   async function raise(){
     const a=edge();send('pointerdown',...a);send('pointerup',...a)
     await new Promise(r=>setTimeout(r,200));await next()
   }
   const [cx,cy]=edge()
   await raise()
   send('pointerdown',cx,cy);send('pointermove',cx+20*scale,cy)
   send('pointerdown',cx,cy,22);await next()
   assertView(!rect('portrait-in-hand')&&initial===data.get(key),'multi-touch')
   await raise()
   send('pointerdown',cx,cy);send('pointermove',cx,cy-16*scale);send('pointerup',cx,cy-16*scale)
   await next();assertView(rect('carry-card'),'pull')
   const held=rect('carry-card'),px=held.x+held.width/2,py=held.y+held.height*.65
   send('pointerdown',px,py);send('pointermove',cx,cy);send('pointerup',cx,cy);await next()
   assertView(!rect('portrait-in-hand')&&initial===data.get(key),'return')
   await raise()
   const second=rect('slot-2')
   send('pointerdown',cx,cy);send('pointermove',cx,second.y+18*scale)
   send('pointerup',cx,second.y+18*scale);await next()
   assertView(overlay.open&&overlay.innerText.includes('交换位置')&&initial===data.get(key),'occupied')
   overlay.querySelector('button').click();await next()
   assertView(!overlay.open&&initial===data.get(key),'exchange cancel')
   await dragPocket(visible,-3*stride)
   await raise()
   const end=rect('slot-inlay').bottom-24*scale
   const [sx,sy]=[cx,rect('slot-inlay').top+32*scale]
   send('pointerdown',sx,sy);send('pointermove',sx,end);send('pointerup',sx,end)
   await flush();await next()
   assertView(JSON.parse(data.get(key)).slots[visible+1]===3,'dynamic blank destination')
   await start();await press('打开钱包');await new Promise(r=>setTimeout(r,500));await next()
   assertView(rect('slot-3').top>rect('slot-2').top,'reopen')
   status.textContent='PASS · 空口袋纵滑 / 动态空槽 / 抽出 / 跟手 / 取消 / 多指 / 插回 / 占用 / 移位 / 重开'
 }catch(e){status.textContent='FAIL · '+e.message}
}
if(['?touchcheck','?gestures','?inspect','?pincheck'].includes(mode)||studio&&query.has('turn'))await checkTouch()
})().catch(err=>{document.querySelector('section').textContent='预览初始化失败 '+err.message;console.error(err)})
</script></body></html>`
const snowPath=process.env.MEOW_PREVIEW_PNG
const snow=process.argv.includes('--snow')&&!!snowPath&&fs.existsSync(snowPath)?fs.readFileSync(snowPath):null
const html=(head.replace('SNOW_ENABLED',String(!!snow))+harness+tail).replaceAll('HAS_STUDIO_FIXTURE',String(fs.existsSync('docs/wallet/concepts/studio-fixture.png')))
const port=Number(process.env.MEOW_PREVIEW_PORT || 41916)
const {PNG:Pattern}=require('pngjs')
const pattern=new Pattern({width:3000,height:2000})
pattern.data.fill(0)
for(const [cx,cy,r,col] of [[1190,1140,640,[234,146,105]],[1840,1090,560,[146,172,116]],[1590,550,320,[240,198,84]]]){
 for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){
  if((x-cx)**2+(y-cy)**2<r*r)pattern.data.writeUInt32BE(col[0]*16777216+col[1]*65536+col[2]*256+255,(y*3000+x)*4)
 }
}
const tile=Pattern.sync.write(pattern)
if(require.main!==module){module.exports={harness,mods};return}
const server=http.createServer((req,res)=>{
const site='127.0.0.1:'+port
const p=req.url.split('?')[0]
res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
res.setHeader('Cross-Origin-Resource-Policy','same-origin')
res.setHeader('X-Content-Type-Options','nosniff')
res.setHeader('Referrer-Policy','no-referrer')
if(req.method!=='GET'||req.headers.host!==site||(req.headers.origin&&req.headers.origin!=='http://'+site)||['cross-site','same-site'].includes(req.headers['sec-fetch-site'])){res.writeHead(403);return res.end()}
if(p==='/'||p==='/demo'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});return res.end(html)}
if(p==='/studio-fixture.png'&&req.headers['sec-fetch-site']==='same-origin'&&req.headers['sec-fetch-dest']==='image'){
 res.writeHead(200,{'content-type':'image/png','cache-control':'private,max-age=600'})
 return fs.createReadStream('docs/wallet/concepts/studio-fixture.png').on('error',()=>res.destroy()).pipe(res)
}
if(p==='/snow-test.png'&&snow&&req.headers['sec-fetch-site']==='same-origin'&&req.headers['sec-fetch-dest']==='image'){
 res.writeHead(200,{'content-type':'image/png','cache-control':'no-store'});return res.end(snow)
}
if(assets.has(p.slice(1))||p==='/pattern.png'){
res.writeHead(200,{'content-type':p.endsWith('jpg')?'image/jpeg':'image/png','cache-control':'private,max-age=600'})
if(p==='/pattern.png')return res.end(tile);return fs.createReadStream(p.slice(1)).pipe(res)
}
res.writeHead(404);res.end()
})
server.listen(port,'127.0.0.1',()=>console.log('Preview ready',port,modules.length,assets.size))
