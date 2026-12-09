/* ===== GFX: dependency-free WebGL2 renderer (HDR, MSAA, shadow map, bloom, ACES, procedural materials) ===== */
const GFX=(()=>{
let gl=null,cv=null,W=1,H=1,ok=false,hdrFmt=null,samples=4,Q={scale:1,msaa:true,bloom:true,shadow:2048};
const P={};let fb={};let shadowDirty=true,atlas=null,atlasTex=null,actx=null,quadVAO=null,glowBuf=null,glowVAO=null,glowN=0;
const meshes={};
/* ---------- math ---------- */
const M4={
 persp(f,a,n,fa){const t=1/Math.tan(f/2),r=1/(n-fa);return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(n+fa)*r,-1,0,0,2*n*fa*r,0])},
 ortho(l,r,b,t,n,f){return new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1])},
 look(e,c,u){let z=norm(sub(e,c)),x=norm(cross(u,z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])},
 mul(a,b){const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o}};
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],scl=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]};

/* ---------- shaders ---------- */
const VS=`#version 300 es
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aU;layout(location=3)in vec3 aC;layout(location=4)in vec4 aM;
uniform mat4 uVP,uLVP;out vec3 vW,vN,vC;out vec2 vU;out vec4 vM,vL;
void main(){vW=aP;vN=aN;vU=aU;vC=aC;vM=aM;vL=uLVP*vec4(aP,1.);gl_Position=uVP*vec4(aP,1.);}`;
const FS=`#version 300 es
precision highp float;precision highp sampler2DShadow;
in vec3 vW,vN,vC;in vec2 vU;in vec4 vM,vL;out vec4 o;
uniform vec3 uCam,uLD,uLC,uAT,uAB,uFog;uniform vec4 uPL[16],uPC[16];uniform int uNP;uniform sampler2DShadow uSh;uniform sampler2D uAt;uniform float uT,uShOn,uGl;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n2(p);p*=2.03;a*=.5;}return s;}
float shadow(){vec3 p=vL.xyz/vL.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||uShOn<.5)return 1.;float b=.0012,s=0.;vec2 t=vec2(1./2048.);
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)s+=texture(uSh,vec3(p.xy+vec2(x,y)*t*1.5,p.z-b));return s/9.;}
vec3 city(vec2 q,vec3 base){
 float sky=smoothstep(0.,1.,q.y);vec3 c=mix(vec3(.10,.12,.22),vec3(.02,.03,.07),sky);
 float x=q.x*26.;float id=floor(x);float hgt=.25+.55*h21(vec2(id,3.1))+.15*h21(vec2(id,7.));float far=step(q.y,.18+.3*h21(vec2(floor(q.x*30.),9.)));
 c=mix(c,vec3(.035,.04,.06),far*.8);
 if(q.y<hgt){c=vec3(.02,.025,.035);vec2 w=vec2(fract(x)*6.,q.y*70.);vec2 wi=floor(w);float lit=step(.62,h21(wi+id*13.));
  float m=step(.25,fract(w.x))*step(fract(w.x),.75)*step(.3,fract(w.y))*step(fract(w.y),.8);
  vec3 wc=mix(vec3(1.,.78,.45),vec3(.65,.8,1.),h21(wi+id));c+=wc*lit*m*(.9+.6*h21(wi*3.));
  if(abs(q.y-hgt)<.006&&h21(vec2(id,1.))>.7)c+=vec3(1.,.1,.1)*2.*step(.5,fract(uT*.5+id));}
 return c;}
void main(){
 vec3 N=normalize(vN),V=normalize(uCam-vW),alb=vC;float ro=vM.x,me=vM.y,em=vM.z;int md=int(vM.w+.5);vec3 E=vec3(0.);
 if(md==1){float t=fbm(vW.xz*1.3)*.5+fbm(vW.xz*9.)*.15;alb*=.86+t*.32;vec2 g=abs(fract(vW.xz/1.2+.5)-.5);alb*=1.-.25*(1.-smoothstep(.0,.004,min(g.x,g.y)));ro=mix(ro,ro*.6,t);}
 else if(md==2){float g=fbm(vec2(vW.x*2.,vW.z*40.+vW.y*40.))*.6+n2(vec2(vW.x*.4,vW.z*90.))*.4;alb*=.78+g*.42;}
 else if(md==3){vec2 c=fract(vW.xz/.6);vec2 g=abs(c-.5);float e=smoothstep(.49,.48,max(g.x,g.y));alb*=.55+.45*e;
  vec2 tid=floor(vW.xz/.6);if(h21(tid)>.72){vec2 h=fract(vW.xz*28.)-.5;alb*=mix(.45,1.,smoothstep(.18,.24,length(h)));}}
 else if(md==4){vec2 q=vU;E=city(q,alb)*1.05;alb=vec3(.02);ro=.05;}
 else if(md==5){vec4 t=texture(uAt,vU);alb*=t.rgb;E=alb*em;em=0.;}
 else if(md==6){vec2 g=abs(fract(vW.xz/.6+.5)-.5);alb*=1.-.35*(1.-smoothstep(.0,.006,min(g.x,g.y)));alb*=.92+.08*n2(vW.xz*40.);}
 else if(md==7){alb*=.8+.35*fbm(vW.xz*60.)*fbm(vW.xz*7.);}
 else if(md==8){vec2 u=vec2(abs(N.z)>.5?vW.x:vW.z,vW.y)*90.;vec2 h=fract(u+vec2(.5*mod(floor(u.y),2.),0.))-.5;alb*=mix(.18,1.,smoothstep(.22,.3,length(h)));}
 else if(md==9){alb*=.94+.06*fbm(vec2(vW.x+vW.z,vW.y)*3.);}
 else if(md==10){vec2 u=vec2(abs(N.z)>.5?vW.x:vW.z,vW.y);alb*=.85+.15*n2(vec2(u.x*400.,u.y*4.));}
 float sh=shadow();
 vec3 amb=mix(uAB,uAT,N.y*.5+.5)*alb*(1.-me*.6);
 float wrap=max(dot(N,-uLD),0.);vec3 Hh=normalize(V-uLD);float sp=pow(max(dot(N,Hh),0.),mix(220.,8.,ro))*(1.-ro)*mix(.25,1.,me);
 vec3 col=amb+(alb*wrap*(1.-me*.7)+sp*mix(vec3(1.),alb,me))*uLC*sh;
 for(int i=0;i<16;i++){if(i>=uNP)break;vec3 L=uPL[i].xyz-vW;float d=length(L);float r=uPL[i].w;if(d>r)continue;L/=d;
  float a=pow(clamp(1.-pow(d/r,4.),0.,1.),2.)/(d*d+1.);vec3 H2=normalize(V+L);
  float s2=pow(max(dot(N,H2),0.),mix(260.,10.,ro))*(1.-ro)*mix(.3,1.,me);
  col+=(alb*max(dot(N,L),0.)*(1.-me*.7)+s2*mix(vec3(1.),alb,me)*1.5)*uPC[i].rgb*a;}
 col+=vC*em+E;
 if(md==4){float f=pow(1.-max(dot(N,V),0.),3.);col+=vec3(.15,.18,.25)*f*.4;}
 float dist=length(uCam-vW);col=mix(col,uFog,1.-exp(-dist*.012));
 if(uGl>.5){float fr=pow(1.-abs(dot(N,V)),2.5);o=vec4(vec3(.5,.6,.68)*(.25+fr)+col*.2,.07+fr*.45);return;}
 o=vec4(col,1.);}`;
const VSH=`#version 300 es
layout(location=0)in vec3 aP;uniform mat4 uLVP;void main(){gl_Position=uLVP*vec4(aP,1.);}`;
const FSH=`#version 300 es
precision mediump float;void main(){}`;
const VG=`#version 300 es
layout(location=0)in vec2 aQ;layout(location=1)in vec3 iP;layout(location=2)in vec4 iC;layout(location=3)in float iS;
uniform mat4 uVP;uniform vec3 uR,uU;out vec2 q;out vec4 c;
void main(){q=aQ;c=iC;vec3 p=iP+(uR*aQ.x+uU*aQ.y)*iS;gl_Position=uVP*vec4(p,1.);}`;
const FG=`#version 300 es
precision mediump float;in vec2 q;in vec4 c;out vec4 o;void main(){float r=dot(q,q);if(r>1.)discard;float core=exp(-r*18.);float halo=exp(-r*4.)*.35;o=vec4(c.rgb*(core*2.5+halo)*c.a,1.);}`;
const VQ=`#version 300 es
layout(location=0)in vec2 aQ;out vec2 uv;void main(){uv=aQ*.5+.5;gl_Position=vec4(aQ,0.,1.);}`;
const FBR=`#version 300 es
precision mediump float;in vec2 uv;uniform sampler2D t;out vec4 o;void main(){vec3 c=texture(t,uv).rgb;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(1.,2.2,l),1.);}`;
const FBL=`#version 300 es
precision mediump float;in vec2 uv;uniform sampler2D t;uniform vec2 d;out vec4 o;void main(){vec3 s=texture(t,uv).rgb*.227;
 s+=(texture(t,uv+d*1.385).rgb+texture(t,uv-d*1.385).rgb)*.316;s+=(texture(t,uv+d*3.231).rgb+texture(t,uv-d*3.231).rgb)*.07;o=vec4(s,1.);}`;
const FPO=`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D t,b1,b2;uniform float uBl,uT,uExp;out vec4 o;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture(t,uv).rgb;c+=(texture(b1,uv).rgb*.6+texture(b2,uv).rgb*.8)*uBl;c=aces(c*uExp);
 vec2 v=uv-.5;c*=1.-dot(v,v)*.55;c=pow(c,vec3(1./2.2));float g=fract(sin(dot(uv*vec2(12.9898,78.233)+uT,vec2(1.)))*43758.55);c+=(g-.5)*.012;o=vec4(c,1.);}`;

function sh(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s}
function prog(vs,fs){const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,vs));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));const u={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
 for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i);const nm=a.name.replace(/\[0\]$/,'');u[nm]=gl.getUniformLocation(p,a.name)}return{p,u}}

/* ---------- mesh builder ---------- */
class Builder{constructor(){this.v=[];this.i=[];this.n=0}
 vert(p,nm,uv,m){this.v.push(p[0],p[1],p[2],nm[0],nm[1],nm[2],uv[0],uv[1],m.c[0],m.c[1],m.c[2],m.r??.6,m.mt??0,m.e??0,m.mode??0);return this.n++}
 quad(a,b,c,d,nm,m,uv){uv=uv||[[0,0],[1,0],[1,1],[0,1]];const i=this.vert(a,nm,uv[0],m),j=this.vert(b,nm,uv[1],m),k=this.vert(c,nm,uv[2],m),l=this.vert(d,nm,uv[3],m);this.i.push(i,j,k,i,k,l)}
 /* axis aligned box from min/max corners; faces:{px,nx,py,ny,pz,nz:false|material|{m,uv}} */
 box(x0,y0,z0,x1,y1,z1,m,f){f=f||{};const F=(k)=>f[k]===false?null:f[k]===true?{m}:f[k]?(f[k].m?f[k]:{m:f[k]}):{m};let q;
  if(q=F('pz'))this.quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1],q.m,q.uv);
  if(q=F('nz'))this.quad([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],[0,0,-1],q.m,q.uv);
  if(q=F('px'))this.quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],[1,0,0],q.m,q.uv);
  if(q=F('nx'))this.quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0],q.m,q.uv);
  if(q=F('py'))this.quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],[0,1,0],q.m,q.uv);
  if(q=F('ny'))this.quad([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0],q.m,q.uv)}
 cyl(cx,cy,cz,r,h,seg,m,axis,caps=true){axis=axis||'y';const P=(a,y)=>{const c=Math.cos(a)*r,s=Math.sin(a)*r;return axis==='y'?[cx+c,cy+y,cz+s]:axis==='x'?[cx+y,cy+c,cz+s]:[cx+c,cy+s,cz+y]};
  const Nn=(a)=>{const c=Math.cos(a),s=Math.sin(a);return axis==='y'?[c,0,s]:axis==='x'?[0,c,s]:[c,s,0]};
  for(let i=0;i<seg;i++){const a=i/seg*Math.PI*2,b=(i+1)/seg*Math.PI*2;const v0=this.vert(P(a,0),Nn(a),[0,0],m),v1=this.vert(P(b,0),Nn(b),[1,0],m),v2=this.vert(P(b,h),Nn(b),[1,1],m),v3=this.vert(P(a,h),Nn(a),[0,1],m);this.i.push(v0,v2,v1,v0,v3,v2);
   if(caps){const up=axis==='y'?[0,1,0]:axis==='x'?[1,0,0]:[0,0,1];const dn=scl(up,-1);const c1=this.vert(axis==='y'?[cx,cy+h,cz]:axis==='x'?[cx+h,cy,cz]:[cx,cy,cz+h],up,[.5,.5],m);const a1=this.vert(P(a,h),up,[0,0],m),b1=this.vert(P(b,h),up,[0,0],m);this.i.push(c1,b1,a1);
    const c0=this.vert([cx,cy,cz],dn,[.5,.5],m);const a0=this.vert(P(a,0),dn,[0,0],m),b0=this.vert(P(b,0),dn,[0,0],m);this.i.push(c0,a0,b0)}}}
 sphere(cx,cy,cz,r,m,seg=10,sy=1){for(let i=0;i<seg;i++)for(let j=0;j<seg*2;j++){const pt=(i,j)=>{const t=i/seg*Math.PI,p=j/(seg*2)*Math.PI*2;return[Math.sin(t)*Math.cos(p),Math.cos(t),Math.sin(t)*Math.sin(p)]};
  const q=[pt(i,j),pt(i,j+1),pt(i+1,j+1),pt(i+1,j)].map(n=>({p:[cx+n[0]*r,cy+n[1]*r*sy,cz+n[2]*r],n}));const ids=q.map(x=>this.vert(x.p,x.n,[0,0],m));this.i.push(ids[0],ids[2],ids[1],ids[0],ids[3],ids[2])}}
 tube(pts,r,m,seg=6){if(pts.length<2)return;const fr=[];for(let k=0;k<pts.length;k++){const a=pts[Math.max(0,k-1)],b=pts[Math.min(pts.length-1,k+1)];let t=norm(sub(b,a));let u=Math.abs(t[1])<.9?[0,1,0]:[1,0,0];const x=norm(cross(t,u)),y=cross(x,t);fr.push([x,y])}
  const base=this.n;for(let k=0;k<pts.length;k++){const[x,y]=fr[k];for(let s=0;s<seg;s++){const a=s/seg*Math.PI*2;const nn=add(scl(x,Math.cos(a)),scl(y,Math.sin(a)));this.vert(add(pts[k],scl(nn,r)),nn,[0,0],m)}}
  for(let k=0;k<pts.length-1;k++)for(let s=0;s<seg;s++){const a=base+k*seg+s,b=base+k*seg+(s+1)%seg,c=a+seg,d=b+seg;this.i.push(a,b,d,a,d,c)}}}
function upload(name,b){if(!gl)return;let m=meshes[name];if(!m){m={vao:gl.createVertexArray(),vb:gl.createBuffer(),ib:gl.createBuffer(),n:0};meshes[name]=m;
  gl.bindVertexArray(m.vao);gl.bindBuffer(gl.ARRAY_BUFFER,m.vb);const st=60;[[0,3,0],[1,3,12],[2,2,24],[3,3,32],[4,4,44]].forEach(([l,s,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,s,gl.FLOAT,false,st,o)});gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.ib)}
 gl.bindVertexArray(m.vao);gl.bindBuffer(gl.ARRAY_BUFFER,m.vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(b.v),gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(b.i),gl.DYNAMIC_DRAW);m.n=b.i.length;gl.bindVertexArray(null);if(name!=='dyn')shadowDirty=true}

/* ---------- atlas ---------- */
const AS=2048;let shelf={x:0,y:0,h:0};
function atlasInit(){atlas=document.createElement('canvas');atlas.width=atlas.height=AS;actx=atlas.getContext('2d');actx.fillStyle='#fff';actx.fillRect(0,0,8,8);shelf={x:8,y:0,h:8}}
function alloc(w,h){if(shelf.x+w>AS){shelf.y+=shelf.h+2;shelf.x=0;shelf.h=0}const r={x:shelf.x,y:shelf.y,w,h};shelf.x+=w+2;shelf.h=Math.max(shelf.h,h);
 r.uv=[[r.x/AS,(r.y+h)/AS],[(r.x+w)/AS,(r.y+h)/AS],[(r.x+w)/AS,r.y/AS],[r.x/AS,r.y/AS]];return r}
function atlasUpload(){if(!gl)return;if(!atlasTex){atlasTex=gl.createTexture()}gl.bindTexture(gl.TEXTURE_2D,atlasTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
 gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,8)}
function atlasPatch(r,src){if(!gl||!atlasTex)return;gl.bindTexture(gl.TEXTURE_2D,atlasTex);gl.texSubImage2D(gl.TEXTURE_2D,0,r.x,r.y,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.generateMipmap(gl.TEXTURE_2D)}

/* ---------- targets ---------- */
function tex(w,h,fmt,filter){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);const f=fmt||hdrFmt;gl.texStorage2D(gl.TEXTURE_2D,1,f,w,h);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter||gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter||gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t}
function fbo(t){const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return f}
function targets(){for(const k in fb){const o=fb[k];if(o instanceof WebGLFramebuffer)gl.deleteFramebuffer(o);else if(o instanceof WebGLTexture)gl.deleteTexture(o);else if(o instanceof WebGLRenderbuffer)gl.deleteRenderbuffer(o)}fb={};
 const s=Q.msaa?samples:0;
 fb.ms=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb.ms);fb.msc=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,fb.msc);
 if(s)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,s,hdrFmt,W,H);else gl.renderbufferStorage(gl.RENDERBUFFER,hdrFmt,W,H);
 gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,fb.msc);fb.msd=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,fb.msd);
 if(s)gl.renderbufferStorageMultisample(gl.RENDERBUFFER,s,gl.DEPTH_COMPONENT24,W,H);else gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,W,H);
 gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,fb.msd);
 fb.rt=tex(W,H);fb.r=fbo(fb.rt);const w2=Math.max(1,W>>1),h2=Math.max(1,H>>1),w4=Math.max(1,W>>2),h4=Math.max(1,H>>2);
 fb.at=tex(w2,h2);fb.a=fbo(fb.at);fb.bt=tex(w2,h2);fb.b=fbo(fb.bt);fb.ct=tex(w4,h4);fb.c=fbo(fb.ct);fb.dt=tex(w4,h4);fb.d=fbo(fb.dt);fb.w2=w2;fb.h2=h2;fb.w4=w4;fb.h4=h4;
 gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
function shadowTarget(){if(fb.sht){gl.deleteTexture(fb.sht);gl.deleteFramebuffer(fb.sh)}const S=Q.shadow;fb.sht=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,fb.sht);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,S,S);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 fb.sh=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb.sh);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,fb.sht,0);gl.bindFramebuffer(gl.FRAMEBUFFER,null);shadowDirty=true}

function init(canvas){cv=canvas;try{gl=cv.getContext('webgl2',{antialias:false,alpha:false,depth:true,powerPreference:'high-performance',preserveDrawingBuffer:false});if(!gl)return false;
 const fl=gl.getExtension('EXT_color_buffer_float');gl.getExtension('OES_texture_float_linear');hdrFmt=fl?gl.RGBA16F:gl.RGBA8;samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES)||0);
 P.main=prog(VS,FS);P.sh=prog(VSH,FSH);P.glow=prog(VG,FG);P.br=prog(VQ,FBR);P.bl=prog(VQ,FBL);P.po=prog(VQ,FPO);
 quadVAO=gl.createVertexArray();gl.bindVertexArray(quadVAO);const qb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,qb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0);
 glowVAO=gl.createVertexArray();gl.bindVertexArray(glowVAO);gl.bindBuffer(gl.ARRAY_BUFFER,qb);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0);
 glowBuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,glowBuf);gl.bufferData(gl.ARRAY_BUFFER,4*8*4096,gl.DYNAMIC_DRAW);
 [[1,3,0],[2,4,12],[3,1,28]].forEach(([l,s,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,s,gl.FLOAT,false,32,o);gl.vertexAttribDivisor(l,1)});gl.bindVertexArray(null);
 atlasInit();resize();shadowTarget();ok=true;
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ok=false});return true}catch(e){console.warn('GFX init failed',e);ok=false;gl=null;return false}}
function resize(){if(!gl)return;const dpr=Math.min(window.devicePixelRatio||1,1.75)*Q.scale;const w=Math.max(2,Math.round(cv.clientWidth*dpr)),h=Math.max(2,Math.round(cv.clientHeight*dpr));if(w===W&&h===H&&fb.ms)return;W=cv.width=w;H=cv.height=h;targets()}
function quality(q){Object.assign(Q,q);if(gl){resize();targets();shadowTarget()}}

/* ---------- frame ---------- */
const L={dir:norm([.28,-1,.18]),col:[.55,.55,.6],amb:[.16,.17,.2],ambB:[.05,.05,.06],fog:[.02,.025,.035],pts:[],exp:1.1,bounds:[0,28,0,18]};
let lvp=null,glowData=new Float32Array(8*4096);
function lightVP(){const b=L.bounds,cx=(b[0]+b[1])/2,cz=(b[2]+b[3])/2;const e=add([cx,1.5,cz],scl(L.dir,-12));const v=M4.look(e,[cx,1.5,cz],[0,0,1]);
 const r=Math.max(b[1]-b[0],b[3]-b[2])*.62;return M4.mul(M4.ortho(-r,r,-r,r,.5,30),v)}
function frame(cam,glows,t){if(!ok)return;resize();
 const asp=W/H,proj=M4.persp(cam.fov,asp,.03,80);const f=[Math.cos(cam.pitch)*Math.sin(cam.yaw),Math.sin(cam.pitch),-Math.cos(cam.pitch)*Math.cos(cam.yaw)];
 const view=M4.look(cam.pos,add(cam.pos,f),[0,1,0]);const vp=M4.mul(proj,view);cam.vp=vp;cam.fwd=f;
 if(!lvp)lvp=lightVP();
 gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
 if(shadowDirty&&Q.shadow){shadowDirty=false;gl.bindFramebuffer(gl.FRAMEBUFFER,fb.sh);gl.viewport(0,0,Q.shadow,Q.shadow);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(P.sh.p);gl.uniformMatrix4fv(P.sh.u.uLVP,false,lvp);
  for(const k of['static','cables'])if(meshes[k]&&meshes[k].n){gl.bindVertexArray(meshes[k].vao);gl.drawElements(gl.TRIANGLES,meshes[k].n,gl.UNSIGNED_INT,0)}}
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb.ms);gl.viewport(0,0,W,H);gl.clearColor(L.fog[0],L.fog[1],L.fog[2],1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const u=P.main.u;gl.useProgram(P.main.p);gl.uniformMatrix4fv(u.uVP,false,vp);gl.uniformMatrix4fv(u.uLVP,false,lvp);gl.uniform3fv(u.uCam,cam.pos);gl.uniform3fv(u.uLD,L.dir);gl.uniform3fv(u.uLC,L.col);
 gl.uniform3fv(u.uAT,L.amb);gl.uniform3fv(u.uAB,L.ambB);gl.uniform3fv(u.uFog,L.fog);gl.uniform1f(u.uT,t);gl.uniform1f(u.uShOn,Q.shadow?1:0);
 const pl=new Float32Array(64),pc=new Float32Array(64);const pts=L.pts.map(p=>({p,d:Math.hypot(p.pos[0]-cam.pos[0],p.pos[2]-cam.pos[2])-p.r})).sort((a,b)=>a.d-b.d).slice(0,16);
 pts.forEach(({p},i)=>{pl.set([...p.pos,p.r],i*4);pc.set([...p.col,0],i*4)});gl.uniform4fv(u.uPL,pl);gl.uniform4fv(u.uPC,pc);gl.uniform1i(u.uNP,pts.length);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,fb.sht);gl.uniform1i(u.uSh,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,atlasTex);gl.uniform1i(u.uAt,1);
 gl.uniform1f(u.uGl,0);for(const k of['static','cables','dyn'])if(meshes[k]&&meshes[k].n){gl.bindVertexArray(meshes[k].vao);gl.drawElements(gl.TRIANGLES,meshes[k].n,gl.UNSIGNED_INT,0)}
 // glows
 const n=Math.min(4096,glows.length);if(n){for(let i=0;i<n;i++){const g=glows[i];glowData.set([g[0],g[1],g[2],g[3],g[4],g[5],g[6]??1,g[7]],i*8)}
  gl.useProgram(P.glow.p);gl.uniformMatrix4fv(P.glow.u.uVP,false,vp);const r=[view[0],view[4],view[8]],up=[view[1],view[5],view[9]];gl.uniform3fv(P.glow.u.uR,r);gl.uniform3fv(P.glow.u.uU,up);
  gl.bindVertexArray(glowVAO);gl.bindBuffer(gl.ARRAY_BUFFER,glowBuf);gl.bufferSubData(gl.ARRAY_BUFFER,0,glowData,0,n*8);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);gl.disable(gl.CULL_FACE);
  gl.drawArraysInstanced(gl.TRIANGLES,0,6,n);gl.depthMask(true);gl.disable(gl.BLEND)}
 if(meshes.glass&&meshes.glass.n){gl.useProgram(P.main.p);gl.uniform1f(u.uGl,1);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.bindVertexArray(meshes.glass.vao);gl.drawElements(gl.TRIANGLES,meshes.glass.n,gl.UNSIGNED_INT,0);gl.depthMask(true);gl.disable(gl.BLEND);gl.uniform1f(u.uGl,0)}
 gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
 gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb.ms);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,fb.r);gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
 gl.bindVertexArray(quadVAO);
 const pass=(p,target,w,h,src,d)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,w,h);gl.useProgram(p.p);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,src);gl.uniform1i(p.u.t,0);if(d)gl.uniform2fv(p.u.d,d);gl.drawArrays(gl.TRIANGLES,0,6)};
 if(Q.bloom){pass(P.br,fb.a,fb.w2,fb.h2,fb.rt);pass(P.bl,fb.b,fb.w2,fb.h2,fb.at,[1/fb.w2,0]);pass(P.bl,fb.a,fb.w2,fb.h2,fb.bt,[0,1/fb.h2]);
  pass(P.bl,fb.c,fb.w4,fb.h4,fb.at,[1.5/fb.w4,0]);pass(P.bl,fb.d,fb.w4,fb.h4,fb.ct,[0,1.5/fb.h4]);pass(P.bl,fb.c,fb.w4,fb.h4,fb.dt,[2.5/fb.w4,0]);pass(P.bl,fb.d,fb.w4,fb.h4,fb.ct,[0,2.5/fb.h4])}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);const pu=P.po.u;gl.useProgram(P.po.p);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,fb.rt);gl.uniform1i(pu.t,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,fb.at);gl.uniform1i(pu.b1,1);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,fb.dt);gl.uniform1i(pu.b2,2);
 gl.uniform1f(pu.uBl,Q.bloom?1:0);gl.uniform1f(pu.uT,t%10);gl.uniform1f(pu.uExp,L.exp);gl.drawArrays(gl.TRIANGLES,0,6);gl.bindVertexArray(null)}
function project(cam,p){if(!cam.vp)return null;const m=cam.vp;const x=m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],y=m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];if(w<.05)return null;return[(x/w*.5+.5)*cv.clientWidth,(1-(y/w*.5+.5))*cv.clientHeight]}
return{init,frame,upload,Builder,L,alloc,atlasReset:()=>{if(actx){actx.clearRect(0,0,AS,AS);actx.fillStyle='#fff';actx.fillRect(0,0,8,8)}shelf={x:8,y:0,h:8}},atlas:()=>actx,atlasUpload,atlasPatch,AS,project,quality,Q,ok:()=>ok,resize,dirtyShadow:()=>{shadowDirty=true;lvp=null},v:{sub,add,scl,dot,cross,norm}}})();
