import '../document-system.js';
// Public project summary. Never return raw database rows, internal notes, or other customer tokens.
import {db,uuid} from './db.js';
import {summarizePayment} from './customer-payment-status.js';
const states={new:'Awaiting scheduling',scheduled:'Scheduled',in_progress:'Work in progress',completed:'Work completed',cancelled:'Cancelled'};
const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>obj?.[k]!==undefined).map(k=>[k,obj[k]]));
export function publicSession(s){
 const snap=s.snapshot||{};
 return {...pick(s,['kind','signed_at','customer_name','signature_data','exceptions','expires_at']),
 snapshot:{...pick(snap,['html','css','logo','kind']),doc:pick(snap.doc,['title','estimate_number','invoice_number','change_order_number','id','total','valid_until','created_at']),customer:pick(snap.customer,['name','address','city','state','zip']),job:pick(snap.job,['address'])}};
}
export async function customerProject(s,query=db){
 if(s.kind!=='estimate')return null;
 const doc=s.snapshot?.doc||{},customerId=doc.customer_id,jobId=doc.job_id;
 const result={agreement:s.signed_at?'signed':'awaiting_signature',job:null,payment:null,approved_changes:[]};
 // Pending estimates must not reveal subsequent operational or billing data.
 if(!s.signed_at||!uuid(s.source_id)||!uuid(customerId))return result;
 try{
  if(uuid(jobId)){
   const [job]=await query('jobs?id=eq.'+jobId+'&customer_id=eq.'+customerId+'&select=id,status,scheduled_at&limit=1');
   if(job&&states[job.status])result.job={status:job.status,label:states[job.status],scheduled_at:['scheduled','in_progress'].includes(job.status)?job.scheduled_at:null};
  }
  const changes=await query('fieldops_change_orders?parent_kind=eq.estimate&parent_id=eq.'+s.source_id+'&customer_id=eq.'+customerId+'&status=eq.approved&select=change_order_number,title,total&order=created_at.asc&limit=100');
  result.approved_changes=changes.map(c=>({number:c.change_order_number,title:globalThis.A1Documents.containsPrivateCharge(c.title)?'Approved change':String(c.title||'Approved change'),amount:Number(c.total)})).filter(c=>Number.isFinite(c.amount));
  const invoices=await query('invoices?estimate_id=eq.'+s.source_id+'&customer_id=eq.'+customerId+'&select=id,status,total,credit_amount,amount_paid&limit=2');
  // More than one invoice or separate change-order invoices require manual reconciliation.
  if(invoices.length===1&&result.approved_changes.length===0&&uuid(invoices[0].id)){
   const rows=await query('payments?invoice_id=eq.'+invoices[0].id+'&select=amount,status&limit=501');
   if(rows.length<=500)result.payment=summarizePayment(invoices[0],rows);
  }
 }catch{result.data_unavailable=true;}
 return result;
}
