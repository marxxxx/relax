// Save/resume: where you are (walking spot or orbit view), the weather, the time of day and the star
// greeting text go to localStorage every second and when the page is left; on the next visit they are restored. Uses no rnd().
import {$,clamp} from './util.js';
import {state,W,cur} from './state.js';
import {viewState,setView} from './controls.js';
import {thawAway} from './snowpack.js';
import {setGreeting} from './stargreet.js';

const KEY='savegame';
let last=0,off=false;   // off: "Neu beginnen" cleared the save, don't write it back while reloading

// ---------- write ----------
export function writeSave(){
  if(off)return;const now=new Date();
  const s={player:viewState(),                                    // x/z = ground plane (world units), y = height
    weather:{preset:state.wKey,snow:+state.snowCover.toFixed(3),ice:+state.ice.toFixed(3)},   // key of W; snow cover and lake ice 0..1
    time:{hour:+state.hour.toFixed(3),real:now.toISOString()},    // hour = in-game time of day
    aurora:state.aurora,
    greet:state.greet,                                           // star greeting text ('' = none)
    savedAt:now.toISOString()};
  try{localStorage.setItem(KEY,JSON.stringify(s));state.savedAt=now;}catch(e){}}
export function updateSave(){const t=performance.now();if(t-last>=1000){last=t;writeSave();}}   // wall clock: tick's dt is clamped
addEventListener('pagehide',writeSave);addEventListener('beforeunload',writeSave);
// back from the background (tab kept alive, or restored from the back/forward cache): the snow went on thawing meanwhile;
// the save right after resets savedAt, so a second event for the same return adds nothing
function catchUp(){if(state.savedAt){thawAway(state,(Date.now()-state.savedAt)/1000,cur);writeSave();}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')writeSave();else catchUp();});
addEventListener('pageshow',e=>{if(e.persisted)catchUp();});

// ---------- read + restore ----------
function readSave(){
  try{const s=JSON.parse(localStorage.getItem(KEY));return s&&s.player&&isFinite(s.player.x)&&isFinite(s.player.z)?s:null;}catch(e){return null;}}
export const restored=readSave();
if(restored){const S=restored,t=S.time||{},w=S.weather||{};
  if(isFinite(t.hour))state.hour=((t.hour%24)+24)%24;
  if(W[w.preset])state.wKey=w.preset;
  state.aurora=!!S.aurora;state.auroraFade=state.aurora?1:0;
  if(typeof S.greet==='string'&&S.greet.trim())setGreeting(S.greet);   // older saves have no greet field
  Object.assign(cur,W[state.wKey]);state.wet=cur.rain;   // start in the saved weather instead of blending in from 'klar'
  state.snowCover=clamp(Number.isFinite(w.snow)?w.snow:cur.snow,0,1);state.ice=clamp(Number.isFinite(w.ice)?w.ice:cur.snow,0,1);   // before setView: findGround needs the ice
  thawAway(state,(Date.now()-Date.parse(t.real||S.savedAt))/1000,cur);   // snow and ice went on thawing while the app was closed
  setView(S.player);
  state.savedAt=new Date(S.savedAt);
  const hh=Math.floor(state.hour),mm=Math.floor((state.hour-hh)*60);
  const toast=$('toast');
  toast.textContent=`Fortgesetzt, Stand vom ${state.savedAt.toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'})}: `+
    `${S.player.mode==='fp'?'unterwegs':'Rundblick'} bei (${Math.round(S.player.x)}, ${Math.round(S.player.z)}), `+
    `${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')} Uhr, ${W[state.wKey].label}`;
  toast.classList.remove('gone');setTimeout(()=>toast.classList.add('gone'),8000);}

// ---------- start over ----------
$('resetBtn').addEventListener('click',()=>{off=true;try{localStorage.removeItem(KEY);}catch(e){}location.reload();});
