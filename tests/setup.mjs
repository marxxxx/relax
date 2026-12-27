// Shared by the tests (run: node --test): browser globals and a 'three' stub, so pure modules from web/js import in node.
import {registerHooks} from 'node:module';
globalThis.matchMedia=()=>({matches:false});globalThis.innerWidth=1200;globalThis.innerHeight=800;
const STUB='export class Vector3{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}}\nexport const ColorManagement={enabled:true};';
registerHooks({resolve:(s,c,next)=>s==='three'?{url:'data:text/javascript,'+encodeURIComponent(STUB),shortCircuit:true}:next(s,c)});
export const WEB=new URL('../web/',import.meta.url);
export const load=f=>import(new URL('js/'+f,WEB).href);
