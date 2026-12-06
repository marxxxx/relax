// ---------- snow cover and lake ice: pure state machine (no THREE, no DOM; checked by tools/snow-check.mjs) ----------
// stepSnow(s,dt,gh,w) updates s.snowCover and s.ice (0..1). While it snows both build up in real time (dt, s);
// otherwise they thaw in game time (gh, game hours; 0 while the clock is paused): fast in rain, over about a day in
// clear sunshine, barely at night. The ice only thaws once the snow on it is mostly gone, so it outlasts the snow.
// w: {snow, rain, sun} — current weather 0..1, sun = sunlight reaching the ground (environment.js sunIn).
export const ICE_WALK=.9;   // from here the lake is frozen all over and can be walked on
const cl=v=>v<0?0:v>1?1:v;
export function stepSnow(s,dt,gh,w){
  if(w.snow>.5){s.snowCover=cl(s.snowCover+dt*.035);s.ice=cl(s.ice+dt*.015);return;}
  s.snowCover=cl(s.snowCover-(.02+w.rain*.3+w.sun*.04)*gh);
  if(s.snowCover<.3)s.ice=cl(s.ice-(.01+w.rain*.25+w.sun*.05)*gh);}
