import {db,uuid,clean} from './db.js';
import {accounts,categories,kinds,day,build} from '../office-report.js';
const check=(ok,message='Check your entry.')=>{if(!ok)throw Error(message)};
const date=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const spec={
 invoices:'id,invoice_number,job_id,customer_id,status,total,tax,credit_amount,amount_paid,due_at,created_at,archived_at',
 estimates:'id,estimate_number,customer_id,status,total,valid_until,created_at,archived_at',
 payments:'id,amount,invoice_id,paid_at,method,status,processor',
 jobs:'id,title,customer_id,status,archived_at',customers:'id,name',
 leads:'id,name,created_at,status',job_materials:'id,job_id,unit_cost,quantity',
 fieldops_finance_entries:'*',fieldops_book_transfers:'*',fieldops_book_matches:'*'
};
async function read(table){
 const rows=[],order=table==='fieldops_book_matches'?'source,source_id':'id';
 for(;;){
  const part=await db(table+'?select='+spec[table]+'&order='+order+'&limit=500&offset='+rows.length);
  check(Array.isArray(part),'Could not read the full journal.');
  rows.push(...part);
  if(part.length<500)return [table,rows];
  check(rows.length<50000,'Too many records. No partial totals shown.');
 }
}
const tables={entry:'fieldops_finance_entries',payment:'payments',transfer:'fieldops_book_transfers'};
async function insertOnce(table,row){
 try{await db(table,{method:'POST',body:row})}
 catch(e){
  const [existing]=await db(table+'?id=eq.'+row.id);
  if(!existing||existing.voided_at||!Object.keys(row).every(k=>String(row[k])===String(existing[k])))throw e;
 }
 return {saved:true};
}
const optionalCents=str=>{
 if(str==null||str==='')return null;
 check(/^\d{1,9}(\.\d{1,2})?$/.test(String(str)),'Use up to two decimal places.');
 return Math.round(Number(str)*100);
};
async function taxes(b,now){
 const tax_year=Number(b.year);
 check(Number.isInteger(tax_year)&&tax_year>=2020&&tax_year<=Number(now.slice(0,4)));
 const path='fieldops_reserve_plans?tax_year=eq.'+tax_year;
 if(b.op==='office-tax-plan'){
  const r={tax_year,updated_at:new Date().toISOString()};
  for(const k of ['federal_rate','ma_rate','federal_target','ma_target'])r[k]=optionalCents(b[k]);
  check((r.federal_rate||0)+(r.ma_rate||0)<=10000,'Combined reserve cannot exceed 100%.');
  const exists=(await db(path)).length;
  await db(exists?path:'fieldops_reserve_plans',{method:exists?'PATCH':'POST',body:r});return {saved:true};
 }
 if(b.op==='office-tax-paid'){
  const cents=optionalCents(b.amount),reference=clean(b.reference,120);
  check(uuid(b.id)&&date(b.date)&&b.date<=now&&Number(b.date.slice(0,4))>=tax_year&&reference&&cents>0&&['Federal','Massachusetts'].includes(b.authority),'Verify payment date, amount and confirmation.');
  return insertOnce('fieldops_estimated_payments',{id:b.id,tax_year,authority:b.authority,paid_on:b.date,cents,reference});
 }
 if(b.op==='office-tax-void'){
  check(uuid(b.id)&&clean(b.reason,300));
  const rows=await db('fieldops_estimated_payments?tax_year=eq.'+tax_year+'&id=eq.'+b.id+'&voided_at=is.null',{method:'PATCH',body:{voided_at:new Date().toISOString(),void_reason:clean(b.reason,300)}});
  check(rows.length===1);return {saved:true};
 }
 check(b.op==='office-tax-read');
 const [plans,payments]=await Promise.all([db(path),db('fieldops_estimated_payments?tax_year=eq.'+tax_year+'&order=paid_on.desc&limit=1000')]);
 check(payments.length<1000,'Too many payments to calculate reliably.');
 return {plan:plans[0]||{},payments};
}

async function quoteCosts(b){
 const {kind,id}=b;
 check(['estimate','invoice'].includes(kind)&&uuid(id));
 const [doc]=await db(kind+'s?id=eq.'+id+'&select=id,total,tax,job_id,'+(kind==='estimate'?'estimator_context':'estimate_id,credit_amount'));
 check(doc,'Document unavailable.');
 const path='fieldops_quote_costs?doc_kind=eq.'+kind+'&doc_id=eq.'+id;
 const [saved]=await db(path);
 if(b.op==='office-cost-save'){
  const row={doc_kind:kind,doc_id:id,updated_at:new Date().toISOString()};
  for(const k of ['materials','labor','overhead']){row[k]=optionalCents(b[k]);check(row[k]!==null,'Enter costs or zero.')}
  await db(saved?path:'fieldops_quote_costs',{method:saved?'PATCH':'POST',body:row});return {saved:true};
 }
 if(saved)return {cost:saved,origin:'Saved office costs'};
 let estimate=kind==='estimate'?doc:null;
 if(kind==='invoice'&&doc.estimate_id){
  [estimate]=await db('estimates?id=eq.'+doc.estimate_id+'&select=id,total,tax,estimator_context');
  if(estimate){
   const [base]=await db('fieldops_quote_costs?doc_kind=eq.estimate&doc_id=eq.'+estimate.id);
   if(base){
    const price=Number(estimate.total)-Number(estimate.tax);
    const share=price>0?Math.min(1,Math.max(0,(Number(doc.total)-Number(doc.tax)-Number(doc.credit_amount))/price)):1;
    return {cost:Object.fromEntries(['materials','labor','overhead'].map(k=>[k,Math.round(base[k]*share)])),origin:'Linked quote costs scaled to invoice value. Verify before using.'};
   }
  }
 }
 const raw=estimate?.estimator_context?.fields?.estMaterialCost;
 const purchase=Number(raw);
 const price=Number(estimate?.total)-Number(estimate?.tax);
 const share=kind==='invoice'&&price>0?Math.min(1,Math.max(0,(Number(doc.total)-Number(doc.tax)-Number(doc.credit_amount))/price)):1;
 if(raw!==''&&raw!=null&&Number.isFinite(purchase)&&purchase>0)return {cost:{materials:Math.round(purchase*100*share)},origin:'Estimated material purchase cost from the quote. Check other costs.'};
 return {cost:{},origin:'No purchase cost found. Enter costs below for a more precise reserve.'};
}
export async function officeBooks(b){
 const now=day(new Date());
 if(b.op==="office-cost-read"||b.op==="office-cost-save")return quoteCosts(b);
 if(b.op.startsWith('office-tax-'))return taxes(b,now);
 if(b.op==='office-report'){
  check(date(b.start)&&date(b.end)&&b.start<=b.end&&b.end<=now,'Select a valid period through today.');
  const snapshot=Object.fromEntries(await Promise.all(Object.keys(spec).map(read)));
  return build(snapshot,b.start,b.end,now);
 }
 check(uuid(b.id),'Missing record reference.');
 const id=b.id;
 if(b.op==='office-add'){
  const {kind,category,entry_date,status,account,target}=b;
  check(date(entry_date)&&['paid','due'].includes(status)&& (status==='due'||entry_date<=now),'Choose a valid transaction date.');
  check(accounts.includes(account)&&Object.hasOwn(kinds,kind));
  check(/^\d{1,9}(\.\d{1,2})?$/.test(String(b.amount))&&Number(b.amount)>0,'Enter a positive amount with up to two decimals.');
  const amount=Number(b.amount),notes=clean(b.notes,1000);
  check(notes,'Add a business purpose.');
  if(kind==='transfer'){
   check(status==='paid'&&accounts.includes(target)&&target!==account);
   return insertOnce(tables.transfer,{id,entry_date,amount,notes,from_account:account,to_account:target});
  }
  const payee=clean(b.payee,160);
  check(payee&&categories.includes(category)&& (status==='paid'||kind==='expense'));
  check(!b.job||uuid(b.job));
  return insertOnce(tables.entry,{id,entry_date,kind,category:kind==='expense'?category:'Other',payee,amount,status,notes,
   book_reference:clean(b.reference,120)||null,book_job_id:kind==='expense'&&b.job||null,book_account:account,bill_due_on:status==='due'?entry_date:null});
 }
 check(Object.hasOwn(tables,b.source));
 const table=tables[b.source],path=table+'?id=eq.'+id;
 const [record]=await db(path);
 check(record&&!record.voided_at,'Record changed. Refresh and retry.');
 if(b.op==='office-pay'){
  check(b.source==='entry'&&record.status==='due'&&date(b.date)&&b.date<=now&&accounts.includes(b.account));
  const rows=await db(path+'&status=eq.due&voided_at=is.null',{method:'PATCH',body:{status:'paid',entry_date:b.date,bill_due_on:record.bill_due_on||record.entry_date,book_account:b.account}});
  check(rows.length===1,'Bill changed. Refresh to verify.');return {saved:true};
 }
 if(b.op==='office-void'){
  check(b.source!=='payment'&&clean(b.reason,300),'Use a correction reason. Customer payments must be corrected at their source.');
  const rows=await db(path+'&voided_at=is.null',{method:'PATCH',body:{voided_at:new Date().toISOString(),void_reason:clean(b.reason,300)}});
  check(rows.length===1);return {saved:true};
 }
 const target='fieldops_book_matches';
 if(b.op==='office-unmatch'){
  await db(target+'?source=eq.'+b.source+'&source_id=eq.'+id,{method:'DELETE'});return {saved:true};
 }
 if(b.op==='office-match'){
  const amount_cents=Math.round(Number(record.amount)*100);
  check(b.source==='transfer'||['paid','succeeded','completed'].includes(record.status));
  check(amount_cents===b.cents&&date(b.date)&&b.date<=now&&clean(b.reference,120),'Verify statement amount, date and reference.');
  await db(target,{method:'POST',body:{source:b.source,source_id:id,amount_cents,statement_date:b.date,reference:clean(b.reference,120)}});
  return {saved:true};
 }
 throw Error('Unknown bookkeeping request.');
}
