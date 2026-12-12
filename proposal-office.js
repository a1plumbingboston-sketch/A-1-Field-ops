(function(root){
 const P=root.A1ProposalPortal;
 async function open({parent,request,valid=()=>true,estimateTitle='Project proposal'}){
  const make=(tag,t,p=parent)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;p.append(e);return e;};
  const button=(t,p,fn)=>{const b=make('button',t,p);b.type='button';b.onclick=fn;return b;};
  const field=(label,p,value='',type='text',max=600)=>{const l=make('label',label,p),e=make(type==='textarea'?'textarea':'input',undefined,l);if(type!=='textarea')e.type=type;e.value=value??'';e.maxLength=max;if(type==='number'){e.min='0';e.step='.01';e.inputMode='decimal';}return e;};
  parent.replaceChildren();make('div','A-1 / PROPOSAL STUDIO').className='eyebrow';make('h2','Proposal options & milestones');make('p',estimateTitle);
  const status=make('p','Loading settings and customer requests…');status.setAttribute('role','status');
  let state;try{state=await request('proposal-settings-get');}catch(e){if(valid())status.textContent=e.message;return;}if(!valid())return;
  const details=P.validate(state.details),base=state.base_total;
  status.textContent=state.locked?'This estimate is locked. Customer requests can still be reviewed.':'These settings are included only in newly prepared proposals. Send a replacement link after saving.';
  const edit=make('fieldset');edit.className='estimate-form';edit.style.cssText='border:0;padding:0;min-width:0';
  const duration=field('Estimated project duration',edit,details.duration,'text',140);duration.placeholder='e.g. 2–3 working days, subject to access';
  const note=field('Schedule assumptions / timing',edit,details.scheduleNote,'textarea',600);
  make('h3','Package choices and optional upgrades',edit);make('p','The current quote is the base package. Add optional package upgrades (customer chooses one) and independent extras. Enter the full additional customer price, not your internal cost. Customer-confirmed pre-priced additive upgrades automatically revise an unsigned quote. Custom requests need office review. Signed quotes are never changed.',edit);
  const opts=make('div',undefined,edit),optionRows=[];
  function addOption(o={id:crypto.randomUUID(),type:'upgrade',title:'',description:'',price:''}){
   if(optionRows.length>=12)return;const card=make('section',undefined,opts);card.className='estimate-form';
   const typeLabel=make('label','Option type',card),type=make('select',undefined,typeLabel);for(const [value,label] of [['upgrade','Additional upgrade'],['package','Package upgrade (choose one)']]){const op=make('option',label,type);op.value=value;}type.value=o.type;
   const title=field('Customer-facing name',card,o.title,'text',120),description=field('Additional scope included (no replacement of existing scope)',card,o.description,'textarea',600),price=field('Additional customer price ($)',card,o.price,'number');
   const item={id:o.id,card,type,title,description,price};optionRows.push(item);button('Remove option',card,()=>{optionRows.splice(optionRows.indexOf(item),1);card.remove();});}
  for(const o of details.options)addOption(o);button('+ Add option',edit,()=>addOption());
  make('h3','Payment milestones',edit);make('p','Enter the proposed billing schedule as percentages of the base quote. The percentages must add up to 100%. Payments are not charged automatically.',edit);
  const list=make('div',undefined,edit),milestoneRows=[];
  function addMilestone(m={title:'',trigger:'',percent:''}){
   if(milestoneRows.length>=8)return;const card=make('section',undefined,list);card.className='estimate-form';
   const title=field('Milestone name',card,m.title,'text',100),trigger=field('When payment is due',card,m.trigger,'text',240),percent=field('Percent (%)',card,m.percent,'number');percent.max='100';const amount=make('p','',card);
   const show=()=>{const v=Number(percent.value);amount.textContent=Number.isFinite(v)&&v>0&&v<=100?'Approximately '+P.money(base*v/100)+' of current base quote.':'';};percent.oninput=show;show();
   const item={card,title,trigger,percent};milestoneRows.push(item);button('Remove milestone',card,()=>{milestoneRows.splice(milestoneRows.indexOf(item),1);card.remove();});}
  for(const m of details.milestones)addMilestone(m);button('+ Add payment milestone',edit,()=>addMilestone());
  const savedStatus=make('p','',edit);savedStatus.setAttribute('role','status');
  let busy=false;
  const save=button('Save proposal settings',edit,async()=>{
   if(busy||state.locked)return;try{
    const raw={duration:duration.value,scheduleNote:note.value,options:optionRows.map(o=>({id:o.id,type:o.type.value,title:o.title.value,description:o.description.value,price:o.price.value})),milestones:milestoneRows.map(m=>({title:m.title.value,trigger:m.trigger.value,percent:m.percent.value}))};
    const checked=P.validate(raw);busy=true;edit.disabled=true;savedStatus.textContent='Saving…';
    const result=await request('proposal-settings-save',{details:checked,updated_at:state.updated_at});if(!valid())return;state.updated_at=result.updated_at;savedStatus.textContent='Saved. Prepare a new proposal link to show these settings. Existing signed agreements remain unchanged.';
   }catch(e){if(valid())savedStatus.textContent=e.message;}finally{busy=false;if(valid())edit.disabled=state.locked;}
  });save.className='convert';edit.disabled=state.locked;
  const inbox=make('section');inbox.className='estimate-form';make('h3','Customer response inbox',inbox);make('p','Pre-priced options revise unsigned proposals automatically. Custom requests need your review. Responses are not signatures or payment authorizations.',inbox);
  const rows=make('div',undefined,inbox);
  function renderRequests(){rows.replaceChildren();if(!state.requests?.length){make('p','No customer responses yet.',rows);return;}
   for(const r of state.requests){const card=make('article',undefined,rows);card.className='visual-photo';make('h4',({approve_base:'Base quote review confirmed',options:'Requested package / upgrades',revision:'Revision requested'})[r.kind]||'Customer request',card);make('p',(r.status==='reviewed'?'Reviewed':'New')+' · '+new Date(r.created_at).toLocaleString(),card);if(r.selections?.length)for(const o of r.selections)make('p',o.title+' · +'+P.money(o.price),card);
    make('p','Indicative project amount: '+P.money(r.indicative_total),card);if(r.message)make('p',r.message,card);
    if(r.status==='new'){const b=button('Mark reviewed',card,async()=>{b.disabled=true;try{await request('proposal-request-review',{id:r.id});if(!valid())return;r.status='reviewed';renderRequests();}catch(e){if(valid()){b.disabled=false;make('p',e.message,card);}}});}
   }}
  renderRequests();
  button('Refresh customer responses',inbox,async()=>{try{const fresh=await request('proposal-settings-get');if(!valid())return;state.requests=fresh.requests;renderRequests();}catch(e){if(valid())status.textContent=e.message;}});
 }
 root.A1ProposalOffice={open};
})(globalThis);
