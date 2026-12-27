// VR gaze menu layout with both animal rows (web/js/gazemenu.js; the state machines are checked by tools/vrmenu-check.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from './setup.mjs';
const {ITEMS,CW,CH,hitItem}=await load('gazemenu.js'),{GAIT}=await load('herds.js');
const animals=ITEMS.filter(i=>i.type==='a');

test('land animals on the first row, flyers and swimmers on the second',()=>{
  const rows=[...new Set(animals.map(i=>i.y))].map(y=>animals.filter(i=>i.y===y).map(i=>i.id));
  assert.deepEqual(rows,[['fox','deer','horse','sheep'],['bird','gull','dolphin']]);});
test('horse and sheep carry the panel\'s names and icons',()=>{
  const f=id=>{const i=animals.find(i=>i.id===id);return i&&[i.icon,i.label];};
  assert.deepEqual(f('horse'),['🐴','Pferd']);assert.deepEqual(f('sheep'),['🐑','Schaf']);});
test('every land animal of the menu has a gait',()=>{
  for(const i of animals)assert.ok(GAIT[i.id]||['bird','gull','dolphin'].includes(i.id),i.id);});
test('no two buttons overlap and all lie on the canvas',()=>{
  ITEMS.forEach((p,a)=>{assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=CW&&p.y+p.h<=CH,p.id);
    for(const q of ITEMS.slice(a+1))assert.ok(p.x+p.w<=q.x||q.x+q.w<=p.x||p.y+p.h<=q.y||q.y+q.h<=p.y,`${p.id}/${q.id}`);});});
test('looking at the centre of a button hits it',()=>{
  ITEMS.forEach((it,i)=>assert.equal(hitItem((it.x+it.w/2)/CW,(it.y+it.h/2)/CH),i,it.id));});
