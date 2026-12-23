import * as THREE from './three.js';
import {scene} from './renderer.js';
import {WU} from './materials.js';

// ---------- sky ----------
export const skyU={uTop:{value:new THREE.Color()},uHor:{value:new THREE.Color()},uSunCol:{value:new THREE.Color()},
  uSun:{value:new THREE.Vector3(0,1,0)},uStars:{value:0},uCloud:{value:0},uFlash:{value:0},uTime:WU.uTime,
  uCloudLit:{value:new THREE.Color()},uCloudDark:{value:new THREE.Color()},uWindOff:{value:0},uOct:{value:5},uAurora:{value:0},...THREE.UniformsUtils.clone(THREE.UniformsLib.fog)};   // fog (+grade) uniforms: built-in path   // uOct: cloud octaves (VR may drop to 3, xr.js)
export const sky=new THREE.Mesh(new THREE.SphereGeometry(1600,48,24),new THREE.ShaderMaterial({
  uniforms:skyU,side:THREE.BackSide,depthWrite:false,fog:true,defines:{FOG_SKY:''},   // fog: built-in path only (post.js fogs the sky itself)
  vertexShader:`varying vec3 vDir;
  #include <fog_pars_vertex>
  void main(){vDir=normalize(position);vec4 mvPosition=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mvPosition;gl_Position.z=gl_Position.w;
  #include <fog_vertex>
  }`,
  fragmentShader:`
  uniform vec3 uTop,uHor,uSunCol,uSun,uCloudLit,uCloudDark;uniform float uStars,uCloud,uFlash,uTime,uWindOff,uOct,uAurora;varying vec3 vDir;
  #include <fog_pars_fragment>
  float h31(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){float v=0.0,a=0.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){if(float(i)>=uOct){v+=a*0.75;break;}v+=a*n2(p);p=m*p;a*=0.5;}return v;}
  void main(){
    vec3 d=normalize(vDir);
    float y=d.y;
    vec3 col=mix(uHor,uTop,1.0-exp(-max(y,0.0)*5.0));   // pale band low over the horizon, deep blue above (linear mix: a slower curve washes the whole sky out)
    col=mix(col,uHor*0.8,smoothstep(0.0,-0.25,y));
    vec3 sn=normalize(uSun);
    float sd=dot(d,sn);
    float clear=1.0-uCloud*0.85;
    float hiSun=smoothstep(0.05,0.4,sn.y);   // wide glow only around a low sun: a high one keeps the sky blue up to a tight aureole
    col+=uSunCol*(pow(max(sd,0.0),5.0)*0.4+pow(max(sd,0.0),48.0)*0.7)*clear*(1.0-hiSun);
    col+=uSunCol*(pow(max(sd,0.0),24.0)*0.08+pow(max(sd,0.0),400.0)*0.6)*clear*hiSun;
    col+=uSunCol*smoothstep(0.9992,0.9996,sd)*4.0*step(-0.02,sn.y+0.05);
    float md=dot(d,-sn);
    col+=vec3(0.85,0.9,1.0)*smoothstep(0.9994,0.9997,md)*1.4*uStars;
    col+=vec3(0.5,0.6,0.9)*pow(max(md,0.0),40.0)*0.15*uStars;
    vec3 sp=floor(d*420.0);
    float s=h31(sp);
    float tw=0.6+0.4*sin(uTime*2.0+s*60.0);
    col+=vec3(1.0)*step(0.9975,s)*tw*uStars*smoothstep(0.0,0.25,y);
    // aurora borealis: dynamic dancing band — fast rippling rays, pulsing brightness, morphing colors
    float au=uAurora*uStars*(1.0-uCloud*0.7);
    if(au>0.01&&y>0.05){
      // band shape: fast horizontal drift + vertical undulation that ripples like a curtain in wind
      float undulate=sin(d.x*4.0+uTime*0.8)*0.15+sin(d.x*7.0-uTime*1.3)*0.08;
      vec2 ap=vec2(d.x*3.0+uTime*0.15,y*8.0-uTime*0.4+undulate);
      float band=fbm(ap*1.5);
      // rays: fast vertical dancing, almost flickering
      float ray=fbm(ap*vec2(8.0,2.0)+vec2(uTime*0.1,uTime*0.6));
      float ray2=fbm(ap*vec2(12.0,3.0)-vec2(uTime*0.2,uTime*0.9));
      float rays=ray*0.6+ray2*0.4;
      float aur=smoothstep(0.3,0.7,band)*smoothstep(0.1,0.5,y)*(1.0-smoothstep(0.6,0.9,y));
      // brightness pulsing: multiple sine waves at different frequencies (auroral flicker)
      float pulse=0.7+0.3*sin(uTime*2.1+d.x*5.0)*sin(uTime*1.7+y*10.0)+0.15*sin(uTime*4.3+d.x*12.0);
      // altitude gradient: bright green low, teal mid, violet high
      float alt=smoothstep(0.1,0.7,y);
      vec3 auCol=mix(vec3(0.1,0.9,0.3),vec3(0.1,0.7,0.6),smoothstep(0.0,0.5,alt));
      auCol=mix(auCol,vec3(0.5,0.2,0.9),smoothstep(0.4,1.0,alt));
      // fast drifting violet/magenta patches (active regions that form and dissolve)
      float vp=fbm(ap*0.8+vec2(uTime*0.08,uTime*0.05));
      float vp2=fbm(ap*1.3-vec2(uTime*0.12,uTime*0.03));
      float violetMix=smoothstep(0.45,0.75,vp)*0.6+smoothstep(0.55,0.85,vp2)*0.4;
      auCol=mix(auCol,vec3(0.6,0.15,0.8),violetMix);
      // bright ray cores tint toward violet-white, flickering
      auCol=mix(auCol,vec3(0.7,0.3,1.0),rays*rays*0.6);
      col+=auCol*aur*au*pulse*(0.5+0.5*rays);
    }
    // painted cloud layer
    if(y>-0.02){
      vec2 cp=d.xz/(max(y,0.0)+0.13)*0.9+vec2(uWindOff,uWindOff*0.35);
      float cov=mix(0.56,0.2,uCloud);   // clear: scattered clouds
      float n=fbm(cp);
      float dens=smoothstep(cov,cov+0.22,n)*smoothstep(-0.02,0.16,y);
      vec2 toSun=normalize(sn.xz+vec2(1e-4))*0.18;
      float nS=fbm(cp+toSun);
      float lit=clamp(0.55+(n-nS)*5.0,0.0,1.0);
      vec3 cc=mix(uCloudDark,uCloudLit,lit);
      cc+=uSunCol*pow(max(sd,0.0),mix(10.0,40.0,hiSun))*(1.0-smoothstep(cov,cov+0.4,n))*1.6*clear;
      col=mix(col,cc,dens*0.97);
    }
    col+=vec3(0.85,0.9,1.0)*uFlash;
    gl_FragColor=vec4(col,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`
}));
sky.renderOrder=900;   // after the opaque scene, at the far plane: the cloud shader only runs where nothing covers the sky (early-z)
scene.add(sky);

// ---------- sky colors over the day ----------
const KEYS=[
  [-.4,0x040912,0x0b1824],[-.14,0x121d46,0x3a2c58],[-.02,0x37397a,0xee6948],[.06,0x5468ad,0xf6a25c],
  [.16,0x5885c4,0xf5cd98],[.35,0x4482d0,0xc4d9ec],[1,0x3374cc,0xcde2f0]];
const kc=KEYS.map(k=>[k[0],new THREE.Color(k[1]),new THREE.Color(k[2])]);
export function skyAt(sy,top,hor){
  if(sy<=kc[0][0]){top.copy(kc[0][1]);hor.copy(kc[0][2]);return;}
  for(let i=1;i<kc.length;i++){if(sy<=kc[i][0]){const t=(sy-kc[i-1][0])/(kc[i][0]-kc[i-1][0]);
    top.copy(kc[i-1][1]).lerp(kc[i][1],t);hor.copy(kc[i-1][2]).lerp(kc[i][2],t);return;}}
  top.copy(kc[kc.length-1][1]);hor.copy(kc[kc.length-1][2]);
}
const c2=new THREE.Color();
export function greyify(col,amt,dark){const l=col.r*.3+col.g*.55+col.b*.15;c2.setRGB(l*.95,l*.98,l*1.05);col.lerp(c2,amt).multiplyScalar(1-dark);}
