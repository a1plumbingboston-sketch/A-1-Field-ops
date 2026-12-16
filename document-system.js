/* Shared customer document content. Signed sessions store this content, not a live template reference. */
(function(root){
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const money=n=>Number(n||0).toLocaleString('en-US',{style:'currency',currency:'USD'});
const labels={estimate:'ESTIMATE',invoice:'INVOICE',change_order:'CHANGE ORDER',completion:'COMPLETION / ACCEPTANCE',receipt:'RECEIPT'};
const terms=[
['Your project and what is included','A-1 Plumbing & Heating Co. agrees to provide the work and materials specifically described in this agreement and any approved written change orders. Items described as recommendations or exclusions are not part of the agreed price. Repairing walls, ceilings, floors, tile, paint, landscaping or other finishes is included only when expressly stated.'],
['Project price and payments','The project price, applicable taxes and stated payment schedule are shown in this document. Payments are due in accordance with the agreed schedule and applicable law. No additional fee, finance charge or warranty period is implied by this agreement. Reviewing a proposal does not authorize a charge.'],
['Changes to the agreed work','If the customer requests additional work or concealed, unsafe or noncompliant conditions are discovered, A-1 will explain the issue and any proposed change to scope, price or schedule. Additional work requires written customer approval. The original signed agreement is preserved; approved changes are recorded separately.'],
['Existing plumbing and customer-supplied equipment','A-1 will use reasonable care when working on existing systems. Unrelated defects and pre-existing deterioration are outside the agreed scope unless specifically included. Manufacturer terms apply to customer-supplied products. This does not excuse improper installation or limit obligations imposed by law.'],
['Before work begins: access and utility interruptions','The customer confirms authority to approve the work and agrees to provide reasonable access, necessary utilities and a safe work area, including securing pets and personal belongings. The customer authorizes temporary utility shutdowns necessary for the approved work.'],
['Permits, inspections and project timing','Required permits, inspections, responsibilities and project dates must be identified in the job scope. A-1 will communicate schedule changes caused by material availability, inspections, weather or unforeseen site conditions. Additional corrective work requires written approval. Required permits remain subject to applicable law.'],
['Workmanship and warranty','Any specific workmanship or equipment warranty is stated in the agreement. Manufacturer warranties are separate. Contact A-1 promptly if a workmanship concern arises. Nothing in this agreement limits applicable statutory or implied warranties or other rights provided by law.'],
['Project photographs and documentation',"The customer authorizes photographs or recordings of the work area, existing conditions, equipment, materials and completed installation for legitimate business records, quality control, warranty or insurance purposes. Use of a customer’s name, likeness or other material in advertising or trade requires separate consent when required by law."],
['Electronic agreement and completion','The customer agrees to electronic records and signatures and may request a paper copy. The signed document and approved written changes record the agreement. A completion acknowledgment documents the work reviewed and any exceptions; it does not waive warranty rights. Nothing in this agreement waives legally required notices, rights or obligations, including any applicable cancellation rights.']
];
function authorization(kind){return kind==='estimate'?'By signing, the customer confirms authority to authorize the work and accepts the stated scope, project price, payment terms and service agreement. Review the complete agreement and do not sign if required information is missing.':kind==='change_order'?'By signing, the customer approves this written change to the scope and price. The original signed agreement remains unchanged.':kind==='receipt'?'This receipt records the payments listed. It does not authorize additional work or waive any rights.':kind==='invoice'?'By signing, the customer acknowledges review of the work and charges described in this invoice. This is not an acknowledgment that all project work is complete and does not waive warranty or other legal rights.':'By signing, the customer acknowledges review of the work and accepts completion except for the exceptions recorded below. This does not waive warranty or other legal rights.';}

// Internal cost recovery is included in the agreed fixed task price, not shown as a separate charge.
// Keep original rows in office records and signing snapshots. Only transform customer presentation.
const privateChargePattern=/\b(?:truck[\s-]*(?:fee|charge|roll)|dispatch[\s-]*(?:fee|charge)|mobilization(?:[\s-]*(?:fee|charge))?|service[\s-]*call[\s-]*(?:fee|charge)|misc(?:ellaneous)?\.?[\s-]+fittings(?:[\s-]+allowance)?|fittings[\s-]+allowance|contingency(?:[\s-]+fittings)?)\b/i;
function isPrivateCharge(s){const text=String(s||'').trim();return /^(?:truck[\s-]*(?:fee|charge|roll)|dispatch[\s-]*(?:fee|charge)|mobilization(?:[\s-]*(?:fee|charge))?|service[\s-]*call[\s-]*(?:fee|charge)|misc(?:ellaneous)?\.?[\s-]+fittings(?:[\s-]+allowance)?|fittings[\s-]+allowance|contingency(?:[\s-]+fittings)?)(?:$|[\s:;,(–—-])/i.test(text);}
const containsPrivateCharge=s=>privateChargePattern.test(String(s||''));
function checkCustomerScope(doc={}){if([doc.title,doc.description,doc.notes,doc.payment_terms].some(containsPrivateCharge))throw Error('Customer wording contains an office-only charge. Remove the charge wording from the title, scope, notes or payment terms before sharing. Keep the amount in office pricing.');}
function customerItems(items=[]){
 const cents=i=>Math.round((Number(i.line_total??Number(i.quantity)*Number(i.unit_price))+Number.EPSILON)*100);
 const rows=items.map(i=>({...i})),privateRows=rows.filter(i=>isPrivateCharge(i.description));
 const visible=rows.filter(i=>!isPrivateCharge(i.description));
 // Prevent a manually combined fee label from leaking into an otherwise public task description.
 if(visible.some(i=>containsPrivateCharge(i.description)))throw Error('Remove office-only charge wording from the customer line items before sharing.');
 if(!privateRows.length)return visible;
 const extra=privateRows.reduce((n,i)=>n+cents(i),0);
 if(privateRows.some(i=>!Number.isSafeInteger(cents(i))||cents(i)<0))throw Error('Review invalid office-only charges before sharing.');
 if(!extra)return visible;
 const eligible=visible.map((i,index)=>({i,index,amount:cents(i)})).filter(x=>x.amount>0&&Number(x.i.quantity)>0&&!/^discount$|^selected upgrade:/i.test(String(x.i.description).trim()));
 if(!eligible.length)throw Error('Add a priced work or materials line before including office-only costs.');
 const weight=eligible.reduce((n,x)=>n+x.amount,0);
 // Largest remainder ensures the presented line totals reconcile exactly to the original subtotal.
 const shares=eligible.map(x=>{const ideal=extra*x.amount/weight;return {...x,add:Math.floor(ideal),fraction:ideal-Math.floor(ideal)};});
 let remaining=extra-shares.reduce((n,x)=>n+x.add,0);
 const order=[...shares].sort((a,b)=>b.fraction-a.fraction||a.index-b.index);
 for(let i=0;i<remaining;i++)order[i%order.length].add++;
 for(const x of shares){if(!x.add)continue;const original=visible[x.index],amount=(x.amount+x.add)/100,qty=Number(original.quantity);
 // Price a bundled scope as a single fixed-price line; preserve its original quantity in the wording.
 const quantityLabel=qty===1?'':(/\btechnician-hours\b/i.test(original.description)?' ('+qty+' technician-hours included)':' (quantity included: '+qty+')');
 visible[x.index]={description:original.description+quantityLabel,quantity:1,unit_price:amount,line_total:amount};
 }
 return visible;
}
function hasOfficeCharges(snapshot={}){return (snapshot.items||[]).some(i=>containsPrivateCharge(i.description))||[snapshot.doc?.title,snapshot.doc?.description,snapshot.doc?.notes,snapshot.doc?.payment_terms].some(containsPrivateCharge);}

// Distribute a fixed job discount across the positive customer-visible charges.
function quoteDiscount(rows=[]){
 const cents=i=>Math.round((Number(i.line_total??Number(i.quantity)*Number(i.unit_price))+Number.EPSILON)*100);
 const isDiscount=i=>/^discount$/i.test(String(i.description||'').trim())&&cents(i)<0;
 const discounts=rows.filter(isDiscount);
 const originalSubtotal=rows.filter(i=>!isDiscount(i)).reduce((n,i)=>n+cents(i),0);
 if(!discounts.length)return {items:rows.map(i=>({...i})),originalSubtotal:originalSubtotal/100,totalDiscount:0};
 const amount=-discounts.reduce((n,i)=>n+cents(i),0),items=rows.filter(i=>!isDiscount(i)).map(i=>({...i}));
 const eligible=items.map((row,index)=>({index,cents:cents(row)})).filter(i=>i.cents>0);
 const total=eligible.reduce((n,i)=>n+i.cents,0);
 if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(total)||amount>total||!total)throw Error('Discount cannot exceed the total of the priced quote items.');
 // Integer arithmetic and largest remainder keep even penny-sized discounts exact.
 const work=eligible.map(i=>{const n=BigInt(i.cents)*BigInt(amount),d=BigInt(total);return {...i,discount:Number(n/d),remainder:n%d};});
 let left=amount-work.reduce((n,i)=>n+i.discount,0);
 const ranked=[...work].sort((a,b)=>a.remainder===b.remainder?a.index-b.index:a.remainder>b.remainder?-1:1);
 for(let i=0;i<left;i++)ranked[i].discount++;
 for(const x of work){if(!x.discount)continue;items[x.index]={...items[x.index],original_line_total:x.cents/100,discount_amount:x.discount/100,line_total:(x.cents-x.discount)/100};}
 return {items,originalSubtotal:originalSubtotal/100,totalDiscount:amount/100};
}
function quotePriceHtml(i){
 const amount=money(i.line_total??Number(i.quantity)*Number(i.unit_price));
 if(!(i.discount_amount>0))return '<b class="cd-net-price">'+amount+'</b>';
 return '<div class="cd-discount-price"><s class="cd-original-price" aria-label="Original '+money(i.original_line_total)+'">'+money(i.original_line_total)+'</s><b class="cd-net-price">'+amount+'</b><span class="cd-discount-amount">Save '+money(i.discount_amount)+'</span></div>';
}
function quoteSavingsHtml(discount){
 return discount?.totalDiscount>0?'<div class="cd-discount-summary"><span>Project savings</span><b class="cd-savings-amount">'+money(discount.totalDiscount)+'</b></div>':'';
}

function model(s){const d=s.doc||{},kind=s.kind||'invoice',payments=s.payments||[];const visible=Number(s.template_version)>=32?customerItems(s.items||[]):s.items||[];const quote=kind==='estimate'&&Number(s.template_version)>=35?quoteDiscount(visible):null;const paid=payments.filter(p=>['paid','succeeded','completed'].includes(String(p.status).toLowerCase())).reduce((n,p)=>n+Number(p.amount||0),0);return {kind,d,c:s.customer||{},job:s.job||{},items:quote?quote.items:visible,quote,payments,paid,total:Number(d.total||0),number:d.change_order_number||d.estimate_number||d.invoice_number||String(d.id||'').slice(0,8),terms:s.terms||terms,authorization:s.authorization||authorization(kind)};}

const visualLabels={existing:'Existing conditions',problem:'Problem area',reference:'Reference / inspiration',concept:'Conceptual visualization',completed:'Completed work'};
const visualNotices={existing:'Actual site photograph.',problem:'Existing condition requiring attention.',reference:'Illustrative reference only; not a promise of final appearance.',concept:'Illustrative concept only — final installation may vary. Not a technical or installation drawing.',completed:'Actual completed-work photograph.'};
function galleryHtml(visuals=[]){
 if(!visuals.length)return '';
 return '<section class="cd-visuals"><h2>Project visuals</h2><div class="cd-visual-grid">'+visuals.map(p=>{
  if(!visualLabels[p.category]||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p.image_data)||p.image_data.length>350000)throw Error('Invalid project visual.');
  return '<figure class="cd-visual" data-a1-visual="'+esc(p.category)+'" data-caption="'+esc(encodeURIComponent(p.caption||''))+'"'+(p.layout_data?' data-room-model="'+esc(encodeURIComponent(JSON.stringify(p.layout_data)))+'"':'')+'><img src="'+p.image_data+'" alt="'+esc(visualLabels[p.category])+'"><figcaption><b>'+esc(visualLabels[p.category])+'</b><span>'+esc(p.caption||'')+'</span><small>'+esc(visualNotices[p.category])+'</small></figcaption></figure>';
 }).join('')+'</div></section>';
}
// The preserved HTML contains the exact chosen images; no mutable gallery lookup after signing.
function documentVisuals(snapshot={}){
 if(Number(snapshot.template_version)<33)return [];
 const source=String(snapshot.html||''),pattern=/<figure class="cd-visual" data-a1-visual="(existing|problem|reference|concept|completed)" data-caption="([^"]*)"(?: data-room-model="([^"]*)")?><img src="(data:image\/jpeg;base64,[A-Za-z0-9+/]+=*)"/g,images=[];
 for(const m of source.matchAll(pattern)){
  if(m[4].length>350000||images.length>=3)throw Error('Preserved project gallery is invalid.');
  images.push({category:m[1],caption:decodeURIComponent(m[2]),image_data:m[4],...(m[3]?{layout_data:JSON.parse(decodeURIComponent(m[3]))}:{}),label:visualLabels[m[1]],notice:visualNotices[m[1]]});
 }
 if(source.includes('class="cd-visuals"')&&!images.length)throw Error('Preserved project gallery is unavailable.');
 return images;
}


function receiptSummary(s){
 const {d,paid,total,payments}=model(s),credits=Number(d.credit_amount||0),balance=Math.round((total-credits-paid)*100)/100;
 const records=payments.filter(p=>['paid','succeeded','completed'].includes(String(p.status||'').toLowerCase()));
 const status=balance<0?'Credit balance':balance===0?'No balance due':paid>0?'Partial payment':'Balance due';
 return {paid,total,credits,balance,records,status,balanceLabel:balance<0?'Credit balance':'Remaining balance'};
}

function receiptServiceDetails(s){
 // A receipt describes billed work, not proof that all work was completed.
 // Use the same customer-safe item transformation as current invoice documents.
 if(Number(s.template_version||0)<32)return {description:'',items:[]};
 const {d,items}=model(s);
 const description=containsPrivateCharge(d.description||'')?'':String(d.description||'').trim();
 return {description,items:items.map(i=>({description:String(i.description||''),amount:Number(i.line_total??Number(i.quantity)*Number(i.unit_price))})).filter(i=>i.description&&!containsPrivateCharge(i.description)&&Number.isFinite(i.amount))};
}

function renderReceipt(s,{logo='a1-logo.png'}={}){
 const {d,c,job,number}=model(s),r=receiptSummary(s),service=receiptServiceDetails(s);
 const date=v=>{const dt=new Date(v);return v&&Number.isFinite(dt.getTime())?dt.toLocaleDateString('en-US',{timeZone:'America/New_York'}):'Date not recorded';};
 const location=job.address||[c.address,c.city,c.state,c.zip].filter(Boolean).join(', ')||'Not provided';
 const details=[['Invoice total',r.total],['Approved credits',r.credits],['Net payments recorded',r.paid],[r.balanceLabel,Math.abs(r.balance)]];
 return '<article class="customer-document cd-receipt"><header class="cd-header"><img src="'+esc(logo)+'" alt="A-1 Plumbing & Heating" class="cd-logo"><div class="cd-business"><b>A-1 Plumbing & Heating Co.</b><span>339-224-4517 · a1plumbingboston@gmail.com</span><span>Plumbing & HVAC · 24/7 Emergency Service</span><strong>BUILT ON TRUST.</strong></div><div class="cd-kind"><h1>PAYMENT RECEIPT</h1><b>Invoice #'+esc(number||'—')+'</b></div></header>'+
 '<section class="cd-receipt-hero"><span>PAYMENT RECORD</span><strong>'+money(r.paid)+'</strong><span>Net payments recorded · '+esc(r.status)+'</span></section>'+
 '<section class="cd-parties"><div><h2>Customer</h2><b>'+esc(c.name||'Customer')+'</b><div>'+[c.phone,c.email].filter(Boolean).map(esc).join('<br>')+'</div></div><div><h2>Service location</h2><b>'+esc(location)+'</b><div>Invoice issued: '+esc(date(d.created_at))+'</div></div></section>'+
 (service.description||service.items.length?'<section class="cd-receipt-card"><h2>Work billed on this invoice</h2><p class="cd-scope">'+esc(service.description)+'</p>'+service.items.map((i,n)=>'<div class="cd-receipt-row"><span>'+String(n+1)+'. '+esc(i.description)+'</span><b>'+money(i.amount)+'</b></div>').join('')+'<p>This describes the charges on the referenced invoice, not a new charge or a confirmation that every task is complete.</p></section>':'')+
 '<section class="cd-receipt-card"><h2>Invoice summary</h2>'+details.map(([label,amount],i)=>'<div class="cd-receipt-row'+(i===3?' cd-receipt-total':'')+'"><span>'+esc(label)+'</span><b>'+money(amount)+'</b></div>').join('')+'</section>'+
 '<section class="cd-receipt-card"><h2>Payment history</h2>'+ (r.records.length?r.records.map(p=>'<div class="cd-receipt-row"><span>'+esc(date(p.created_at))+' · '+esc(String(p.method||'Method not recorded').replace(/_/g,' '))+(Number(p.amount)<0?' · Refund / reversal':'')+'</span><b>'+money(p.amount)+'</b></div>').join(''):'<p>No completed payments are recorded. This document does not confirm payment.</p>')+'</section>'+
 '<section class="cd-receipt-card cd-receipt-note"><h2>Payment acknowledgment</h2><p>This receipt records completed payments and any recorded refunds against the invoice. Pending or failed payments are excluded. It does not change your original invoice, signed agreement or warranty terms.</p><p>Questions? Call 339-224-4517.</p></section><footer class="cd-footer">Thank you for choosing A-1 Plumbing & Heating Co. · Built on Trust.</footer></article>';
}

function render(s,{signature,signatureSlot='',logo='a1-logo.png',visuals}={}){if(s.kind==='receipt'&&Number(s.template_version)>=33)return renderReceipt(s,{logo});if(Number(s.template_version)>=32)checkCustomerScope(s.doc);const {kind,d,c,job,items,quote,payments,paid,total,number,terms:t,authorization:a}=model(s);return `<article class="customer-document"><header class="cd-header"><img src="${esc(logo)}" alt="A-1 Plumbing & Heating" class="cd-logo"><div class="cd-business"><b>A-1 Plumbing & Heating Co.</b><span>339-224-4517 · a1plumbingboston@gmail.com</span><span>Plumbing & HVAC · 24/7 Emergency Service</span><strong>BUILT ON TRUST.</strong></div><div class="cd-kind"><h1>${labels[kind]}</h1><b>#${esc(number||'—')}</b><span>${esc(d.created_at?new Date(d.created_at).toLocaleDateString('en-US'):'—')}</span></div></header><section class="cd-parties"><div><h2>Customer</h2><b>${esc(c.name||'Customer')}</b><div>${[c.phone,c.email].filter(Boolean).map(esc).join('<br>')}</div></div><div><h2>Job / Service location</h2><b>${esc(job.address||[c.address,c.city,c.state,c.zip].filter(Boolean).join(', ')||'Not provided')}</b><div>${kind==='estimate'?'Valid through: '+esc(d.valid_until||'30 days from issue'):'Payment terms: '+esc(d.payment_terms|| (d.due_at?new Date(d.due_at).toLocaleDateString('en-US'):'Due upon receipt, subject to applicable law'))}</div></div></section>${Number(s.template_version)>=33?galleryHtml(visuals??documentVisuals(s)):''}${kind==='change_order'?`<div class="cd-change">Original ${esc(d.parent_kind)} #${esc(d.parent_number)} · Current approved total ${money(d.base_total)} · Adjustment <b>${money(d.total)}</b> · New approved total if accepted <b>${money(Number(d.base_total)+total)}</b></div>`:''}${kind==='change_order'?'<h2 style="margin-top:10px">Revised full scope and pricing (reference)</h2>':''}<table class="cd-items"><thead><tr><th>Description</th><th>Qty</th><th>Unit price${quote?.totalDiscount>0?' (original)':''}</th><th>${quote?.totalDiscount>0?'Net amount':'Amount'}</th></tr></thead><tbody>${items.map(i=>`<tr><td>${esc(i.description)}</td><td>${Number(i.quantity)}</td><td>${money(i.unit_price)}</td><td>${quote?.totalDiscount>0?quotePriceHtml(i):money(i.line_total??Number(i.quantity)*Number(i.unit_price))}</td></tr>`).join('')}</tbody></table><section class="cd-summary"><div><h2>${kind==='change_order'?'Change in scope':'Scope of work'}</h2><div class="cd-scope">${esc(d.description||d.title||'As itemized above.')}</div>${d.notes?`<h2>Job notes / Exclusions</h2><div class="cd-scope">${esc(d.notes)}</div>`:''}</div><div class="cd-totals">${kind==='change_order'?`<div><span>Previous approved total</span><b>${money(d.base_total)}</b></div><div><span>Revised full price</span><b>${money(Number(d.base_total)+total)}</b></div>`: `${quote?.totalDiscount>0?'<div><span>Original subtotal</span><b>'+money(quote.originalSubtotal)+'</b></div>'+quoteSavingsHtml(quote):''}<div><span>Subtotal</span><b>${money(d.subtotal??total)}</b></div><div><span>Tax</span><b>${money(d.tax)}</b></div>`}<div class="cd-grand"><span>${kind==='change_order'?'Adjustment':'Total'}</span><b>${money(total)}</b></div>${['invoice','receipt','completion'].includes(kind)?`<div><span>Payments recorded</span><b>${money(paid)}</b></div><div><span>Approved credits</span><b>${money(d.credit_amount)}</b></div><div><span>${total-Number(d.credit_amount||0)-paid<0?'Credit balance':'Balance due'}</span><b>${money(total-Number(d.credit_amount||0)-paid)}</b></div>`:''}</div></section>${kind==='receipt'?`<section><h2>Payment record</h2>${payments.filter(p=>['paid','succeeded','completed'].includes(p.status)).map(p=>`<div class="cd-payment">${esc(new Date(p.created_at).toLocaleDateString('en-US'))} · ${esc(p.method)} <b>${money(p.amount)}</b></div>`).join('')||'<p>No successful payments recorded.</p>'}</section>`:''}<section class="cd-agreement"><h2>Service Agreement & Terms and Conditions</h2><div class="cd-terms cd-contract-clauses">${t.map(([h,b],i)=>`<div class="cd-contract-clause"><span class="cd-clause-number">${String(i+1).padStart(2,'0')}</span><div><h3>${esc(h)}</h3><p>${esc(b)}</p></div></div>`).join('')}</div></section><section class="cd-authorization"><h2>${kind==='receipt'?'Payment acknowledgment':'Customer authorization / E-signature'}</h2><p>${esc(a)}</p>${signature?`<img class="cd-signature" src="${esc(signature.signature_data)}" alt="Customer signature"><div>${esc(signature.customer_name)} · Signed ${esc(new Date(signature.signed_at).toLocaleString('en-US'))}</div>${signature.exceptions?`<div>Completion exceptions: ${esc(signature.exceptions)}</div>`:''}`:signatureSlot|| (kind==='receipt'?'':`<div class="cd-sign-line">Customer signature ______________________________ &nbsp; Date ______________</div>`)}</section><footer class="cd-footer">A-1 Plumbing & Heating Co. · 339-224-4517 · Built on Trust.</footer></article>`;}
root.A1Documents={terms,labels,authorization,model,render,receiptSummary,receiptServiceDetails,renderReceipt,esc,money,customerItems,quoteDiscount,quotePriceHtml,quoteSavingsHtml,isPrivateCharge,containsPrivateCharge,checkCustomerScope,hasOfficeCharges,documentVisuals,galleryHtml};
})(globalThis);
