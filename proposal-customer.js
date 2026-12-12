(function(root){
 const P=root.A1ProposalPortal;
 const make=(tag,text,parent)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(parent)parent.append(e);return e;};
 const action=(label,parent,fn)=>{const b=make('button',label,parent);b.type='button';b.onclick=fn;return b;};
 function showGallery(app){
  const hero=app.querySelector('.proposal-hero'),original=[...app.querySelectorAll('.cd-visual')];
  if(!hero||!original.length)return;
  const section=make('section',undefined);section.className='project-panel proposal-visual-gallery';make('h2','See your proposed project',section);
  const notice=make('p','Swipe or use the arrows to review the selected project images. Concepts are illustrative, not verified installation plans.',section);
  const strip=make('div',undefined,section);strip.className='proposal-gallery-strip';strip.tabIndex=0;strip.setAttribute('aria-label','Project image gallery');
  for(const source of original){const f=source.cloneNode(true);f.removeAttribute('data-caption');strip.append(f);}
  const nav=make('div',undefined,section);nav.className='proposal-gallery-nav';let selected=0;
  const label=make('span','1 of '+original.length,nav);
  function go(i){selected=Math.max(0,Math.min(original.length-1,i));strip.children[selected].scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'});label.textContent=(selected+1)+' of '+original.length;prev.disabled=selected===0;next.disabled=selected===original.length-1;}
  const prev=action('Previous',nav,()=>go(selected-1)),next=action('Next',nav,()=>go(selected+1));prev.disabled=true;next.disabled=original.length<2;
  strip.addEventListener('scroll',()=>{const nearest=[...strip.children].map((e,i)=>({i,d:Math.abs(e.offsetLeft-strip.offsetLeft-strip.scrollLeft)})).sort((a,b)=>a.d-b.d)[0];if(nearest){selected=nearest.i;label.textContent=(selected+1)+' of '+original.length;prev.disabled=selected===0;next.disabled=selected===original.length-1;}},{passive:true});
  const existing=original.findIndex(f=>['existing','problem'].includes(f.dataset.a1Visual)),concept=original.findIndex(f=>f.dataset.a1Visual==='concept');
  if(existing>=0&&concept>=0){const compare=make('div',undefined,section);compare.className='proposal-gallery-nav';make('p','Compare existing conditions with the proposed concept (views may differ).',compare);action('Existing conditions',compare,()=>go(existing));action('Proposed concept',compare,()=>go(concept));}
  hero.after(section);
 }
 function showPlan(app,s,token,onApproval){
  const state=s.proposal,hero=app.querySelector('.proposal-hero');if(!hero||!state?.details||!P.active(state.details))return;
  const p=P.validate(state.details),base=Number(s.snapshot.doc.total);
  const section=make('section',undefined);section.className='project-panel proposal-options';section.setAttribute('aria-label','Project options and customer response');
  make('h2',s.signed_at?'Your approved project plan':'Customize your project',section);
  if(p.duration)make('p','Estimated duration: '+p.duration,section);
  if(p.scheduleNote)make('p',p.scheduleNote,section);
  const milestoneAmounts=[];
  if(p.milestones.length){
   make('h3','Proposed payment milestones',section);
   for(const m of P.amounts(p,base)){const row=make('div',undefined,section);row.className='proposal-option-row';const left=make('div',undefined,row);make('strong',m.title+' · '+m.percent+'%',left);make('small',m.trigger,left);milestoneAmounts.push(make('strong',P.money(m.amount),row));}
   make('small','Amounts adjust to the selected options. Payment is requested separately; no charge is made here.',section);
  }
  if(s.signed_at){hero.after(section);return;}
  let selected=new Set(),busy=false,lastPayload='',lastId=null;
  const boxes=[];
  if(p.options.length){
   make('h3','Optional package upgrades and extras',section);
   make('p','Choose at most one package upgrade and any extras. Selecting options updates the preview immediately. Apply them to generate the revised quote automatically. You will review and sign separately.',section);
   for(const o of p.options){
    const row=make('label',undefined,section);row.className='proposal-option-row proposal-option-choice';
    const input=make('input',undefined,row);input.type=o.type==='package'?'radio':'checkbox';if(o.type==='package')input.name='proposal-package';
    const detail=make('div',undefined,row);make('strong',o.title,detail);make('small',o.description,detail);make('strong','+'+P.money(o.price),row);boxes.push({o,input});
    input.onchange=()=>{if(o.type==='package'){for(const b of boxes.filter(b=>b.o.type==='package'))selected.delete(b.o.id);if(input.checked)selected.add(o.id);}else if(input.checked)selected.add(o.id);else selected.delete(o.id);sync();};
   }
  }
  const totalBox=make('div',undefined,section);totalBox.className='proposal-option-total';make('small','Updated project investment',totalBox);const total=make('strong',P.money(base),totalBox);
  const controls=make('div',undefined,section);controls.className='proposal-response-actions';
  const reset=action('Keep original quote',controls,()=>{selected.clear();for(const b of boxes)b.input.checked=false;sync();});
  const messageLabel=make('label','Questions or requested changes',section);const message=make('textarea',undefined,messageLabel);message.rows=3;message.maxLength=2000;message.placeholder='Tell A-1 what you would like to change.';
  const status=make('p','',section);status.setAttribute('role','status');
  const requestOptions=action('Apply selected options & update proposal',section,()=>send('options'));requestOptions.className='proposal-response-primary';
  const revision=action('Request a revision',section,()=>send('revision'));
  const approve=action('Confirm proposal for contract review',section,()=>send('approve_base'));approve.className='proposal-response-primary';
  const signLink=make('a','Review agreement and sign',section);signLink.href='#signature-slot';
  const latest=make('p','',section);latest.className='proposal-response-note';
  function sync(){
   const result=P.selection(p,base,[...selected]);total.textContent=P.money(result.total);P.amounts(p,result.total).forEach((m,i)=>{if(milestoneAmounts[i])milestoneAmounts[i].textContent=P.money(m.amount);});
   requestOptions.hidden=!p.options.length;requestOptions.disabled=busy||!selected.size;reset.hidden=!selected.size;reset.disabled=busy;
   approve.disabled=busy||selected.size>0;revision.disabled=busy||!message.value.trim();message.disabled=busy;
   for(const b of boxes)b.input.disabled=busy;
   const canSign=state.latest?.kind==='approve_base'&&!selected.size;
   signLink.hidden=!canSign;onApproval?.(canSign);
   latest.textContent=state.latest?({approve_base:'Proposal review confirmed. The contract is not signed yet.',options:'Your option selection was recorded. Review the updated agreement before signing.',revision:'Your revision request is saved. A-1 will review it; no contract or payment has been authorized.'}[state.latest.kind]||''):'Review the original proposal or request a change before signing.';
  }
  async function send(kind){
   if(busy)return;
   if(kind==='approve_base'&&selected.size)return;
   if(kind==='options'&&message.value.trim()){status.textContent='Send custom changes using Request a revision, or clear the message to apply pre-priced options automatically.';return;}
   if(kind==='options'&&!confirm('Apply the selected upgrades to the quote at '+P.money(P.selection(p,base,[...selected]).total)+'? This updates the proposal but does not sign it or charge you.'))return;
   if(kind==='approve_base'&&!confirm('Confirm that you want to review the original quote without upgrades? This does not sign the agreement or charge you.'))return;
   const payload={token,kind,selected_ids:kind==='approve_base'?[]:[...selected],message:kind==='approve_base'?'':message.value.trim()};
   const key=JSON.stringify(payload);if(key!==lastPayload){lastPayload=key;lastId=crypto.randomUUID();}
   busy=true;sync();status.textContent='Saving your response…';
   try{
    const r=await fetch('/api/documents?feature=proposal-request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,id:lastId}),signal:AbortSignal.timeout(25000)}),j=await r.json();
    if(!r.ok||!j.id)throw Error(j.error||'Your response could not be confirmed. Try the same request again.');
    if(kind==='options'&&j.revised_token){status.textContent='Updated proposal prepared. Opening the revised agreement…';location.replace('/customer-sign.html?token='+encodeURIComponent(j.revised_token));return;}
    state.latest=j;status.textContent=kind==='approve_base'?'Review confirmed. Continue to the separate agreement signature.':'Request recorded. Contact A-1 if you need immediate assistance.';
    lastPayload='';lastId=null;if(kind==='approve_base')message.value='';
   }catch(e){status.textContent=e.message+' No contract or payment was authorized.';}finally{busy=false;sync();}
  }
  message.oninput=sync;sync();hero.after(section);
 }
 root.A1CustomerProposal={showGallery,showPlan};
})(globalThis);
