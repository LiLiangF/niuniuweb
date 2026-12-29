import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('voice is a lazy main view with no raw embed HTML or external iframe',()=>{
 const app=read('stars/xiaowei/app.js'),voice=read('stars/xiaowei/voice/module.js');
 assert.match(app,/voice\/module\.js\?v=/);
 assert.match(app,/voiceController\?\.pause/);
 assert.match(voice,/visibilitychange/);
 assert.match(voice,/clearInterval\(beatTimer\)/);
 assert.doesNotMatch(voice,/<iframe|player\.bilibili\.com/);
 assert.ok(!fs.existsSync(new URL('../stars/xiaowei/voice/index.html',import.meta.url)));
 assert.ok(!fs.existsSync(new URL('../stars/xiaowei/legacy/index.html',import.meta.url)));
 assert.doesNotMatch(read('stars/xiaowei/voice/style.css'),/url\(ruanruan\.webp\)/);
 assert.match(voice,/声音 '\+String\.fromCharCode/);
});
test('voice workshop supports parallel CSS preload, dual-channel mobile playback, on-demand bark loading, and visible play controls',()=>{
 const app=read('stars/xiaowei/app.js'),voice=read('stars/xiaowei/voice/module.js'),css=read('stars/xiaowei/voice/style.css');
 // Parallel CSS preload alongside lazy module import
 assert.match(app,/pre\.rel='preload';pre\.as='style';pre\.href=cssHref/);
 // Synchronous Web Audio gesture unlock + iOS audioSession playback + same-origin <audio preload="none">
 assert.match(voice,/navigator\.audioSession\.type='playback'/);
 assert.match(voice,/ensureCtxSync\(\)/);
 assert.match(voice,/mediaEl\.preload='none'/);
 assert.match(voice,/function playDirect\(/);
 assert.doesNotMatch(voice,/mediaEl\.src\s*=\s*['"](data:|blob:)/);
 // Per-track on-demand bark loading instead of bulk 5-file fetch on single preview
 assert.match(voice,/async function getBarkOne\(i\)/);
 assert.match(voice,/await getBarkOne\(i\)/);
 // Prominent play controls & instant voice-changer preview
 assert.match(voice,/id=\\"playToggle\\"/);
 assert.match(voice,/id=\\"discPlay\\"/);
 assert.match(voice,/chooseFx\(b\.dataset\.fx\);fxPlay\(\)/);
 assert.match(css,/\.deck-play\{/);
 assert.match(css,/\.fx-deck\{order:-1/);
 assert.match(css,/\.portrait-mini\{/);
});

function bootVoice(opts={}){
 const src=read('stars/xiaowei/voice/module.js').replace(/^export function mountVoice/m,'function mountVoice');
 const makeClassList=()=>{
  const set=new Set();
  return {
   add:(...cs)=>cs.forEach(c=>set.add(c)),
   remove:(...cs)=>cs.forEach(c=>set.delete(c)),
   toggle:(c,force)=>{if(force===undefined){if(set.has(c)){set.delete(c);return false}set.add(c);return true}if(force)set.add(c);else set.delete(c);return Boolean(force)},
   contains:c=>set.has(c),
  };
 };
 const makeEl=(tag='div',extra={})=>{
  const listeners=new Map();
  const attrs=new Map();
  const el={
   tagName:tag.toUpperCase(),
   dataset:{},
   style:{},
   value:'',
   textContent:'',
   innerHTML:'',
   hidden:false,
   disabled:false,
   checked:false,
   files:[],
   classList:makeClassList(),
   setAttribute:(k,v)=>attrs.set(k,String(v)),
   getAttribute:k=>attrs.get(k)??null,
   addEventListener:(t,fn)=>{const a=listeners.get(t)||[];a.push(fn);listeners.set(t,a)},
   removeEventListener:(t,fn)=>{const a=listeners.get(t)||[];listeners.set(t,a.filter(x=>x!==fn))},
   dispatch:(t,ev)=>{for(const fn of listeners.get(t)||[])fn(ev)},
   append(){},
   replaceChildren(){},
   querySelector:()=>makeEl('i'),
   querySelectorAll:()=>[],
   matches:()=>false,
   click(){if(typeof this.onclick==='function')this.onclick({currentTarget:this,target:this})},
   ...extra,
  };
  return el;
 };
 const byId=new Map();
 const defaults={volume:'.85',rate:'1',pan:'0',bpm:'112',fxAmount:'75',fxSpeed:'1',repeatVoice:'xw02',fxVoice:'xw02',replyVoice:'xw02',progress:0};
 const getById=id=>{
  if(!byId.has(id)){
   const el=makeEl('div',{id});
   if(id in defaults)el.value=defaults[id];
   byId.set(id,el);
  }
  return byId.get(id);
 };
 const repeatBtns=['bounce','fast','stutter','echo'].map(mode=>makeEl('button',{dataset:{repeat:mode}}));
 const tabBtns=['pads','changer','beat','memory','fun'].map(tab=>makeEl('button',{dataset:{tab}}));
 const fxBtns=['normal','squirrel','monster'].map(fx=>makeEl('button',{dataset:{fx}}));
 const createdMain=[];
 const root={
  append:(...nodes)=>{for(const n of nodes)if(n.className==='voice-main')createdMain.push(n)},
  addEventListener(){},
  querySelector:sel=>{
   if(sel.startsWith('#'))return getById(sel.slice(1));
   const tabM=sel.match(/^\[data-tab="([^"]+)"\]$/);
   if(tabM)return tabBtns.find(b=>b.dataset.tab===tabM[1])||makeEl('button',{dataset:{tab:tabM[1]}});
   const repM=sel.match(/^\[data-repeat="([^"]+)"\]$/);
   if(repM)return repeatBtns.find(b=>b.dataset.repeat===repM[1])||null;
   return makeEl('div');
  },
  querySelectorAll:sel=>{
   if(sel==='[data-repeat]')return repeatBtns;
   if(sel==='[data-tab]')return tabBtns;
   if(sel==='[data-fx]')return fxBtns;
   return [];
  },
 };
 const host={isConnected:true,dataset:{},attachShadow:()=>root};
 const timers=new Map();
 let nextTimer=1;
 const rafs=new Map();
 let nextRaf=1;
 const audioInstances=[];
 class MockAudio{
  constructor(){
   this.preload='';
   this.playsInline=false;
   this.volume=1;
   this.src='';
   this.duration=1.3;
   this.currentTime=0;
   this.onplaying=null;
   this.onended=null;
   this.onerror=null;
   this.pauseCalls=0;
   this.playCalls=[];
   audioInstances.push(this);
  }
  setAttribute(){}
  pause(){this.pauseCalls++}
  play(){
   this.playCalls.push(this.src);
   if(opts.onPlay)return opts.onPlay(this,this.playCalls.length);
   return Promise.resolve();
  }
 }
 const startedSources=[];
 const audioCtxState={currentTime:opts.initialTime??10,state:'running'};
 class MockAudioContext{
  constructor(offline=false){this.destination={};this._offline=offline}
  get currentTime(){return audioCtxState.currentTime}
  get state(){return audioCtxState.state}
  resume(){audioCtxState.state='running';return Promise.resolve()}
  suspend(){audioCtxState.state='suspended';return Promise.resolve()}
  createGain(){return {gain:{value:1,setTargetAtTime(){}},connect(d){return d}}}
  createDynamicsCompressor(){return {threshold:{value:0},knee:{value:0},ratio:{value:1},attack:{value:0},release:{value:0},connect(d){return d}}}
  createBiquadFilter(){return {type:'',frequency:{value:0},Q:{value:0},gain:{value:0},connect(d){return d}}}
  createStereoPanner(){return {pan:{value:0},connect(d){return d}}}
  createDelay(){return {delayTime:{value:0},connect(d){return d}}}
  createBuffer(ch,len,sr){
   const chans=Array.from({length:ch},()=>new Float32Array(len));
   return {numberOfChannels:ch,length:len,sampleRate:sr,duration:len/sr,getChannelData:i=>chans[i],copyToChannel:(d,i)=>{chans[i].set(d)}};
  }
  createBufferSource(){
   const offline=this._offline;
   const src={buffer:null,playbackRate:{value:1},onended:null,connect(d){return d},start(when=0){if(!offline&&(this.buffer?.length??0)>1)startedSources.push({when,duration:this.buffer?.duration??0,rate:this.playbackRate.value})},stop(){}};
   return src;
  }
  decodeAudioData(_raw,ok){
   const buf=this.createBuffer(1,24000,24000);
   if(ok)ok(buf);
   return Promise.resolve(buf);
  }
 }
 class MockOfflineAudioContext extends MockAudioContext{
  constructor(ch,len,sr){super(true);this._buf=this.createBuffer(ch,len,sr)}
  startRendering(){
   if(opts.onRenderFx)return opts.onRenderFx(this._buf);
   return Promise.resolve(this._buf);
  }
 }
 const fetchCalls=[];
 const fetchFn=(url,init)=>{
  fetchCalls.push(String(url));
  if(opts.onFetch)return opts.onFetch(String(url),init);
  return Promise.resolve({ok:true,status:200,arrayBuffer:()=>Promise.resolve(new ArrayBuffer(16))});
 };
 const win={
  AudioContext:MockAudioContext,
  addEventListener(){},
  confirm:()=>true,
 };
 const doc={
  hidden:false,
  createElement:tag=>makeEl(tag),
  addEventListener(){},
 };
 const sandbox={
  window:win,
  document:doc,
  navigator:{audioSession:{type:'auto'}},
  localStorage:{getItem:()=>null,setItem(){}},
  Audio:MockAudio,
  OfflineAudioContext:MockOfflineAudioContext,
  AbortController,
  URL,
  Blob,
  Float32Array,
  Float64Array,
  ArrayBuffer,
  DataView,
  performance:{now:()=>0},
  fetch:fetchFn,
  setTimeout:(fn,ms)=>{const id=nextTimer++;timers.set(id,{fn,ms});return id},
  clearTimeout:id=>{timers.delete(id)},
  setInterval:()=>1,
  clearInterval(){},
  requestAnimationFrame:fn=>{const id=nextRaf++;rafs.set(id,fn);return id},
  cancelAnimationFrame:id=>{rafs.delete(id)},
 };
 const mountVoice=vm.runInNewContext(src+'\nmountVoice',sandbox);
 const controller=mountVoice(host,'test');
 const flush=()=>new Promise(r=>setImmediate(r));
 return {
  controller,
  main:createdMain[0],
  el:getById,
  repeatBtn:mode=>repeatBtns.find(b=>b.dataset.repeat===mode),
  audio:()=>audioInstances[0]||null,
  fetchCalls,
  startedSources,
  audioCtxState,
  timers,
  flush,
  runRafs:()=>{const batch=[...rafs.values()];rafs.clear();for(const fn of batch)fn()},
  clickPad:id=>getById('padGrid').onclick({target:{closest:sel=>sel==='button'?{dataset:{pad:id}}:null}}),
  pointerDownPad:id=>getById('padGrid').dispatch('pointerdown',{target:{closest:sel=>sel==='[data-pad]'?{dataset:{pad:id}}:null}}),
 };
}

test('rapid A->B direct-play switch ignores stale AbortError and keeps card B handlers intact',async()=>{
 let rejectA;
 const env=bootVoice({
  onPlay:(_el,callNo)=>{
   if(callNo===1)return new Promise((_,rej)=>{rejectA=rej});
   return Promise.resolve();
  },
 });
 env.clickPad('xw02');
 const audio=env.audio();
 assert.match(audio.src,/audio\/02\.wav/);

 env.clickPad('xw03');
 assert.match(audio.src,/audio\/03\.wav/);
 const bOnPlaying=audio.onplaying;
 const bOnEnded=audio.onended;
 assert.equal(typeof bOnPlaying,'function');
 assert.equal(typeof bOnEnded,'function');

 rejectA(Object.assign(new Error('The play() request was interrupted'),{name:'AbortError'}));
 await env.flush();

 assert.equal(audio.onplaying,bOnPlaying);
 assert.equal(audio.onended,bOnEnded);
 assert.equal([...env.timers.values()].filter(t=>t.ms===10000).length,1);
 assert.deepEqual(env.fetchCalls,[]);

 audio.onplaying();
 assert.equal(env.el('deckState').textContent,'正在播放');
 assert.equal(env.el('now').textContent,'训狗8连来一下');
 assert.equal(env.main.classList.contains('playing'),true);
 assert.equal(env.main.classList.contains('loading'),false);

 audio.onended();
 assert.equal(env.el('progress').value,1);
 await env.flush();
 assert.equal(env.el('deckState').textContent,'播放完成 · 点击可重播');
});

test('direct-play timeout explicitly pauses mediaEl before falling back to Web Audio',async()=>{
 const env=bootVoice({
  onPlay:()=>new Promise(()=>{}),
 });
 env.clickPad('xw02');
 const audio=env.audio();
 const pausesBeforeTimeout=audio.pauseCalls;

 const timeoutEntry=[...env.timers.values()].find(t=>t.ms===10000);
 assert.ok(timeoutEntry,'expected 10s direct-play guard timer');
 timeoutEntry.fn();
 await env.flush();

 assert.equal(audio.pauseCalls,pausesBeforeTimeout+1,'mediaEl must be paused on timeout before Web Audio fallback');
 assert.equal(audio.onplaying,null);
 assert.equal(env.fetchCalls.length,1);
 assert.equal(env.startedSources.length,1);
 assert.equal(env.el('deckState').textContent,'正在播放');
 assert.equal(env.main.classList.contains('playing'),true);
});

test('pointerdown prefetch skips plain direct-play mode and deduplicates in-flight fetches in Web Audio mode',async()=>{
 let resolveFetch;
 const env=bootVoice({
  onFetch:()=>new Promise(r=>{resolveFetch=r}),
 });
 env.pointerDownPad('xw02');
 assert.equal(env.fetchCalls.length,0);

 env.el('echo').click();
 env.pointerDownPad('xw02');
 env.pointerDownPad('xw02');
 assert.equal(env.fetchCalls.length,1);
 resolveFetch({ok:true,status:200,arrayBuffer:()=>Promise.resolve(new ArrayBuffer(16))});
 await env.flush();
});

test('repeatMode advances progress from the start of the repeat sequence',async()=>{
 const env=bootVoice({initialTime:10});
 env.repeatBtn('bounce').click();
 await env.flush();

 env.audioCtxState.currentTime=12.2;
 env.runRafs();
 const p=env.el('progress').value;
 assert.ok(p>0.35&&p<0.65,`expected mid-sequence progress, got ${p}`);
});

test('fxRunning resets when pad playback interrupts an in-flight voice-changer render',async()=>{
 let resolveRender;
 const env=bootVoice({
  onRenderFx:buf=>new Promise(r=>{resolveRender=()=>r(buf)}),
 });
 env.el('fxPlay').click();
 await env.flush();

 env.clickPad('xw02');
 const audio=env.audio();
 audio.onplaying();
 audio.onended();
 await env.flush();

 resolveRender();
 await env.flush();
 assert.equal(env.startedSources.length,0);
 const playsBefore=audio.playCalls.length;
 env.el('playToggle').click();
 assert.equal(audio.playCalls.length,playsBefore+1);
});
