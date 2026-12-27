// ---------- VR gaze menu: pure logic (no THREE, no DOM; checked by tools/vrmenu-check.mjs) ----------
// feet(s,dirY,dt) — the feet look: gaze pitched below -60° for FEET_T s fires once; re-arms only after looking up past -50°.
// pick(s,i,enabled,dt) — button dwell: i = item index, -1 on the panel but on no button, -2 off the panel;
// returns the item that fired, CLOSE after AWAY_T s off the panel, else -1. A fired button fires again only after the gaze left it.
export const FEET_Y=Math.sin(-60*Math.PI/180),REARM_Y=Math.sin(-50*Math.PI/180),FEET_T=1.5,PICK_T=1,AWAY_T=3,CLOSE=-2,CW=1024,CH=758;
export const mkFeet=()=>({p:0,armed:true});
export function feet(s,y,dt){
  if(y>REARM_Y){s.armed=true;s.p=0;return false;}
  if(y>=FEET_Y||!s.armed){s.p=0;return false;}
  s.p+=dt/FEET_T;if(s.p>=1-1e-9){s.p=0;s.armed=false;return true;}
  return false;}
export const mkPick=()=>({i:-1,p:0,lock:-1,away:0});
export function pick(s,i,en,dt){
  if(i===-2){s.i=-2;s.p=0;s.lock=-1;s.away+=dt;if(s.away>=AWAY_T-1e-9){s.away=0;return CLOSE;}return -1;}
  s.away=0;if(i!==s.i){s.i=i;s.p=0;}
  if(s.lock!==-1&&i!==s.lock)s.lock=-1;
  if(i<0||!en||i===s.lock){s.p=0;return -1;}
  s.p+=dt/PICK_T;if(s.p>=1-1e-9){s.p=0;s.lock=i;return i;}
  return -1;}

// ---------- layout in canvas pixels (CW×CH): title band, weather 4+3, animals 4+3 (land / air and sea), Absteigen / Aurora / Schließen ----------
const row=(list,type,y,w,x0,gap=16)=>list.map(([id,icon,label],k)=>({id,type,icon,label,x:x0+k*(w+gap),y,w,h:104}));
export const ITEMS=[
  ...row([['klar','☀️','Klar'],['wolken','⛅','Bewölkt'],['regen','🌧️','Regen'],['gewitter','⛈️','Gewitter']],'w',96,228,32),
  ...row([['sturm','💨','Sturm'],['schnee','❄️','Schnee'],['nebel','🌫️','Nebel']],'w',214,228,154),
  ...row([['fox','🦊','Fuchs'],['deer','🦌','Reh'],['horse','🐴','Pferd'],['sheep','🐑','Schaf']],'a',346,228,32),
  ...row([['bird','🐦','Vogel'],['gull','🕊️','Möwe'],['dolphin','🐬','Delfin']],'a',464,228,154),
  {id:'off',type:'x',icon:'',label:'Absteigen',x:32,y:604,w:300,h:104},
  {id:'aurora',type:'t',icon:'🌌',label:'Aurora',x:362,y:604,w:300,h:104},
  {id:'close',type:'x',icon:'',label:'Schließen',x:CW-32-300,y:604,w:300,h:104}];
export function hitItem(u,v){const x=u*CW,y=v*CH;return ITEMS.findIndex(it=>x>=it.x&&x<it.x+it.w&&y>=it.y&&y<it.y+it.h);}
