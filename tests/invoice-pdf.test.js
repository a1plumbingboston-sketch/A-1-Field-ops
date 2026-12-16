import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {buildPdf} from '../lib/document-pdf.js';
import '../document-system.js';
const D=globalThis.A1Documents;
function fixture(count=2){
 const items=Array.from({length:count},(_,i)=>({description:'Plumbing task '+(i+1)+': approved service',quantity:2,unit_price:100,line_total:200}));
 const total=count*200;
 const s={kind:'invoice',template_version:35,doc:{invoice_number:'TEST-824',title:'Sample plumbing service',created_at:'2026-12-16T12:00:00Z',description:'Included: Install customer-supplied fixtures.\nRecommended: Inspect existing drain.',notes:'Exclusions: No gas work.',subtotal:total,tax:0,total,credit_amount:10,payment_terms:'Due on receipt'},customer:{name:'Sample customer',address:'Billing address only'},job:{address:'Sample service address'},payments:[{status:'succeeded',amount:50,method:'check',created_at:'2026-12-16T14:00:00Z'},{status:'pending',amount:333,method:'card'}],items};
 s.html=D.render(s,{signatureSlot:'<div id="signature-slot"></div>'});return s;
}
function extract(pdf){const r=spawnSync('pdftotext',['-','-'],{input:pdf,encoding:'utf8'});if(r.error?.code==='ENOENT')return null;assert.equal(r.status,0,r.stderr);return r.stdout;}
test('premium invoice PDF includes current issued details, complete agreement, secure signing link, and no pending payment',async()=>{
 const pdf=await buildPdf(fixture(),undefined,{signingUrl:'https://example.com/sign'});assert.ok(pdf.subarray(0,5).equals(Buffer.from('%PDF-')));
 const text=extract(pdf);if(text!==null){for(const value of ['TEST-824','Sample service address','Sample plumbing service','Qty: 2','Payment history','Balance due','$340.00','No gas work','Inspect existing drain','Electronic agreement and completion','Review & sign this invoice securely'])assert.ok(text.includes(value),value);assert.ok(!text.includes('$333.00'));assert.ok(!text.includes('Billing address only'));}
});
test('long signed premium invoice preserves last item, signer, exceptions, and agreement',async()=>{
 const sign={customer_name:'Test Signer',signed_at:'2026-12-16T15:00:00Z',exceptions:'Final testing scheduled',signature_data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBz8AAAAASUVORK5CYII='};
 const pdf=await buildPdf(fixture(35),sign);assert.ok(pdf.length>10000);const text=extract(pdf);if(text!==null){for(const v of ['Plumbing task 35','Test Signer','Final testing scheduled','Electronic agreement and completion'])assert.ok(text.includes(v),v);}
});
