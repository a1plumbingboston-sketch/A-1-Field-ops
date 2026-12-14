import {reserve,rates,quoteReserve,accounts,categories,kinds,day} from './office-report.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd=c=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const option=(value,label=value)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
const opts=a=>a.map(x=>option(x)).join('');
const button=(id,label,primary=false)=>'<button type="button" data-act="'+id+'" class="'+(primary?'primary':'secondary')+'">'+label+'</button>';
const stat=(label,c)=>'<div><small>'+esc(label)+'</small><strong>'+usd(c)+'</strong></div>';
const line=(label,n)=>'<div class="bline"><span>'+esc(label)+'</span><b>'+usd(n)+'</b></div>';
const panel=(title,body)=>'<section class="panel"><h2>'+esc(title)+'</h2>'+body+'</section>';
const amount=c=>c==null?'':'<strong>'+usd(c)+'</strong>';
const empty=s=>'<p class="muted">'+esc(s)+'</p>';
const dateField=(s,v,max)=>'<label class="field">'+s+'<input name="date" type="date" required value="'+v+'" max="'+max+'"></label>';
export function csv(rows){
 return '\uFEFF'+rows.map(row=>row.map(v=>{
  const s=String(v??'');return '"'+(typeof v==='string'&&/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
 }).join(',')).join('\r\n');
}
function exportFile(d,type){
 const rows=type==='journal'?[['Date','Source','Source ID','Description','Debit','Credit','Amount USD','Job ID','Reference','Purpose','Statement date','Statement reference'],...d.lines.map(r=>[r.date,r.source,r.id,r.label,r.debit,r.credit,(r.amount/100).toFixed(2),r.job,r.reference,r.notes,r.statement,r.matchRef])]:
 [['Date','Source','Source ID','Type','Category','Payee or invoice','Amount USD','Status','Account','Job ID','Purpose','Reference','Bill due','Statement date','Statement reference','Void date','Void reason'],...[...d.events,...d.bills].map(r=>[r.date,r.source,r.id,r.kind||'Customer payment',r.category,r.label,Number((r.amount/100).toFixed(2)),r.voided?'Voided':d.bills.includes(r)?'Open bill':r.statement?'Matched':'Unmatched',r.account,r.job,r.notes,r.reference,r.due,r.statement,r.matchRef,r.voided,r.reason])];
 const a=document.createElement('a');a.download='A1-'+type+'-'+d.start+'-'+d.end+'.csv';a.href=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
export function mount({tool,selection}){
 const $=id=>document.getElementById(id),root=$('office'),status=$('bookStatus'),area=$('bookBody'),nav=$('officeNav'),editor=$('bookEditor');
 let tab='clients',d=null,version=0,busy=false,filter='All',period='ytd';
 const notify=t=>status.textContent=t;
 function range(){
  const now=day(new Date()),year=Number(now.slice(0,4)),month=now.slice(0,7);
  const prev=new Date(Date.parse(month+'-01')-86400000).toISOString().slice(0,10);
  return ({ytd:[year+'-01-01',now],month:[month+'-01',now],previous:[prev.slice(0,7)+'-01',prev],last:[(year-1)+'-01-01',(year-1)+'-12-31'],custom:[$('bookStart').value,$('bookEnd').value]})[period];
 }
 let taxYear=Number(day(new Date()).slice(0,4)),quoteVersion=0;
 const moneyInput=(name,label,v,required=false)=>'<label class="field">'+label+'<input type="number" min="0" step="0.01" inputmode="decimal" name="'+name+'" '+(required?'required ':'')+'value="'+(v==null?'':(v/100).toFixed(2))+'"></label>';
 function taxScreen(){
  const {plan,payments}=d.tax,settings=rates(plan,taxYear),parts=reserve(settings,payments,d.totals.profit);
  const current=Number(day(new Date()).slice(0,4));
  const item=(x)=>panel(x.authority,
   (x.estimate==null?empty('Set a reserve rate to estimate.'):line('Reserve on recorded profit',x.estimate))+
   (x.target==null?'':line('Annual target after withholding',x.target))+
   line('Estimated payments recorded',x.paid)+(x.left==null?'':line(x.target==null?'Still to reserve':'Remaining annual target',x.left))+
   (x.extra?line('Paid above plan',x.extra):''));
  area.innerHTML='<label class="field">Tax year<select id="taxYear">'+Array.from({length:current-2019},(_,i)=>option(current-i)).join('')+'</select></label>'+
   '<section class="bhero"><small>OWNER TAX PLAN · '+taxYear+'</small><h2>'+usd(d.totals.profit)+'</h2><p>Operating result before owner income taxes. Unpaid quotes are excluded.</p></section>'+
   empty('Planning only. Your S-corp profit, payroll, deductions, withholding and credits can change the amount due. These entries never initiate a payment or change customer prices.')+
   (d.totals.receipts&&!d.totals.expenses?empty('No expenses recorded. Enter costs before relying on this estimate.'):'')+
   parts.map(item).join('')+
   panel('Reserve settings',empty('Percentages apply to positive profit. An optional annual target replaces the percentage goal here. Enter it after withholding and credits, before estimated payments. Quotes still use the percentages.')+
   (taxYear===2026?empty('Starting assumptions for 2026: 24% federal and 5% Massachusetts. Check your marginal rates and ownership share before relying on this plan. Regular fourth installment deadline: January 15, 2027.'):'')+
   '<form id="planForm"><div class="bgrid">'+moneyInput('federal_rate','Federal %',settings.federal_rate,true)+moneyInput('ma_rate','MA %',settings.ma_rate,true)+moneyInput('federal_target','Federal target ($)',settings.federal_target)+moneyInput('ma_target','MA target ($)',settings.ma_target)+'</div><button class="primary">Save plan</button><p role="status"></p></form><div class="toolbar"><a class="secondary" href="https://www.irs.gov/businesses/small-businesses-self-employed/estimated-taxes" target="_blank" rel="noopener">IRS guidance ↗</a><a class="secondary" href="https://www.mass.gov/info-details/estimated-tax-payments" target="_blank" rel="noopener">Massachusetts ↗</a></div>')+
   panel('Personal estimated payments',empty('Record only payments you already made for this tax year. These are separate from business expenses. If business funds were used, review the owner transaction separately.')+
   button('tax-paid','Record estimated payment',true)+payments.map((p,i)=>'<article class="bitem"><div><h3>'+esc(p.authority)+'</h3><p>'+esc(p.paid_on)+' · '+esc(p.reference)+'</p>'+(p.voided_at?empty('Voided · '+p.void_reason):button('tax-void:t'+i,'Void record'))+'</div>'+amount(p.cents)+'</article>').join(''));
  $('taxYear').value=taxYear;
  $('planForm').onsubmit=async ev=>{
   ev.preventDefault();if(busy)return;busy=true;const f=ev.target,seq=version;
   f.querySelector('button').disabled=true;
   try{await tool('office-tax-plan',{...Object.fromEntries(new FormData(f)),year:taxYear});if(seq===version)await load('Plan saved.')}
   catch(e){f.querySelector('[role=status]').textContent=e.message;f.querySelector('button').disabled=false}
   finally{busy=false}
  };
 }
 async function updateQuote(){
  const out=$('quoteTax'),n=++quoteVersion;out.replaceChildren();out.hidden=true;
  if(tab!=='clients'||$('workspace').hidden)return;
  const info=selection();if(!info)return;
  const {kind,id,v}=info,year=Number(day(new Date()).slice(0,4));
  out.hidden=false;out.innerHTML='<button type="button" class="secondary full">Private · Review costs and tax reserve</button>';
  out.querySelector('button').onclick=async()=>{
  if(n!==quoteVersion)return;
  out.innerHTML=empty('Checking job costs…');
  try{
   const [data,tax]=await Promise.all([tool('office-cost-read',{kind,id}),tool('office-tax-read',{year})]);if(n!==quoteVersion)return;
   const plan=rates(tax.plan,year),c=data.cost;
   out.innerHTML='<span class="eyebrow">OFFICE ONLY · '+year+'</span><h2>Estimated tax reserve</h2><div id="quoteResult"></div><details><summary>Review costs and assumptions</summary><p>'+esc(data.origin)+'</p><form id="costForm">'+moneyInput('materials','Materials at cost ($)',c.materials??0,true)+moneyInput('labor','Paid labor and payroll costs ($)',c.labor??0,true)+moneyInput('overhead','Other costs and allocated overhead ($)',c.overhead??0,true)+'<button class="secondary">Save private costs</button><p role="status"></p></form>'+empty('Use actual costs, not your hourly selling rate or owner distributions. Enter each cost once. Planning costs do not post to your books. The owner estimate excludes payroll taxes, entity taxes, credits and deductions. Adjust rates under Tax plan.')+'</details>';
   out.insertAdjacentHTML('afterbegin','<button type="button" class="secondary" id="hideReserve">Hide private figures</button>');
   $('hideReserve').onclick=updateQuote;
   const f=$('costForm');
   const calculate=()=>{
    if(!f.checkValidity()){$('quoteResult').textContent='Check cost amounts.';return}
    const cost=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,Math.round(Number(v)*100)]));
    const q=quoteReserve(v.total,v.d.tax,v.credits,cost,plan,v.paid);
    $('quoteResult').innerHTML=line('Price excluding sales tax',q.base)+line('Estimated profit',q.profit)+
     (q.hold===null?empty('Set this year’s rates in Tax plan.'):q.parts.map(p=>line(p.authority+' · '+p.rate/100+'%',p.estimate)).join('')+line('Set aside at full payment',q.hold)+line('After reserve',q.profit-q.hold)+(kind==='invoice'?line('Reserve on payments in this invoice snapshot',q.paid):''))+
     empty(Object.values(cost).every(x=>x===0)?'No costs entered. This assumes the entire pretax price is profit.':'Check materials, labor and overhead. Only entered costs are included.');
   };
   f.oninput=()=>{calculate();f.querySelector('p').textContent='Preview · unsaved costs'};calculate();
   f.onsubmit=async e=>{
    e.preventDefault();const btn=f.querySelector('button');btn.disabled=true;
    const values=Object.fromEntries(new FormData(f));for(const el of f.elements)el.disabled=true;
    try{await tool('office-cost-save',{kind,id,...values});f.querySelector('p').textContent='Saved for this document.'}
    catch(err){f.querySelector('p').textContent=err.message}
    finally{for(const el of f.elements)el.disabled=false}
   };
  }catch(e){if(n===quoteVersion)out.textContent='Reserve unavailable. '+e.message}
  };
 }
 document.addEventListener('office-document',updateQuote);

 function close(){editor.replaceChildren();editor.hidden=true;area.hidden=false;nav.hidden=false;$('periodControls').hidden=tab==='tax'}
 function switchTo(next){
  tab=next;filter='All';close();version++;area.replaceChildren();d=null;notify('');
  $('clientOffice').hidden=next!=='clients';root.hidden=next==='clients';
  for(const b of nav.querySelectorAll('[data-office]'))b.setAttribute('aria-pressed',String(b.dataset.office===next));
  $('periodControls').hidden=next==='tax';
  if(next!=='clients'){quoteVersion++;$('quoteTax').replaceChildren();load()}else updateQuote();
 }
 async function load(message=''){
  const v=++version,[start,end]=tab==='tax'?[taxYear+'-01-01',[day(new Date()),taxYear+'-12-31'].sort()[0]]:range();d=null;area.replaceChildren();notify(message+' Loading records…');
  try{
   const data=await tool('office-report',{start,end});if(v!==version)return;
   if(tab==='tax')data.tax=await tool('office-tax-read',{year:taxYear});if(v!==version)return;
   d=data;render();notify(message+' Checked '+new Date(d.checked).toLocaleTimeString()+' · '+d.start+' to '+d.end);
  }catch(e){if(v===version){d=null;notify(message+' '+e.message+' Refresh to retry.');}}
 }
 const entryRow=(r,i,bill=false)=>{
  const title=r.kind==='expense'?r.category:r.kind?kinds[r.kind]:'Payment';
  const id=(bill?'b':'e')+i;
  return '<article class="bitem"><div><small>'+esc(r.date)+' · '+esc(title)+' · '+esc(r.account)+'</small><h3>'+esc(r.label)+'</h3><p>'+esc(r.notes)+' '+esc(r.reference)+'</p>'+
  (r.voided?empty('Voided · '+r.reason):r.statement?empty('Matched '+r.statement+' · '+r.matchRef):'')+'</div>'+amount(r.amount)+
  (r.voided?'':'<div class="bactions">'+(bill?button('pay:'+id,'Record payment'):button((r.hasMatch?'unmatch:':'match:')+id,r.hasMatch?'Undo match':'Match statement'))+(r.source!=='payment'?button('void:'+id,'Void'):'')+'</div>')+'</article>';
 };
 function render(){
  if(tab==="tax")return taxScreen();
  const t=d.totals,r=d.review;
  if(tab==='review'){
   const list=d.checks.filter(x=>filter==='All'||x.group===filter);
   area.innerHTML='<section class="bhero"><small>BUSINESS REVIEW · TODAY</small><h2>'+usd(r.open)+'</h2><p>To collect · '+usd(r.late)+' overdue</p><div class="bgrid">'+stat('Unpaid bills',r.outstanding)+stat('Quotes awaiting approval',r.quotes)+'</div></section>'+
   panel('What needs attention','<p>'+r.newLeads+' new leads · '+r.unbilled+' completed jobs without an invoice · '+r.drafts+' drafts</p><p class="muted">Open items are current across all dates. Cost and payment checks use your selected period. Disputed balances are excluded from collection totals.</p><select aria-label="Filter actions" id="bookFilter">'+opts(['All',...new Set(d.checks.map(x=>x.group))])+'</select>'+
   (list.map(x=>'<article class="bitem"><div><small>'+esc(x.group)+'</small><h3>'+esc(x.title)+'</h3><p>'+esc(x.detail)+'</p></div>'+amount(x.amount)+'</article>').join('')||empty('No open items in this view.')))+
   panel('Period performance',line('Sales excluding tax',t.sales)+line('Expenses',t.expenses)+line('Operating result',t.profit)+button('books','Open books'));
  }else{
   const active=d.events.filter(e=>!e.voided),pending=active.length-t.matched;
   const list=d.events.map((r,i)=>({r,i})).filter(({r})=>filter==='All'||(filter==='Unmatched'&&!r.voided&&!r.statement)||(filter==='Matched'&&r.statement)||(filter==='Voided'&&r.voided));
   area.innerHTML='<section class="bhero"><small>OPERATING RESULT · CASH BASIS</small><h2>'+usd(t.profit)+'</h2><div class="bgrid">'+stat('Sales excluding tax',t.sales)+stat('Paid expenses',t.expenses)+'</div><p>'+(t.receipts&&!t.expenses?'No expenses recorded. Enter costs before relying on this result.':'Includes recorded activity only. Card purchases count when charged.')+'</p></section>'+
   '<div class="toolbar">'+button('add','+ New entry',true)+button('ledger','Export register')+button('journal','Export journal')+'</div>'+
   panel('Money movement',line('Customer payments less refunds',t.receipts)+line('Sales tax allocated',t.tax)+line('Unapplied receipts',t.unallocated)+line('Net change in cash and clearing accounts',t.cash)+empty('Includes undeposited checks and Square clearing. This is a change in funds, not a bank balance. Tax is allocated proportionally as payments arrive. Record processing fees separately.'))+
   panel('Bills to pay · all dates',line('Total outstanding',r.outstanding)+line('Past due',r.lateBills)+(d.bills.map((x,i)=>entryRow(x,i,true)).join('')||empty('No unpaid bills.')))+
   panel('Statement matching',empty(t.matched+' matched · '+pending+' unchecked. Compare each transaction to your statement or processor report.')+'<select id="bookFilter" aria-label="Filter transactions">'+opts(['All','Unmatched','Matched','Voided'])+'</select>'+(list.map(({r,i})=>entryRow(r,i)).join('')||empty('No transactions in this view.')))+
   panel('Expenses by category',Object.entries(d.costs).sort((a,b)=>b[1]-a[1]).map(([k,v])=>line(k,v)).join('')||empty('No paid expenses recorded.'))+
   panel('Job contribution',empty('Sales collected less linked costs, before unallocated labor and overhead. Material estimates are excluded.')+(d.work.map(w=>'<article class="bitem"><div><h3>'+esc(w.title)+'</h3><p>'+usd(w.sales)+' sales · '+usd(w.cost)+' costs</p></div>'+amount(w.sales-w.cost)+'</article>').join('')||empty('No linked activity.')))+
   panel('Account activity',empty('Period movements only. Positive amounts are net debits, negative amounts are net credits.')+Object.entries(d.activity).map(([k,v])=>line(k,v)).join('')+line('Debits less credits',Object.values(d.activity).reduce((a,b)=>a+b,0)))+
   empty('The register includes open bills from all dates and voided entries. The journal includes posted activity for the selected period. Review unallocated items before closing.');
  }
  $('bookFilter').value=filter;
 }
 function edit(action,r){
  const today=d.today;
  const field=(name,label,control)=>'<label class="field" data-field="'+name+'">'+label+control+'</label>';
  const select=(name,label,options)=>field(name,label,'<select name="'+name+'">'+options+'</select>');
  const input=(name,label,type='text',attrs='required')=>field(name,label,'<input name="'+name+'" type="'+type+'" '+attrs+'>');
  const account=select('account','Account',opts(accounts));
  const ref=input('reference','Receipt or statement reference','text','maxlength="120" '+(action==='match'?'required':''));
  let body='',title='';
  if(action==='tax-paid'){
   title='Record personal estimated payment';
   body=empty('Tax year '+taxYear+' · Already paid only.')+select('authority','Paid to',opts(['Federal','Massachusetts']))+dateField('Payment date',today,today)+moneyInput('amount','Amount ($)',null,true)+input('reference','Confirmation or receipt reference','text','required maxlength="120"');
  }else if(action==='tax-void'){
   title='Void estimated payment record';body=empty(r.authority+' · '+usd(r.cents))+input('reason','Correction reason');
  }else if(action==='add'){
   title='New entry';body=empty('Save to your live A-1 books. Customer payments come from invoices automatically. Record principal and interest separately.')+
    select('kind','Transaction',Object.entries(kinds).map(([k,v])=>option(k,v)).join(''))+
    select('status','Status',option('paid','Paid / received')+option('due','Bill to pay'))+
    input('amount','Amount ($)','number','required min=".01" max="999999999" step=".01" inputmode="decimal"')+
    input('entry_date','Payment or bill due date','date','required value="'+today+'"')+
    input('payee','Vendor or counterparty','text','required maxlength="160"')+account+
    select('target','Transfer to',opts(accounts))+
    select('category','Expense category',opts(categories))+
    select('job','Job',option('','General overhead')+d.jobNames.map(j=>option(j.id,j.title)).join(''))+ref+
    input('notes','Business purpose','text','required maxlength="1000"');
  }else{
   title={pay:'Record payment',match:'Match statement',void:'Void entry',unmatch:'Undo match'}[action];
   body='<p>'+esc(r.label)+' · '+usd(r.amount)+'</p>';
   if(action==='pay')body+=empty('Records a full payment in your books. No funds will be sent.')+dateField('Paid on',today,today)+account;
   if(action==='match')body+=dateField('Statement date',today,today)+ref+input('confirmAmount','Signed statement amount ($)','number','required step=".01"');
   if(action==='void')body+=empty('The original entry stays in the register and is excluded from totals.')+input('reason','Reason for correction','text','required maxlength="300"');
   if(action==='unmatch')body+=empty('Remove this statement reference without changing the transaction.');
  }
  area.hidden=true;nav.hidden=true;$('periodControls').hidden=true;editor.hidden=false;editor.innerHTML='<form class="panel"><h2>'+title+'</h2>'+body+'<div class="toolbar"><button class="primary" type="submit">'+(action==='add'?'Save entry':title)+'</button>'+button('cancel','Cancel')+'</div><p role="status"></p></form>';
  const f=editor.querySelector('form'),fields=f.elements,id=r?.id||crypto.randomUUID();
  if(action==='pay'&&accounts.includes(r.account))fields.account.value=r.account;
  if(action==='add'){
   fields.category.value='Other';fields.target.value='Cash';
   const update=()=>{
    const kind=fields.kind.value;
    if(kind!=='expense')fields.status.value='paid';
    for(const k of ['category','status','job','payee','reference','target']){
     const hidden=k==='target'?kind!=='transfer':['payee','reference'].includes(k)?kind==='transfer':kind!=='expense';
     fields[k].disabled=hidden;fields[k].parentNode.hidden=hidden;
    }
    fields.entry_date.max=fields.status.value==='paid'?today:'2099-12-31';
   };f.onchange=update;update();
  }
  f.onsubmit=async e=>{
   e.preventDefault();if(busy)return;
   const b=Object.fromEntries(new FormData(f)),note=f.querySelector('[role=status]');
   if(action==='match'&&Math.round(Number(b.confirmAmount)*100)!==r.amount){note.textContent='Amount differs from the record. Check your statement.';return}
   if(action==='tax-paid'&&d.tax.payments.some(p=>!p.voided_at&&p.authority===b.authority&&p.reference===b.reference.trim())){note.textContent='This payment reference is already recorded.';return}
  if(action==='add'&&[...d.events,...d.bills].some(x=>!x.voided&&x.date===b.entry_date&&x.amount===Math.round(Number(b.amount)*100)&&x.label===(b.payee||b.account+' → '+b.target))&&!confirm('A similar entry already exists. Save a separate transaction?'))return;
   busy=true;const seq=version;note.textContent='Saving…';f.querySelectorAll('button').forEach(x=>x.disabled=true);
   try{
    await tool('office-'+action,{...b,id,year:taxYear,source:r?.source,cents:r?.amount});
    if(seq!==version)return;
    close();await load('Saved.'+(b.entry_date&&(b.entry_date<d.start||b.entry_date>d.end)&&b.status!=='due'?' Outside selected dates.':''));
   }catch(err){note.textContent=err.message;f.querySelectorAll('button').forEach(x=>x.disabled=false)}
   finally{busy=false}
  };
  editor.scrollIntoView({block:'start'});
 }
 nav.onclick=e=>{const next=e.target.closest('[data-office]')?.dataset.office;if(next&&!busy&&editor.hidden)switchTo(next)};
 $('lock').addEventListener('click',()=>{switchTo('clients');busy=false;quoteVersion++;$('quoteTax').replaceChildren();$('quoteTax').hidden=true;notify('')});
 $('bookRange').onchange=e=>{period=e.target.value;$('customDates').hidden=period!=='custom';if(period!=='custom')load()};
 $('bookStart').value=range()[0];$('bookEnd').value=range()[1];
 root.onchange=e=>{if(e.target.id==="taxYear"){taxYear=Number(e.target.value);load();return}if(e.target.id==='bookFilter'&&d){filter=e.target.value;render()}};
 root.onclick=e=>{
  const btn=e.target.closest('[data-act]');if(!btn||busy)return;
  const [action,id]=btn.dataset.act.split(':');
  if(action==='cancel'){close();return}
  if(!editor.hidden){editor.scrollIntoView();return}
  if(action==='refresh'){load();return}
  if(!d)return;
  if(action==='books')return switchTo('books');
  if(['journal','ledger'].includes(action))return exportFile(d,action);
  edit(action,id?(id[0]==='t'?d.tax.payments:id[0]==='b'?d.bills:d.events)[Number(id.slice(1))]:null);
 };
}
