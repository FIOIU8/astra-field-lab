(() => {
  'use strict';
  const SCENES = [
    {en:'FROST VALLEY', zh:'冰封山谷', weather:'SNOWFALL', temp:'−18 °C', file:'frost-valley', text:'风雪越过高山，蓝冰映出远峰与苍松。', note:'低角度日光、程序化针叶林、冰面反射与多层飘雪。'},
    {en:'NEON DOWNPOUR', zh:'霓虹雨城', weather:'HEAVY RAIN', temp:'12 °C', file:'neon-downpour', text:'暴雨穿过街灯，湿路面将霓虹铺进夜色。', note:'自发光立面、湿路反射、动态水波与三维雨丝。'},
    {en:'OCHRE DUNES', zh:'赤金沙海', weather:'CROSSWIND', temp:'39 °C', file:'ochre-dunes', text:'落日掠过天然岩拱，横风卷起沙粒。', note:'风成沙纹、分层砂岩、软阴影与掠地沙尘。'}
  ];
  const by=id=>document.getElementById(id);
  const canvas=by('world'), stage=by('stage'), viewer=by('viewer');
  const scenes=[...document.querySelectorAll('.scene-button')];
  const nav=[...document.querySelectorAll('.top-nav a')];
  const controls=['pause','capture','rays','particles','quality','reset'].map(by);
  const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)');
  const state={scene:0,clock:0,paused:prefersReduced.matches,settings:{rays:true,particles:true,quality:'auto'},view:{yaw:0,pitch:0,zoom:1}};
  let renderer=null,raf=0,dirty=true,inView=true,previous=0,toastTimer=0,expandFocus=null;
  let frames=0,intervalStart=0,scale=1,stable=0,drag=null;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const write=(id,text)=>{const node=by(id);const str=String(text);if(node.textContent!==str)node.textContent=str;};
  const resetStats=()=>{frames=0;intervalStart=0;stable=0;previous=0;write('fps','–');};
  function status(mode){
    by('status-dot').className=`status-dot ${mode==='live'?'running':mode==='paused'?'paused':''}`;
    by('live-label').parentElement.className=`live-tag ${mode==='live'?'active':mode==='paused'?'paused':''}`;
    const [top,label]=mode==='live'?['渲染在线','LIVE RENDER']:mode==='paused'?['天气已暂停','WEATHER PAUSED']:mode==='loading'?['正在初始化','INITIALIZING']:['静态预览','STATIC PREVIEW'];
    write('engine-state',top);write('live-label',label);
  }
  function setControls(enabled){controls.forEach(el=>{el.disabled=!enabled;});}
  function toast(message){
    const el=by('toast');el.textContent=message;el.hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;},3500);
  }
  function fallback(error){
    if(error)console.warn('[Astra Field Lab] Static preview:',error);
    if(renderer){renderer.dispose();renderer=null;}
    canvas.classList.remove('available');canvas.tabIndex=-1;
    setControls(false);status('poster');resetStats();write('resolution','静态预览');write('particle-count','–');
  }
  function invalidate(){dirty=true;schedule();}
  function schedule(){if(!raf && renderer && inView && !document.hidden && (!state.paused || dirty))raf=requestAnimationFrame(frame);}
  function render(override=null){
    if(!renderer)return null;
    const b=stage.getBoundingClientRect();
    if(b.width<2 || b.height<2)return null;
    const result=renderer.frame(state.scene,state.clock,state.view,override || state.settings,b.width,b.height,scale);
    if(result){
      canvas.classList.add('available');
      write('resolution',`${result.w} × ${result.h}`);write('particle-count',result.count.toLocaleString('zh-CN'));
    }
    return result;
  }
  function frame(now){
    raf=0;
    if(!renderer || !inView || document.hidden)return;
    if(!state.paused){
      if(previous)state.clock+=Math.min(.18,(now-previous)*.001);
      previous=now;
    }
    try{if(!render())return;}catch(e){fallback(e);return;}
    dirty=false;
    if(!state.paused){
      if(!intervalStart)intervalStart=now;
      else frames++;
      const elapsed=now-intervalStart;
      if(elapsed>=950){
        const fps=Math.max(1,Math.round(frames*1000/elapsed));
        write('fps',fps);frames=0;intervalStart=now;
        if(state.settings.quality==='auto'){
          if(fps<29){scale=Math.max(.37,scale*(fps<14?.71:.84));stable=0;}
          else if(fps>53){if(++stable>=3){scale=Math.min(1,scale*1.11);stable=0;}}
          else stable=0;
        }
      }
    }
    schedule();
  }
  function syncPause(){
    const btn=by('pause'), text=state.paused?'播放天气':'暂停天气';
    btn.setAttribute('aria-pressed',String(state.paused));btn.setAttribute('aria-label',text);btn.title=`${text} (P)`;
    btn.querySelector('use').setAttribute('href',state.paused?'#i-play':'#i-pause');
    status(renderer?(state.paused?'paused':'live'):'poster');
  }
  function togglePause(){if(!renderer)return;state.paused=!state.paused;syncPause();resetStats();invalidate();}
  function resetView(){state.view={yaw:0,pitch:0,zoom:1};invalidate();}
  function setScene(idx){
    if(idx<0 || idx>=SCENES.length || idx===state.scene)return;
    state.scene=idx;state.clock=0;viewer.dataset.scene=String(idx);
    scenes.forEach((btn,i)=>{btn.classList.toggle('selected',i===idx);btn.setAttribute('aria-pressed',String(i===idx));});
    const s=SCENES[idx];
    write('scene-title',s.zh);write('scene-en',s.en);write('scene-desc',s.text);write('temperature',s.temp);
    write('weather-en',s.weather);write('scene-number',`0${idx+1}`);write('field-note',s.note);
    resetStats();resetView();
  }
  function changeView(yaw,pitch,zoom=1){
    if(!renderer)return;
    state.view.yaw=clamp(state.view.yaw+yaw,-.9,.9);
    state.view.pitch=clamp(state.view.pitch+pitch,-.32,.40);
    state.view.zoom=clamp(state.view.zoom*zoom,.69,2.8);
    invalidate();
  }
  function init(){
    try {
      status('loading');renderer=new window.AstraRenderer.Renderer(canvas);
      canvas.tabIndex=0;setControls(true);syncPause();invalidate();
    }catch(e){fallback(e);}
  }
  function setExpanded(on){
    viewer.classList.toggle('expanded',on);document.body.classList.toggle('has-expanded',on);
    if(on)by('fullscreen').focus();
    else if(expandFocus instanceof HTMLElement)expandFocus.focus({preventScroll:true});
    syncFullscreen();invalidate();
  }
  function syncFullscreen(){
    const isFull=document.fullscreenElement===viewer || viewer.classList.contains('expanded');
    const button=by('fullscreen'), name=isFull?'退出全屏':'全屏';
    button.setAttribute('aria-pressed',String(isFull));button.setAttribute('aria-label',name);button.title=name;
  }
  async function toggleFullscreen(){
    if(viewer.classList.contains('expanded')){setExpanded(false);return;}
    if(document.fullscreenElement===viewer){await document.exitFullscreen();return;}
    expandFocus=document.activeElement;
    try{if(!viewer.requestFullscreen)throw new Error();await viewer.requestFullscreen();}
    catch{setExpanded(true);}
  }
  function capture(){
    if(!renderer)return;
    try{
      if(!render())throw new Error('No frame');
      const filename=`astra-${SCENES[state.scene].file}.png`;
      canvas.toBlob(blob=>{
        if(!blob){toast('无法导出当前画面。');return;}
        const url=URL.createObjectURL(blob), a=document.createElement('a');
        a.href=url;a.download=filename;
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
        toast('已导出当前画面 PNG');
      },'image/png');
    }catch{toast('无法导出当前画面。');}
  }
  by('quality').value=state.settings.quality;by('rays').checked=state.settings.rays;by('particles').checked=state.settings.particles;
  setControls(false);
  scenes.forEach((el,i)=>el.addEventListener('click',()=>setScene(i)));
  by('pause').addEventListener('click',togglePause);by('reset').addEventListener('click',resetView);
  by('capture').addEventListener('click',capture);by('fullscreen').addEventListener('click',toggleFullscreen);
  document.addEventListener('fullscreenchange',()=>{syncFullscreen();invalidate();});
  ['rays','particles','quality'].forEach(key=>by(key).addEventListener('change',()=>{
    state.settings[key]=key==='quality'?by(key).value:by(key).checked;
    if(key==='quality')scale=1;
    resetStats();invalidate();
  }));
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback();toast('图形上下文暂时丢失，已切换到静态预览。');});
  canvas.addEventListener('webglcontextrestored',()=>{init();if(renderer)toast('实时渲染已恢复。');});
  canvas.addEventListener('pointerdown',e=>{
    if(!renderer || e.button!==0 || !e.isPrimary)return;
    canvas.focus({preventScroll:true});
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    changeView((drag.x-e.clientX)*.0032,(e.clientY-drag.y)*.0032);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(name=>canvas.addEventListener(name,e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;canvas.classList.remove('dragging');
  }));
  canvas.addEventListener('wheel',e=>{
    if(!renderer || (document.activeElement!==canvas && !document.fullscreenElement && !viewer.classList.contains('expanded')))return;
    e.preventDefault();changeView(0,0,Math.exp(-clamp(e.deltaY,-200,200)*.0012));
  },{passive:false});
  canvas.addEventListener('keydown',e=>{
    const commands={ArrowLeft:[-.067,0],ArrowRight:[.067,0],ArrowUp:[0,.055],ArrowDown:[0,-.055],'+':[0,0,1.15],'=':[0,0,1.15],'-':[0,0,1/1.15]};
    if(Object.hasOwn(commands,e.key)){e.preventDefault();changeView(...commands[e.key]);}
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && viewer.classList.contains('expanded')){setExpanded(false);return;}
    if(e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target?.matches?.('input, select, textarea, [contenteditable=true]'))return;
    if(['1','2','3'].includes(e.key))setScene(Number(e.key)-1);
    if(e.key.toLowerCase()==='p')togglePause();
    if(e.key.toLowerCase()==='r')resetView();
  });
  const updateNav=()=>{
    const atAbout=location.hash==='#about';
    nav.forEach((link,i)=>{const active=i===Number(atAbout);link.classList.toggle('current',active);if(active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});
  };
  window.addEventListener('hashchange',updateNav);updateNav();
  document.addEventListener('visibilitychange',()=>{resetStats();invalidate();});
  prefersReduced.addEventListener('change',event=>{if(event.matches && !state.paused)togglePause();});
  new ResizeObserver(invalidate).observe(stage);
  new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;resetStats();invalidate();},{rootMargin:'80px'}).observe(stage);
  requestAnimationFrame(init);
})();
