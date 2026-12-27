const COMMON = /* glsl */ `
uniform float uDay;
uniform float uTime;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
const vec3 SUN = vec3(.52,.42,.74);
vec3 skyCol(vec3 d){
  float h=max(d.y,0.);
  vec3 night=mix(vec3(.016,.024,.072),vec3(.0015,.003,.012),pow(h,.45));
  vec3 day=mix(vec3(.33,.50,.76),vec3(.03,.15,.48),pow(h,.5));
  return mix(night,day,uDay);
}
vec3 fog(vec3 c,vec3 w){
  vec3 v=w-cameraPosition; float d=length(v);
  vec3 f=skyCol(normalize(vec3(v.x,0.,v.z)));
  return mix(f,c,exp(-pow(d*mix(.0062,.0030,uDay),1.6)));
}
`;

export const facadeVert = /* glsl */ `
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN; varying float vSeed;
void main(){
  vec4 p=vec4(position,1.);
  vec3 n=normal;
  vL=position; vSeed=0.;
  #ifdef USE_INSTANCING
    p=instanceMatrix*p;
    vL=mat3(instanceMatrix)*position;
    vSeed=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.291)*50.;
  #endif
  vLN=n;
  vN=mat3(modelMatrix)*n;
  vec4 w=modelMatrix*p;
  vW=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

export const facadeFrag = /* glsl */ `
${COMMON}
uniform vec3 uBase; uniform vec3 uAccent; uniform vec2 uCell; uniform float uLit; uniform float uWin; uniform float uGlow; uniform float uReveal; uniform float uLamp;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec3 vLN; varying float vSeed;
void main(){
  if(vW.y>uReveal) discard;
  vec3 N=normalize(vN), V=normalize(cameraPosition-vW);
  float sun=max(dot(N,SUN),0.);
  float sky=.5+.5*N.y;
  float ao=mix(.45,1.,smoothstep(0.,5.,vW.y));
  vec3 light=mix(vec3(.022,.032,.075)*(.4+sky), vec3(.98,.78,.54)*sun+vec3(.10,.15,.25)*sky, uDay)*ao;
  vec3 col=uBase*light;
  float side=(1.-step(.5,abs(vLN.y)))*uWin;
  float u=abs(vLN.x)>.5?vL.z:vL.x;
  vec2 g=vec2(u,vL.y)/uCell; vec2 id=floor(g), f=abs(fract(g)-.5), aa=fwidth(g)+1e-4;
  vec2 e=smoothstep(vec2(.40)+aa,vec2(.40)-aa,f);
  float far=clamp(max(aa.x,aa.y)*2.4-.4,0.,1.);
  float win=mix(e.x*e.y,.62,far)*side;
  float h=hash(id*1.7+vSeed+floor(vLN.xz*3.)*7.3);
  float on=mix(step(1.-uLit,h),uLit*.7,far);
  vec3 R=reflect(-V,N);
  float fr=.12+.88*pow(1.-max(dot(N,V),0.),4.);
  vec3 refl=skyCol(R)*(fr*1.6+.25)+vec3(1.,.8,.5)*pow(max(dot(R,SUN),0.),90.)*2.5*uDay;
  vec3 lamp=mix(vec3(1.,.58,.24),uAccent,step(.76,fract(h*7.7)))*(.12+1.1*pow(fract(h*13.),2.))*uLamp;
  vec3 glass=refl+lamp*on*mix(1.15,.10,uDay);
  col=mix(col,glass,win);
  col+=uAccent*uGlow*mix(1.,.55,uDay)*(.35+.65*pow(max(dot(N,normalize(V+vec3(0,.7,0))),0.),1.5));
  col+=uAccent*3.*smoothstep(.9,0.,uReveal-vW.y);
  gl_FragColor=vec4(fog(col,vW),1.);
}`;

export const groundVert = /* glsl */ `
varying vec3 vW;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

export const groundFrag = /* glsl */ `
${COMMON}
varying vec3 vW;
const float P=14.;
vec3 road(vec2 p, inout float mask){
  float id=floor(p.x/P);
  float x=mod(p.x,P)-P*.5, aa=fwidth(p.x)+.02;
  float r=smoothstep(1.9+aa,1.9-aa,abs(x));
  mask=max(mask,r);
  float dash=smoothstep(.10+aa,.10-aa,abs(x))*step(.5,fract(p.y*.25))*clamp(.25/aa,0.,1.);
  float dir=sign(x);
  float s=fract((p.y*dir+uTime*(7.+4.*hash(vec2(id,3.))))/24.+hash(vec2(id,dir)));
  float beam=smoothstep(.8,.98,s)*smoothstep(1.,.985,s);
  float lane=exp(-pow((abs(x)-.95)*5.5,2.));
  float keep=step(.35,hash(vec2(id,floor((p.y*dir+uTime*(7.+4.*hash(vec2(id,3.))))/24.+hash(vec2(id,dir))))));
  vec3 car=mix(vec3(1.,.12,.06),vec3(1.,.9,.7),step(0.,dir))*beam*lane*keep*mix(1.5,.3,uDay);
  return vec3(.35)*dash*mix(.25,1.,uDay)+car;
}
void main(){
  float m=0.;
  vec3 l=road(vW.xz,m)+road(vW.zx,m);
  vec3 V=normalize(cameraPosition-vW);
  float fr=pow(1.-max(V.y,0.),3.);
  vec3 lawn=mix(vec3(.004,.007,.013),vec3(.10,.17,.07),uDay)*(.8+.4*noise(vW.xz*.6));
  vec3 asphalt=mix(vec3(.003,.004,.009),vec3(.075,.08,.095),uDay);
  vec3 col=mix(lawn,asphalt,m)+l*step(.01,m);
  col+=skyCol(reflect(-V,vec3(0,1,0)))*fr*.5;
  gl_FragColor=vec4(fog(col,vW),1.);
}`;

export const skyVert = /* glsl */ `
varying vec3 vD;
void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`;

export const skyFrag = /* glsl */ `
${COMMON}
varying vec3 vD;
void main(){
  vec3 d=normalize(vD); vec3 col=skyCol(d);
  float night=1.-uDay;
  vec2 az=normalize(d.xz+1e-5);
  if(d.y>.02&&night>.01){
    vec2 sp=d.xz/(d.y+.35)*70.; vec2 si=floor(sp); float sh=hash(si);
    float star=smoothstep(.12,0.,length(fract(sp)-.5))*step(.965,sh)*(.5+.5*sin(uTime*2.+sh*90.));
    col+=star*night*smoothstep(.1,.35,d.y)*1.2;
    float band=fbm(az*2.2+vec2(uTime*.02,0.));
    float ray=fbm(vec2(atan(d.x,d.z)*9.+band*3.,uTime*.08));
    float cur=smoothstep(.12+band*.22,.22+band*.22,d.y)*exp(-(d.y-.15)*5.);
    vec3 au=mix(vec3(.05,.95,.75),vec3(.55,.25,1.),clamp(d.y*2.6-.2,0.,1.));
    col+=au*cur*pow(ray,2.2)*1.0*night;
  }
  float s=max(dot(d,SUN),0.);
  col+=vec3(1.,.75,.45)*(pow(s,900.)*8.+pow(s,12.)*.18)*uDay;
  if(d.y>.32){ gl_FragColor=vec4(col,1.); return; }
  float r1=.035+.17*pow(fbm(az*4.5+3.),1.3)+.018*fbm(az*40.);
  float r2=.01+.085*fbm(az*7.+9.);
  float aa=.0015;
  float snow=smoothstep(.055,.11,d.y+.03*(fbm(vec2(atan(d.x,d.z)*40.,d.y*70.))-.5));
  float shade=.55+.6*fbm(vec2(atan(d.x,d.z)*30.+d.y*60.,d.y*30.));
  vec3 rock=mix(vec3(.006,.009,.028),vec3(.10,.15,.25),uDay);
  vec3 white=mix(vec3(.045,.065,.15),vec3(.80,.80,.86),uDay);
  vec3 haze=skyCol(vec3(d.x,0.,d.z));
  vec3 m1=mix(haze,mix(rock,white,snow)*shade,.72*smoothstep(-.02,.09,d.y)+.1);
  col=mix(col,m1,smoothstep(r1+aa,r1-aa,d.y));
  col=mix(col,mix(haze,rock*.8,.45),smoothstep(r2+aa,r2-aa,d.y));
  gl_FragColor=vec4(col,1.);
}`;

export const tokenVert = /* glsl */ `
attribute vec3 p1; attribute vec3 p2; attribute vec3 aRnd; attribute float aIdx;
uniform float uStage,uAssemble,uBurst,uTime,uPx,uDay;
uniform vec3 uSold,uShare; uniform vec3 uCenter[3]; uniform vec3 uColor[3];
varying vec3 vC; varying float vA;
void main(){
  bool second=uStage>=1.;
  float f=clamp(second?uStage-1.:uStage,0.,1.);
  float k=smoothstep(aRnd.x*.45,aRnd.x*.45+.55,f);
  vec3 a=second?p1:position, b=second?p2:p1;
  vec3 ca=second?uCenter[1]:uCenter[0], cb=second?uCenter[2]:uCenter[1];
  float fly=sin(3.14159*k);
  vec3 p=mix(a,b,k);
  float ang=aRnd.y*6.283+uTime*.8+k*9.;
  p+=vec3(cos(ang)*(4.+9.*aRnd.z),9.+16.*aRnd.y,sin(ang)*(4.+9.*aRnd.z))*fly;
  vec3 c=mix(ca,cb,k);
  vec3 away=p-c+vec3(0,-4,0);
  p+=normalize(away+aRnd-.5)*uBurst*(8.+26.*aRnd.z)+vec3(0,uBurst*8.*aRnd.x,0);
  float as=smoothstep(aRnd.x*.5,aRnd.x*.5+.5,uAssemble);
  vec3 cloud=c+vec3(cos(aRnd.y*6.283+uTime*.3)*(18.+40.*aRnd.z),6.+44.*aRnd.x,sin(aRnd.y*6.283+uTime*.3)*(18.+40.*aRnd.z));
  p=mix(cloud,p,as);
  p.y=max(p.y,.2);
  vec3 sa=second?uSold.yzz:uSold.xyy, ha=second?uShare.yzz:uShare.xyy;
  float sold=k<.5?sa.x:sa.y, mine=k<.5?ha.x:ha.y;
  vec3 acc=mix(second?uColor[1]:uColor[0],second?uColor[2]:uColor[1],k);
  float isSold=step(aIdx+.5,sold), isMine=step(sold,aIdx)*step(aIdx+.5,sold+mine);
  float tw=.75+.25*sin(uTime*(1.5+2.*aRnd.x)+aRnd.y*40.);
  vC=mix(mix(vec3(.45,.55,.8)*.35,acc*1.5,isSold),vec3(1.,.72,.18)*3.,isMine)*tw;
  vA=mix(1.,.8,uDay);
  vec4 mv=viewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp((.42+.14*isSold+.65*isMine+fly*.3)*uPx/-mv.z,1.5,40.);
}`;

export const tokenFrag = /* glsl */ `
varying vec3 vC; varying float vA;
void main(){
  float r=length(gl_PointCoord-.5)*2.;
  float a=smoothstep(1.,0.,r); a=a*a+.9*smoothstep(.42,.25,r);
  if(a<.01) discard;
  gl_FragColor=vec4(vC*a*vA,1.);
}`;

export const postVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

// Стекло считается здесь, а не через CSS backdrop-filter, поэтому преломление
// одинаково работает в Chrome, Safari и Firefox. Координаты: CSS-пиксели.
export const postFrag = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tScene; uniform vec2 uRes; uniform float uRatio,uTime,uDay;
uniform vec4 uRect[MAX_GLASS]; uniform vec4 uMeta[MAX_GLASS]; uniform int uCount;
uniform float uRefr,uThick,uBlur,uDisp,uSpec,uTint,uClip; uniform vec2 uLight; uniform vec3 uTintCol;
vec2 toUv(vec2 p){ p=clamp(p,vec2(.5),uRes-.5); return vec2(p.x/uRes.x,1.-p.y/uRes.y); }
vec3 cubic(vec2 uv,float lod){
  vec2 s=vec2(textureSize(tScene,int(lod))), p=uv*s-.5, i=floor(p), f=p-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6., w1=(4.-6.*f*f+3.*f*f*f)/6., w3=f*f*f/6., w2=1.-w0-w1-w3;
  vec2 g0=w0+w1,g1=w2+w3, h0=(i-.5+w1/g0)/s, h1=(i+1.5+w3/g1)/s;
  return (textureLod(tScene,vec2(h0.x,h0.y),lod).rgb*g0.x+textureLod(tScene,vec2(h1.x,h0.y),lod).rgb*g1.x)*g0.y
        +(textureLod(tScene,vec2(h0.x,h1.y),lod).rgb*g0.x+textureLod(tScene,vec2(h1.x,h1.y),lod).rgb*g1.x)*g1.y;
}
vec3 bloom(vec2 uv){
  vec3 b=vec3(0.); float th=uDay*.6;
  b+=max(cubic(uv,2.)-.55-th,0.)*.35;
  b+=max(cubic(uv,3.)-.40-th,0.)*.40;
  b+=max(cubic(uv,4.)-.28-th,0.)*.45;
  b+=max(cubic(uv,5.)-.20-th,0.)*.45;
  return b*mix(.75,.3,uDay);
}
vec3 grade(vec3 c){
  c*=1.12; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=clamp(c,0.,1.);
  return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
}
float sd(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
vec2 edgeNormal(vec2 p,vec2 b,float r){
  vec2 q=abs(p)-b+r; vec2 s=vec2(p.x<0.?-1.:1.,p.y<0.?-1.:1.);
  if(q.x>0.&&q.y>0.) return normalize(q)*s;
  return q.x>q.y?vec2(s.x,0.):vec2(0.,s.y);
}
void main(){
  vec2 px=vec2(vUv.x,1.-vUv.y)*uRes;
  vec3 col=grade(textureLod(tScene,vUv,0.).rgb+bloom(vUv));
  vec2 v=vUv-.5; col*=1.-dot(v,v)*mix(.7,.18,uDay);
  int hit=-1; float hd=0.,ha=0.,shadow=0.;
  for(int i=0;i<MAX_GLASS;i++){
    if(i>=uCount) break;
    vec4 r=uRect[i], m=uMeta[i];
    float d=sd(px-r.xy,r.zw,m.x);
    float a=m.y*mix(1.,smoothstep(uClip,uClip+26.,px.y),m.z);
    if(d<.75){ hit=i; hd=d; ha=a*smoothstep(.75,-.75,d); }
    else shadow=max(shadow,a*exp(-d/16.)*.28);
  }
  col*=1.-shadow*mix(1.,.5,uDay);
  if(hit>=0&&ha>0.){
    vec4 r=uRect[hit], m=uMeta[hit];
    float mn=min(r.z,r.w), th=min(uThick,mn);
    vec2 n=edgeNormal(px-r.xy,r.zw,min(max(m.x,th),mn));
    float t=clamp(1.+hd/max(th,1.),0.,1.);
    float bend=1.-sqrt(max(1.-t*t,0.));
    vec2 off=-n*bend*uRefr*min(1.,mn/32.);
    float lod=max(log2(max(uBlur*uRatio*.55,1.)),0.);
    vec3 acc=vec3(0.);
    float rot=hash21(px)*6.283;
    for(int i=0;i<TAPS;i++){
      float fi=float(i), rad=sqrt((fi+.5)/float(TAPS))*uBlur, an=fi*2.39996+rot;
      vec2 q=px+off+vec2(cos(an),sin(an))*rad;
      acc.r+=textureLod(tScene,toUv(q+off*uDisp*.35),lod).r;
      acc.g+=textureLod(tScene,toUv(q),lod).g;
      acc.b+=textureLod(tScene,toUv(q-off*uDisp*.35),lod).b;
    }
    vec3 g=grade(min(acc/float(TAPS),vec3(4.))+bloom(toUv(px+off)));
    g=mix(g,uTintCol,uTint);
    float facing=dot(n,uLight);
    float key=pow(max(facing,0.),2.)+.55*pow(max(-facing,0.),3.);
    float rim=smoothstep(2.4,.2,-hd);
    g+=rim*(.16+.84*key)*uSpec*.75;
    g+=pow(t,5.)*key*uSpec*.22;
    g+=m.w*.08;
    col=mix(col,g,ha);
  }
  col+=(hash21(px+fract(uTime)*61.)-.5)*.014;
  gl_FragColor=vec4(col,1.);
}`.replace('vec2 toUv', 'float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }\nvec2 toUv');
