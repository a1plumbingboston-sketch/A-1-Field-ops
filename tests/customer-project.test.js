import test from 'node:test';
import assert from 'node:assert/strict';
import {publicSession,customerProject} from '../lib/customer-project.js';

const id='11111111-1111-1111-1111-111111111111';
const session={kind:'estimate',source_id:id,signed_at:'2026-12-11T12:00:00Z',token:'secret',signed_pdf:'secret',snapshot:{html:'<article>Quote</article>',doc:{customer_id:id,job_id:id,total:500,estimator_context:{cost:100}},customer:{name:'Test',private_note:'secret'},job:{address:'Test',internal_notes:'secret'}}};
test('public session projects allowlisted fields only',()=>{
 const p=publicSession(session);
 assert.equal(p.snapshot.doc.total,500);
 assert.equal(p.snapshot.html,'<article>Quote</article>');
 assert.equal(p.token,undefined);assert.equal(p.signed_pdf,undefined);
 assert.equal(p.snapshot.doc.estimator_context,undefined);
 assert.equal(p.snapshot.customer.private_note,undefined);
 assert.equal(p.snapshot.job.internal_notes,undefined);
});
test('unaccepted quote cannot read live job or financial data',async()=>{
 const p=await customerProject({...session,signed_at:null},()=>{assert.fail('unexpected DB call');});
 assert.equal(p.agreement,'awaiting_signature');
 assert.equal(p.job,null);assert.equal(p.payment,null);
});
test('signed estimate only queries its own customer and linked invoice',async()=>{
 const queries=[];
 const p=await customerProject(session,async q=>{
 queries.push(q);
 if(q.startsWith('jobs?'))return [{status:'scheduled',scheduled_at:'2026-12-15T12:00:00Z'}];
 if(q.startsWith('fieldops_change_orders?'))return [];
 if(q.startsWith('invoices?'))return [{id,status:'sent',total:500,credit_amount:0,amount_paid:200}];
 if(q.startsWith('payments?'))return [{status:'paid',amount:200}];
 assert.fail(q);
 });
 assert.equal(p.job.status,'scheduled');assert.equal(p.payment.balance,300);
 assert.ok(queries[0].includes('customer_id=eq.'+id));
 assert.ok(queries[2].includes('estimate_id=eq.'+id+'&customer_id=eq.'+id));
});
test('does not publish a misleading payment total after approved changes',async()=>{
 const p=await customerProject(session,async q=>{
 if(q.startsWith('jobs?'))return [];
 if(q.startsWith('fieldops_change_orders?'))return [{change_order_number:1,title:'Extra work',total:'25.00'}];
 if(q.startsWith('invoices?'))return [{id,status:'paid',total:500,amount_paid:500}];
 assert.fail(q);
 });
 assert.equal(p.approved_changes[0].amount,25);assert.equal(p.payment,null);
});
test('database failure returns unknown rather than paid',async()=>{
 const p=await customerProject(session,async()=>{throw Error('database offline');});
 assert.equal(p.data_unavailable,true);assert.equal(p.payment,null);
});
