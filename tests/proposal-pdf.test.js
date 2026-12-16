import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs/promises';
import {buildPdf} from '../lib/document-pdf.js';
import '../document-system.js';
import '../proposal-portal.js';
const D=globalThis.A1Documents,P=globalThis.A1ProposalPortal;
const plan={duration:'Four weeks',scheduleNote:'Coordinate inspections with general contractor.',milestones:[{title:'Rough-in',trigger:'After rough inspection',percent:40},{title:'Finish',trigger:'After final inspection',percent:60}],options:[{id:'fb0554c7-37b7-410e-8434-a95666b4a1e3',type:'upgrade',title:'Additional laundry',description:'Separate optional washer connection.',price:1200}]};
const item=(description,unit_price,quantity=1)=>({description,quantity,unit_price,line_total:quantity*unit_price});
function fixture({length=4,visuals=[]}={}){
 const parts=Array.from({length},(_,i)=>item('Floor '+(i+1)+' rough plumbing: Provide hot and cold branches and sanitary drainage.',1000,2));
 const original=length*2000+250,discount=original/10,total=original-discount;
 const s={kind:'estimate',template_version:35,doc:{estimate_number:916,title:'Sample two-family plumbing proposal',created_at:'2026-12-16T12:00:00Z',valid_until:'2027-01-15',description:'Included: Install customer-supplied plumbing fixtures.\nRecommended: Verify gravity drainage.\nPreparation: General contractor provides access.',notes:'Exclusions: No gas work.\nInstall customer-supplied water heater.',subtotal:total,tax:0,total},customer:{name:'Sample GC',address:'Billing address only'},job:{address:'8 Example Rd, Hyde Park, MA'},items:[...parts,item('Truck fee',250),item('Discount',-discount)]};
 s.html=D.render(s,{visuals,signatureSlot:'<div id="signature-slot"></div>'}).replace('<section class="cd-agreement">',P.agreement(plan,total)+'<section class="cd-agreement">');return s;
}
function extract(pdf){const r=spawnSync('pdftotext',['-','-'],{input:pdf,encoding:'utf8'});if(r.error?.code==='ENOENT')return null;assert.equal(r.status,0,r.stderr);return r.stdout;}
test('premium proposal PDF includes allocated discount, address, milestones, options, and complete agreement',async()=>{
 const s=fixture();const pdf=await buildPdf(s,undefined,{signingUrl:'https://example.com/proposal'});assert.ok(pdf.subarray(0,5).equals(Buffer.from('%PDF-')));const text=extract(pdf);
 if(text!==null){for(const value of ['916','8 Example Rd','Sample two-family plumbing proposal','Original subtotal','$8,250.00','Project savings','$825.00','$7,425.00','Save $206.25','Floor 4 rough plumbing','Qty: 1','Four weeks','Coordinate inspections','40%','$2,970.00','60%','$4,455.00','Additional laundry','$1,200.00','not included in the base proposal price','No gas work','customer-supplied water heater','Electronic agreement and completion','Review & sign this proposal securely'])assert.ok(text.includes(value),value);assert.ok(!text.includes('Truck fee'));assert.ok(!text.includes('Billing address only'));assert.ok(!text.includes('OFFICE REVIEW ONLY'));}
});
test('long signed proposal retains all items, signature and snapshot wording',async()=>{
 const s=fixture({length:26}),sign={customer_name:'Sample Signer',signed_at:'2026-12-16T15:00:00Z',signature_data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBz8AAAAASUVORK5CYII='};
 const pdf=await buildPdf(s,sign);assert.ok(pdf.length>10000);const text=extract(pdf);if(text!==null)for(const v of ['Floor 26 rough plumbing','Sample Signer','SIGNED PROPOSAL','Electronic agreement and completion'])assert.ok(text.includes(v),v);
});
if(process.env.PROPOSAL_PDF_VISUAL_TEST==='1'){
 const image=await fs.readFile('tmp/pdfs/photo.txt','utf8');
 const s=fixture({length:8,visuals:[{category:'existing',caption:'Fixture rough-in photo',image_data:image},{category:'concept',caption:'Proposed fixture layout',image_data:image}]});
 const pdf=await buildPdf(s,undefined,{signingUrl:'https://example.com/proposal'});await fs.writeFile('tmp/pdfs/proposal-test.pdf',pdf);
}
