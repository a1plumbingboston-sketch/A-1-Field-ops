export const accounts=['Bank','Cash','Business card','Square clearing','Undeposited checks'];
export const categories=['Materials','Fuel','Payroll','Insurance','Vehicle','Tools','Software','Rent','Marketing','Interest','Fees','Other'];
export const kinds={expense:'Operating expense',loan_received:'Loan proceeds',loan_principal:'Loan principal',owner_contribution:'Owner contribution',owner_draw:'Owner distribution',asset_purchase:'Asset purchase',tax_payment:'Tax payment',transfer:'Account transfer'};
export const day=x=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
const cents=n=>{if(n==null||!Number.isSafeInteger(Math.round(Number(n)*100)))throw Error('Invalid financial record. Review the source amount.');return Math.round(Number(n)*100)};
const map=rows=>new Map(rows.map(r=>[r.id,r]));
const active=i=>i&&!['void','draft','cancelled','canceled'].includes(i.status);
const moneyAccount=p=>p.processor==='square'||p.method==='square'?'Square clearing':p.method==='cash'?'Cash':p.method==='check'?'Undeposited checks':'Bank';
export function build(s,start,end,today){
 const invoices=map(s.invoices),customers=map(s.customers),jobs=map(s.jobs),matches=new Map(s.fieldops_book_matches.map(m=>[m.source+':'+m.source_id,m]));
 const jobNames=s.jobs.map(j=>({id:j.id,title:j.title||j.id})),checks=[],lines=[],events=[],bills=[],paid=new Map(),costs={},work=new Map(),activity={};
 const review={open:0,late:0,quotes:0,newLeads:0,unbilled:0,drafts:0,outstanding:0,lateBills:0};
 const totals={receipts:0,tax:0,sales:0,expenses:0,profit:0,cash:0,unallocated:0,matched:0};
 const inRange=d=>d>=start&&d<=end;
 function attention(group,title,detail,amount=null){checks.push({group,title,detail,amount})}
 function post(event,debit,credit,amount){
  if(!amount)return;
  if(amount<0)[debit,credit]=[credit,debit];
  lines.push({...event,debit,credit,amount:Math.abs(amount)});
  for(const [account,n] of [[debit,Math.abs(amount)],[credit,-Math.abs(amount)]]){
   activity[account]=(activity[account]||0)+n;
   if(accounts.includes(account)&&account!=='Business card')totals.cash+=n;
  }
 }
 function register(e){
  const match=matches.get(e.source+':'+e.id);
  if(match&&Number(match.amount_cents)===e.amount){
   e.statement=match.statement_date;e.matchRef=match.reference;totals.matched++;
  }else if(match)attention('Verify',e.label,'Amount changed after matching. Undo the old match.',e.amount);
  e.hasMatch=!!match;
  events.push(e);
 }
 function track(id,field,n){
  if(!id)return;
  if(!work.has(id))work.set(id,{id,title:jobs.get(id)?.title||id,sales:0,cost:0});
  work.get(id)[field]+=n;
 }
 for(const p of [...s.payments].sort((a,b)=>String(a.paid_at).localeCompare(String(b.paid_at))||a.id.localeCompare(b.id))){
  if(!['paid','completed','succeeded'].includes(p.status))continue;
  const i=invoices.get(p.invoice_id),amount=cents(p.amount),prior=paid.get(p.invoice_id)||0;
  if(!p.paid_at||day(p.paid_at)>today){attention('Verify','Payment '+p.id.slice(0,8),'Missing or future payment date. Excluded.',amount);continue}
  paid.set(p.invoice_id,prior+amount);
  const date=day(p.paid_at);if(!inRange(date))continue;
  const label='Invoice '+(i?.invoice_number||p.invoice_id||'unassigned')+' · '+(customers.get(i?.customer_id)?.name||'Unassigned');
  const account=moneyAccount(p),e={source:'payment',id:p.id,date,label,account,amount,job:i?.job_id,notes:p.method||'Payment',reference:i?.invoice_number||''};
  register(e);totals.receipts+=amount;
  const gross=active(i)?cents(i.total):0,tax=cents(i?.tax??0),credit=cents(i?.credit_amount??0);
  const net=gross-credit;
  const valid=net>0&&tax>=0&&tax<=gross;
  const cap=n=>valid?Math.max(0,Math.min(net,n)):0;
  const accepted=cap(prior+amount)-cap(prior);
  const taxAt=n=>valid?Math.round(cap(n)/gross*tax):0;
  const taxPart=taxAt(prior+amount)-taxAt(prior);
  if(amount!==accepted){
   attention('Verify',label,'Unapplied payment or refund. Check invoice and credits.',amount-accepted);
   totals.unallocated+=amount-accepted;post(e,account,'Unapplied payments',amount-accepted);
  }
  if(tax&&credit)attention('Verify',label,'Confirm the tax allocation on the credited invoice.');
  e.invoice=i?.id;e.sales=accepted-taxPart;
  totals.tax+=taxPart;totals.sales+=accepted-taxPart;
  track(i?.job_id,'sales',accepted-taxPart);
  post(e,account,'Service revenue',accepted-taxPart);post(e,account,'Sales tax payable',taxPart);
 }
 const billed=new Set();
 for(const i of s.invoices){
  const label='Invoice '+(i.invoice_number||i.id)+' · '+(customers.get(i.customer_id)?.name||'Unknown client');
  if(i.status==='draft'){review.drafts++;attention('Invoice',label,'Review draft before issuing.',cents(i.total));continue}
  if(!active(i))continue;
  if(i.job_id)billed.add(i.job_id);
  const recorded=paid.get(i.id)||0,open=cents(i.total)-cents(i.credit_amount??0)-recorded;
  if((i.amount_paid!=null&&cents(i.amount_paid)!==recorded)||(i.status==='paid'&&open!==0)||open<0){
   attention('Verify',label,'Balance mismatch. Excluded from collection targets.',open);continue;
  }
  if(open>0&&i.archived_at){attention('Verify',label,'Archived with a balance. Verify before collecting.',open);continue}
  if(open>0){
   const due=i.due_at?(i.due_at.length===10?i.due_at:day(i.due_at)):null;
   const late=due&&due<today;
   review.open+=open;if(late)review.late+=open;
   attention(late?'Overdue':'Collect',label,due?'Due '+due:'No due date set',open);
  }
 }
 for(const j of s.jobs)if(j.status==='completed'&&!j.archived_at&&!billed.has(j.id)){
  review.unbilled++;attention('Invoice',j.title||j.id,'Completed job without an issued invoice.');
 }
 for(const q of s.estimates)if(!q.archived_at&&['sent','viewed'].includes(q.status)){
  review.quotes+=cents(q.total);attention('Follow up','Estimate '+(q.estimate_number||q.id)+' · '+(customers.get(q.customer_id)?.name||'Client'),'Awaiting customer decision',cents(q.total));
 }
 for(const l of s.leads)if(l.status==='new'&&!/^A1 QA (Photo|Video) 14DEC26$/.test(l.name)){
  review.newLeads++;attention('Follow up',l.name||'New lead','New lead · '+day(l.created_at));
 }
 for(const r of [...s.fieldops_finance_entries,...s.fieldops_book_transfers.map(t=>({...t,kind:'transfer',status:'paid'}))]){
  const transfer=r.kind==='transfer',source=transfer?'transfer':'entry',amount=cents(r.amount),date=r.entry_date;
  const account=r.book_account||r.from_account||'Unclassified funds';
  const label=transfer?r.from_account+' → '+r.to_account:r.payee;
  const e={source,id:r.id,date,amount,label,account,notes:r.notes,reference:r.book_reference,job:r.book_job_id,kind:r.kind,category:r.category,due:r.bill_due_on};
  if(r.voided_at){if(inRange(date))events.push({...e,voided:r.voided_at,reason:r.void_reason});continue}
  if(r.status==='due'){
   bills.push(e);review.outstanding+=amount;if(date<today)review.lateBills+=amount;
   attention(date<today?'Overdue':'Bills',label,'Bill due '+date,amount);continue;
  }
  if(!inRange(date)||r.status!=='paid')continue;
  register(e);
  if(!transfer&&!r.book_account)attention('Verify',label,'Historical entry has no payment account.',amount);
  if(transfer){post(e,r.to_account,r.from_account,amount);continue}
  if(r.kind==='expense'){
   costs[r.category]=(costs[r.category]||0)+amount;totals.expenses+=amount;track(r.book_job_id,'cost',amount);
   post(e,'Expense / '+r.category,account,amount);
  }else{
   const other={owner_contribution:'Owner capital',owner_draw:'Owner distributions',asset_purchase:'Fixed assets',loan_received:'Loan payable',loan_principal:'Loan payable',tax_payment:'Tax payments for review'}[r.kind];
   if(!other)throw Error('Unrecognized transaction type.');
   if(r.kind==='tax_payment')attention('Verify',label,'Assign tax payment to the correct liability with your bookkeeper.',amount);
   if(['owner_contribution','loan_received'].includes(r.kind))post(e,account,other,amount);else post(e,other,account,amount);
  }
 }
 for(const j of work.values()){
  const materials=s.job_materials.filter(m=>m.job_id===j.id);
  if(j.sales&&!j.cost)attention('Costs',j.title,materials.length?'Check paid costs. Material logs are not booked expenses.':'No paid direct costs linked for this period.');
 }
 if(totals.receipts>0&&!totals.expenses)attention('Verify','No expenses recorded','Enter costs before treating receipts as profit.');
 if(Object.values(activity).reduce((a,b)=>a+b,0)!==0||Object.values(activity).some(n=>!Number.isSafeInteger(n)))throw Error('Journal does not balance.');
 totals.profit=totals.sales-totals.expenses;
 const order=['Verify','Overdue','Invoice','Collect','Bills','Costs','Follow up'];
 checks.sort((a,b)=>order.indexOf(a.group)-order.indexOf(b.group)||(b.amount||0)-(a.amount||0));
 events.sort((a,b)=>b.date.localeCompare(a.date));bills.sort((a,b)=>a.date.localeCompare(b.date));
 return {start,end,today,totals,review,checks,lines,activity,events,bills,costs,work:[...work.values()],jobNames,checked:new Date().toISOString()};
}
// Rates use basis points. Targets are annual dollars converted to cents, net of withholding.
export function reserve(plan,payments,profit){
 return ['Federal','Massachusetts'].map(authority=>{
  const prefix=authority==='Federal'?'federal':'ma',rate=plan[prefix+'_rate']??null,target=plan[prefix+'_target']??null;
  const paid=payments.filter(p=>p.authority===authority&&!p.voided_at).reduce((n,p)=>n+Number(p.cents),0);
  const estimate=rate===null?null:Math.round(Math.max(0,profit)*rate/10000);
  const goal=target??estimate;
  return {authority,rate,target,paid,estimate,left:goal===null?null:Math.max(0,goal-paid),extra:goal===null?0:Math.max(0,paid-goal)};
 });
}
export function rates(plan,year){
 return {federal_rate:year===2026?2400:null,ma_rate:year===2026?500:null,...plan};
}
export function quoteReserve(total,tax,credits,cost,plan,paid=0){
 const gross=cents(total),net=Math.max(0,gross-cents(credits||0));
 const base=gross?Math.round(net*(gross-cents(tax||0))/gross):0;
 const profit=base-cost.materials-cost.labor-cost.overhead;
 const parts=reserve(plan,[],profit);
 const hold=parts.some(x=>x.estimate==null)?null:parts.reduce((n,x)=>n+x.estimate,0);
 return {base,profit,parts,hold,paid:hold===null?null:net?Math.round(hold*Math.min(1,Math.max(0,cents(paid)/net))):0};
}
