/* Customer-first presentation. The preserved agreement stays intact and printable. */
(function(root){
 const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
 const add=(parent,tag,cls,txt)=>{const e=el(tag,cls,txt);parent.append(e);return e;};
 const button=(p,text,fn,cls='')=>{const b=add(p,'button',cls,text);b.type='button';b.onclick=fn;return b;};
 const money=v=>Number(v||0).toLocaleString('en-US',{style:'currency',currency:'USD'});
 const safePhoto=s=>/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s||'');
 function snapshotView(snapshot,docEl){
  const d=snapshot.doc||{},P=root.A1ProposalPortal;
  const plan=P?.capture(snapshot.html)||null;
  const items=[...docEl.querySelectorAll(':scope > table.cd-items tbody tr')].map(tr=>{const cells=[...tr.cells].map(c=>c.textContent.trim());return {name:cells[0],qty:cells[1],unit:cells[2],amount:tr.querySelector('.cd-net-price')?.textContent.trim()||cells[3],original:tr.querySelector('.cd-original-price')?.textContent.trim()||'',savings:tr.querySelector('.cd-discount-amount')?.textContent.trim()||''};}).filter(x=>x.name&&x.amount);
  const scopes=[...docEl.querySelectorAll('.cd-summary .cd-scope')].map(e=>e.textContent.trim());
  const visuals=[...docEl.querySelectorAll('.cd-visual')].map(e=>({category:e.dataset.a1Visual,src:e.querySelector('img')?.getAttribute('src'),label:e.querySelector('figcaption b')?.textContent,caption:e.querySelector('figcaption span')?.textContent,notice:e.querySelector('figcaption small')?.textContent,model:e.dataset.roomModel})).filter(v=>safePhoto(v.src));
  return {title:d.title||'Your plumbing project',number:d.estimate_number||'',total:Number(d.total||0),valid:d.valid_until||'30 days from issue',address:snapshot.job?.address||[snapshot.customer?.address,snapshot.customer?.city,snapshot.customer?.state,snapshot.customer?.zip].filter(Boolean).join(', '),name:snapshot.customer?.name||'',scope:scopes[0]||d.description||'',notes:scopes[1]||'',items,visuals,plan,savings:docEl.querySelector('.cd-savings-amount')?.textContent.trim()||''};
 }
 function visualHero(p,visuals){
  const media=add(p,'div','ap-media');
  if(!visuals.length){const empty=add(media,'div','ap-empty-art');add(empty,'span','ap-overline','A-1 / PROJECT STUDIO');add(empty,'strong','','Your project, clearly presented.');add(empty,'p','','No project photos have been selected for this proposal.');return;}
  const picture=add(media,'img','ap-hero-image');const caption=add(media,'div','ap-media-caption');
  const nav=add(media,'div','ap-media-nav');let index=Math.max(0,visuals.findIndex(v=>v.category==='concept'));
  const existing=visuals.findIndex(v=>['existing','problem'].includes(v.category)),concept=visuals.findIndex(v=>v.category==='concept');
  const compare=add(media,'div','ap-compare');let a,b;
  if(existing>=0&&concept>=0){a=button(compare,'Today',()=>go(existing));b=button(compare,'Proposed',()=>go(concept));}
  const prev=button(nav,'‹',()=>go(index-1),'ap-arrow'),counter=add(nav,'span','', ''),next=button(nav,'›',()=>go(index+1),'ap-arrow');prev.setAttribute('aria-label','Previous photo');next.setAttribute('aria-label','Next photo');
  function go(i){index=(i+visuals.length)%visuals.length;const v=visuals[index];picture.src=v.src;picture.alt=v.label||'Project visual';caption.replaceChildren();add(caption,'strong','',v.label||'Project visual');if(v.caption)add(caption,'span','',v.caption);if(v.notice)add(caption,'small','',v.notice);counter.textContent=(index+1)+' / '+visuals.length;if(a){a.setAttribute('aria-pressed',String(index===existing));b.setAttribute('aria-pressed',String(index===concept));}prev.disabled=next.disabled=visuals.length<2;}
  let touchX=null;picture.addEventListener('touchstart',e=>{touchX=e.changedTouches[0].clientX;},{passive:true});picture.addEventListener('touchend',e=>{if(touchX!==null){const dx=e.changedTouches[0].clientX-touchX;if(Math.abs(dx)>45)go(index+(dx<0?1:-1));touchX=null;}},{passive:true});go(index);
 }
 function card(p,title,kicker){const c=add(p,'section','ap-card');if(kicker)add(c,'span','ap-overline',kicker);add(c,'h2','',title);return c;}
 function modelViewer(p,visuals){
  const v=visuals.find(x=>x.model);if(!v||!root.A1RoomLayout)return;
  try{const model=root.A1RoomLayout.validateLayout(JSON.parse(decodeURIComponent(v.model)));const c=card(p,'Explore the layout','INTERACTIVE MODEL');const canvas=add(c,'canvas','ap-model');canvas.setAttribute('aria-label','Conceptual 3D room layout');const controls=add(c,'div','ap-model-controls');const range=(title,min,max,val)=>{const l=add(controls,'label','',title),i=add(l,'input');i.type='range';i.min=min;i.max=max;i.value=val;return i;};const angle=range('Rotate',0,360,35),tilt=range('Tilt',15,80,35);const redraw=()=>root.A1RoomLayout.drawModel(canvas,model,Number(angle.value),Number(tilt.value));angle.oninput=tilt.oninput=redraw;redraw();add(c,'p','ap-muted','Schematic only. Dimensions and fixture heights are contractor-entered; no hidden conditions are inferred.');}catch{}
 }

 // Present actual recorded scope rather than inventing additional tasks or prices.
 function scopeSections(scope,notes){
  const out={included:[],recommended:[],before:[],excluded:[],notes:[]};
  const headings={included:/^(?:included(?: work)?|scope(?: of work)?|what (?:we will|we'll) do|work performed|work billed|service details|work summary)$/i,recommended:/^(?:recommend(?:ed|ations)|optional recommendations|not included recommendations|recommended follow-up|follow-up recommendations)$/i,before:/^(?:before work begins|preparation|before installation)$/i,excluded:/^(?:exclusions(?: & notes)?|not included|excluded work|outstanding work|remaining work)$/i,notes:/^(?:notes|important details)$/i};
  for(const [source,initial] of [[scope,'included'],[notes,'notes']]){
   let section=initial;
   for(const raw of String(source||'').split(/\r?\n/)){
    const line=raw.trim().replace(/^(?:[-•]\s+|\d+(?:\.\d+)*[.)]\s+)/,'');if(!line)continue;
    const colon=line.indexOf(':'),candidate=colon>=0?line.slice(0,colon).trim():line.replace(/:$/,'').trim();
    const key=Object.keys(headings).find(k=>headings[k].test(candidate));
    if(key){section=key;const body=colon>=0?line.slice(colon+1).trim():'';if(body)out[section].push(body);}
    else out[section].push(line);
   }
  }
  return out;
 }
 function sectionList(parent,entries,numbered=false,prefix=''){
  for(const [i,line] of entries.entries()){
   const row=add(parent,'div',numbered?'ap-work-row':'ap-explain-row');
   if(numbered)add(row,'span','ap-work-number',prefix+(i+1));
   const body=add(row,'div','ap-work-copy');
   const colon=line.indexOf(':');
   if(colon>0&&colon<95){add(body,'strong','',line.slice(0,colon));add(body,'p','',line.slice(colon+1).trim());}
   else add(body,'p','',line);
  }
 }
 function isGeneric(item){return /^(?:labor\s*[—–-]\s*estimated technician-hours|materials and equipment)(?:\b|$)/i.test(item.name);}
 function priceLine(parent,item,i,fullDetail=false){
  const row=add(parent,'div','ap-work-row ap-priced-row');add(row,'span','ap-work-number','1.'+(i+1));
  const detail=add(row,'div','ap-work-copy');const colon=item.name.indexOf(':');
  if(colon>0&&colon<95){add(detail,'strong','',item.name.slice(0,colon));add(detail,'p','',item.name.slice(colon+1).trim());}else add(detail,'strong','',item.name);
  if(fullDetail&&item.qty&&item.unit)add(detail,'small','ap-muted','Qty: '+item.qty+' · Unit price: '+item.unit+(item.savings?' (original)':''));else if(item.qty&&Number(item.qty)!==1)add(detail,'small','ap-muted','Quantity: '+item.qty);
  if(item.savings){const p=add(row,'div','ap-work-price ap-discount-price');add(p,'s','ap-original-price',item.original);add(p,'strong','',item.amount);add(p,'span','ap-save-chip',item.savings);}else add(row,'strong','ap-work-price',item.amount);
 }

 function mount(host,snapshot,{signed=false,office=false,onShare,onEditVisuals,onEditSettings,onPrint,downloadUrl,printMode=false,signingUrl}={}){
  const original=host.querySelector('.customer-document');if(!original)return false;
  const v=snapshotView(snapshot,original);if(!Number.isFinite(v.total)||v.total<0)return false;
  const previous=host.querySelector('.proposal-hero');const oldGallery=host.querySelector('.proposal-visual-gallery');
  const tracker=host.querySelector('.project-panel[aria-label="Project tracker"]'),options=host.querySelector('.proposal-options');
  const layout=el('div','a1-proposal-page');if(printMode)layout.classList.add('ap-print-invoice','ap-print-proposal');const brand=add(layout,'div','ap-brand');const logo=add(brand,'img');logo.src=snapshot.logo||original.querySelector('.cd-logo')?.getAttribute('src')||'/a1-logo.png';logo.alt='A-1 Plumbing & Heating';const ident=add(brand,'div');add(ident,'strong','','A-1 PLUMBING & HEATING');add(ident,'span','','BUILT ON TRUST.');if(printMode){const contact=original.querySelector('.cd-business span');if(contact)add(ident,'span','ap-print-contact',contact.textContent);}add(brand,'span','ap-badge',signed?'SIGNED PROPOSAL':office&&!printMode?'OFFICE PREVIEW':'PROPOSAL');
  if(!printMode)visualHero(layout,v.visuals);
  const stats=add(layout,'div','ap-stats');
  for(const [name,value] of [['Project investment',money(v.total)],['Estimated on site',v.plan?.duration||'To be confirmed'],['Proposal',v.number?'#'+v.number:'Estimate']]){const stat=add(stats,'div');add(stat,'span','',name);add(stat,'strong','',value);}
  const intro=add(layout,'section','ap-intro');add(intro,'span','ap-overline','PREPARED FOR YOUR PROPERTY');add(intro,'h1','',v.title);if(v.address)add(intro,'p','ap-address',v.address);if(v.name)add(intro,'p','ap-muted','Prepared for '+v.name);add(intro,'p','ap-muted','Valid through: '+v.valid);const d=snapshot.doc||{};if(d.created_at)add(intro,'p','ap-muted','Issued '+new Date(d.created_at).toLocaleDateString('en-US',{timeZone:'America/New_York'}));const contacts=[snapshot.customer?.phone,snapshot.customer?.email].filter(Boolean);if(contacts.length)add(intro,'p','ap-muted',contacts.join(' · '));
  if(printMode&&v.visuals.length){const gallery=original.querySelector('.cd-visuals');if(gallery){const panel=card(layout,'Project visuals','PROJECT PHOTOGRAPHS');const copy=gallery.cloneNode(true);copy.querySelector('h2')?.remove();panel.append(copy);gallery.remove();}}
  const journey=add(layout,'section','ap-card ap-journey');add(journey,'h2','','Your next steps');const stages=add(journey,'div','ap-steps');for(const [i,t] of ['Review proposal','Sign your agreement','Arrange payment'].entries()){const e=add(stages,'div');add(e,'span','ap-step-number',signed&&i<2?'✓':String(i+1));add(e,'strong','',t);add(e,'small','ap-muted',['Review the included work, pricing and any exclusions.','Confirm the scope and sign the agreement when ready.','Follow the agreed payment terms and coordinate scheduling.'][i]);}const ctas=add(journey,'div','ap-cta');
  let agreement;
  const reveal=()=>{agreement.open=true;agreement.scrollIntoView({behavior:'smooth',block:'start'});};
  if(printMode){journey.remove();}else if(office){if(onShare)button(ctas,'Open / share customer proposal',onShare,'ap-primary');if(onEditVisuals)button(ctas,'Manage project visuals',onEditVisuals,'ap-secondary');if(onEditSettings)button(ctas,'Options & milestones',onEditSettings,'ap-secondary');}else{button(ctas,signed?'View signed agreement':'Review scope & agreement',reveal,'ap-primary');const call=add(ctas,'a','ap-secondary','Questions? Call A-1');call.href='tel:3392244517';}
  const sections=scopeSections(v.scope,v.notes);
  if(!printMode)modelViewer(layout,v.visuals);
  const investment=card(layout,'Final proposal','SELECTED SCOPE');
  const headline=add(investment,'div','ap-proposal-price');add(headline,'strong','',money(v.total));add(headline,'span','','Total project price');if(v.savings)add(headline,'small','ap-project-savings','Project savings '+v.savings);if(v.plan?.duration)add(headline,'small','','Estimated '+v.plan.duration+' on site');
  const generic=v.items.length>0&&v.items.every(isGeneric);
  const list=add(investment,'div','ap-work-list');
  if(sections.included.length){add(list,'h3','','What is included');sectionList(list,sections.included,true,'1.');}
  if(v.items.length){const pricing=add(investment,printMode?'div':'details','ap-price-detail');if(printMode)add(pricing,'h3','','Itemized pricing');else add(pricing,'summary','',generic?'View itemized pricing':'View priced tasks');for(const [i,item] of v.items.entries())priceLine(pricing,item,i,true);if(!printMode&&!generic)pricing.open=true;}
  const totalsGroup=add(investment,'div','ap-invoice-totals');const totals=[...original.querySelectorAll('.cd-totals>div')].map(row=>({label:row.querySelector('span')?.textContent?.trim(),value:row.querySelector('b')?.textContent?.trim(),discount:row.classList.contains('cd-discount-summary')})).filter(r=>r.label&&r.value);
  for(const t of totals){if(t.label==='Total')continue;const row=add(totalsGroup,'div',t.discount?'ap-total ap-project-discount':'ap-line');if(t.discount){add(row,'span','',t.label);add(row,'strong','',t.value);}else{add(row,'span','ap-line-index','');add(row,'span','ap-line-name',t.label);add(row,'strong','',t.value);}}
  const total=add(totalsGroup,'div','ap-total');add(total,'span','','Total project price');add(total,'strong','',money(v.total));
  if(!office&&!printMode)button(investment,signed?'View signed agreement':'Review and approve proposal',()=>{if(options){options.scrollIntoView({behavior:'smooth',block:'start'});}else reveal();},'ap-primary');
  if(v.plan?.duration||v.plan?.scheduleNote){const timeline=card(layout,'Project timeline','PROJECT SCHEDULE');if(v.plan.duration)add(timeline,'p','ap-scope','Estimated duration: '+v.plan.duration);if(v.plan.scheduleNote)add(timeline,'p','ap-scope',v.plan.scheduleNote);}
  if(v.plan?.milestones?.length){const schedule=card(layout,'Payment schedule','PROJECT MILESTONES');for(const m of root.A1ProposalPortal.amounts(v.plan,v.total)){const row=add(schedule,'div','ap-line');add(row,'span','ap-line-index',m.percent+'%');const text=add(row,'div','ap-line-name');add(text,'strong','',m.title);add(text,'p','ap-muted',m.trigger);add(row,'strong','',money(m.amount));}add(schedule,'p','ap-muted','Payment is arranged separately. No payment is charged by reviewing a proposal.');}
  if(options){options.classList.add('ap-embedded-panel');layout.append(options);}else if((office||printMode)&&v.plan?.options?.length){const upgrades=card(layout,'Available upgrades','OPTIONAL WORK');add(upgrades,'p','ap-muted','Optional upgrades are not included in the base proposal price. Any selected upgrade requires separate written approval.');for(const o of v.plan.options){const row=add(upgrades,'div','ap-line');add(row,'span','ap-line-index','');const text=add(row,'div','ap-line-name');add(text,'strong','',o.title);add(text,'p','ap-muted',o.description);add(row,'strong','','+'+money(o.price));}}
  if(sections.recommended.length){const rec=card(layout,'Recommended','NOT INCLUDED IN THE PRICE');sectionList(rec,sections.recommended,true,'R');}
  if(sections.before.length){const before=card(layout,'Before work begins','PROJECT PREPARATION');sectionList(before,sections.before);}
  if(sections.excluded.length||sections.notes.length){const notes=card(layout,'Exclusions & notes','IMPORTANT DETAILS');sectionList(notes,[...sections.excluded,...sections.notes]);}
  if(printMode){
   const authorization=original.querySelector('.cd-authorization');
   // The displayed scope, pricing, visuals and preserved project plan are already included above.
   // Retain all agreement clauses and the signature from the actual issued snapshot.
   const issued=add(layout,'section','ap-issued-document');
   for(const child of Array.from(original.children)){if(!child.matches('.cd-agreement,.cd-authorization,.cd-footer'))child.remove();}
   issued.append(original);
   if(signingUrl&&!signed&&authorization){const link=add(authorization,'a','ap-print-link','Review & sign this proposal securely');link.href=signingUrl+'#signature-slot';}
   host.prepend(layout);return true;
  }
  if(tracker){tracker.classList.add('ap-embedded-panel');layout.append(tracker);}
  const documents=card(layout,'Documents & agreement','PROJECT RECORDS');add(documents,'p','ap-muted','Review the complete itemized agreement, terms and signature record.');const actions=add(documents,'div','ap-cta');button(actions,'View full agreement',reveal,'ap-secondary');if(onPrint)button(actions,'Print / Save PDF',onPrint,'ap-secondary');if(downloadUrl){const a=add(actions,'a','ap-secondary','Download PDF');a.href=downloadUrl;}
  if(office&&!signed){const review=card(layout,'Before issuing the contract','OFFICE REVIEW ONLY');add(review,'p','ap-muted','Check the applicable Massachusetts licensing and contract requirements for this specific job. This checklist is not part of the customer agreement.');for(const item of ['Verify the contracting business and customer identities, street addresses, applicable license and registration details.','Confirm scope, materials, permits, inspections, project start and substantial completion dates.','Confirm payment dates, dollar amounts, any advance-payment limits and applicable warranty terms.','Provide required cancellation notices and obtain all required signatures and deliver the completed contract.'])add(review,'p','ap-scope','• '+item);}
  agreement=add(layout,'details','ap-agreement');add(agreement,'summary','','Read the full service agreement & signature');agreement.append(original);
  // Keep customer approval handlers, signed content and exact print document intact.
  previous?.remove();oldGallery?.remove();host.prepend(layout);
  layout.addEventListener('click',e=>{const link=e.target.closest('a[href="#signature-slot"],a[href="#proposal-agreement"]');if(link)agreement.open=true;});
  if(location.hash==='#signature-slot'||location.hash==='#proposal-agreement')agreement.open=true;
  return true;
 }

 // Invoice presentation uses the exact issued document, never recalculates or updates it.
 function mountInvoice(host,snapshot,{signed=false,office=false,onPrint,onShare,downloadUrl,printMode=false,signingUrl,paymentUrl}={}){
  const original=host.querySelector('.customer-document');if(!original)return false;
  const v=snapshotView(snapshot,original),d=snapshot.doc||{};if(!Number.isFinite(v.total)||v.total<0)return false;
  const totals=[...original.querySelectorAll('.cd-totals>div')].map(row=>({label:row.querySelector('span')?.textContent?.trim(),value:row.querySelector('b')?.textContent?.trim()})).filter(row=>row.label&&row.value);
  const balance=totals.find(t=>/^(balance due|credit balance)/i.test(t.label));
  const current=host.querySelector('.current-payment'),notice=[...host.children].find(x=>x.classList.contains('status')&&x!==current);
  const page=el('div','a1-proposal-page ap-invoice');const brand=add(page,'div','ap-brand'),logo=add(brand,'img');logo.src=snapshot.logo||original.querySelector('.cd-logo')?.getAttribute('src')||'/a1-logo.png';logo.alt='A-1 Plumbing & Heating';const ident=add(brand,'div');add(ident,'strong','','A-1 PLUMBING & HEATING');add(ident,'span','','BUILT ON TRUST.');if(printMode){const businessContact=original.querySelector('.cd-business span');if(businessContact)add(ident,'span','ap-print-contact',businessContact.textContent);}add(brand,'span','ap-badge','INVOICE'+(signed?' · SIGNED':''));
  const intro=add(page,'section','ap-intro');add(intro,'span','ap-overline','SERVICE INVOICE '+(d.invoice_number?'#'+d.invoice_number:''));add(intro,'h1','',d.title||'Plumbing & heating service');if(v.name)add(intro,'p','ap-address',v.name);if(v.address)add(intro,'p','ap-muted',v.address);if(d.created_at)add(intro,'p','ap-muted','Issued '+new Date(d.created_at).toLocaleDateString('en-US',{timeZone:'America/New_York'}));
  const contacts=[snapshot.customer?.phone,snapshot.customer?.email].filter(Boolean);if(contacts.length)add(intro,'p','ap-muted',contacts.join(' · '));
  const terms=original.querySelector('.cd-parties>div:nth-child(2)>div:last-child')?.textContent;if(terms)add(intro,'p','ap-muted',terms);
  const summary=add(page,'div','ap-stats');for(const [label,value] of [['Invoice total',money(v.total)],['Invoice',d.invoice_number?'#'+d.invoice_number:'Service'],['Record',signed?'Signed':'Issued']]){const stat=add(summary,'div');add(stat,'span','',label);add(stat,'strong','',value);}
  let agreement;
  const reveal=()=>{agreement.open=true;agreement.scrollIntoView({behavior:'smooth',block:'start'});};
  if(current){current.classList.add('ap-embedded-panel');page.append(current);}
  else if(balance){const account=card(page,'Payment summary at issue','INVOICE RECORD');const amt=add(account,'div','ap-total');add(amt,'span','',balance.label);add(amt,'strong','',balance.value);add(account,'p','ap-muted','This is the balance shown on the issued invoice, not a live payment-status check.');}
  const sections=scopeSections(v.scope,v.notes);const scope=card(page,'Work covered by this invoice','SERVICE DETAILS');add(scope,'p','ap-muted','The following describes the work billed on this invoice. Any remaining work or recommendations are identified separately when recorded.');sectionList(scope,sections.included.length?sections.included:['See the itemized charges below.'],true,'1.');
  if(v.visuals.length){if(printMode){const gallery=original.querySelector('.cd-visuals');if(gallery){const panel=card(page,'Project visuals','PROJECT PHOTOGRAPHS');const copy=gallery.cloneNode(true);copy.querySelector('h2')?.remove();panel.append(copy);gallery.remove();}}else visualHero(page,v.visuals);}
  const charges=card(page,'Itemized charges','INVOICE BREAKDOWN');for(const [i,item] of v.items.entries())priceLine(charges,item,i,true);
  const totalsGroup=add(charges,'div','ap-invoice-totals');for(const t of totals){const row=add(totalsGroup,'div',t.label==='Total'?'ap-total':'ap-line');if(t.label==='Total'){add(row,'span','',t.label);add(row,'strong','',t.value);}else{add(row,'span','ap-line-index','');add(row,'span','ap-line-name',t.label);add(row,'strong','',t.value);}}
  if(sections.recommended.length){const rec=card(page,'Recommended follow-up','NOT INCLUDED IN THIS INVOICE');sectionList(rec,sections.recommended);}if(sections.before.length){const prep=card(page,'Preparation and access','SERVICE DETAILS');sectionList(prep,sections.before);}if(sections.excluded.length||sections.notes.length){const notes=card(page,'Outstanding work, exclusions & notes','IMPORTANT DETAILS');sectionList(notes,[...sections.excluded,...sections.notes]);}
  const records=(snapshot.payments||[]).filter(p=>['paid','succeeded','completed'].includes(String(p.status||'').toLowerCase()));
  if(records.length){const history=card(page,'Payment history','RECORDED PAYMENTS');for(const p of records){const row=add(history,'div','ap-line');add(row,'span','ap-line-index','');const label=add(row,'div','ap-line-name');const date=new Date(p.created_at);add(label,'strong','',p.created_at&&Number.isFinite(date.getTime())?date.toLocaleDateString('en-US',{timeZone:'America/New_York'}):'Date not recorded');add(label,'p','ap-muted',String(p.method||'Method not recorded').replace(/_/g,' ')+(Number(p.amount)<0?' · Refund / reversal':''));add(row,'strong','',money(p.amount));}}
  if(printMode){
   page.classList.add('ap-print-invoice');
   const authorization=original.querySelector('.cd-authorization');
   // Preserve the complete agreement and signed authorization verbatim. The same invoice rows, scope, parties and totals are already shown above.
   const issued=add(page,'section','ap-issued-document');
   for(const child of Array.from(original.children)){if(!child.matches('.cd-agreement,.cd-authorization,.cd-footer'))child.remove();}
   issued.append(original);

   if(signingUrl&&!signed&&authorization){const link=add(authorization,'a','ap-print-link','Review & sign this invoice securely');link.href=signingUrl+'#signature-slot';}
   if(paymentUrl&&!signed){const p=add(page,'section','ap-card ap-payment-link');add(p,'h2','','Pay this invoice');const a=add(p,'a','ap-print-link','Open secure payment page');a.href=paymentUrl;page.insertBefore(p,issued);}
   host.prepend(page);return true;
  }
  const actions=card(page,'Invoice & records','DOCUMENTS');add(actions,'p','ap-muted','The original issued document, payment terms and signature are preserved.');const controls=add(actions,'div','ap-cta');
  button(controls,signed?'View signed invoice':'Review full invoice & signature',reveal,'ap-primary');if(office&&onShare)button(controls,'Open / share invoice',onShare,'ap-secondary');if(onPrint)button(controls,'Print / Save PDF',onPrint,'ap-secondary');if(downloadUrl){const a=add(controls,'a','ap-secondary',signed?'Download signed PDF':'Download invoice PDF');a.href=downloadUrl;}const call=add(controls,'a','ap-secondary','Questions? Call A-1');call.href='tel:3392244517';
  agreement=add(page,'details','ap-agreement');add(agreement,'summary','','Full issued invoice, terms & signature');if(notice){notice.classList.add('ap-embedded-panel');agreement.append(notice);}agreement.append(original);host.prepend(page);
  page.addEventListener('click',e=>{if(e.target.closest('a[href="#signature-slot"]'))agreement.open=true;});if(location.hash==='#signature-slot')agreement.open=true;
  return true;
 }
 root.A1ProposalPresentation={mount,mountInvoice,snapshotView,scopeSections};
})(globalThis);
