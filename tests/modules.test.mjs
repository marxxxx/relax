// Module wiring that breaks silently: preloads in index.html, and the shared random sequence.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WEB} from './setup.mjs';
const read=f=>fs.readFileSync(new URL(f,WEB),'utf8');

test('index.html preloads every module',()=>{
  const html=read('index.html');
  for(const f of fs.readdirSync(new URL('js/',WEB)))if(f!=='main.js')assert.ok(html.includes(`<link rel="modulepreload" href="js/${f}">`),f);});
test('the herds draw nothing from the seeded world sequence',()=>{   // one more rnd() call would reshuffle the valley built after them
  for(const f of ['js/herds.js','js/livestock.js'])assert.doesNotMatch(read(f),/import\s*\{[^}]*\brnd\b/,f);});
