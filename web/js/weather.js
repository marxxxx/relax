// Blends the current weather toward the selected preset and drives lightning.
import {clamp} from './util.js';
import {WU} from './materials.js';
import {state,W,cur} from './state.js';
import {thunder} from './audio.js';
import {stepSnow} from './snowpack.js';

export function updateWeather(dt){
  const tw=W[state.wKey],k=Math.min(1,dt*.35);
  for(const key of ['cloud','rain','snow','fog','wind','storm','bolt'])cur[key]+=(tw[key]-cur[key])*k;
  state.wet=clamp(state.wet+dt*(cur.rain>.5?.08:-.015),0,1);
  WU.uWet.value=state.wet;WU.uWind.value=cur.wind;

  if(cur.bolt>.5&&state.T>state.nextBolt){state.flash=1;state.nextBolt=state.T+5+Math.random()*9;const d=.4+Math.random()*2.2;thunder(d,.9/(1+d*.3));setTimeout(()=>{state.flash=Math.max(state.flash,.8);},120);}
  state.flash=Math.max(0,state.flash-dt*5);
}

// snow cover and lake ice (snowpack.js): build up while it snows, thaw in game time (gh = game hours this frame); needs env.sunIn
export function updateSnow(dt,gh,env){
  stepSnow(state,dt,gh,{snow:cur.snow,rain:cur.rain,sun:env.sunIn});
  WU.uSnow.value=state.snowCover;}
