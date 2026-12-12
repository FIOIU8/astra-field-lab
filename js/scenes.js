/* The shader is self-contained so the lab also runs from file:// without a server. */
window.AstraShaders = (() => {
const quad = `#version 300 es
precision highp float;
void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const world = `#version 300 es
precision highp float;
precision highp int;
out vec4 frag;
uniform vec2 uSize;
uniform vec3 uEye,uForward,uRight,uUp;
uniform float uFocal,uTime;
uniform int uScene,uRays,uSteps,uWeather;
const float FAR=300.;
const float TAU=6.2831853;
const mat2 R=mat2(.82,.57,-.57,.82);
float sat(float x){return clamp(x,0.,1.);}
float material(vec2 h){return floor(h.y+.5);}
vec2 op(vec2 a,vec2 b){return a.x<b.x?a:b;}
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fb(vec2 p){float a=.53*n2(p);p=R*p*2.05+17.;a+=.27*n2(p);p=R*p*2.1-8.;a+=.13*n2(p);return a+.07*n2(p*2.16+4.);}
float sbox(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float snowCenter(float z){return 2.+sin(z*.046)*4.1;}
float lakeEdge(vec2 xz){return abs(xz.x-snowCenter(xz.y))-(7.5+min(10.,max(xz.y,0.)*.16)+1.4*sin(xz.y*.19));}
float crest(vec2 p,vec2 c,vec2 s,float skew){vec2 q=(p-c)/s;q.x+=q.y*skew;return max(0.,1.-abs(q.x)*.84-abs(q.y)*.62-length(q)*.22);}
float alpine(vec2 p){
  if(p.y<43.) return 0.;
  float a=crest(p,vec2(17.,130.),vec2(59.,65.),.24);
  float b=crest(p,vec2(-40.,111.),vec2(54.,54.),-.40);
  float c=crest(p,vec2(56.,156.),vec2(64.,70.),.22);
  float d=crest(p,vec2(-5.,114.),vec2(42.,58.),.47);
  float v=max(max(pow(a,1.42)*53.,pow(b,1.48)*39.),max(pow(c,1.55)*49.,pow(d,1.45)*32.));
  if(v<.035) return 0.;
  float detail=(n2(p*vec2(.108,.063))-.46)*5.4 + (n2(R*p*.278)-.49)*2.45;
  float seams=abs(2.*n2(vec2(p.x*.148+p.y*.057,p.y*.025))-1.);
  return max(0.,v+(detail-seams*3.4)*smoothstep(0.,11.,v));
}
float bank(vec2 p){float e=lakeEdge(p);float f=smoothstep(-1.5,3.4,e);float g=.5+.82*n2(p*.19)+.38*n2(p*.46);return mix(-.28,g,f)+.11*sin(p.y*.51+p.x*.37)*f;}
float tree(vec3 p,out float id){
  id=2.;
  if(p.z>105. || p.y>13. || lakeEdge(p.xz)<-2.)return 20.;
  vec2 grid=p.xz/3.65; vec2 cell=floor(grid+.5);
  float h=hash(cell+3.19);
  vec2 center=(cell+vec2(hash(cell+17.3)-.5,h-.5)*.33)*3.65;
  if(lakeEdge(center)<.55 || h<.125 || center.y>99.)return 1.45;
  vec3 q=vec3(p.x-center.x,p.y-bank(center)-alpine(center),p.z-center.y);
  float height=2.15+h*h*4.85;
  float rr=length(q.xz);
  float y=q.y/height;
  float tip=sat(1.-y);
  float radial=.035+height*.272*tip;
  float ranges=max(rr-radial,max(-q.y+.19,q.y-height));
  if(ranges>.34)return max(ranges*.69,.17);
  float angle=atan(q.z,q.x+.0001);
  float spokes=sin(angle*7.+y*21.+h*TAU)+.39*sin(angle*13.-y*32.);
  float drape=rr*.19+.061*sin(angle*4.-y*21.);
  float whorl=fract((y+drape)*(9.+h*2.)+h*.8);
  float tier=1.-abs(whorl*2.-1.);
  float rough=n2(vec2(angle*4.+h*13.,q.y*8.));
  float shape=.61+.28*tier+.11*spokes+.095*(rough-.5);
  float foliage=max(rr-radial*shape,max(-q.y+height*.14+.11*spokes,q.y-height));
  float trunk=max(rr-.068,max(-q.y,q.y-height*.86));
  return min(foliage*.62,trunk);
}
vec2 snowMap(vec3 p){
  float z=p.z; float edge=lakeEdge(p.xz);
  float h=bank(p.xz)+alpine(p.xz);
  float f=(p.y-h)*(z>57.?.48:.67);
  vec2 hit=vec2(f,1.);
  if(h<-.015 && edge<.2 && z<135.) hit=op(hit,vec2(p.y,3.));
  if(f<6.3 && edge>-2.){float id;hit=op(hit,vec2(tree(p,id),id));}
  return hit;
}
vec2 towerCell(float side,float row,float strip){
  return vec2(hash(vec2(row*1.32+strip*11.3,side*6.43)),hash(vec2(row+52.1+strip*16.,side*3.34)));
}
float cityTower(vec3 p,float side,float row,float strip,out vec3 local,out vec3 size,out vec2 seed){
  seed=towerCell(side,row,strip);
  size=vec3(2.0+2.15*seed.x, (strip<.5?4.3:7.)+seed.y*seed.y*18.+strip*4.5, 3.05+seed.x*1.3);
  vec3 center=vec3(side*(6.9+strip*8.6+size.x+(seed.y-.5)*1.85),size.y-.13,row*9.65+(seed.x-.5)*.85);
  local=p-center;
  float box=sbox(local,size);
  if(strip<.5 && seed.x>.25){
    float canopy=sbox(p-vec3(center.x-side*(size.x+.41),2.78,center.z+.1),vec3(.58,.09,size.z*.79));
    box=min(box,canopy);
  }
  return box;
}
vec2 cityMap(vec3 p){
  vec2 h=vec2(p.y,4.);
  float x=abs(p.x);float side=p.x<0.?-1.:1.;float row=floor(p.z/9.65+.5);float strip=clamp(floor((x-8.)/8.6),0.,2.);
  h=op(h,vec2(max(abs(x-8.5)-2.96,p.y-.14),5.));
  if(p.y>49. || p.z>258.) return h;
  float bx=max(0.,5.90-x);
  if(bx>min(7.,h.x+.3))return h;
  vec3 l,b;vec2 s;
  float a=cityTower(p,side,row,strip,l,b,s);
  h=op(h,vec2(a,6.+strip));
  if(abs(p.z-row*9.65)>3.0 && a>.12){
    float other=row+sign(p.z-row*9.65);
    h=op(h,vec2(cityTower(p,side,other,strip,l,b,s),6.+strip));
  }
  if(x>14. && h.x>.1){
    float other=strip<.5?1.:strip-1.;
    h=op(h,vec2(cityTower(p,side,row,other,l,b,s),6.+other));
  }
  if(strip<.5 && abs(p.z-row*9.65)<2.5 && s.x>.23 && x<9.8 && x>4.9 && p.y>2.3 && p.y<8.4){
    vec3 u=p-vec3(side*(6.26+(s.y-.5)*1.4),4.05+s.x*1.3,row*9.65-.52);
    vec3 v=p-vec3(side*(7.15+(s.y-.5)*1.70),3.48,row*9.65+1.68);
    h=op(h,vec2(min(sbox(u,vec3(.36,1.42+.4*s.y,.095)),sbox(v,vec3(.095,.26,1.05))),9.));
    vec3 bracket=u-vec3(side*.5,.76,0.);
    h=op(h,vec2(sbox(bracket,vec3(.81,.047,.056)),6.));
  }
  if(x>5.0 && x<6.25 && p.y<5.){
    vec3 u=p-vec3(side*5.75,1.98,row*9.65+3.11);
    float post=max(length(u.xz)-.055,abs(u.y)-1.98);
    float bulb=sbox(u-vec3(-side*.34,1.92,0.),vec3(.33,.052,.14));
    float arm=sbox(u-vec3(-side*.20,1.98,0.),vec3(.22,.045,.064));
    h=op(h,vec2(min(post,arm),6.));h=op(h,vec2(bulb,10.));
  }
  return h;
}
float dunes(vec2 p){
  float v=p.y*.193+p.x*.061+.57*sin(p.x*.126-p.y*.047)+.65*n2(p*.057);
  float a=pow(.5+.5*sin(v),2.6);
  float b=.5+.5*sin(p.y*.32-p.x*.224+.6*sin(p.x*.13));
  return .15+1.74*a+.64*b*b + .42*n2(p*.13);
}
float mesa(vec3 q,vec3 b){
  float f=clamp((q.y+b.y)/(2.*b.y),0.,1.);
  vec2 r=abs(q.xz)/(b.xz*(1.18-.48*f));
  float ell=(length(r)-1.)*min(b.x,b.z)*.85;
  return max(ell,abs(q.y)-b.y);
}
vec2 desertMap(vec3 p){
  float floorH=dunes(p.xz);
  vec2 h=vec2((p.y-floorH)*.72,11.);
  vec3 q=p-vec3(9.,3.05,33.);
  if(abs(q.z)<8. && abs(q.x)<15. && q.y<12.){
    q.x+=q.z*.32; q.z-=q.x*.23;
    float edge=length(vec2(q.x*.92,q.y*1.26))-6.25;
    float m=length(vec2(edge,q.z*1.23))-(1.17+.23*sin(q.x*.69)+.18*sin(q.y*1.18));
    m+=.47*(n2(q.xy*.78+q.z*.1)-.41)+.18*sin(q.y*3.15)*sin(q.x*.57+.7);
    float plinth=mesa(p-vec3(4.6,1.75,32.55),vec3(2.5,2.28,3.85));
    float plinth2=mesa(p-vec3(15.7,1.88,35.7),vec3(2.65,2.62,4.45));
    h=op(h,vec2(min(m,min(plinth,plinth2))*.60,12.));
  }
  if(p.z>43. && p.y<19.){
    vec3 q1=p-vec3(-18.,5.6,66.);vec3 q2=p-vec3(-34.,6.8,96.);vec3 q3=p-vec3(40.,6.,108.);
    float b=min(min(mesa(q1,vec3(9.3,5.7,6.5)),mesa(q2,vec3(13.,7.,10.))),mesa(q3,vec3(18.,6.4,10.)));
    if(b<3.)b+=.67*(n2(p.xz*.34+p.y*.17)-.42)+.19*sin(p.y*3.7);
    h=op(h,vec2(max(b*.64,43.-p.z),12.));
  }
  if(p.y<3.5 && p.z<41. && p.z>9. && abs(p.x)>4.){
    vec2 cell=floor(p.xz/4.4+.5); float s=hash(cell+11.);
    vec2 c=(cell+.45*(vec2(s,hash(cell+4.))-.5))*4.4;
    if(s>.66){float size=.23+s*.46;
      vec3 z=p-vec3(c.x,dunes(c)-size*.5,c.y);
      h=op(h,vec2((length(z*vec3(1.,1.28,.87))-size)*.74,12.));
    }
  }
  return h;
}
vec2 map(vec3 p){if(uScene==0)return snowMap(p);if(uScene==1)return cityMap(p);return desertMap(p);}
vec2 trace(vec3 ro,vec3 rd,float t0,float farT,int steps){
  float t=t0; vec2 h;
  for(int i=0;i<128;i++){
    if(i>=steps || t>farT)break;
    h=map(ro+rd*t);
    float eps=.010+t*.00053;
    if(h.x<eps) return vec2(t,h.y);
    float mx=uScene==1?13.:20.;
    t+=clamp(h.x,uScene==2?max(.021,t*.006):.014,mx);
  }
  // A coarse, bracketed height-field pass closes grazing-angle misses on distant dunes.
  if(uScene==2 && t<farT){
    float a=max(t-.24,.04);
    for(int k=0;k<58;k++){
      float b=a+max(.28,a*.018);
      if(b>farT)break;
      vec3 p=ro+rd*b;
      if(p.y<=dunes(p.xz)){
        for(int j=0;j<6;j++){
          float m=.5*(a+b);vec3 q=ro+rd*m;
          if(q.y>dunes(q.xz))a=m;else b=m;
        }
        return vec2(b,11.);
      }
      a=b;
    }
  }
  return vec2(farT+1.,0.);
}
vec3 normalAt(vec3 p,float d){
  float eps=.018+d*.00046;
  vec2 k=vec2(1.,-1.);
  return normalize(k.xyy*map(p+k.xyy*eps).x+k.yyx*map(p+k.yyx*eps).x+k.yxy*map(p+k.yxy*eps).x+k.xxx*map(p+k.xxx*eps).x);
}
vec3 sunDir(){if(uScene==0)return normalize(vec3(-.54,.30,.70));if(uScene==2)return normalize(vec3(-.48,.24,.76));return normalize(vec3(-.36,.50,.48));}
vec3 sky(vec3 r){
  float y=max(r.y,0.); vec3 s=sunDir();float a=max(dot(r,s),0.);
  if(uScene==1){
    vec3 c=mix(vec3(.23,.22,.43),vec3(.024,.035,.082),pow(sat(y*2.05),.48));
    float f=fb(r.xz/max(.17,r.y+.23)*4.9+vec2(uTime*.007,0.));
    c*=.73+.43*f;
    c+=vec3(.19,.075,.15)*pow(max(dot(r,normalize(vec3(.30,.018,1.))),0.),17.);
    return c;
  }
  vec3 c, cloud, glow;
  if(uScene==0){
    c=mix(vec3(.77,.95,1.07),vec3(.07,.22,.40),pow(sat(y*1.65),.53));
    c+=vec3(.42,.30,.13)*pow(a,12.);
    cloud=mix(vec3(.32,.47,.62),vec3(1.2,1.16,1.02),pow(a,7.));
    glow=vec3(1.20,1.02,.74);
  }else{
    c=mix(vec3(1.24,.49,.193),vec3(.17,.29,.37),pow(sat(y*1.65),.60));
    c+=vec3(1.2,.53,.16)*pow(a,14.);
    cloud=mix(vec3(.49,.31,.31),vec3(1.5,.73,.31),pow(a,8.));
    glow=vec3(1.65,1.08,.52);
  }
  vec2 uv=r.xz/max(.09,r.y+.17);uv=uv*vec2(3.9,6.7)+vec2(-uTime*.012,0.);
  float billows=fb(uv)+.16*n2(uv*vec2(.32,.57));
  float weatherCloud = smoothstep(uScene==0?.47:.51,.72,billows)*smoothstep(-.01,.09,y);
  c=mix(c,cloud,weatherCloud*.82);
  c+=glow*(pow(a,115.)*.69+smoothstep(.9990,.99955,a)*3.5)*(1.-weatherCloud*.87);
  return c;
}
vec3 tint(float x){return mix(vec3(.035,1.15,1.65),vec3(1.65,.045,.53),smoothstep(.26,.73,x));}
vec3 citySurface(vec3 p,vec3 n,float m,out vec3 emission){
  float x=abs(p.x),side=sign(p.x);float row=floor(p.z/9.65+.5);vec2 s=towerCell(side,row,max(0.,m-6.));
  emission=vec3(0);
  if(m==10.){emission=vec3(.52,1.35,1.38)*2.8;return vec3(.2);}
  if(m==9.){
    float vertical=step(abs(p.z-row*9.65+.52),.15);
    vec2 uv=mix(vec2(fract(p.z*.62),fract(p.y*1.17)),vec2(fract(p.x*1.28),fract(p.y*.39-.35)),vertical);
    vec2 v=fract(uv*vec2(5.,13.));
    float dotm=step(.28,v.x)*step(v.x,.73)*step(.17,v.y)*step(v.y,.77);
    float glyph=step(.31,hash(floor(uv*vec2(5.,13.))+vec2(row,side)*12.));
    float base=step(.09,uv.x)*step(uv.x,.92);
    float scheme=fract(s.y+abs(row)*.382 + step(0.,p.x)*.40);
    float body=step(.10,uv.y)*step(uv.y,.92);
    emission=tint(scheme)*(.16+2.85*dotm*glyph*base*body + 1.05*(1.-base*body));
    return vec3(.12);
  }
  if(m==4. || m==5.){
    float grain=n2(p.xz*25.);
    float lane=(1.-smoothstep(.032,.077,abs(p.x)))*step(.38,fract(p.z*.245));
    lane=max(lane,(1.-smoothstep(.025,.067,abs(x-4.76)))*.47);
    float asphalt=.023 + .030*grain + .014*n2(p.xz*1.2);
    float tile=min(fract(p.x*1.7),fract(p.z*.88));
    return m==4.?vec3(asphalt)*vec3(.76,.86,1.13)+lane*vec3(.21,.155,.073):vec3((.072+.040*grain)*mix(.48,1.,smoothstep(.012,.065,tile)));
  }
  float u=abs(n.z)>.55?p.x:p.z;
  float base=n2(vec2(u,p.y)*4.3);
  vec3 wall=vec3(.058,.082,.12)*(.62+.53*base);
  float floorBand=abs(fract(p.y*.32+.13)-.5);
  wall*=.58+.43*smoothstep(.40,.47,floorBand);
  if(n.y>.60)return wall*1.25;
  vec2 coords=vec2(u*.65,p.y*.41+.092);vec2 f=fract(coords);vec2 id=floor(coords);
  float win=smoothstep(.15,.20,f.x)*(1.-smoothstep(.76,.80,f.x))*smoothstep(.23,.27,f.y)*(1.-smoothstep(.79,.83,f.y));
  float mull=1.-smoothstep(.010,.032,abs(f.x-.49));
  float yy=1.-smoothstep(.009,.027,abs(f.y-.59));
  float on=hash(id+vec2(floor(p.x*.25),floor(p.z*.19))*13.7);
  wall=mix(wall,vec3(.021,.035,.060),win);
  vec3 wcol=mix(vec3(.27,.54,.84),vec3(1.12,.56,.24),hash(id+13.2));
  emission+=win*(1.-.83*max(mull,yy))*smoothstep(.60,.84,on)*wcol*(.44+.63*base);
  if(p.y<3.5 && p.y>.36 && abs(n.x)>.48 && m==6.){
    float band=exp(-abs(p.y-2.91)*45.);
    float shop=smoothstep(.09,.13,fract(p.z*.62))*(1.-smoothstep(.86,.92,fract(p.z*.62)));
    emission+=tint(s.y)*((1.-smoothstep(2.25,2.53,p.y))*.16*shop+band*1.35);
    emission+=vec3(.50,.28,.135)*max(0.,sin(p.z*3.2))*.37*shop*(1.-smoothstep(1.65,2.55,p.y));
  }
  return wall;
}
vec3 haze(vec3 c,vec3 p,vec3 rd,float d){
  if(uScene==0){
    float fog=1.-exp(-d*(.00255+.0026*exp(-max(0.,p.y)*.23)));
    vec3 a=mix(vec3(.48,.65,.78),vec3(.76,.86,.95),pow(max(dot(rd,sunDir()),0.),8.));
    return mix(c,a,sat(fog));
  }
  if(uScene==1){
    float fog=1.-exp(-d*(.0086+.007*exp(-max(0.,p.y)*.16)));
    float wave=.75+.25*n2(p.xz*.09+vec2(uTime*.025,0.));
    vec3 a=mix(vec3(.100,.164,.320),vec3(.28,.235,.41),pow(max(rd.z,0.),8.));
    return mix(c,a*wave,fog);
  }
  float f=d*(.00255+.0031*exp(-max(0.,p.y)*.37));
  float wave=n2(vec2(p.x*.11+uTime*.12,p.z*.068))*.38+.72;
  vec3 a=mix(vec3(.69,.26,.115),vec3(1.10,.50,.22),pow(max(dot(rd,sunDir()),0.),8.));
  return mix(c,a,1.-exp(-f*mix(1.,wave,float(uWeather))));
}
float shadow(vec3 p,vec3 dir,float maxD){
  float t=.08,res=1.;
  for(int i=0;i<26;i++){
    if(t>maxD)break;
    float h=map(p+t*dir).x;
    if(h<.007)return .19;
    res=min(res,8.*h/t);
    t+=clamp(h,.07,7.5);
  }
  return mix(.19,1.,sat(res));
}
vec3 shade(vec3 p,vec3 n,vec3 rd,float m,float d,bool bounce){
  vec3 base,emi=vec3(0.);vec3 s=sunDir();float ndl=max(dot(n,s),0.);
  if(uScene==0){
    if(m==1.){
      vec2 q=p.xz;float f=fb(q*vec2(.22,.20)+p.y*.11);
      float detail=n2(q*4.7+p.y*2.);float lay=n2(vec2((q.x+p.y*.83)*.32,(q.y+p.y*.52)*.26));
      float cover=smoothstep(.53,.82,n.y+(.48-f)*.26+(.5-lay)*.15);
      if(p.y>3.)cover=mix(cover,smoothstep(.36,.76,n.y+(.50-f)*.40),.24);
      float stratum=n2(vec2(q.x*.59+p.y*1.19,q.y*.37-p.y*.34));
      vec3 stone=mix(vec3(.082,.117,.159),vec3(.35,.42,.475),f*.62+stratum*.38);
      base=mix(stone,vec3(.81,.90,.97)*(.82+.23*detail+.10*f),cover);
      base *= .83+.17*smoothstep(-1.9,1.7,lakeEdge(p.xz));
    }else if(m==2.){
      float streak=n2(p.xz*14.2+p.y*4.);float b=n2(p.xz*2.25-p.y*1.28);
      float white=smoothstep(.57,.88,n.y+(.54-streak)*.45+(b-.5)*.55);
      base=mix(mix(vec3(.015,.045,.047),vec3(.063,.114,.12),b),vec3(.55,.66,.73),white*.86);
    }else{
      float ice=fb(p.xz*.88);float grain=n2(p.xz*11.7);
      float a=abs(sin(p.x*2.8+p.z*1.22+2.5*n2(p.xz*.55)));
      float f=(1.-smoothstep(.012,.063,a))*smoothstep(.58,.76,n2(p.xz*.39));
      float chips=smoothstep(.55,.82,ice+.10*grain+smoothstep(-3.,0.,lakeEdge(p.xz))*.21);
      base=mix(vec3(.029,.073,.100),vec3(.43,.59,.67),max(chips*.83,f*.60));
      emi=base*.16;
    }
    float lit=ndl;
    if(!bounce && uRays==1 && ndl>.04 && d<174. && m!=3.)lit*=shadow(p+n*.046,s,72.);
    return base*(vec3(.42,.55,.69)+vec3(1.14,1.04,.91)*lit)+emi;
  }
  if(uScene==1){
    base=citySurface(p,n,m,emi);
    float zcell=floor(p.z/9.65+.5)*9.65;
    vec3 add=vec3(0.);
    for(int j=0;j<2;j++){
      float k=float(j)*2.-1.;
      vec3 v=vec3(k*6.6,3.65,zcell-.46)-p;float ds=dot(v,v);
      vec3 col=tint(towerCell(k,zcell/9.65,0.).y);
      add+=col*(.66+.34*sat(dot(n,normalize(v))))* (21./(7.+ds));
      vec3 w=vec3(k*5.55,3.90,zcell+3.1)-p;
      add+=vec3(.23,.71,.87)* (11./(5.+dot(w,w)))*(.23+.77*sat(dot(n,normalize(w))));
    }
    float occ=1.;if(!bounce && uRays==1 && m>=6. && m<9. && d<50. && ndl>.17)occ=shadow(p+n*.04,s,23.);
    return base*(vec3(.35,.45,.75)+add+ndl*.20*occ)+emi;
  }
  float layer=n2(p.xz*.14+p.y*vec2(.13,.65));float fine=n2(p.xz*14.9+p.y*4.21);
  if(m==11.){
    float ridge=sin(p.z*13.2-p.x*3.25+1.4*sin(p.x*.92)+2.3*layer);
    float ripple=(.5+.5*ridge)*smoothstep(.38,.91,n.y)*exp(-d*.031);
    vec3 q=normalize(n+vec3(ripple*.06,0.,-ripple*.19));
    ndl=max(dot(q,s),0.);
    base=mix(vec3(.48,.235,.105),vec3(.82,.475,.205),.27+layer*.51+fine*.13)*(.83+ripple*.18);
  }else{
    float bands=.5+.5*sin(p.y*7.6+p.x*.27+1.6*layer);
    float strata=.5+.5*sin(p.y*2.26+p.z*.19+layer);
    base=mix(vec3(.245,.079,.047),vec3(.66,.284,.116),.34*bands+.26*strata+.31*layer)*(.84+.26*fine);
  }
  float v=1.;if(!bounce && uRays==1 && ndl>.06 && d<120.)v=shadow(p+n*.055,s,60.);
  return base*(vec3(.45,.29,.25)+vec3(1.72,1.29,.86)*ndl*v);
}
vec3 reflected(vec3 p,vec3 n,vec3 rd,float m,float d){
  vec2 coord=p.xz;
  float scale=m==3.?1.6:2.15;
  if(m==4.){
    float cell=1.62;vec2 q=coord*cell;vec2 id=floor(q);vec2 o=vec2(hash(id+8.3),hash(id+15.7));
    vec2 v=fract(q)-mix(vec2(.22),vec2(.78),o);
    float radius=length(v);float ring=sin(radius*43.-uTime*8.+hash(id)*TAU)*exp(-radius*5.4);
    float cycle=smoothstep(.3,.67,sin(uTime*2.+hash(id+33.)*TAU));
    if(uWeather==1)n.xz+=v*ring*cycle*.21*(1.-smoothstep(8.,38.,d));
  }
  float q1=n2(coord*scale+12.),q2=n2(coord*scale-5.);
  n.xz+=(vec2(q1,q2)-.5)*(m==3.?.065:.13);
  vec3 dir=reflect(rd,normalize(n));dir.y=max(dir.y,.013);dir=normalize(dir);
  vec3 c=sky(dir);
  if(uRays==1 && d<110.){
    float reach=min(162.,(uScene==1?126.:178.)-d*.40);
    vec2 hit=trace(p+vec3(0.,.070,0.),dir,.07,reach,uSteps<82?35:53);
    if(hit.y>.5){
      vec3 hp=p+vec3(0.,.070,0.)+dir*hit.x;
      vec3 hn=normalAt(hp,hit.x+d);
      c=haze(shade(hp,hn,dir,material(hit),d+hit.x,true),hp,dir,hit.x*.62);
    }
  }
  return c;
}
vec3 grade(vec3 c){
  c*=uScene==1?.94:1.05;
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  return pow(clamp(c,0.,1.),vec3(1./2.2));
}
void main(){
  vec2 uv=(2.*gl_FragCoord.xy-uSize)/uSize.y;
  vec3 dir=normalize(uForward*uFocal+uv.x*uRight+uv.y*uUp);
  float farD=uScene==1?223.:FAR;
  vec2 hit=trace(uEye,dir,.04,farD,uSteps);
  vec3 c;
  if(hit.y>.5){
    float d=hit.x,m=material(hit);vec3 p=uEye+dir*d;
    vec3 n=(m==3. || m==4.)?vec3(0.,1.,0.):normalAt(p,d);
    c=shade(p,n,dir,m,d,false);
    if(m==3. || m==4.){
      float gres=pow(1.-max(dot(n,-dir),0.),4.6);
      float r=m==3.?(.24+.65*gres)*(.93-.52*smoothstep(.24,.71,c.b)):(.21+.74*gres)*(.35+.65*smoothstep(.27,.68,fb(p.xz*.63)));
      vec3 rcol=reflected(p,n,dir,m,d);
      if(m==4.)rcol*=vec3(.82,.93,1.08);
      c=mix(c,rcol,r);
    }
    c=haze(c,p,dir,d);
  }else c=sky(dir);
  float vignette=1.-.15*smoothstep(.37,1.30,length(uv*vec2(.63,.84)));
  vec3 pixel=grade(c)*vignette+(hash(gl_FragCoord.xy)-.5)*.015;
  frag=vec4(pixel,log2(1.+min(hit.x,FAR))/log2(1.+FAR));
}`;
const particleVert = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uSize;
uniform vec3 uEye,uForward,uRight,uUp;
uniform float uFocal,uTime;
uniform int uScene;
out vec2 vUV;
out float vDist,vSeed;
const vec2 pts[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(-1,1),vec2(1,-1),vec2(1,1));
float h(float n){return fract(sin(n*12.9898+23.433)*43758.5453123);}
void main(){
  float i=float(gl_InstanceID)+1.;float s=h(i+2.1),s2=h(i+94.2),s3=h(i+8.7),s4=h(i+27.3);
  float t=uTime;
  vec3 p;
  if(uScene==0){
    p=vec3(mod(s*41.+t*(.42+s4*.74),41.)-20.5+sin(t*1.55+s2*29.)*.44,mod(s2*15.-t*(.56+s3*1.36),15.)-.4,s3*48.-.5+cos(t*.93+s*7.)*.32);
  }else if(uScene==1){
    p=vec3(mod(s*25.+t*.85,25.)-12.5,mod(s2*15.-t*(13.+s4*6.),15.),s3*43.-1.);
  }else{
    p=vec3(mod(s*51.+t*(2.4+s2*4.7),51.)-25.5, .30+pow(s2,2.6)*7.4+sin(t*2.1+s*13.)*.19,s3*55.-.5+sin(t+s*14.)*.50);
  }
  vec3 d=p-uEye;
  vDist=length(d); vUV=pts[gl_VertexID];vSeed=s4;
  float dep=dot(d,uForward);
  if(dep<.38){gl_Position=vec4(2,2,2,1);return;}
  vec2 cen=vec2(dot(d,uRight)*uSize.y/uSize.x,dot(d,uUp))/dep*uFocal;
  float wid=uScene==0?mix(.017,.056,s4):uScene==1?mix(.007,.018,s4):mix(.020,.064,s4);
  float hei=uScene==0?wid:uScene==1?mix(.15,.39,s4):wid*.44;
  vec2 edge=vUV*vec2(wid,hei);
  if(uScene==1)edge.x-=vUV.y*hei*.091;
  if(uScene==2)edge.y+=vUV.x*hei*.24;
  edge*=uFocal/dep*vec2(uSize.y/uSize.x,1.);
  gl_Position=vec4(cen+edge,0.,1.);
}`;
const particleFrag = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uDepth;
uniform vec2 uSize;
uniform int uScene;
in vec2 vUV;
in float vDist,vSeed;
out vec4 frag;
void main(){
  float t=exp2(texture(uDepth,gl_FragCoord.xy/uSize).a*log2(301.))-1.;
  if(vDist>t+.13+t*.020)discard;
  float a;vec3 c;
  if(uScene==0){float rad=dot(vUV,vUV);a=(1.-smoothstep(.12,1.,rad))*(.37+.49*vSeed);c=mix(vec3(.62,.78,.92),vec3(.97,.99,1.),vSeed);}
  else if(uScene==1){a=(1.-smoothstep(.02,1.,abs(vUV.x)))*(1.-abs(vUV.y)*abs(vUV.y))*(.37+.40*vSeed);c=mix(vec3(.56,.70,.91),vec3(.84,.90,1.),vSeed);}
  else{a=(1.-smoothstep(.03,1.,dot(vUV,vUV)))*(.14+.39*vSeed);c=mix(vec3(.73,.43,.23),vec3(1.,.79,.51),vSeed);}
  a*=smoothstep(.36,.85,vDist)*(1.-smoothstep(22.,58.,vDist));
  frag=vec4(c,a);
}`;
return {quad,world,particleVert,particleFrag};
})();
