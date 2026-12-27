// Horse and sheep models for the yurt valley (driven by animals.js, rules in herds.js). One mesh per moving part, its pieces merged
// with vertex colours, all sharing one material: 8 draw calls per animal. Models face +z, hooves at y = 0.
import * as THREE from './three.js';
import {std,weatherize} from './materials.js';

const mat=weatherize(std(0xffffff,{flatShading:true,vertexColors:true}),'animal');
const sph=(r,w=8,h=6)=>new THREE.SphereGeometry(r,w,h),cyl=(a,b,h,n=6)=>new THREE.CylinderGeometry(a,b,h,n),cone=(r,h,n=4)=>new THREE.ConeGeometry(r,h,n);
// a piece: geometry, colour, position, scale, rotation
const E=new THREE.Euler(),Q=new THREE.Quaternion(),M=new THREE.Matrix4(),C=new THREE.Color();
function pc(geo,col,[x,y,z],[sx,sy,sz]=[1,1,1],[rx,ry,rz]=[0,0,0]){
  const g=geo.toNonIndexed();g.applyMatrix4(M.compose(new THREE.Vector3(x,y,z),Q.setFromEuler(E.set(rx,ry,rz)),new THREE.Vector3(sx,sy,sz)));return [g,col];}
function merge(list){let n=0;for(const [g] of list)n+=g.attributes.position.count;
  const p=new Float32Array(n*3),nr=new Float32Array(n*3),c=new Float32Array(n*3);let o=0;
  for(const [g,col] of list){const a=g.attributes;p.set(a.position.array,o*3);nr.set(a.normal.array,o*3);C.set(col);
    for(let i=0;i<a.position.count;i++)C.toArray(c,(o+i)*3);o+=a.position.count;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(nr,3));g.setAttribute('color',new THREE.BufferAttribute(c,3));return g;}
const cache=new Map(),geo=(key,build)=>{if(!cache.has(key))cache.set(key,merge(build()));return cache.get(key);};   // animals of one coat share their geometry
function piece(parent,x,y,z,g){const m=new THREE.Mesh(g,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m;}

// ---------- horse: withers 1.5 m ----------
// [coat, mane/tail/lower legs, muzzle]: bay, chestnut, grey, black
const COATS=[[0x6e3f22,0x17110d,0x2a1a12],[0x8a4a22,0xc09a66,0x5a3220],[0xa9a59c,0x6f6c68,0x57524e],[0x2a2422,0x120f0e,0x1a1614]];
export function makeHorse(coat){
  const k=coat%COATS.length,[A,B,D]=COATS[k],g=new THREE.Group(),K=s=>'h'+k+s;
  piece(g,0,0,0,geo(K('body'),()=>[
    pc(sph(.3,10,8),A,[0,1.17,0],[.88,.95,2.25]),                                     // barrel
    pc(sph(.27),A,[0,1.2,.42],[.85,1.12,1]),pc(sph(.13),A,[0,1.4,.36],[.7,.8,1.9]),   // chest, withers
    pc(sph(.29),A,[0,1.22,-.45],[.95,1.02,1.1]),                                      // croup
    ...[-1,1].flatMap(s=>[pc(sph(.21),A,[s*.12,1.06,-.48],[.72,1.45,1.1]),pc(sph(.19),A,[s*.11,1.08,.42],[.72,1.5,1.05])])]));   // thighs, shoulders
  const neck=new THREE.Group();neck.position.set(0,1.32,.55);g.add(neck);
  piece(neck,0,0,0,geo(K('neck'),()=>[
    pc(cyl(.115,.235,.76,7),A,[0,.26,.18],[.7,1,1.15],[.7,0,0]),
    pc(new THREE.BoxGeometry(.055,.7,.16),B,[0,.39,.09],[1,1,1],[.78,0,0])]));         // mane
  const head=new THREE.Group();head.position.set(0,.58,.43);head.scale.setScalar(1.12);neck.add(head);
  piece(head,0,0,0,geo(K('head'),()=>[
    pc(sph(.125),A,[0,0,.02],[.8,1,1.1]),pc(cyl(.068,.115,.4,7),A,[0,-.12,.2],[.85,1,1],[2.05,0,0]),   // skull, long face
    pc(sph(.075),D,[0,-.215,.385],[.9,.95,1.05]),                                                      // muzzle
    pc(cone(.05,.22,4),B,[0,.07,.12],[.8,1,.5],[2.1,0,0]),                                             // forelock
    ...[-1,1].flatMap(s=>[pc(cone(.035,.15,4),A,[s*.06,.165,-.02],[1,1,.6],[-.1,0,-s*.2]),pc(sph(.02,5,4),0x0c0908,[s*.092,.02,.1])])]));
  const tailG=new THREE.Group();tailG.position.set(0,1.33,-.74);g.add(tailG);
  piece(tailG,0,0,0,geo(K('tail'),()=>[pc(cone(.1,.85,6),B,[0,-.38,-.1],[.8,1,1],[Math.PI+.2,0,0]),pc(sph(.07,6,5),B,[0,-.02,-.03])]));
  const legs=[];
  for(const [x,z] of [[-.15,.42],[-.15,-.52],[.15,.42],[.15,-.52]])legs.push(piece(g,x,1,z,geo(K('leg'),()=>[
    pc(cyl(.085,.05,.52),A,[0,-.22,0]),pc(sph(.055,6,5),A,[0,-.48,0]),pc(cyl(.043,.035,.42),B,[0,-.7,0]),pc(cyl(.05,.068,.1,7),0x1b1512,[0,-.95,0])])));
  return {g,neck,head,legs,tailG,kind:'horse',anchor:neck,eyeOff:new THREE.Vector3(0,.78,.58),graze:[2,-1.1]};}

// ---------- sheep: withers .7 m, a woolly body on thin legs ----------
export function makeSheep(dark){
  const F=dark?0x2b2421:0xb9a68c,WO=dark?0xb8ad9a:0xcfc6b2,g=new THREE.Group(),K=s=>'s'+(dark?1:0)+s;
  piece(g,0,0,0,geo(K('body'),()=>[
    pc(sph(.225,10,8),WO,[0,.52,0],[.95,.9,1.6]),
    ...[[0,.62,.17],[0,.64,-.03],[0,.61,-.22],[-.12,.55,.15],[.12,.55,.15],[-.13,.55,-.14],[.13,.55,-.14],[0,.5,.29],[0,.5,-.31]]
      .map((p,i)=>pc(sph(.125,7,5),WO,p,[1,.9,1.05],[i,i*2,0]))]));                    // tufts
  const neck=new THREE.Group();neck.position.set(0,.6,.3);g.add(neck);
  piece(neck,0,0,0,geo(K('neck'),()=>[pc(cyl(.08,.12,.26,7),WO,[0,.07,.06],[1,1,1],[.7,0,0])]));
  const head=new THREE.Group();head.position.set(0,.19,.15);neck.add(head);
  piece(head,0,0,0,geo(K('head'),()=>[
    pc(sph(.075),F,[0,0,.03],[.85,.95,1.15]),pc(cyl(.04,.06,.13,7),F,[0,-.045,.12],[.9,1,1],[1.95,0,0]),
    pc(sph(.07,7,5),WO,[0,.05,-.02],[.95,.7,.9]),                                      // woolly crown
    ...[-1,1].flatMap(s=>[pc(cone(.028,.12,4),F,[s*.105,.015,0],[1,1,.55],[0,0,-s*1.85]),pc(sph(.012,5,4),0x0c0908,[s*.056,.015,.085])])]));
  const tailG=new THREE.Group();tailG.position.set(0,.55,-.38);g.add(tailG);
  piece(tailG,0,0,0,geo(K('tail'),()=>[pc(sph(.05,6,5),WO,[0,-.07,-.02],[.8,1.8,.8])]));
  const legs=[];
  for(const [x,z] of [[-.1,.2],[-.1,-.2],[.1,.2],[.1,-.2]])legs.push(piece(g,x,.4,z,geo(K('leg'),()=>[pc(cyl(.036,.024,.36,5),F,[0,-.18,0]),pc(cyl(.026,.032,.045,5),0x1b1512,[0,-.378,0])])));
  return {g,neck,head,legs,tailG,kind:'sheep',anchor:neck,eyeOff:new THREE.Vector3(0,.29,.24),graze:[2,-1.05]};}
