import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {normalizeGallery,galleryForDocument} from '../lib/document-gallery.js';
import {generateEstimateConcept} from '../lib/project-concept.js';
import {buildPdf} from '../lib/document-pdf.js';
import '../document-system.js';
const D=globalThis.A1Documents;
const id='11111111-1111-4111-8111-111111111111',customer='22222222-2222-4222-8222-222222222222',job='33333333-3333-4333-8333-333333333333';
const jpeg='data:image/jpeg;base64,'+(await readFile(new URL('./signature-fixture.jpg',import.meta.url))).toString('base64');
const photo=(category,selected=true)=>({id,estimate_id:id,category,selected_for_proposal:selected,caption:'Sample & fixture',image_data:jpeg});
test('document galleries exclude private photos and keep concepts separate from completed photos',()=>{
 const rows=[photo('existing'),photo('concept'),photo('completed'),photo('problem',false)];
 assert.deepEqual(normalizeGallery(rows,'estimate').map(p=>p.category),['existing','concept']);
 assert.deepEqual(normalizeGallery(rows,'invoice').map(p=>p.category),['completed']);
 assert.equal(normalizeGallery(rows,'receipt').length,0);
 assert.throws(()=>normalizeGallery(Array(4).fill(photo('existing')),'estimate'),/three/);
 assert.throws(()=>normalizeGallery([{...photo('existing'),caption:'Truck fee'}],'estimate'),/office-only/);
});
test('preserved gallery round-trips through rendered HTML and PDF',async()=>{
 const snapshot={kind:'estimate',template_version:33,doc:{title:'Fixture replacement',description:'Replace fixture',total:500,subtotal:500,tax:0},items:[{description:'Fixture replacement',quantity:1,unit_price:500}]};
 const visuals=normalizeGallery([photo('concept')],'estimate');snapshot.html=D.render(snapshot,{visuals});
 assert.match(snapshot.html,/Illustrative concept only/);
 assert.match(snapshot.html,/Sample &amp; fixture/);
 const captured=D.documentVisuals(snapshot);
 assert.equal(captured[0].caption,'Sample & fixture');
 assert.equal(captured[0].image_data,jpeg);
 assert.equal(D.documentVisuals({...snapshot,template_version:32}).length,0);
 const pdf=await buildPdf(snapshot);
 assert.ok(pdf.toString('latin1',0,5)==='%PDF-');
});
test('linked invoice cannot obtain photos from another customer',async()=>{
 let reads=0;
 await assert.rejects(galleryForDocument('invoice',id,{doc:{estimate_id:id,customer_id:customer,job_id:job}},async()=>{reads++;return [{customer_id:id,job_id:job}];}),/could not be verified/);
 assert.equal(reads,1);
});
test('concept generation is explicit, scoped and single-call; result is not automatically saved',async()=>{
 let calls=0;const input={estimate_id:id,source_id:id,confirmed:true};
 const query=async path=>path.startsWith('estimates?')?[{id,title:'Fixture',description:'Replace the existing fixture.'}]:[{category:'existing',image_data:jpeg}];
 const fetcher=async(url,options)=>{calls++;assert.equal(url,'https://api.openai.com/v1/images/edits');assert.equal(options.body.get('n'),'1');assert.equal(options.body.get('output_format'),'jpeg');assert.match(options.body.get('prompt'),/illustrative/);return Response.json({data:[{b64_json:jpeg.split(',')[1]}]});};
 const deps={query,fetcher,env:{OPENAI_API_KEY:'test'},limit:async()=>{}};
 await assert.rejects(generateEstimateConcept({...input,confirmed:false},deps),/Confirm/);assert.equal(calls,0);
 const result=await generateEstimateConcept(input,deps);assert.equal(calls,1);assert.equal(result.category,'concept');assert.equal(result.saved,false);assert.equal(result.image_data,jpeg);
});
