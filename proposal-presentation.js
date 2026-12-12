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
  const items=[...docEl.querySelectorAll(':scope > table.cd-items tbody tr')].map(tr=>{const cells=[...tr.cells].map(c=>c.textContent.trim());return {name:cells[0],qty:cells[1],unit:cells[2],amount:cells[3]};}).filter(x=>x.name&&x.amount);
  const scopes=[...docEl.querySelectorAll('.cd-summary .cd-scope')].map(e=>e.textContent.trim());
  const visuals=[...docEl.querySelectorAll('.cd-visual')].map(e=>({category:e.dataset.a1Visual,src:e.querySelector('img')?.getAttribute('src'),label:e.querySelector('figcaption b')?.textContent,caption:e.querySelector('figcaption span')?.textContent,notice:e.querySelector('figcaption small')?.textContent,model:e.dataset.roomModel})).filter(v=>safePhoto(v.src));
  return {title:d.title||'Your plumbing project',number:d.estimate_number||'',total:Number(d.total||0),valid:d.valid_until||'30 days from issue',address:snapshot.job?.address||[snapshot.customer?.address,snapshot.customer?.city,snapshot.customer?.state,snapshot.customer?.zip].filter(Boolean).join(', '),name:snapshot.customer?.name||'',scope:scopes[0]||d.description||'',notes:scopes[1]||'',items,visuals,plan};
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
 function mount(host,snapshot,{signed=false,office=false,onShare,onEditVisuals,onEditSettings,onPrint,downloadUrl}={}){
  const original=host.querySelector('.customer-document');if(!original)return false;
  const v=snapshotView(snapshot,original);if(!Number.isFinite(v.total)||v.total<0)return false;
  const previous=host.querySelector('.proposal-hero');const oldGallery=host.querySelector('.proposal-visual-gallery');
  const tracker=host.querySelector('.project-panel[aria-label="Project tracker"]'),options=host.querySelector('.proposal-options');
  const layout=el('div','a1-proposal-page');const brand=add(layout,'div','ap-brand');const logo=add(brand,'img');logo.src='/a1-logo.png';logo.alt='A-1 Plumbing & Heating';const ident=add(brand,'div');add(ident,'strong','','A-1 PLUMBING & HEATING');add(ident,'span','','BUILT ON TRUST.');add(brand,'span','ap-badge',signed?'SIGNED':office?'OFFICE PREVIEW':'PROPOSAL');
  visualHero(layout,v.visuals);
  const stats=add(layout,'div','ap-stats');
  for(const [name,value] of [['Project investment',money(v.total)],['Estimated on site',v.plan?.duration||'To be confirmed'],['Proposal',v.number?'#'+v.number:'Estimate']]){const stat=add(stats,'div');add(stat,'span','',name);add(stat,'strong','',value);}
  const intro=add(layout,'section','ap-intro');add(intro,'span','ap-overline','PREPARED FOR YOUR PROPERTY');add(intro,'h1','',v.title);if(v.address)add(intro,'p','ap-address',v.address);if(v.name)add(intro,'p','ap-muted','Prepared for '+v.name);add(intro,'p','ap-muted','Valid through: '+v.valid);
  const journey=add(layout,'section','ap-card ap-journey');add(journey,'h2','','Your next steps');const stages=add(journey,'div','ap-steps');for(const [i,t] of ['Review proposal','Sign agreement','Arrange payment'].entries()){const e=add(stages,'div');add(e,'span','ap-step-number',signed&&i<2?'✓':String(i+1));add(e,'strong','',t);}const ctas=add(journey,'div','ap-cta');
  let agreement;
  const reveal=()=>{agreement.open=true;agreement.scrollIntoView({behavior:'smooth',block:'start'});};
  if(office){if(onShare)button(ctas,'Open / share customer proposal',onShare,'ap-primary');if(onEditVisuals)button(ctas,'Manage project visuals',onEditVisuals,'ap-secondary');if(onEditSettings)button(ctas,'Options & milestones',onEditSettings,'ap-secondary');}else{button(ctas,signed?'View signed agreement':'Review scope & agreement',reveal,'ap-primary');const call=add(ctas,'a','ap-secondary','Questions? Call A-1');call.href='tel:3392244517';}
  const scope=card(layout,'What we will do','PROJECT SCOPE');add(scope,'p','ap-scope',v.scope||'See the itemized scope below.');
  const investment=card(layout,'Your project investment','ITEMIZED PROPOSAL');const list=add(investment,'div','ap-line-items');v.items.forEach((item,i)=>{const row=add(list,'div','ap-line');add(row,'span','ap-line-index',String(i+1).padStart(2,'0'));add(row,'span','ap-line-name',item.name);add(row,'strong','',item.amount);});const total=add(investment,'div','ap-total');add(total,'span','','Total project price');add(total,'strong','',money(v.total));
  if(v.plan?.milestones?.length){const schedule=card(layout,'Payment schedule','PROJECT MILESTONES');for(const m of root.A1ProposalPortal.amounts(v.plan,v.total)){const row=add(schedule,'div','ap-line');add(row,'span','ap-line-index',m.percent+'%');const text=add(row,'div','ap-line-name');add(text,'strong','',m.title);add(text,'p','ap-muted',m.trigger);add(row,'strong','',money(m.amount));}add(schedule,'p','ap-muted','Payment is arranged separately. No payment is charged by reviewing a proposal.');}
  if(options){options.classList.add('ap-embedded-panel');layout.append(options);}else if(office&&v.plan?.options?.length){const upgrades=card(layout,'Available upgrades','OPTIONAL WORK');for(const o of v.plan.options){const row=add(upgrades,'div','ap-line');const text=add(row,'div','ap-line-name');add(text,'strong','',o.title);add(text,'p','ap-muted',o.description);add(row,'strong','','+'+money(o.price));}}
  modelViewer(layout,v.visuals);
  if(v.notes){const notes=card(layout,'Exclusions & notes','IMPORTANT DETAILS');add(notes,'p','ap-scope',v.notes);}
  if(tracker){tracker.classList.add('ap-embedded-panel');layout.append(tracker);}
  const documents=card(layout,'Documents & agreement','PROJECT RECORDS');add(documents,'p','ap-muted','Review the complete itemized agreement, terms and signature record.');const actions=add(documents,'div','ap-cta');button(actions,'View full agreement',reveal,'ap-secondary');if(onPrint)button(actions,'Print / Save PDF',onPrint,'ap-secondary');if(downloadUrl){const a=add(actions,'a','ap-secondary','Download PDF');a.href=downloadUrl;}
  agreement=add(layout,'details','ap-agreement');add(agreement,'summary','','Full agreement & signature');agreement.append(original);
  // Keep customer approval handlers, signed content and exact print document intact.
  previous?.remove();oldGallery?.remove();host.prepend(layout);
  layout.addEventListener('click',e=>{const link=e.target.closest('a[href="#signature-slot"],a[href="#proposal-agreement"]');if(link)agreement.open=true;});
  if(location.hash==='#signature-slot'||location.hash==='#proposal-agreement')agreement.open=true;
  return true;
 }
 root.A1ProposalPresentation={mount,snapshotView};
})(globalThis);
