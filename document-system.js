/* Shared customer document content. Signed sessions store this content, not a live template reference. */
(function(root){
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const money=n=>Number(n||0).toLocaleString('en-US',{style:'currency',currency:'USD'});
const labels={estimate:'ESTIMATE',invoice:'INVOICE',change_order:'CHANGE ORDER',completion:'COMPLETION / ACCEPTANCE',receipt:'RECEIPT'};
const terms=[
['Scope & exclusions','Only the work, materials and exclusions described in this document are included. Finish repairs, painting, tile, landscaping and restoration are included only when expressly listed.'],
['Changes & hidden conditions','Concealed damage, unsafe or noncompliant conditions, access limitations and requested additions may require a separate written change order stating the scope and price adjustment. Obtain customer approval before additional work. Signed documents are retained unchanged.'],
['Existing systems & materials','A-1 will use reasonable care. Existing deterioration and unrelated system defects are not included in this scope. Customer-supplied products remain subject to their manufacturer terms; this does not excuse improper installation or obligations imposed by law.'],
['Access & shutdowns','Customer confirms authority to authorize work and will provide reasonable access, necessary utilities and a safe work area, securing pets and personal belongings. Customer authorizes necessary utility shutdowns for the approved work.'],
['Permits & schedule','Required permits, inspections, project dates and responsibilities must be identified in the job scope. Schedule changes caused by materials, inspections, weather or unforeseen conditions will be communicated. Additional corrective work requires written approval.'],
['Price, payment & warranty','The stated price, payment schedule and expressly stated warranty terms apply, subject to applicable law. Manufacturer warranties are separate. No additional fees, warranty duration or waiver of statutory rights is implied by this form. Contact A-1 promptly about a workmanship concern.'],
['Photos & Documentation',"Customer authorizes A-1 Plumbing & Heating Co. to photograph and/or record the work area, existing conditions, equipment, materials, work performed, and completed installation for legitimate business purposes, including job documentation, quality control, warranty, insurance, and business records. Any use of a Customer's name, portrait, picture, or other material for which written consent is required for advertising or trade purposes will be made only with the consent required by applicable law."],
['Electronic records & completion','Customer agrees to electronic records and signatures and may request a paper copy. Completion acceptance records the work reviewed and any exceptions noted; it does not waive warranty rights. This document and approved change orders record the agreement. Nothing waives rights, required notices or obligations under applicable law.']
];
function authorization(kind){return kind==='estimate'?'By signing, Customer confirms authority to authorize the work and accepts the scope, pricing and Service Agreement & Terms and Conditions shown above.':kind==='change_order'?'By signing, Customer approves this separate scope and price adjustment and the terms shown above. The original signed agreement remains unchanged.':kind==='receipt'?'This receipt records the payments listed and does not authorize additional work or waive any rights.':'By signing, Customer acknowledges review of the work described and accepts completion except for the exceptions recorded below. This does not waive warranty or other rights under applicable law.';}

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

function model(s){const d=s.doc||{},kind=s.kind||'invoice',payments=s.payments||[];const paid=payments.filter(p=>['paid','succeeded','completed'].includes(String(p.status).toLowerCase())).reduce((n,p)=>n+Number(p.amount||0),0);return {kind,d,c:s.customer||{},job:s.job||{},items:Number(s.template_version)>=32?customerItems(s.items||[]):s.items||[],payments,paid,total:Number(d.total||0),number:d.change_order_number||d.estimate_number||d.invoice_number||String(d.id||'').slice(0,8),terms:s.terms||terms,authorization:s.authorization||authorization(kind)};}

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

function render(s,{signature,signatureSlot='',logo='a1-logo.png',visuals}={}){if(s.kind==='receipt'&&Number(s.template_version)>=33)return renderReceipt(s,{logo});if(Number(s.template_version)>=32)checkCustomerScope(s.doc);const {kind,d,c,job,items,payments,paid,total,number,terms:t,authorization:a}=model(s);return `<article class="customer-document"><header class="cd-header"><img src="${esc(logo)}" alt="A-1 Plumbing & Heating" class="cd-logo"><div class="cd-business"><b>A-1 Plumbing & Heating Co.</b><span>339-224-4517 · a1plumbingboston@gmail.com</span><span>Plumbing & HVAC · 24/7 Emergency Service</span><strong>BUILT ON TRUST.</strong></div><div class="cd-kind"><h1>${labels[kind]}</h1><b>#${esc(number||'—')}</b><span>${esc(d.created_at?new Date(d.created_at).toLocaleDateString('en-US'):'—')}</span></div></header><section class="cd-parties"><div><h2>Customer</h2><b>${esc(c.name||'Customer')}</b><div>${[c.phone,c.email].filter(Boolean).map(esc).join('<br>')}</div></div><div><h2>Job / Service location</h2><b>${esc(job.address||[c.address,c.city,c.state,c.zip].filter(Boolean).join(', ')||'Not provided')}</b><div>${kind==='estimate'?'Valid through: '+esc(d.valid_until||'30 days from issue'):'Payment terms: '+esc(d.payment_terms|| (d.due_at?new Date(d.due_at).toLocaleDateString('en-US'):'Due upon receipt, subject to applicable law'))}</div></div></section>${Number(s.template_version)>=33?galleryHtml(visuals??documentVisuals(s)):''}${kind==='change_order'?`<div class="cd-change">Original ${esc(d.parent_kind)} #${esc(d.parent_number)} · Current approved total ${money(d.base_total)} · Adjustment <b>${money(d.total)}</b> · New approved total if accepted <b>${money(Number(d.base_total)+total)}</b></div>`:''}${kind==='change_order'?'<h2 style="margin-top:10px">Revised full scope and pricing (reference)</h2>':''}<table class="cd-items"><thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>${items.map(i=>`<tr><td>${esc(i.description)}</td><td>${Number(i.quantity)}</td><td>${money(i.unit_price)}</td><td>${money(i.line_total??Number(i.quantity)*Number(i.unit_price))}</td></tr>`).join('')}</tbody></table><section class="cd-summary"><div><h2>${kind==='change_order'?'Change in scope':'Scope of work'}</h2><div class="cd-scope">${esc(d.description||d.title||'As itemized above.')}</div>${d.notes?`<h2>Job notes / Exclusions</h2><div class="cd-scope">${esc(d.notes)}</div>`:''}</div><div class="cd-totals">${kind==='change_order'?`<div><span>Previous approved total</span><b>${money(d.base_total)}</b></div><div><span>Revised full price</span><b>${money(Number(d.base_total)+total)}</b></div>`: `<div><span>Subtotal</span><b>${money(d.subtotal??total)}</b></div><div><span>Tax</span><b>${money(d.tax)}</b></div>`}<div class="cd-grand"><span>${kind==='change_order'?'Adjustment':'Total'}</span><b>${money(total)}</b></div>${['invoice','receipt','completion'].includes(kind)?`<div><span>Payments recorded</span><b>${money(paid)}</b></div><div><span>Approved credits</span><b>${money(d.credit_amount)}</b></div><div><span>${total-Number(d.credit_amount||0)-paid<0?'Credit balance':'Balance due'}</span><b>${money(total-Number(d.credit_amount||0)-paid)}</b></div>`:''}</div></section>${kind==='receipt'?`<section><h2>Payment record</h2>${payments.filter(p=>['paid','succeeded','completed'].includes(p.status)).map(p=>`<div class="cd-payment">${esc(new Date(p.created_at).toLocaleDateString('en-US'))} · ${esc(p.method)} <b>${money(p.amount)}</b></div>`).join('')||'<p>No successful payments recorded.</p>'}</section>`:''}<section class="cd-agreement"><h2>Service Agreement & Terms and Conditions</h2><div class="cd-terms">${t.map(([h,b])=>`<p><b>${esc(h)}.</b> ${esc(b)}</p>`).join('')}</div></section><section class="cd-authorization"><h2>${kind==='receipt'?'Payment acknowledgment':'Customer authorization / E-signature'}</h2><p>${esc(a)}</p>${signature?`<img class="cd-signature" src="${esc(signature.signature_data)}" alt="Customer signature"><div>${esc(signature.customer_name)} · Signed ${esc(new Date(signature.signed_at).toLocaleString('en-US'))}</div>${signature.exceptions?`<div>Completion exceptions: ${esc(signature.exceptions)}</div>`:''}`:signatureSlot|| (kind==='receipt'?'':`<div class="cd-sign-line">Customer signature ______________________________ &nbsp; Date ______________</div>`)}</section><footer class="cd-footer">A-1 Plumbing & Heating Co. · 339-224-4517 · Built on Trust.</footer></article>`;}
root.A1Documents={terms,labels,authorization,model,render,receiptSummary,receiptServiceDetails,renderReceipt,esc,money,customerItems,isPrivateCharge,containsPrivateCharge,checkCustomerScope,hasOfficeCharges,documentVisuals,galleryHtml};
})(globalThis);
