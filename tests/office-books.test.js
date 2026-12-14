import test from 'node:test';
import assert from 'node:assert/strict';
import {build,day,reserve,rates,quoteReserve} from '../office-report.js';
import {csv} from '../office.js';
import {officeBooks} from '../lib/office-books.js';
const id='314940c4-563b-4f44-aee3-253cfb0e9441';
const pay=(amount,status='succeeded',paid_at='2026-04-20T12:00Z')=>({id,invoice_id:'inv',amount,status,paid_at,method:'check'});
const item=(kind,amount,status='paid')=>({id,entry_date:'2026-04-12',kind,category:'Materials',amount,status,payee:'Supply',book_account:'Bank',book_job_id:'job'});
const report=(extra={})=>build({customers:[],leads:[],jobs:[{id:'job',status:'completed'}],job_materials:[],invoices:[{id:'inv',status:'partial',total:110,tax:10,job_id:'job'}],payments:[pay(55),pay(110,'failed')],estimates:[],fieldops_book_matches:[],fieldops_finance_entries:[],fieldops_book_transfers:[],...extra},'2026-01-01','2026-12-14','2026-12-14');
test('cash and credit tax split; bills, voids and logged costs excluded',()=>{
 const r=report({fieldops_finance_entries:[item('expense',20),item('expense',15,'due'),{...item('expense',3),voided_at:'2026-04-13'},item('loan_received',100),item('owner_draw',10)],job_materials:[{job_id:'job',quantity:2,unit_cost:10}]});
 assert.equal(r.totals.profit,3000);assert.equal(r.review.outstanding,1500);assert.equal(r.totals.cash,12500);assert.equal(r.review.open,5500);assert.equal(r.work[0].cost,2000);assert.equal(r.totals.tax,500);assert.equal(r.review.unbilled,0);
});
test('refunds reverse sales and tax; overpayment parked outside sales',()=>{
 const r=report({payments:[pay(110),pay(-55,'completed','2026-05-01')]});assert.equal(r.totals.tax,500);assert.equal(r.totals.sales,5000);
 const o=report({payments:[pay(120)]});assert.equal(o.totals.unallocated,1000);assert.equal(o.totals.sales,10000);
});
test('balance discrepancies do not prompt collection; tax follows cash across years',()=>{
 const r=report({invoices:[{id:'inv',status:'paid',total:110,tax:10,amount_paid:110}]});assert.equal(r.review.open,0);assert.equal(r.checks[0].group,'Verify');
 assert.equal(day('2026-01-01T04:50Z'),'2025-12-31');
 assert.equal(report({payments:[pay(55,'paid','2026-01-01T03:00Z'),pay(55)]}).totals.tax,500);
});
test('settling card balance never duplicates paid expense',()=>{
 const r=report({payments:[],fieldops_finance_entries:[{...item('expense',30),book_account:'Business card'}],fieldops_book_transfers:[{id,amount:30,entry_date:'2026-05-01',from_account:'Bank',to_account:'Business card'}]});
 assert.equal(r.totals.profit,-3000);assert.equal(r.totals.cash,-3000);assert.equal(r.activity['Business card'],0);
});
test('quote excludes tax, losses give zero, reserves follow partial collections',()=>{
 const p=rates({},2026),cost={materials:20000,labor:0,overhead:0};
 const q=quoteReserve(850,50,0,cost,p,425);
 assert.equal(q.hold,17400);assert.equal(q.paid,8700);assert.equal(q.profit,60000);
 assert.equal(quoteReserve(150,0,0,cost,p).hold,0);
 assert.equal(quoteReserve(850,50,0,cost,rates({},2027)).hold,null);
});
test('annual target overrides profit rule; personal payments stay separate',()=>{
 const rows=reserve({...rates({},2026),federal_target:20000},[{authority:'Federal',cents:6000},{authority:'Massachusetts',cents:5000,voided_at:'x'}],60000);
 assert.equal(rows[0].left,14000);assert.equal(rows[1].left,3000);
});
test('export defuses sheet formulas and quotes embedded delimiters',()=>assert.ok(csv([['=x','a,"b']]).includes('"\'=x","a,""b"')));
test('invalid writes blocked before reaching database',async()=>{
 for(const b of [{op:'office-add',id,kind:'expense',amount:'1.001',account:'Bank',status:'paid',entry_date:'2026-01-01'},{op:'office-tax-plan',year:2026,federal_rate:'98',ma_rate:'5'},{op:'office-report',start:'2026-02-30',end:'2026-10-01'}])await assert.rejects(officeBooks(b));
});
test('archived balance excluded from collection queue',()=>{
 const r=report({invoices:[{id:'inv',status:'sent',total:110,tax:10,archived_at:'2026-10-01'}]});
 assert.equal(r.review.open,0);assert.ok(r.checks.some(x=>x.detail.startsWith('Archived')));
});
test('ledger match requires the same source and amount',()=>{
 const m={source:'payment',source_id:id,amount_cents:5500,statement_date:'2026-04-21',reference:'R'};
 assert.equal(report({fieldops_book_matches:[m]}).totals.matched,1);
 assert.equal(report({fieldops_book_matches:[{...m,amount_cents:4500}]}).totals.matched,0);
});
test('customer documents, payments and email cannot import office data',async()=>{
 const read=async file=>(await import('node:fs/promises')).readFile(new URL('../'+file,import.meta.url),'utf8');
 for(const file of ['document-system.js','api/send-document.js','lib/documents.js','proposal-portal.js','lib/v2-connections.js']){
  assert.doesNotMatch(await read(file),/quoteTax|quoteReserve|office-report|fieldops_(?:quote_costs|estimated_payments|reserve_plans|book_matches)/);
 }
 const workspace=await read('fieldops-v2-workspace.html');
 assert.match(workspace,/id="quoteTax" class="panel no-print" hidden><\/section><div id="document"/);
 assert.match(await read('api/documents.js'),/if\(!await authorized\(req\)\).*return await fieldTools\(req,res\)/);
});
