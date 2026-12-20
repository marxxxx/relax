// ---------- snow cover and lake ice: pure state machine (no THREE, no DOM; checked by tools/snow-check.mjs) ----------
// stepSnow(s,dt,gh,w) updates s.snowCover and s.ice (0..1). While it snows both build up in real time (dt, s);
// otherwise they thaw in game time (gh, game hours; 0 while the clock is paused): fast in rain, in 3–4 game hours of
// clear sunshine, barely at night. The ice only thaws once the snow on it is mostly gone, so it outlasts the snow.
// thawAway replays the time the app was closed (save.js).
// w: {snow, rain, sun} — current weather 0..1, sun = sunlight reaching the ground (environment.js sunIn).
export const ICE_WALK=.9;   // from here the lake is frozen all over and can be walked on
const cl=v=>v<0?0:v>1?1:v;
export function stepSnow(s,dt,gh,w){
  if(w.snow>.5){s.snowCover=cl(s.snowCover+dt*.035);s.ice=cl(s.ice+dt*.015);return;}
  s.snowCover=cl(s.snowCover-(.02+w.rain*.3+w.sun*.27)*gh);
  if(s.snowCover<.3)s.ice=cl(s.ice-(.01+w.rain*.25+w.sun*.14)*gh);}
// sec: real seconds away; w: the saved weather {snow,rain,cloud}. Game time at the default clock speed (20 s per game hour),
// at most 200 h, stepped through stepSnow with the day/night mean of the sunlight; nothing while it snows or for a bad time.
export function thawAway(s,sec,w){
  if(!(sec>0)||w.snow>.5)return;
  const ww={snow:0,rain:w.rain,sun:.5*(1-w.cloud*.9)};
  for(let h=Math.min(sec/20,200);h>0;h-=.1)stepSnow(s,0,Math.min(h,.1),ww);}
