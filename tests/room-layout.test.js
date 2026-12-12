import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../room-layout.js';
const L=globalThis.A1RoomLayout;
const room={title:'Bathroom',width:96,depth:120,fixtures:[{label:'Tub',width:30,depth:60,x:0,y:0},{label:'Vanity',width:36,depth:21,x:60,y:0}]};
test('layout only uses entered dimensions and rejects out-of-bounds fixtures',()=>{
 const p=L.validateLayout(room);assert.equal(p.width,96);assert.equal(p.depth,120);assert.equal(p.overlaps.length,0);
 assert.throws(()=>L.validateLayout({...room,width:''}),/measured/);
 assert.throws(()=>L.validateLayout({...room,fixtures:[{...room.fixtures[0],x:80}]}),/fit inside/);
});
test('footprint overlap is flagged but touching edges are allowed',()=>{
 assert.equal(L.validateLayout({...room,fixtures:[room.fixtures[0],{...room.fixtures[1],x:20}]}).overlaps.length,1);
 assert.equal(L.validateLayout({...room,fixtures:[room.fixtures[0],{...room.fixtures[1],x:30}]}).overlaps.length,0);
});
test('diagram includes measured dimensions and a conceptual-layout disclaimer',()=>{
 const commands=[];const ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...args)=>commands.push([k,...args]),set:(o,k,v)=>{o[k]=v;return true;}});
 const canvas={getContext:()=>ctx};L.draw(canvas,room);
 const labels=commands.filter(x=>x[0]==='fillText').map(x=>x[1]);
 assert.ok(labels.includes('96 in'));assert.ok(labels.includes('120 in'));assert.ok(labels.some(x=>x.includes('CONCEPTUAL ROOM LAYOUT')));
});

test('3D model uses measured heights, rotates and leaves unknown heights as footprints',()=>{
 const raw={...room,fixtures:[{...room.fixtures[0],height:24},{...room.fixtures[1],height:''}]};
 const a=L.modelGeometry(raw,35,35),b=L.modelGeometry(raw,125,35);
 assert.equal(a.p.fixtures[0].height,24);assert.equal(a.p.fixtures[1].height,null);assert.equal(a.faces.length,6);assert.notDeepEqual(a.floor,b.floor);assert.match(a.labels[1].text,/footprint/);
 assert.throws(()=>L.validateLayout({...raw,fixtures:[{...raw.fixtures[0],height:-1}]}),/height/);
 const commands=[];const ctx=new Proxy({measureText:t=>({width:t.length*9})},{get:(o,k)=>k in o?o[k]:(...args)=>commands.push([k,...args]),set:(o,k,v)=>{o[k]=v;return true;}});
 L.drawModel({getContext:()=>ctx},raw);
 assert.ok(commands.some(x=>x[0]==='fillText'&&String(x[1]).includes('NOT AN INSTALLATION DRAWING')));
});
