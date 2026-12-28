// All lighting and texture sampling is local. The four quadrants of the
// painted atlas hold limestone, timber, limewash and choppy open water.
const header=`#version 300 es
precision highp float;
precision highp int;
`
const world=`
uniform mat4 vp;
uniform vec3 eye, hero, rightAxis, upAxis, backAxis;
uniform vec3 lamp, aim, lens;
uniform float time, surge;
uniform sampler2D atlas;
uniform sampler2D shore;
uniform sampler2D lightGrid;
uniform vec4 lights[56];
uniform float lampOn;
vec3 paint(vec2 p, vec2 tile) {
  vec2 q=1.-abs(mod(p,2.)-1.);
  return texture(atlas,.5*tile+.006+q*.488).rgb;
}
float noise(vec2 p) {
  vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
vec3 fog(vec3 col, vec3 p) {
  float d=distance(eye,p);
  float k=1.-exp(-.048*max(0.,d-distance(hero,eye)-2.65));
  return mix(col,vec3(.071,.189,.263),k);
}
float beam(vec3 p) {
  vec3 dir=normalize(aim-lamp), v=p-lamp;
  float t=dot(dir,v), len=length(aim-lamp);
  float width=.23+.135*t;
  float d=length(v-dir*t)/max(.001,width);
  return (1.-smoothstep(.22,1.25,d))*smoothstep(.1,.6,t)*(1.-smoothstep(len,len+1.85,t))*lampOn;
}
ivec4 lightsAt(vec2 xz) {
  return ivec4(texture(lightGrid,(xz+vec2(24.))/48.)*255.+.5);
}
`
export const shadowVS=header+`
layout(location=0) in vec3 position;
uniform mat4 sun;
void main(){ gl_Position=sun*vec4(position,1.); }
`
export const casterVS=header+`
layout(location=0) in vec3 position;
uniform mat4 sun,model;
void main(){ gl_Position=sun*model*vec4(position,1.); }
`
export const shadowFS=header+`
void main() {}
`
export const objectVS=header+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in float kind;
layout(location=4) in vec2 uv;
uniform mat4 vp, model;
uniform int actor;
uniform float time;
out vec3 pos, nrm, tint;
out vec2 tex;
flat out float material;
void main() {
  vec3 local=position;
  if (actor==0 && kind==15.) {
    float billow=local.x*6.7-time*7.9;
    local.z+=local.x*(.092*sin(billow)+.045*sin(billow*1.42+local.y*1.6));
    local.y+=local.x*.066*sin(billow*.76);
  }
  if (actor==0 && kind==16.) {
    float crest=sin(uv.x*5.2+time*8.)+.42*cos(uv.x*15.3-time*11.);
    local.z+=local.y*.129*crest;
    local.y*=1.+.119*crest;
  }
  pos=(model*vec4(local,1.)).xyz;
  nrm=normalize(mat3(model)*normal);
  tint=color;
  tex=actor==0 && kind==16. ? vec2(uv.x,position.z+position.y*.84) : uv;
  material=kind;
  if (actor!=0) {
    tint*=1./255.;
    bool dyed=kind>=2.;
    material=kind<0. ? 6. : 11.+(dyed?kind-2.:kind);
    tex=(position.xy+position.zz*vec2(.34,.18))*.021;
    if (dyed || (color.r>78. && color.g<color.r*.68 && color.b<color.g*.29)) {
      if (actor==1) tint=vec3(1.,.643,.091)*(color.r/236.);
      if (actor==2) tint=vec3(.86,.053,.038)*(color.r/236.);
      if (actor==3) tint=vec3(.048,.678,.619)*(color.r/236.);
      if (actor==4) tint=vec3(.132,.435,.813)*(color.r/236.);
      if (actor==5) tint=vec3(.858,.202,.331)*(color.r/236.);
      if (actor==6) tint=vec3(.611,.357,.839)*(color.r/236.);
      if (actor==7) tint=vec3(.303,.401,.512)*(color.r/236.);
      if (actor==8) tint=vec3(.533,.733,.225)*(color.r/236.);
      if (actor==9) tint=vec3(.061,.806,.986)*(color.r/236.);
      if (actor==10) tint=vec3(.993,.936,.826)*(color.r/236.);
    }
  }
  gl_Position=vp*vec4(pos,1.);
}
`
export const objectFS=header+world+`
in vec3 pos,nrm,tint;
in vec2 tex;
flat in float material;
out vec4 outColor;
uniform mat4 sun;
uniform highp sampler2DShadow shadowMap;
uniform int actor;
uniform float cutHeight;
uniform vec3 crew[8];
uniform vec3 gaps[3];
uniform float weather;
uniform float tide;
uniform vec3 moon;
uniform float indoor;

float shadow(vec3 p,float lambert) {
  vec3 q=(sun*vec4(p,1.)).xyz*.5+.5;
  if (min(q.x,q.y)<.003 || max(q.x,q.y)>.997) return 1.;
  q.z-=.00038+.00068*(1.-lambert);
  vec2 t=vec2(.00039,0.);
  return .25*(texture(shadowMap,q+t.xyy)+texture(shadowMap,q-t.xyy)
    +texture(shadowMap,q+t.yxy)+texture(shadowMap,q-t.yxy));
}
float ellipse(vec2 p,vec2 scale) {
  vec2 q=p/scale;
  return 1.-smoothstep(.02,1.,dot(q,q));
}
// Reflect a lantern about the local water film. Along the sightline
// the image stretches into broken strokes, across it stays narrow.
float lanternTrail(vec3 R,vec3 V,vec2 warp) {
  vec2 toward=V.xz*inversesqrt(dot(V.xz,V.xz)+.001);
  vec2 delta=R.xz+V.xz*max(.18,R.y)/max(V.y,.25);
  vec2 axis=vec2(dot(delta,toward.yx*vec2(1.,-1.)),dot(delta,toward));
  vec2 q=(axis+warp)/vec2(.132+.094*R.y,.53+.75*R.y);
  float d=dot(q,q);
  return (.63/(1.+d)+.52*exp(-1.9*d))*smoothstep(.0,.13,R.y);
}
vec3 pool(vec4 bulb,vec3 N,vec3 V,vec3 base,float gloss,float film,vec2 warp) {
  vec3 r=bulb.xyz-pos;
  float d=dot(r,r);
  float f=max(0.,1.-d*.034);
  vec3 L=r*inversesqrt(d+.0001);
  float facing=max(0.,dot(N,L));
  float spec=pow(max(0.,dot(N,normalize(L+V))),34.);
  float local=actor==0?1.:.62;
  vec3 flame=vec3(1.,.563,.215);
  vec3 shade=base*(.205+1.52*facing)+spec*gloss*1.35;
  vec3 col=flame*shade*(local*bulb.w*f*f/(d+.8));
  if(film>0. && r.y>.02 && d<29.) {
    float trail=lanternTrail(r,V,warp);
    col+=bulb.w*f*flame*trail*film*(.46+.47*trail);
  }
  return col;
}
void main() {
  vec3 V=normalize(eye-pos);
  vec3 N=normalize(nrm);
  if(dot(N,V)<-.001) N=-N;
  if (pos.y>cutHeight) discard;
  for(int j=0;j<3;j++) {
    if(gaps[j].z>.1 && distance(pos.xz,gaps[j].xy)<gaps[j].z-.04) discard;
  }
  int id=int(floor(material+.001));
  vec3 base=tint;
  float gloss=.33;
  float grain=0.;
  if (id==1 || id==7 || id==4 || id==9 || id==5) {
    vec3 texel=paint(tex*(id==7?.54:.768),vec2(0.));
    float stone=dot(texel,vec3(.25,.55,.2));
    grain=stone-.55;
    base*=clamp(mix(vec3(stone*1.83),texel*vec3(1.72,1.82,1.98),.6),.5,1.5);
    if(id==1) base*=mix(.92,1.,smoothstep(-.105,.19,pos.y));
    gloss=id==4||id==9?1.27:id==7?.56:id==5?.64:.97;
  } else if (id==2) {
    vec3 wood=paint(tex*vec2(.49,1.08),vec2(1.,0.));
    grain=wood.g-.438;
    base*=clamp(wood*vec3(1.68,2.38,3.8),.54,1.58);
    gloss=.79;
  } else if(id==3 || id==8) {
    vec3 lime=paint(tex*.345,vec2(0.,1.));
    grain=lime.g-.77;
    base*=clamp(lime*vec3(1.18,1.31,1.56),.59,1.23);
    gloss=.08;
  } else if(id>=11) {
    gloss=.15+(material-11.)*.74;
    if(actor>0) {
      float brush=paint(tex,vec2(0.,1.)).g;
      base*=.79+.313*brush;
      grain=(brush-.68)*.21;
    }
  }
  float slope=1.-abs(N.y);
  float soaked=0.,film=0.;
  vec2 warp=vec2(0.);
  if ((id==1 || id==2) && slope<.24) {
    // Break up highlights at a second, world-space scale. Wind-blown
    // ripples only perturb reflective puddles on horizontal surfaces.
    vec3 stream=paint(vec2(pos.x+pos.z*.38,pos.z)*vec2(.72,1.83),vec2(0.));
    float speck=stream.g;
    float wetness=paint(pos.xz*.278,vec2(0.)).g;
    float ripple=.014*sin(time*3.47+pos.x*19.-pos.z*28.);
    soaked=smoothstep(.35,.68,wetness+.54*(speck-.53));
    if(weather< -1.5) soaked*=.13;
    base*=1.-.24*soaked;
    warp=vec2(.92*grain+.82*(speck-.5)+ripple,2.4*(stream.r-.55)+.68*grain);
    film=(.18+soaked*.91)*smoothstep(.24,.76,.53+grain+.71*(speck-.5)+ripple);
    grain+=.32*(speck-.55)+ripple*soaked;
    gloss*=.59+soaked*.85;
  }
  vec2 dd=vec2(dFdx(grain),dFdy(grain));
  vec3 surface=normalize(N-(rightAxis*dd.x+upAxis*dd.y)*(.41+.63*(1.-slope)));
  float lambert=max(0.,dot(surface,moon));
  float visible=weather<0.?1.:shadow(pos,lambert);
  float sky=clamp(N.y*.49+.57,.16,1.);
  // Cool broad skylight and a thin reflection along the wet edges.
  vec3 skyCol=mix(vec3(.142,.185,.258),vec3(.314,.461,.617),sky);
  float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
  vec3 L=normalize(moon+V);
  float glint=pow(max(0.,dot(L,surface)),49.)*.21;
  float wet=pow(max(0.,dot(L,surface)),13.)*.086;
  vec3 col=base*(skyCol+vec3(.176,.247,.346)*visible*lambert)
    +vec3(.48,.69,.97)*gloss*((glint+wet)*visible+rim*.228);
  col+=vec3(.168,.32,.49)*soaked*(.098+.32*rim);
  bool room=weather>=0. && pos.x>7.45 && pos.x<13.87 && pos.z> -3.4 && pos.z<3.41 && pos.y<4.2;
  if (room) col*=vec3(.65,.48,.36);
  if (weather< -1.5) col*=vec3(.74,.67,.62);
  ivec4 indices=lightsAt(pos.xz);
  for(int i=0;i<4;i++) col+=pool(lights[indices[i]],surface,V,base,gloss,film,warp);
  if(lens.y> -3.) col+=pool(vec4(lens,.94),surface,V,base,gloss,0.,warp);
  float spot=beam(pos);
  if (!room) {
    float incident=max(.0,dot(normalize(lamp-pos),surface));
    float shine=pow(max(0.,dot(surface,normalize(normalize(lamp-pos)+V))),18.);
    col+=vec3(1.,.737,.41)*spot*(base*(.48+1.07*incident)+(.49*shine+.135)*gloss)*(actor>0?.58:1.);
  }
  if (actor>0 && id>=11) {
    float outline=pow(1.-clamp(dot(N,V),0.,1.),1.81);
    vec3 fill=vec3(.46,.382,.301)*(.78+.46*sky);
    col+=base*fill+vec3(.317,.583,.841)*outline*(.112+.207*sky);
    col+=vec3(.981,.681,.314)*max(0.,N.x*.53-N.z*.74)*outline*.244;
  }
  if (id==6) col=tint*1.19+vec3(.22,.15,.068);
  if (id==10) {
    float glass=.86+.174*sin(pos.y*2.61+2.32)+.13*paint(tex*.42,vec2(0.,1.)).g;
    col=tint*vec3(1.055,.92,.81)*glass+vec3(.095,.059,.009);
    col+=vec3(.028,.102,.115)*(rim+.31*pow(max(0.,N.y),2.));
  }
  if (id==15) col+=tint*(.81+.14*sin(tex.x*6.7-time*7.9));
  if (id==16 && actor==0) {
    vec3 sheet=paint(tex*vec2(.43,.64)+vec2(.064,-.36)*time,vec2(1.));
    float detail=paint(tex*1.35+vec2(.19,.24)*time,vec2(1.)).g;
    float foam=smoothstep(.72,1.22,sheet.g+.72*detail+.64*tint.r);
    vec3 sea=mix(vec3(.008,.123,.19),vec3(.04,.54,.615),tint.g);
    col=mix(sea+sheet*.26,vec3(.83,.988,1.),foam)+rim*.12;
  }
  if(weather>=1. && actor==0 && pos.x<7.5) {
    col*=id==10 || id==6 ? vec3(.19,.245,.31) : vec3(.73,.79,.87);
  }
  if(weather>=3. && room && pos.y<1.17+.052*sin(2.9*time+pos.x)) {
    vec3 tideColor=paint(.21*pos.xz+.014*time,vec2(1.));
    col=mix(col,vec3(.025,.25,.34)+tideColor*.36,.76);
  }
  if (actor==0 && pos.y<hero.y+.23) {
    float delta=abs(pos.y-hero.y);
    vec2 shift=pos.xz-hero.xz;
    float ao=ellipse(shift,vec2(.51,.42))*.42;
    col*=1.-ao*(1.-smoothstep(.08,.38,delta));
  }
  col*=1.-.49*ellipse(pos.xz-vec2(6.01,-.65),vec2(.58,.42))*(1.-smoothstep(.9,1.26,pos.y));
  if (actor==0 && pos.y<2.4) {
    for (int i=0;i<8;i++) {
      vec2 d=pos.xz-crew[i].xz;
      float ao=.39*ellipse(d,vec2(.51,.42));
      col*=1.-ao*(1.-smoothstep(.08,.34,abs(pos.y-crew[i].y)));
    }
  }
  // A thin sheet spills over the seaward lip, sweeps across the crown at
  // the server's crest and drains over the other side. The underlying sea
  // stays below the foundation throughout the cycle.
  if (weather>=0. && surge>.005 && abs(pos.z)<2.48 && pos.x<3.13 && pos.x> -7.08 && pos.y<.16 && actor==0) {
    float reach=smoothstep(-7.08,-5.7,pos.x)*(1.-smoothstep(1.64,3.13,pos.x));
    vec2 p=pos.xz;
    float edge=4.65*tide+.31*sin(p.x*1.85+1.2*tide)+.208*cos(3.1*p.x-4.*tide);
    vec3 sheet=paint(vec2(p.x*.27,(p.y-edge*.68)*.38),vec2(1.));
    float bubbles=paint(vec2(p.x*.63+tide*.11,(p.y-edge*.84)*.8),vec2(1.)).g;
    float front=p.y-edge-(bubbles-.36)*.65;
    float lip=(1.-smoothstep(.06,.59,abs(front)))*smoothstep(.26,.86,bubbles+sheet.g);
    float covered=(1.-smoothstep(-.03,.22,front))*smoothstep(-4.3,-1.3,front);
    float white=clamp(lip+covered*smoothstep(.57,1.4,sheet.g+.78*bubbles),0.,1.);
    float w=reach*sqrt(surge);
    col=mix(col,sheet*vec3(.55,.79,.92)+.14*col,covered*w*.65);
    col=mix(col,vec3(.74,.87,.95)*(.83+.31*bubbles),white*w);
  }
  col=max(vec3(.004),col);
  col=min(col,vec3(.72))+.348*(1.-exp(-max(vec3(0.),col-.72)*2.87));
  outColor=vec4(fog(col,pos),1.);
}
`

export const waterVS=header+`
layout(location=0) in vec2 point;
uniform mat4 vp;
uniform float time,surge,astern;
uniform vec3 hero;
out vec3 pos;
out float peak;
void main() {
  // Stretch only the outer rows to keep the horizon beyond the widest
  // camera view. Near the player the wave grid remains at 25 cm spacing.
  vec2 farRows=sign(point)*max(abs(point)-vec2(23.),vec2(0.));
  vec2 p=point+farRows*2.35+floor(hero.xz*4.)*.25;
  float t=time*1.72;
  float x=p.x-astern;
  float wave=.16*sin(x*1.97+p.y*.85+t)+.093*sin(p.y*3.13-x*1.05+t*1.57)
     +.053*sin(p.y*5.31+x*4.29+t*1.96)+.08*sin(p.y*1.4-t*.95);
  float nearRoad=1.-smoothstep(2.4,6.,abs(p.y));
  float low=(1.-smoothstep(2.,3.1,p.x))*smoothstep(-7.3,-6.,p.x);
  float height=-.582+wave*(1.+.37*surge)+.391*surge*nearRoad*low;
  float margin=max(abs(p.y-.075)-2.325,abs(p.x+1.7)-6.3);
  height=min(height,-.145+smoothstep(.06,.59,margin)*.86);
  pos=vec3(p.x,height,p.y);
  peak=wave;
  gl_Position=vp*vec4(pos,1.);
}
`
export const waterFS=header+world+`
in vec3 pos;
in float peak;
// The ferry occupies a separate stretch of open sea. Past departure the
// hull moves to port, leaving two curled streaks of wake astern.
uniform float voyage,astern;
out vec4 outColor;
void main(){
  vec2 p=pos.xz;
  float t=time*.36;
  float sail=max(0.,voyage-1.);
  vec2 flow=vec2(.19*t-.204*astern-.21*sail*sail,-.28*t)+.042*vec2(sin(t*3.+p.y),cos(p.x+t*2.));
  vec3 sea=paint(p*.205+flow,vec2(1.));
  vec3 chop=paint(vec2(p.x-p.y,p.x+p.y)*.19+flow.yx*.64,vec2(1.));
  float froth=chop.g*.52+sea.g*.82;
  vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
  if (n.y<0.) n=-n;
  n=normalize(n+vec3(chop.g-.26,0.,sea.g-.29)*1.12);
  float coast=texture(shore,(p+vec2(32.))/64.).r;
  if(voyage>0.) {
    vec2 side=max(abs(p)-vec2(6.11+max(0.,-p.x-5.73)*.742,3.21),vec2(0.));
    coast=length(side)*.217;
  }
  float wash=1.-smoothstep(.006,.245,coast-.213*peak-.025*sin(p.y*6.+t*2.));
  float wake=smoothstep(.04,.75,sail)*smoothstep(3.,7.,p.x)*(
    1.-smoothstep(.13,1.66,abs(abs(p.y)-2.46-.18*(p.x-5.)+.28*sin(p.x*3.-t*8.+p.y))));
  float crest=smoothstep(.264,.44,peak+froth*.13);
  float filaments=paint(p*.894-flow*.83,vec2(1.)).g;
  float foam=smoothstep(.745,1.10,wash*.41+peak*.31+froth*.69+crest*.189+filaments*.48+wake*.56);
  vec3 col=vec3(.004,.064,.123)+sea*vec3(.156,.34,.411)+chop*vec3(.099,.132,.155);
  col*=.83+.73*peak;
  col+=vec3(.00,.213,.245)*(wash+wake)*(.67+peak);
  col+=vec3(.019,.087,.107)*smoothstep(.34,.84,n.x*.74+n.z*.61+.35);
  col=mix(col,vec3(.741,.894,.916)*(.87+peak*.374),foam);
  vec3 v=normalize(eye-pos);
  ivec4 indices=lightsAt(p);
  for(int i=0;i<4;i++) {
    vec4 bulb=lights[indices[i]];
    vec3 ray=bulb.xyz-pos;
    float spec=pow(max(0.,dot(n,normalize(normalize(ray)+v))),26.);
    vec2 along=normalize(v.xz+vec2(.001));
    vec2 rel=ray.xz+v.xz*ray.y/max(.31,v.y);
    float side=dot(rel,along.yx*vec2(1.,-1.))+(n.x+n.z)*.76;
    float trail=exp(-side*side*3.48-.118*dot(rel,rel))*smoothstep(.13,.74,froth+.27*peak);
    col+=bulb.w*vec3(1.,.557,.186)*(spec*1.72/(dot(ray,ray)+1.)+trail*.47);
  }
  col+=vec3(.69,.46,.24)*beam(pos)*.45;
  outColor=vec4(fog(col,pos),1.);
}
`

export const fullVS=header+`
out vec2 uv;
void main() {
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}
`
export const postFS=header+world+`
uniform sampler2D scene;
uniform highp sampler2DShadow actorShadow;
uniform mat4 projected;
float movingShadow(vec3 p) {
  vec3 q=(projected*vec4(p,1.)).xyz*.5+.5;
  float edge=max(abs(q.x-.5),abs(q.y-.5));
  if(edge>.497)return 1.;
  q.z-=.0038;
  vec3 t=vec3(.00126,.00049,0.);
  float light=texture(actorShadow,q+t)+texture(actorShadow,q-t)
    +texture(actorShadow,q+vec3(-t.y,t.x,0.))+texture(actorShadow,q+vec3(t.y,-t.x,0.));
  return 1.-(1.-smoothstep(.413,.496,edge))*.312*(1.-.25*light);
}
uniform highp sampler2D depth;
uniform vec2 pixel,field,clip;
uniform vec4 storm;
uniform vec3 flare;
uniform float indoor;
in vec2 uv;
out vec4 outColor;
float distanceAt(vec2 tc) {
  float d=texture(depth,tc).x;
  return clip.x*clip.y/(clip.y+d*(clip.x-clip.y));
}
vec3 worldAt(vec2 tc,float z) {
  vec2 xy=(tc*2.-1.)*field;
  return eye+z*(rightAxis*xy.x+upAxis*xy.y-backAxis);
}
float occlusion(vec3 p,vec3 N,vec2 offset) {
  vec2 tc=uv+offset;
  vec3 d=worldAt(tc,distanceAt(tc))-p;
  float len=length(d);
  return max(0.,dot(N,d)/(len+.001)-.14)*(1.-smoothstep(.12,1.13,len));
}
// Integrate a tapered searchlight along the visible part of a view ray.
// A depth stop keeps the beam behind the runner and in front of the road.
float scatter(vec3 view,float depthToScene) {
  vec3 axis=normalize(aim-lamp), delta=eye-lamp;
  float len=length(aim-lamp);
  float a=dot(axis,view), b=dot(axis,delta), c=dot(view,delta);
  float u=max(.0001,1.-a*a);
  float t=(a*b-c)/u;
  float s=clamp(b+a*t,.46,len);
  float r=.19+.132*s;
  float width=r*inversesqrt(u);
  float dist=length(delta+view*t-axis*(b+a*t));
  float core=(1.-smoothstep(.05,1.,dist/r));
  float edge=(1.-smoothstep(.05,1.51,dist/r));
  float lo=max(.32,min((.43-b)/(a+.00001),(len+.5-b)/(a+.00001)));
  float hi=min(depthToScene,max((.43-b)/(a+.00001),(len+.5-b)/(a+.00001)));
  float volume=max(0.,min(hi,t+width)-max(lo,t-width));
  return (.66*core+.28*edge)*min(1.48,volume/(2.*width))*(1.15-.697*s/len)*lampOn;
}
void main() {
  float z=distanceAt(uv);
  if(indoor>.5 && z>clip.y-.2) {
    float falloff=1.-smoothstep(.17,.79,length(uv-.5));
    outColor=vec4(vec3(.016,.047,.072)+falloff*vec3(.053,.108,.13),1.);
    return;
  }
  vec3 p=worldAt(uv,z);
  vec3 dir=normalize(p-eye);
  vec3 c=texture(scene,uv).rgb;
  vec3 dx=worldAt(uv+vec2(pixel.x,0.),distanceAt(uv+vec2(pixel.x,0.)))-p;
  vec3 dy=worldAt(uv+vec2(0.,pixel.y),distanceAt(uv+vec2(0.,pixel.y)))-p;
  vec3 N=normalize(cross(dx,dy));
  if(dot(N,dir)>0.) N=-N;
  float shade=0.;
  float hash=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 range=.121/(field*max(.5,z));
  vec2 d=vec2(cos(hash*6.28),sin(hash*6.28));
  for (int i=0;i<10;i++) {
    d=mat2(-.737,.675,-.675,-.737)*d;
    shade+=occlusion(p,N,d*range*(.157+.164*float(i)));
  }
  c*=(1.-min(.375,shade*.105))*movingShadow(p);
  float shafts=scatter(dir,length(p-eye));
  c+=vec3(1.,.728,.39)*shafts*(.75+.026*hash);
  c+=.005*(hash-.5);
  if (storm.x>0.) {
    float reach=distance(p.xz,hero.xz);
    float mist=.34*sin(time*.45+p.z*.96)+.25*sin(time*.68+p.x*1.34-p.z*.7);
    float light=1.-smoothstep(.2,5.25,distance(p,flare));
    float low=(1.-smoothstep(.28,2.7,p.y))*(.55+.45*cos(p.x*.56+p.z+time*.31));
    float fog=smoothstep(1.95,storm.x+1.33,reach+mist+.29*low)*storm.y*(1.-light);
    c*=1.-storm.y*.105*smoothstep(1.,6.,reach);
    c=mix(c,vec3(.092,.216,.318)+.045*mist+vec3(.085,.123,.123)*low,fog);
    c+=light*light*vec3(.92,.182,.043);
    float edge=smoothstep(.22,.686,length(uv-.5));
    c=mix(c,vec3(.713,.038,.034),storm.z*edge*.68);
    c+=storm.w*vec3(.315,.39,.45);
  }
  float shadeEdge=smoothstep(.24,.72,length((uv-.5)*vec2(.88,1.)));
  c*=1.-.146*shadeEdge;
  outColor=vec4(c,1.);
}
`

export const glowVS=header+`
layout(location=0) in vec4 bulb;
uniform mat4 vp;
uniform vec3 rightAxis, upAxis, eye;
out vec2 rel;
out float power;
void main() {
  rel=vec2((gl_VertexID&1),gl_VertexID>>1)*2.-1.;
  vec3 p=bulb.xyz+.16*normalize(eye-bulb.xyz);
  power=bulb.w;
  gl_Position=vp*vec4(p+(rel.x*rightAxis+rel.y*upAxis)*(.79+.23*abs(power)),1.);
}
`
export const glowFS=header+`
in vec2 rel;
in float power;
out vec4 outColor;
void main() {
  float q=length(rel);
  float halo=pow(max(0.,1.-q),3.)*.273+exp(-q*q*49.)*.322;
  vec3 color=power>2.6 ? vec3(1.,.075,.012) : power<0. ? vec3(.145,.94,1.) : vec3(1.,.535,.148);
  outColor=vec4(color*halo*abs(power),1.);
}
`

export const rainVS=header+`
layout(location=0) in vec4 drop;
uniform mat4 vp;
uniform vec3 eye, hero, rightAxis;
uniform float time;
out float alpha;
void main() {
  vec3 center=vec3(hero.x,2.,hero.z);
  vec3 pos=drop.xyz+vec3(2.35,-9.-drop.w*3.,1.62)*time;
  vec3 extent=vec3(26.,12.,26.);
  pos=center+mod(pos-center+.5*extent,extent)-.5*extent;
  float t=float(gl_VertexID>>1);
  pos+=vec3(.059,-.211,.035)*t*(.64+.96*drop.w);
  pos+=(float(gl_VertexID&1)-.5)*rightAxis*.013;
  alpha=(.27-.19*t)*(.32+.68*drop.w)*smoothstep(-.4,.15,pos.y);
  gl_Position=vp*vec4(pos,1.);
}
`
export const rainFS=header+`
in float alpha;
out vec4 outColor;
void main(){outColor=vec4(.76,.862,1.,alpha);}
`

export const sprayVS=header+`
layout(location=0) in vec4 particle;
uniform mat4 vp;
uniform float heightPixels;
uniform vec3 lamp,aim;
out float opacity;
out float warmth;
void main(){
  vec3 p=particle.xyz;
  vec4 pos=vp*vec4(p,1.);
  gl_Position=pos;
  if(particle.w<0.){
    float age=-particle.w-.01;
    gl_PointSize=clamp(heightPixels*(.94+2.35*age)/pos.w,2.,224.);
    opacity=.19*(1.-age)*smoothstep(0.,.083,age);
    warmth=-1.-age;
    return;
  }
  gl_PointSize=clamp(heightPixels*particle.w*2.35/pos.w,1.,19.);
  opacity=clamp(particle.w*25.,.12,.91);
  vec3 ray=aim-lamp;
  vec3 closest=lamp+ray*clamp(dot(p-lamp,ray)/dot(ray,ray),0.,1.);
  warmth=1.-smoothstep(.15,1.3,distance(closest,p));
}
`
export const sprayFS=header+`
in float opacity;
in float warmth;
out vec4 outColor;
void main() {
  vec2 q=gl_PointCoord*2.-1.;
  float alpha=opacity*(1.-smoothstep(.01,.94,dot(q,q)));
  if(warmth<0.){
    outColor=vec4(mix(vec3(.54,.51,.47),vec3(.69,.78,.85),-warmth-1.),alpha);
  }else{
    outColor=vec4(mix(vec3(.77,.9,.98),vec3(1.,.876,.63),warmth),alpha);
  }
}
`
