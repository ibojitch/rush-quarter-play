// Runs on real local Chromium with an isolated profile; no external test dependency.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const [python,browser,output,previewDirectory]=process.argv.slice(2);
if(!python||!browser||!output)throw Error('Usage: node tools/render-finisher-portrait.mjs <python> <chromium> <output.png> [preview directory]');
const profile=await mkdtemp(join(tmpdir(),'rush_phase4_'));
let server,chrome,socket,port;
const checks=[],violations=[],pending=new Map();
let sequence=0;
const report=(label)=>checks.push(label);
const log=(child)=>{let stderr='';child.stderr?.on('data',d=>stderr+=d);return ()=>stderr.slice(-1800);};
async function poll(fn,time=12000){
  const end=Date.now()+time;
  do{try{const x=await fn();if(x)return x;}catch{} await wait(80);}while(Date.now()<end);
  throw Error('Timed out while waiting for browser/game readiness');
}
function cdp(method,params={}){
  const id=++sequence;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},12000);
    pending.set(id,msg=>{clearTimeout(timer);msg.error?reject(Error(msg.error.message)):resolve(msg.result);});
    socket.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression){
  const result=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
  return result.result.value;
}
const state=()=>evaluate('window.__rushQA.report()');
const run=(sec,rate=60)=>evaluate('window.__rushQA.advance('+sec+','+rate+')');
const reset=()=>evaluate('window.__rushQA.reset()');
const place=(a,b)=>evaluate('window.__rushQA.place('+JSON.stringify(a)+','+JSON.stringify(b)+')');
const cameraMove=(a,b)=>Math.hypot(b.camera.x-a.camera.x,b.camera.z-a.camera.z);
const move=(a,b)=>Math.hypot(b.player.x-a.player.x,b.player.z-a.player.z);
const codes={Space:[' ',32],KeyW:['w',87],KeyD:['d',68],ArrowUp:['ArrowUp',38],KeyJ:['j',74],KeyK:['k',75]};
async function key(code,on){const [key,windowsVirtualKeyCode]=codes[code];await cdp('Input.dispatchKeyEvent',
  {type:on?'rawKeyDown':'keyUp',key,code,windowsVirtualKeyCode,nativeVirtualKeyCode:windowsVirtualKeyCode});}
async function click(selector){
  const p=await evaluate('(()=>{const r=document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()');
  await cdp('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});
  await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1});
}
async function touch(type,x,y){
  await cdp('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1,radiusX:2,radiusY:2,force:1}]});
}
function checkNear(a,b,t=.02){assert.ok(Math.abs(a-b)<=t,a+' != '+b);}
async function navigate(url){
  await cdp('Page.navigate',{url});
  await poll(()=>evaluate("document.documentElement.dataset.game==='ready' && !!window.__rushQA"));
}
async function snap(name){
  if(!previewDirectory)return;
  await wait(120);
  const pic=await cdp('Page.captureScreenshot',{format:'png',fromSurface:true});
  await writeFile(join(previewDirectory,name),Buffer.from(pic.data,'base64'));
}
try{
  server=spawn(python,[join(root,'serve.py'),'--no-open'],{windowsHide:true});
  const serverErr=log(server);
  const url=await new Promise((resolve,reject)=>{
    let s='';const timer=setTimeout(()=>reject(Error('No game URL: '+serverErr())),8000);
    server.stdout.on('data',d=>{s+=d;const m=s.match(/GAME_URL=(http:\/\/127\.0\.0\.1:\d+\/)/);if(m){clearTimeout(timer);resolve(m[1]);}});
    server.on('error',e=>{clearTimeout(timer);reject(e);});
  });
  chrome=spawn(browser,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
    '--disable-extensions','--disable-sync','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'],
    {windowsHide:true,stdio:['ignore','ignore','pipe']});
  const chromeErr=log(chrome);chrome.on('error',e=>violations.push(String(e)));
  const file=await poll(async()=>{const t=await readFile(join(profile,'DevToolsActivePort'),'utf8');return t.trim();},15000)
    .catch(e=>{throw Error(e.message+' / '+chromeErr());});
  port=Number(file.split(/\r?\n/)[0]);
  const targets=await poll(async()=>await (await fetch('http://127.0.0.1:'+port+'/json/list')).json());
  const tab=targets.find(t=>t.type==='page');
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  socket.addEventListener('message',e=>{
    const m=JSON.parse(e.data);if(m.id){const r=pending.get(m.id);pending.delete(m.id);r?.(m);}
    if(m.method==='Runtime.exceptionThrown')violations.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
    if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')violations.push(m.params.args.map(a=>a.value??a.description).join(' '));
    if(m.method==='Log.entryAdded'&&m.params.entry.level==='error'&&!String(m.params.entry.url).endsWith('/favicon.ico'))violations.push(m.params.entry.text);
  });
  await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Log.enable');
  await navigate(url+'?qa=1');
  const portrait=await evaluate(`(async()=>{
    const T=await import('three');
    const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
    const model=(await new GLTFLoader().loadAsync('./assets/ibojitch_chibi.glb')).scene;
    const scene=new T.Scene();
    model.rotation.y=-.26;model.rotation.z=-.065;scene.add(model);
    const box=new T.Box3().setFromObject(model);
    const center=box.getCenter(new T.Vector3()), size=box.getSize(new T.Vector3());
    center.y+=size.y*.04;
    const span=Math.max(size.x,size.y)*.61;
    const camera=new T.OrthographicCamera(-span,span,span,-span,.1,100);
    camera.position.set(center.x+.95,center.y+.28,center.z+7);
    camera.lookAt(center);camera.updateProjectionMatrix();
    scene.add(new T.HemisphereLight(0xffe8dd,0x7763bc,2.4));
    const key=new T.DirectionalLight(0xffede1,2.6);key.position.set(-2,4,5);scene.add(key);
    const rim=new T.DirectionalLight(0x87d5ff,2.3);rim.position.set(4,2,-4);scene.add(rim);
    const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
    renderer.setClearColor(0,0);renderer.setSize(512,512);renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.render(scene,camera);
    const data=renderer.domElement.toDataURL('image/png').split(',')[1];
    renderer.dispose();return data;
  })()`);
  await writeFile(output,Buffer.from(portrait,'base64'),{flag:'wx'});
  console.log('Rendered transparent portrait from existing GLB');
}catch(e){console.error('BROWSER_FAIL '+JSON.stringify({checks,violations,error:e.stack}));process.exitCode=1;}
finally{
  if(socket){try{await Promise.race([cdp('Browser.close'),wait(450)]);}catch{}socket.close();}
  if(chrome&&!chrome.killed)chrome.kill();if(server&&!server.killed)server.kill();
  await wait(450);await rm(profile,{recursive:true,force:true,maxRetries:2}).catch(()=>{});
  process.exit(process.exitCode??0);
}
