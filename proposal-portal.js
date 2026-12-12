/* Public proposal presentation data: owner-set, validated, immutable per signing link. */
(function(root){
 const money=n=>Number(n).toLocaleString('en-US',{style:'currency',currency:'USD'});
 const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
 const idOK=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v||''));
 const privateText=/\b(?:truck[\s-]*(?:fee|charge|roll)|dispatch[\s-]*(?:fee|charge)|mobilization|service[\s-]*call[\s-]*(?:fee|charge)|misc(?:ellaneous)?\.?[\s-]+fittings|fittings[\s-]+allowance|contingency|markup|raw material cost)\b/i;
 function publicText(v,max,required=false){const s=String(v??'').trim();if(s.length>max||required&&!s||privateText.test(s))throw Error('Enter customer-safe wording within the field limit; keep internal pricing in the office.');return s;}
 function cents(v){if(v===null||v===undefined||String(v).trim()==='')throw Error('Enter a valid price.');const n=Number(v),c=Math.round(n*100);if(!Number.isFinite(n)||n<0||n>1000000000||Math.abs(n*100-c)>.0001)throw Error('Enter a nonnegative price with at most two decimals.');return c;}
 function validate(raw={}){
  const duration=publicText(raw.duration,140),scheduleNote=publicText(raw.scheduleNote,600);
  if(!Array.isArray(raw.options||[])||(raw.options||[]).length>12)throw Error('Use at most 12 optional upgrades.');
  if(!Array.isArray(raw.milestones||[])||(raw.milestones||[]).length>8)throw Error('Use at most 8 payment milestones.');
  const ids=new Set(),options=(raw.options||[]).map(o=>{
   if(!idOK(o.id)||ids.has(o.id)||!['package','upgrade'].includes(o.type))throw Error('Invalid or duplicate option.');
   ids.add(o.id);
   return {id:o.id,type:o.type,title:publicText(o.title,120,true),description:publicText(o.description,600,true),price:cents(o.price)/100};
  });
  const milestones=(raw.milestones||[]).map(m=>{
   const pct=Number(m.percent),basis=Math.round(pct*100);
   if(!Number.isFinite(pct)||pct<=0||pct>100||Math.abs(pct*100-basis)>.0001)throw Error('Each milestone must have a positive percentage (up to two decimals).');
   return {title:publicText(m.title,100,true),trigger:publicText(m.trigger,240,true),percent:basis/100};
  });
  if(milestones.length&&milestones.reduce((n,m)=>n+Math.round(m.percent*100),0)!==10000)throw Error('Payment milestones must total 100%.');
  return {duration,scheduleNote,options,milestones};
 }
 function active(p){return !!(p&&(p.duration||p.scheduleNote||p.options?.length||p.milestones?.length));}
 function amounts(p,total){const base=cents(total),ms=p.milestones||[];if(!ms.length)return [];const shares=ms.map(m=>({m,amount:Math.floor(base*Math.round(m.percent*100)/10000),remainder:base*Math.round(m.percent*100)%10000}));const order=[...shares].sort((a,b)=>b.remainder-a.remainder);let left=base-shares.reduce((n,m)=>n+m.amount,0);for(let i=0;i<left;i++)order[i%order.length].amount++;return shares.map(x=>({...x.m,amount:x.amount/100}));}
 function selection(p,total,ids){
  if(!Array.isArray(ids)||ids.length>12||new Set(ids).size!==ids.length)throw Error('Choose valid, distinct options.');
  const selected=ids.map(id=>{const o=(p.options||[]).find(x=>x.id===id);if(!o)throw Error('An option is unavailable; reopen your proposal.');return o;});
  if(selected.filter(o=>o.type==='package').length>1)throw Error('Choose only one package upgrade.');
  const sum=cents(total)+selected.reduce((n,o)=>n+cents(o.price),0);if(!Number.isSafeInteger(sum)||sum>100000000000)throw Error('Option total is too large.');
  return {selected,total:sum/100};
 }
 function capture(html){const m=String(html||'').match(/<div class="cd-proposal-data" hidden data-config="([^"]*)"><\/div>/);if(!m)return null;return validate(JSON.parse(decodeURIComponent(m[1])));}
 function agreement(p,total){if(!active(p))return '';p=validate(p);return '<div class="cd-proposal-data" hidden data-config="'+encodeURIComponent(JSON.stringify(p))+'"></div>'+((p.duration||p.scheduleNote||p.milestones.length)?'<section class="cd-project-plan"><h2>Project timeline & payment schedule</h2>'+(p.duration?'<p><b>Estimated duration:</b> '+esc(p.duration)+'</p>':'')+(p.scheduleNote?'<p>'+esc(p.scheduleNote)+'</p>':'')+(p.milestones.length?'<table class="cd-items"><thead><tr><th>Milestone / when due</th><th>Share</th><th>Amount</th></tr></thead><tbody>'+amounts(p,total).map(m=>'<tr><td>'+esc(m.title)+'<br><small>'+esc(m.trigger)+'</small></td><td>'+m.percent+'%</td><td>'+money(m.amount)+'</td></tr>').join('')+'</tbody></table><p>Payment is collected only through a separately issued invoice or authorized payment request. No charge is made by viewing or approving this proposal.</p>':'')+'</section>':'');}
 root.A1ProposalPortal={validate,active,amounts,selection,capture,agreement,money,privateText};
})(globalThis);
