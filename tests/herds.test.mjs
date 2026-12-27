// Horses and sheep in the yurt valley: where they may be, how fast they are, when they are drawn (web/js/herds.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './setup.mjs';
const H=await load('herds.js'),W=await load('world.js'),{rnd}=await load('util.js');
const [CX,CZ]=W.CAMPXZ,ok=(x,z)=>H.stockOK(x,z,[],[]),at=(x,z)=>({x,z});

test('an animal is awake up to 250 m from the camera',()=>{
  assert.equal(H.awake(at(249,0),null,0,0),true);
  assert.equal(H.awake(at(251,0),null,0,0),false);});
test('the ridden animal is awake at any distance (picked from the clearing)',()=>{
  const a=at(470,0);assert.equal(H.awake(a,a,0,0),true);assert.equal(H.awake(a,at(470,0),0,0),false);});
test('both herds sleep seen from the clearing and are awake from the pass',()=>{
  for(const k of ['horse','sheep']){const a=at(...H.HERDS[k].home);
    assert.equal(H.awake(a,null,0,8),false,k);assert.equal(H.awake(a,null,302,4),true,k);}});

test('the slider scales a herd: none at 0, at least one above it',()=>{
  for(const [f,n,want] of [[0,10,0],[.01,10,1],[.5,10,5],[.5,20,10],[1,20,20]])assert.equal(H.shownOf(f,n),want,`${f} of ${n}`);});

test('gaits: the horse outruns the deer, the sheep does not; fox and deer keep theirs',()=>{
  const {fox,deer,horse,sheep}=H.GAIT;
  assert.ok(horse.run>deer.run);assert.ok(sheep.run<deer.run);
  assert.deepEqual(fox,{walk:1.6,run:5,wander:1.15,flee:4.4,shy:6});
  assert.deepEqual(deer,{walk:1.9,run:5,wander:1.15,flee:4.4,shy:8});});

test('the valley holds both homes, not the clearing, the pass or the far plain',()=>{
  for(const k of ['horse','sheep'])assert.equal(H.inValley(...H.HERDS[k].home),true,k);
  for(const [x,z] of [[0,8],[302,4],[CX+171,CZ]])assert.equal(H.inValley(x,z),false,`${x},${z}`);});

test('deep river water blocks, the ford can be waded',()=>{
  const deep=W.RIVERS[0].pts.filter(p=>p[3]>.8&&H.inValley(p[0],p[1]));
  assert.ok(deep.length>5);
  for(const p of deep)assert.equal(ok(p[0],p[1]),false,`${p[0]},${p[1]}`);
  assert.equal(ok(524,7),true);});
test('yurts, trees and posts keep their distance',()=>{
  const c=[[470,-36,3.3]];
  assert.equal(H.stockOK(470,-36,c,[]),false);assert.equal(H.stockOK(474,-36,c,[]),false);assert.equal(H.stockOK(474.2,-36,c,[]),true);});
test('no animal enters a room through its doorway',()=>{
  assert.equal(H.stockOK(473.9,-36,[],[{x:470,z:-36,r:3}]),false);
  assert.equal(H.stockOK(474.1,-36,[],[{x:470,z:-36,r:3}]),true);
  assert.equal(H.stockOK(472.9,-36,[],[{x:470,z:-36,hw:2,hd:1}]),false);});
test('ridden head-on into a yurt, a tree or a room, the rider\'s eye stays outside',()=>{
  const EYE={horse:1.13,sheep:.54};   // m from the pivot to the eye (livestock.js: neck z + eyeOff z)
  for(const k of ['horse','sheep']){const h=H.HERDS[k];assert.ok(h.reach>EYE[k]+.1,k);
    for(const [c,r,R] of [[[[470,-36,3.3]],[],3.3],[[[470,-36,.35]],[],.35],[[],[{x:470,z:-36,r:3}],3]]){
      let d=8;while(d>0&&H.stockOK(470+d-.05,-36,c,r,h.reach))d-=.05;
      assert.ok(d-EYE[k]>R,`${k}: eye ${(d-EYE[k]).toFixed(2)} m from the centre of r=${R}`);}}});
test('steep ground blocks',()=>{
  let n=0;
  for(let x=CX-165;x<CX+165;x+=5)for(let z=CZ-165;z<CZ+165;z+=5){if(!H.inValley(x,z))continue;
    const g=Math.hypot(W.heightAt(x+1,z)-W.heightAt(x-1,z),W.heightAt(x,z+1)-W.heightAt(x,z-1))/2;
    if(g>.6){n++;assert.equal(ok(x,z),false,`${x},${z}`);}}
  assert.ok(n>10);});
test('only colliders near the camp are kept for the herds',()=>{
  const a=[CX+179,CZ,1],b=[CX+181,CZ,1];assert.deepEqual(H.valleyCircles([a,b,[0,0,1]]),[a]);});

test('a herd is placed whole, spaced, near its home, the same way every time',()=>{
  for(const k of ['horse','sheep']){const h=H.HERDS[k],P=H.placeHerd(h,h.n,ok);
    assert.equal(P.length,h.n,k);
    P.forEach(([x,z],i)=>{assert.ok(ok(x,z));assert.ok(Math.hypot(x-h.home[0],z-h.home[1])<=h.r);
      for(let j=0;j<i;j++)assert.ok(Math.hypot(x-P[j][0],z-P[j][1])>=h.gap,`${k} ${i}/${j}`);});
    assert.deepEqual(H.placeHerd(h,h.n,ok),P);}});
test('a herd stays whole when its home is crowded with trees',()=>{
  const h=H.HERDS.sheep,c=[];for(let i=-20;i<=20;i+=7)for(let j=-20;j<=20;j+=7)c.push([h.home[0]+i,h.home[1]+j,.5]);
  const f=(x,z)=>H.stockOK(x,z,c,[]),P=H.placeHerd(h,h.n,f);assert.equal(P.length,h.n);for(const p of P)assert.ok(f(...p));});
test('placing leaves the seeded world sequence alone',()=>{
  H.placeHerd(H.HERDS.horse,10,ok);const s=7*16807%2147483647;assert.equal(rnd(),(s-1)/2147483646);});

test('walking off in any direction ends inside the valley, and the way back is open',()=>{
  for(const k of ['horse','sheep']){const h=H.HERDS[k];
    for(const [x0,z0] of H.placeHerd(h,h.n,ok))for(let d=0;d<8;d++){const c=Math.cos(d*Math.PI/4),s=Math.sin(d*Math.PI/4);let x=x0,z=z0,n=0;
      while(ok(x+c,z+s)&&n<400){x+=c;z+=s;n++;}
      assert.ok(n<400);assert.ok(Math.hypot(x-CX,z-CZ)<=H.CAMP_R&&Math.hypot(x,z)>=H.VALLEY_R0);
      if(n)assert.ok(ok(x-c,z-s));}}});
