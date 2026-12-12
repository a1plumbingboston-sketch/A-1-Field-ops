import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../photo-annotations.js';
import {conceptPrompt,generateEstimateConcept} from '../lib/project-concept.js';
const A=globalThis.A1PhotoAnnotations;
const id='11111111-1111-4111-8111-111111111111';
test('annotations use normalized bounded points and reject unsupported tools',()=>{
 const mark={type:'route',system:'hot',points:[[0,0],[.5,.5],[1,1]],label:'Proposed hot water'};
 assert.equal(A.validMark(mark),true);
 assert.equal(A.validMark({...mark,points:[[1.01,.5]]}),false);
 assert.equal(A.validMark({...mark,system:'unknown'}),false);
 assert.equal(A.validMark({...mark,label:'x'.repeat(91)}),false);
});
test('export draws on a separate canvas and includes a permanent disclaimer',()=>{
 const commands=[];
 const ctx=new Proxy({measureText:t=>({width:t.length*9})},{get:(o,k)=>k in o?o[k]:(...args)=>commands.push([k,...args]),set:(o,k,v)=>{o[k]=v;return true;}});
 const canvas={getContext:()=>ctx},image={naturalWidth:1000,naturalHeight:800};
 const mark={type:'arrow',system:'cold',points:[[.1,.2],[.3,.5]],label:'Proposed supply'};
 A.drawAnnotations(canvas,image,[mark],{exportCopy:true});
 assert.equal(canvas.width,1000);assert.ok(canvas.height>800);
 assert.ok(commands.some(x=>x[0]==='drawImage'&&x[1]===image));
 assert.ok(commands.some(x=>x[0]==='fillText'&&String(x[1]).includes('NOT A MEASURED INSTALLATION PLAN')));
 assert.equal(image.naturalWidth,1000);
});
test('cutaway must be based on confirmed routing and cannot silently invent technical detail',async()=>{
 const prompt=conceptPrompt({title:'Repair',description:'Replace fixture',mode:'cutaway',routing:'Confirmed exposed pipe path'});
 assert.match(prompt,/Do not infer hidden piping/);assert.match(prompt,/Confirmed exposed pipe path/);
 let calls=0;
 await assert.rejects(generateEstimateConcept({estimate_id:id,source_id:id,mode:'cutaway',confirmed:true,routing:'Not confirmed'},{env:{OPENAI_API_KEY:'test'},query:async()=>{calls++;return [];}}),/confirm/i);
 assert.equal(calls,0);
});
