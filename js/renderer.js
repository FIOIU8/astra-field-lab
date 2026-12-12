(() => {
  'use strict';
  const CAMERA = [
    {eye:[-.55,2.57,3.35], yaw:.014, pitch:.121, focal:1.68, particles:870},
    {eye:[-.92,1.68,-2.72], yaw:.056, pitch:.124, focal:1.49, particles:2350},
    {eye:[-.65,3.56,3.55], yaw:.065, pitch:.023, focal:1.71, particles:1100}
  ];
  const QUALITY = {
    performance:{scale:.61, max:810, steps:80, detail:.63},
    auto:{scale:.82, max:1240, steps:108, detail:1},
    high:{scale:1.4, max:1800, steps:126, detail:1.4}
  };
  const vertexKeys = ['uSize','uEye','uForward','uRight','uUp','uFocal','uTime','uScene'];
  const camKeys = ['uRays','uSteps','uWeather'];
  const makeCamera = (scene, yaw, pitch, zoom) => {
    const c=CAMERA[scene];
    const a=c.yaw+yaw, b=c.pitch+pitch;
    const right=[Math.cos(a),0,-Math.sin(a)];
    const forward=[Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)];
    const up=[-Math.sin(a)*Math.sin(b),Math.cos(b),-Math.cos(a)*Math.sin(b)];
    return {eye:c.eye, right, forward, up, focal:c.focal*zoom};
  };
  const compile = (gl,kind,src) => {
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
      const log=gl.getShaderInfoLog(shader);gl.deleteShader(shader);
      throw new Error(`GLSL ${kind===gl.VERTEX_SHADER?'vertex':'fragment'}: ${log}`);
    }
    return shader;
  };
  const link = (gl,v,f,keys) => {
    const p=gl.createProgram();let a,b;
    try {
      a=compile(gl,gl.VERTEX_SHADER,v);b=compile(gl,gl.FRAGMENT_SHADER,f);
      gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(`GLSL link: ${gl.getProgramInfoLog(p)}`);
      return {p, u:Object.fromEntries(keys.map(k=>[k,gl.getUniformLocation(p,k)]))};
    } catch(e) { gl.deleteProgram(p);throw e; }
    finally { if(a)gl.deleteShader(a);if(b)gl.deleteShader(b); }
  };
  class Renderer {
    constructor(canvas){
      this.canvas=canvas;this.w=0;this.h=0;this.disposed=false;
      const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,stencil:false,depth:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
      if(!gl)throw new Error('WebGL 2 unavailable');
      this.gl=gl;
      const s=window.AstraShaders;
      try {
        this.worldSource=s;this.programs=[];
        this.weather=link(gl,s.particleVert,s.particleFrag,[...vertexKeys,'uDepth']);
        this.fbo=gl.createFramebuffer();this.texture=gl.createTexture();this.vao=gl.createVertexArray();
        this.max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      } catch(e) { this.dispose();throw e; }
      gl.disable(gl.DITHER);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(this.vao);
      gl.bindTexture(gl.TEXTURE_2D,this.texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }
    resize(w,h) {
      if(w===this.w && h===this.h)return;
      const gl=this.gl;
      gl.bindTexture(gl.TEXTURE_2D,this.texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.texture,0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Scene framebuffer is incomplete');
      this.w=w;this.h=h;
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    frame(scene, time, view, settings, cssW, cssH, scale=1){
      const gl=this.gl;
      if(this.disposed || gl.isContextLost())return null;
      const q=QUALITY[settings.quality] || QUALITY.auto;
      const dpr=Math.min(window.devicePixelRatio||1,1.65);
      const raster=Math.min(cssW*dpr, this.max, 2048, Math.sqrt(2048*1110*cssW/cssH));
      const dw=Math.max(2,Math.round(raster)),dh=Math.max(2,Math.min(this.max,Math.round(raster*cssH/cssW)));
      if(this.canvas.width!==dw || this.canvas.height!==dh){this.canvas.width=dw;this.canvas.height=dh;}
      const w=Math.max(2,Math.round(Math.min(cssW*dpr*q.scale*scale,q.max,this.max,Math.sqrt(1360000*cssW/cssH))));
      const h=Math.max(2,Math.min(this.max,Math.round(w*cssH/cssW)));
      this.resize(w,h);
      const camera=makeCamera(scene,view.yaw,view.pitch,view.zoom);
      gl.bindVertexArray(this.vao);
      gl.bindTexture(gl.TEXTURE_2D,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
      gl.viewport(0,0,w,h);gl.disable(gl.BLEND);
      const program=this.programs[scene] ||= link(gl,this.worldSource.quad,
        this.worldSource.world.replace('uniform int uScene,uRays,uSteps,uWeather;',`const int uScene=${scene}; uniform int uRays,uSteps,uWeather;`),[...vertexKeys,...camKeys]);
      const main=program.u;
      gl.useProgram(program.p);this.uniforms(main,camera,scene,time,w,h);
      gl.uniform1i(main.uRays,Number(settings.rays));
      gl.uniform1i(main.uWeather,Number(settings.particles));
      gl.uniform1i(main.uSteps, settings.quality==='auto' && scale<.69 ? 80 : q.steps);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
      gl.blitFramebuffer(0,0,w,h,0,0,dw,dh,gl.COLOR_BUFFER_BIT,gl.LINEAR);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
      const count=settings.particles?Math.round(CAMERA[scene].particles*q.detail):0;
      if(count){
        gl.viewport(0,0,dw,dh);
        const weather=this.weather.u;
        gl.useProgram(this.weather.p);this.uniforms(weather,camera,scene,time,dw,dh);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.uniform1i(weather.uDepth,0);
        gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);gl.disable(gl.BLEND);
      }
      return {w,h,count};
    }
    uniforms(u,c,scene,time,width,height){
      const gl=this.gl;
      gl.uniform2f(u.uSize,width,height);gl.uniform1i(u.uScene,scene);
      gl.uniform1f(u.uTime,time);gl.uniform1f(u.uFocal,c.focal);
      gl.uniform3fv(u.uEye,c.eye);gl.uniform3fv(u.uRight,c.right);gl.uniform3fv(u.uForward,c.forward);gl.uniform3fv(u.uUp,c.up);
    }
    dispose(){
      const gl=this.gl;
      this.programs?.forEach(program=>gl.deleteProgram(program.p));
      if(this.weather)gl.deleteProgram(this.weather.p);
      if(this.texture)gl.deleteTexture(this.texture);
      if(this.fbo)gl.deleteFramebuffer(this.fbo);
      if(this.vao)gl.deleteVertexArray(this.vao);
      this.disposed=true;
    }
  }
  window.AstraRenderer={Renderer,makeCamera};
})();
