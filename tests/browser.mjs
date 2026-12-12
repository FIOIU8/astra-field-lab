import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Run with Node 22+ against a Chromium browser with a local DevTools port.
const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const port = args.find(a => a.startsWith('--port='))?.split('=')[1] || '9232';
const output = args.find(a => a.startsWith('--output='))?.slice(9);
const posters = args.includes('--posters');
const host = `http://127.0.0.1:${port}`;
const delay = ms => new Promise(r => setTimeout(r,ms));
const tab = await (await fetch(`${host}/json/new?about:blank`,{method:'PUT'})).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
const pending = new Map();
const errors = [];
let next = 0;
ws.addEventListener('message', event=>{
  const msg=JSON.parse(event.data), job=pending.get(msg.id);
  if(job){pending.delete(msg.id);if(msg.error)job.reject(new Error(msg.error.message));else job.resolve(msg.result);}
  if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  if(msg.method==='Runtime.consoleAPICalled' && msg.params.args[0]?.value==='[Astra Field Lab] Static preview:')errors.push(msg.params.args[1]?.description);
});
function cdp(method,params={}){
  return new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
}
async function js(expression){
  const res=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
  if(res.exceptionDetails)throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  return res.result.value;
}
async function until(predicate){for(let i=0;i<45;i++){if(errors.length)throw new Error(errors.join('\n'));if(await js(predicate))return;await delay(260);}throw new Error(`Timed out: ${predicate}`);}
async function shot(name){
  if(!output)return;
  const {data}=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(resolve(output,`${name}.png`),Buffer.from(data,'base64'));
}
const worldSample=`(()=>{const src=document.querySelector('#world');const c=document.createElement('canvas');c.width=36;c.height=24;const ctx=c.getContext('2d');ctx.drawImage(src,0,0,36,24);let h=1;for(const byte of ctx.getImageData(0,0,36,24).data)h=Math.imul(h^byte,16777619);return h;})()`;
// A rendered WebGL buffer is copied during the same turn by intercepting the renderer method.
const armCopy=`(()=>{const proto=window.AstraRenderer.Renderer.prototype;if(proto.__probe)return;const frame=proto.frame;proto.__probe=true;proto.frame=function(...args){const result=frame.apply(this,args);if(this.canvas.id==='world'){window.__sample=${worldSample};window.__frame=(window.__frame||0)+1;window.__yaw=args[2].yaw;window.__scene=args[0];window.__time=args[1];}return result;};})()`;
try{
  if(output)await mkdir(output,{recursive:true});
  await cdp('Page.enable');await cdp('Runtime.enable');
  await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await cdp('Page.navigate',{url:pathToFileURL(resolve(root,'index.html')).href});
  await until(`document.querySelector('#world')?.classList.contains('available')`);
  assert.equal(await js(`document.querySelector('#live-label').textContent`),'WEATHER PAUSED');
  if(posters){
    for(const [i,name] of ['snow','rain','sand'].entries()){
      const data=await js(`(()=>{const c=document.createElement('canvas');const r=new AstraRenderer.Renderer(c);r.frame(${i},.42,{yaw:0,pitch:0,zoom:1},{rays:true,particles:true,quality:'high'},1200,630);const data=c.toDataURL('image/webp',.89);r.dispose();r.gl.getExtension('WEBGL_lose_context')?.loseContext();return data.split(',')[1];})()`);
      await writeFile(resolve(root,'assets',`${name}.webp`),Buffer.from(data,'base64'));
    }
    await cdp('Page.reload',{ignoreCache:true});
    await until(`document.querySelector('#world')?.classList.contains('available')`);
  }
  await js(armCopy);
  await js(`document.querySelector('#reset').click()`);
  await until(`typeof window.__sample==='number'`);
  await shot('astra-desktop-snow');
  for(const [i,title,name] of [[1,'霓虹雨城','rain'],[2,'赤金沙海','sand']]){
    const last=await js(`window.__sample`);
    await js(`document.querySelector('[data-scene="${i}"].scene-button').click()`);
    await until(`window.__sample!==${last}`);
    assert.equal(await js(`document.querySelector('#scene-title').textContent`),title);
    assert.equal(await js(`document.querySelector('[data-scene="${i}"].scene-button').getAttribute('aria-pressed')`),'true');
    await shot(`astra-desktop-${name}`);
  }
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'1',code:'Digit1',windowsVirtualKeyCode:49});
  await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'1',code:'Digit1',windowsVirtualKeyCode:49});
  await until(`document.querySelector('#scene-title').textContent==='冰封山谷' && window.__scene===0 && window.__yaw===0`);
  const traced=await js(`window.__sample`);
  await js(`document.querySelector('#rays').click()`);
  await until(`window.__sample!==${traced}`);
  const untraced=await js(`window.__sample`);
  await js(`document.querySelector('#rays').click()`);
  await until(`window.__sample!==${untraced}`);
  const withParticles=await js(`window.__sample`);
  await js(`document.querySelector('#particles').click()`);
  await until(`document.querySelector('#particle-count').textContent==='0' && window.__sample!==${withParticles}`);
  const off=await js(`window.__sample`);
  await js(`document.querySelector('#particles').click()`);
  await until(`document.querySelector('#particle-count').textContent==='870' && window.__sample!==${off}`);
  const restored=await js(`window.__sample`);
  await js(`document.querySelector('#world').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`);
  await until(`window.__yaw>0 && window.__sample!==${restored}`);
  const panned=await js(`window.__sample`);
  await js(`document.querySelector('#reset').click()`);
  await until(`window.__yaw===0 && window.__sample!==${panned}`);
  const start=await js(`(()=>{const b=document.querySelector('#world').getBoundingClientRect();return {x:Math.round(b.left+b.width*.6),y:Math.round(b.top+b.height*.45)};})()`);
  await cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...start});
  await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:start.x+61,y:start.y+12});
  await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:start.x+61,y:start.y+12});
  await until(`window.__yaw < -.12`);
  await js(`document.querySelector('#reset').click()`);
  await until(`window.__yaw===0`);
  const fullSize = await js(`document.querySelector('#resolution').textContent`);
  await js(`const select=document.querySelector('#quality');select.value='performance';select.dispatchEvent(new Event('change'))`);
  await until(`document.querySelector('#resolution').textContent!==${JSON.stringify(fullSize)}`);
  await js(`select.value='auto'; select.dispatchEvent(new Event('change'))`);
  await until(`document.querySelector('#resolution').textContent===${JSON.stringify(fullSize)}`);
  await js(`document.querySelector('#pause').click()`);
  await until(`document.querySelector('#live-label').textContent==='LIVE RENDER' && document.querySelector('#fps').textContent!=='–' && window.__time>0.15`);
  await js(`document.querySelector('#pause').click()`);
  await until(`document.querySelector('#live-label').textContent==='WEATHER PAUSED'`);
  await js(`(()=>{const toBlob=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(cb,...args){toBlob.call(this,b=>{window.__blob={size:b?.size,type:b?.type};cb(b);},...args);};const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download){window.__download=this.download;return;}click.call(this);};document.querySelector('#capture').click();})()`);
  await until(`window.__download==='astra-frost-valley.png' && window.__blob?.size>10000 && window.__blob?.type==='image/png'`);
  await js(`document.querySelector('#fullscreen').click()`);
  await until(`document.querySelector('#fullscreen').getAttribute('aria-pressed')==='true'`);
  await js(`document.querySelector('#fullscreen').click()`);
  await until(`document.querySelector('#fullscreen').getAttribute('aria-pressed')==='false'`);
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await until(`innerWidth===390 && document.querySelector('#world').width < 400`);
  assert.equal(await js(`document.documentElement.scrollWidth`),390);
  await js(`document.activeElement?.blur()`);
  await until(`document.querySelector('#toast').hidden`);
  await shot('astra-mobile');
  await js(`document.querySelector('#world').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()`);
  await until(`document.querySelector('#live-label').textContent==='STATIC PREVIEW' && document.querySelector('#capture').disabled`);
  await js(`document.querySelector('[data-scene="1"].scene-button').click()`);
  assert.equal(await js(`document.querySelector('#scene-title').textContent`),'霓虹雨城');
  assert.match(await js(`getComputedStyle(document.querySelector('#stage')).backgroundImage`),/rain\.webp/);
  assert.deepEqual(errors,[]);
  console.log('PASS — WebGL shaders, three scene frames, rays, weather, pointer and keyboard camera, reset, quality, FPS, PNG, fullscreen, mobile layout, and context-loss fallback.');
} finally {
  ws.close();await fetch(`${host}/json/close/${tab.id}`).catch(()=>{});
}
