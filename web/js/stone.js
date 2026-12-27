// Magic stone by the lake: walking up to it (first person, on foot, not in VR) opens a pop-up to set,
// change or delete the star greeting (stargreet.js); the text persists via save.js. Uses no rnd().
import * as THREE from './three.js';
import {scene} from './renderer.js';
import {std,weatherize} from './materials.js';
import {skyU} from './sky.js';
import {state} from './state.js';
import {player} from './controls.js';
import {setGreeting} from './stargreet.js';
import {add} from './cabin.js';
import {heightAt,footY,settle,onGround} from './world.js';
import {CIRCLES} from './collision.js';
import {$} from './util.js';

export const STONE={x:17.5,z:-14.0};   // shore toward the clearing: above water, flat, tree-free (trees avoid LAKE.r*1.55)

// ---------- the stone: a standing rock (~1.3 m) with a glowing rune on the clearing-facing side ----------
const g0=footY(STONE.x,STONE.z,.5);
const m=add(new THREE.DodecahedronGeometry(.5,0),weatherize(std(0x8d877d,{flatShading:true}),'rock'),STONE.x,heightAt(STONE.x,STONE.z)+.2,STONE.z,scene);
m.scale.set(1,1.35,1);m.rotation.y=.6;settle([m],.05);onGround(m,'rest','magic stone',.6);CIRCLES.push([STONE.x,STONE.z,.5]);
const runeMat=new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
const rune=new THREE.Mesh(new THREE.CircleGeometry(.12,16),runeMat);
const ra=Math.atan2(-STONE.x,-STONE.z);   // face the clearing (origin)
rune.position.set(STONE.x+Math.sin(ra)*.55,g0+.75,STONE.z+Math.cos(ra)*.55);rune.rotation.y=ra;scene.add(rune);

// ---------- the pop-up ----------
const box=$('greet'),inp=$('greetInput'),yes=$('greetYes'),no=$('greetNo'),del=$('greetDel');
let open=false,armed=true;
function show(){open=true;state.uiOpen=true;inp.value=state.greet;del.classList.toggle('gone',!state.greet);
  box.classList.remove('gone');yes.disabled=!inp.value.trim();inp.focus();}
function hide(){open=false;state.uiOpen=false;box.classList.add('gone');inp.blur();}   // blur: no focus/soft keyboard left in the hidden field
inp.addEventListener('input',()=>{yes.disabled=!inp.value.trim();});
yes.addEventListener('click',()=>{const t=inp.value.trim();if(t){setGreeting(t);hide();}});
no.addEventListener('click',hide);
del.addEventListener('click',()=>{setGreeting('');hide();});
addEventListener('keydown',e=>{if(e.code==='Escape'&&open)hide();});

// ---------- per frame: rune pulse + proximity trigger (open within 2.5 m, re-arm past 3.5 m) ----------
export function updateStone(dt){
  runeMat.opacity=(.22+.18*Math.sin(state.T*2.1))*(.3+.7*skyU.uStars.value);
  const d=Math.hypot(player.x-STONE.x,player.z-STONE.z);
  if(d>3.5)armed=true;
  const eligible=state.mode==='fp'&&!state.xr&&!state.rider;
  if(open&&!eligible)hide();
  if(!open&&armed&&eligible&&d<2.5){show();armed=false;}}
