/* Local-only contact import. No contact data is transmitted until the normal client save. */
(function(root){
 const fields=['name','email','phone','address','city','state','zip'];
 const clean=(v,max=300)=>String(v??'').replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,max);
 function splitEscaped(s,delimiter){const a=[];let part='',escaped=false;for(const ch of String(s||'')){if(escaped){part+='\\'+ch;escaped=false;}else if(ch==='\\'){escaped=true;}else if(ch===delimiter){a.push(part);part='';}else part+=ch;}if(escaped)part+='\\';a.push(part);return a;}
 const unescape=s=>String(s||'').replace(/\\([nN,;\\])/g,(_,c)=>c.toLowerCase()==='n'?' ':c);
 function decodeQP(s){try{const b=[];for(let i=0;i<s.length;i++){if(s[i]==='='&&/^[0-9a-f]{2}$/i.test(s.slice(i+1,i+3))){b.push(parseInt(s.slice(i+1,i+3),16));i+=2;}else{b.push(...new TextEncoder().encode(s[i]));}}return new TextDecoder().decode(new Uint8Array(b));}catch{return s;}}
 function parseVCards(text){
  if(typeof text!=='string'||text.length>5000000)throw Error('Choose a contact card file under 5 MB.');
  const raw=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'),lines=[];
  for(const l of raw.split('\n')){const last=lines.at(-1);if(last&&/ENCODING=QUOTED-PRINTABLE/i.test(last.slice(0,last.indexOf(':')))&&last.endsWith('=')){lines[lines.length-1]=last.slice(0,-1)+l.replace(/^[ \t]/,'');}else if(last&&/^[ \t]/.test(l)){lines[lines.length-1]+=l.slice(1);}else lines.push(l);}
  const result=[];let card=null;
  const priority=p=>/\bPREF(?:=1\b|[;,]|$)/i.test(p)?0:1;
  for(const line of lines){if(/^BEGIN:VCARD\s*$/i.test(line)){card={name:'',structured:'',org:'',tel:[],mail:[],adr:[]};continue;}if(!card)continue;
   if(/^END:VCARD\s*$/i.test(line)){const name=clean(card.name||card.structured||card.org,160),phones=[...new Set(card.tel.sort((a,b)=>a.rank-b.rank).map(x=>x.value).filter(Boolean))],emails=[...new Set(card.mail.sort((a,b)=>a.rank-b.rank).map(x=>x.value).filter(Boolean))],addresses=card.adr.sort((a,b)=>a.rank-b.rank).map(x=>x.value);if(name||phones.length||emails.length){result.push({name,phones,emails,addresses});if(result.length>5000)throw Error('Export a smaller contact list (up to 5,000 contacts).');}card=null;continue;}
   const at=line.indexOf(':');if(at<0)continue;const params=line.slice(0,at),key=params.split(';')[0].split('.').pop().toUpperCase();if(!['FN','N','ORG','TEL','EMAIL','ADR'].includes(key))continue;
   let value=line.slice(at+1);if(/ENCODING=QUOTED-PRINTABLE/i.test(params))value=decodeQP(value);const rank=priority(params);
   if(key==='FN')card.name=unescape(value);else if(key==='N'){const n=splitEscaped(value,';').map(unescape);card.structured=[n[3],n[1],n[2],n[0],n[4]].filter(Boolean).join(' ');}else if(key==='ORG')card.org=splitEscaped(value,';').map(unescape).filter(Boolean).join(' ');else if(key==='TEL'){card.tel.push({rank,value:clean(unescape(value).replace(/^tel:/i,''),100)});}else if(key==='EMAIL'){card.mail.push({rank,value:clean(unescape(value).replace(/^mailto:/i,''),320)});}else if(key==='ADR'){const a=splitEscaped(value,';').map(unescape);card.adr.push({rank,value:{address:clean([a[2],a[1],a[0]].filter(Boolean).join(', ')),city:clean(a[3]),state:clean(a[4]),zip:clean(a[5],30),country:clean(a[6])}});}
  }
  if(!result.length)throw Error('No contact cards found. Choose a .vcf file exported from Contacts.');return result;
 }
 const asArray=v=>v==null?[]:Array.isArray(v)?v:[v];
 function fromPicker(c){
  const addresses=asArray(c.address).filter(a=>a&&typeof a==='object').map(a=>({address:clean([...asArray(a.addressLine??a.street??a.streetAddress),a.dependentLocality].filter(Boolean).join(', ')),city:clean(a.city??a.locality),state:clean(a.region??a.state),zip:clean(a.postalCode??a.zip??a.postal_code,30),country:clean(a.country)})).filter(a=>a.address||a.city||a.state||a.zip);
  return {name:clean(asArray(c.name)[0],160),phones:asArray(c.tel).map(x=>clean(x,100)).filter(Boolean),emails:asArray(c.email).map(x=>clean(x,320)).filter(Boolean),addresses};
 }
 function values(c,phone=0,email=0,address=0){const a=c.addresses[address]||{};return {name:clean(c.name,160),phone:clean(c.phones[phone],100),email:clean(c.emails[email],320),address:clean(a.address),city:clean(a.city),state:clean(a.state),zip:clean(a.zip,30)};}
 function matching(c,clients){const digits=x=>String(x||'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');return clients.filter(x=>(c.email&&x.email&&c.email.toLowerCase()===String(x.email).trim().toLowerCase())||(digits(c.phone).length>=7&&digits(c.phone)===digits(x.phone)));}
 function install({form,clients=()=>[],onExisting,active=()=>true}){
  const by=id=>document.getElementById(id),area=by('contactImport'),picker=by('pickClientContact'),file=by('clientContactFile'),panel=by('contactImportPanel'),status=by('contactImportStatus');
  if(!form||!area||!picker||!file||!panel||!status)return;
  const ids={name:'clientName',email:'clientEmail',phone:'clientPhone',address:'clientAddress',city:'clientCity',state:'clientState',zip:'clientZip'};
  const make=(tag,text,parent)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(parent)parent.append(e);return e;};
  const button=(label,parent,fn)=>{const b=make('button',label,parent);b.type='button';b.onclick=fn;return b;};
  let generation=0,cards=[];
  const clear=()=>{generation++;cards=[];file.value='';panel.replaceChildren();status.textContent='';};
  form.addEventListener('reset',clear);
  by('cancelCustomerBtn')?.addEventListener('click',clear);
  let lastFilled={};
  form.addEventListener('reset',()=>{lastFilled={};});
  function fillContact(c,v,{automatic=false,addressSupported=true}={}){
   if(!active())return false;
   const conflicts=fields.filter(k=>v[k]&&by(ids[k]).value.trim()&&by(ids[k]).value.trim()!==v[k]&&by(ids[k]).value.trim()!==lastFilled[k]&&!(k==='state'&&by(ids[k]).value==='MA'));
   if(conflicts.length&&!confirm('Replace the existing details in '+conflicts.join(', ')+' with the selected contact?'))return false;
   const matches=matching(v,clients());
   for(const k of fields){const e=by(ids[k]);if(v[k]){e.value=v[k];lastFilled[k]=v[k];e.dispatchEvent(new Event('input',{bubbles:true}));}else if(lastFilled[k]&&e.value===lastFilled[k]&&k!=='state'){e.value='';delete lastFilled[k];e.dispatchEvent(new Event('input',{bubbles:true}));}}
   panel.replaceChildren();
   const addressNote=v.address?'':!addressSupported?' Your browser does not share contact addresses; enter the service address if needed.':' No street address was shared for this contact.';
   status.textContent=(automatic?'Contact details filled automatically.':'Contact details filled.')+addressNote+(matches.length?' Possible duplicate: '+matches.map(x=>x.name).slice(0,3).join(', ')+'.':' Review and save the client.');
   if(matches.length===1&&onExisting)button('Open existing client instead',panel,()=>{clear();onExisting(matches[0].id);});
   if(c.phones.length>1||c.emails.length>1||c.addresses.length>1)button('Choose a different phone, email or address',panel,()=>showContact(c,addressSupported));
   return true;
  }
  function showContact(c,addressSupported=true){panel.replaceChildren();make('h3','Review imported contact',panel);make('p',c.name||'Unnamed contact',panel);
   const select=(label,list,format)=>{const wrap=make('label',label,panel),s=make('select',undefined,wrap);const none=make('option','Do not import',s);none.value='-1';list.forEach((v,i)=>{const o=make('option',format(v),s);o.value=String(i);});s.value=list.length?'0':'-1';return s;};
   const tel=select('Phone',c.phones,String),mail=select('Email',c.emails,String),adr=select('Address',c.addresses,a=>[a.address,a.city,a.state,a.zip,a.country].filter(Boolean).join(', ')||'Address');
   button('Use contact details',panel,()=>{if(fillContact(c,values(c,Number(tel.value),Number(mail.value),Number(adr.value)),{addressSupported})){cards=[];file.value='';}});
   if(cards.length>1)button('Choose another contact',panel,showList);
   button('Cancel import',panel,clear);
  }
  function showList(){panel.replaceChildren();if(cards.length===1){showContact(cards[0]);return;}make('h3','Choose one contact',panel);make('p',cards.length+' contacts loaded privately on this device. Only the chosen contact fills the form.',panel);const search=make('input',undefined,panel);search.type='search';search.placeholder='Search name, phone or email';search.setAttribute('aria-label','Search imported contacts');const list=make('div',undefined,panel);function render(){list.replaceChildren();const q=search.value.trim().toLowerCase(),matches=cards.filter(c=>[c.name,...c.phones,...c.emails].join(' ').toLowerCase().includes(q));for(const c of matches.slice(0,50)){button([c.name||'Unnamed contact',c.phones[0]||c.emails[0]].filter(Boolean).join(' · '),list,()=>showContact(c));}if(!matches.length)make('p','No matching contacts.',list);if(matches.length>50)make('p','Showing first 50. Search to narrow the list.',list);}search.oninput=render;render();button('Cancel import',panel,clear);}
  picker.hidden=typeof navigator.contacts?.select!=='function';
  picker.onclick=async()=>{const g=++generation;try{const allowed=typeof navigator.contacts.getProperties==='function'?await navigator.contacts.getProperties():['name','tel','email'];const selected=await navigator.contacts.select(['name','tel','email','address'].filter(x=>allowed.includes(x)),{multiple:false});if(g!==generation||!active())return;if(!selected.length)return;cards=selected.map(fromPicker);const contact=cards[0];const addressSupported=allowed.includes('address');if(contact){if(!fillContact(contact,values(contact),{automatic:true,addressSupported}))showContact(contact,addressSupported);else cards=[];}}catch(e){if(g===generation&&active()&&e.name!=='AbortError')status.textContent='Direct contacts access is unavailable. Use Import contact card instead.';}};
  file.onchange=async()=>{const f=file.files?.[0];if(!f)return;const g=++generation;panel.replaceChildren();status.textContent='Reading contact card on this device…';try{if(f.size>5000000)throw Error('Choose a .vcf file under 5 MB.');const text=await f.text();if(g!==generation||!active())return;cards=parseVCards(text);status.textContent='';showList();}catch(e){if(g===generation&&active())status.textContent=e.message;}finally{if(g===generation)file.value='';}};
  return {clear};
 }
 root.A1ContactImport={parseVCards,fromPicker,values,matching,install};
})(globalThis);
