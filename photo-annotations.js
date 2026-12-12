// Client-only annotation editor: source photo stays untouched. The exported copy
// contains a permanent disclaimer and only contractor-entered routes and labels.
(function(root){
 const colors={hot:{label:'Hot water',hex:'#df3b32'},cold:{label:'Cold water',hex:'#2684e8'},drain:{label:'Drain / waste',hex:'#5cb85c'},vent:{label:'Vent',hex:'#9c63dc'},general:{label:'General / equipment',hex:'#efb946'}};
 const bounded=n=>Number.isFinite(n)&&n>=0&&n<=1;
 const clamp=n=>Math.max(0,Math.min(1,n));
 function validMark(m){
  return !!m&&Object.hasOwn(colors,m.system)&&['route','arrow','note'].includes(m.type)&&Array.isArray(m.points)&&m.points.length>0&&m.points.length<=300&&m.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(bounded))&&typeof m.label==='string'&&m.label.length<=90;
 }
 function drawAnnotations(canvas,image,marks,{exportCopy=false}={}){
  if(!image||!image.naturalWidth||!image.naturalHeight)throw Error('Choose a source photograph.');
  if(!Array.isArray(marks)||marks.length>40||!marks.every(validMark))throw Error('Invalid annotation data.');
  const scale=Math.min(1,1100/Math.max(image.naturalWidth,image.naturalHeight)),w=Math.max(1,Math.round(image.naturalWidth*scale)),h=Math.max(1,Math.round(image.naturalHeight*scale)),footer=exportCopy?Math.max(48,Math.round(w*.075)):0;
  canvas.width=w;canvas.height=h+footer;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Drawing is unavailable on this device.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h+footer);ctx.drawImage(image,0,0,w,h);
  ctx.lineCap='round';ctx.lineJoin='round';
  const lineWidth=Math.max(4,w*.007),font=Math.max(14,Math.round(w*.024));
  for(const m of marks){
   const points=m.points.map(([x,y])=>[x*w,y*h]),color=colors[m.system].hex;
   const [x,y]=points[0],last=points.at(-1);
   if(m.type==='note'||points.length===1){ctx.beginPath();ctx.arc(x,y,lineWidth*1.8,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();}
   else{
    for(const [stroke,width] of [['#222',lineWidth+3],[color,lineWidth]]){
     ctx.beginPath();ctx.moveTo(x,y);for(const p of points.slice(1))ctx.lineTo(...p);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();
    }
    if(m.type==='arrow'){const prev=points.at(-2),angle=Math.atan2(last[1]-prev[1],last[0]-prev[0]),len=lineWidth*4;ctx.beginPath();ctx.moveTo(last[0],last[1]);ctx.lineTo(last[0]-len*Math.cos(angle-.5),last[1]-len*Math.sin(angle-.5));ctx.lineTo(last[0]-len*Math.cos(angle+.5),last[1]-len*Math.sin(angle+.5));ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#222';ctx.lineWidth=1;ctx.stroke();}
   }
   if(m.label.trim()){
    ctx.font='bold '+font+'px system-ui,sans-serif';const max=Math.max(1,w-16),text=m.label.trim();let display=text;
    while(display.length>1&&ctx.measureText(display).width>max-14)display=display.slice(0,-1);
    if(display!==text)display=display.slice(0,-1)+'…';
    const tw=ctx.measureText(display).width+14,th=font+14,tx=Math.max(4,Math.min(w-tw-4,last[0]+8)),ty=Math.max(4,Math.min(h-th-4,last[1]-th-8));
    ctx.fillStyle='#211d19';ctx.fillRect(tx,ty,tw,th);ctx.fillStyle=color;ctx.fillRect(tx,ty,4,th);ctx.fillStyle='#fff';ctx.textBaseline='middle';ctx.fillText(display,tx+9,ty+th/2);
   }
  }
  if(exportCopy){ctx.fillStyle='#382c25';ctx.fillRect(0,h,w,footer);ctx.fillStyle='#fff';ctx.font='bold '+Math.max(11,Math.min(16,Math.floor(w/35)))+'px system-ui,sans-serif';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText('CONCEPTUAL ROUTING — NOT A MEASURED INSTALLATION PLAN',w/2,h+footer/2,w-12);ctx.textAlign='start';}
 }
 function openEditor({parent,imageData,caption='',onExport,onClose}){
  if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(String(imageData)))throw Error('Choose a valid project photograph.');
  const make=(tag,text,p=parent)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;p.append(el);return el;};
  const action=(label,p,fn)=>{const b=make('button',label,p);b.type='button';b.onclick=fn;return b;};
  parent.replaceChildren();make('h3','Annotate project photograph');make('p','Mark only routes and components you have personally verified or intend to propose. This is a conceptual visual, not a code-compliance or construction plan.');
  const controls=make('div');controls.className='item-grid entry-grid';
  const typeLabel=make('label','Tool',controls),type=make('select',undefined,typeLabel);for(const [value,label] of [['route','Trace route'],['arrow','Draw arrow'],['note','Place label']]){const opt=make('option',label,type);opt.value=value;}
  const systemLabel=make('label','System',controls),system=make('select',undefined,systemLabel);for(const [value,info] of Object.entries(colors)){const opt=make('option',info.label,system);opt.value=value;}
  const labelField=make('label','Optional label (e.g. proposed hot water)',parent),label=make('input',undefined,labelField);label.maxLength=90;
  const canvas=make('canvas');canvas.style.cssText='width:100%;height:auto;display:block;touch-action:none;border:1px solid #ccc;border-radius:10px;background:#eae4d9';canvas.setAttribute('aria-label','Tap or drag to mark the photo');
  const instruction=make('p','Loading source photo…');instruction.setAttribute('role','status');
  const toolbar=make('div');toolbar.className='job-toolbar';
  const marks=[];let active=null,pointer=null,ready=false;
  const image=new Image();image.src=imageData;
  const redraw=()=>{if(ready)drawAnnotations(canvas,image,active?[...marks,active]:marks);};
  const undo=action('Undo',toolbar,()=>{marks.pop();redraw();update();});
  const clear=action('Clear marks',toolbar,()=>{if(marks.length&&confirm('Clear all annotations?')){marks.length=0;redraw();update();}});
  const close=action('Close editor',toolbar,()=>{if(marks.length&&!confirm('Discard unsaved annotations?'))return;parent.replaceChildren();onClose?.();});
  const exportBtn=action('Preview annotated copy',toolbar,async()=>{if(!ready||!marks.length)return;exportBtn.disabled=true;try{const output=document.createElement('canvas');drawAnnotations(output,image,marks,{exportCopy:true});await onExport(output.toDataURL('image/jpeg',.82),'Annotated routing — illustrative only'+(caption?' · '+caption:''));parent.replaceChildren();onClose?.();}catch(e){instruction.textContent=e.message;update();}});exportBtn.className='convert';
  const update=()=>{undo.disabled=!marks.length;clear.disabled=!marks.length;exportBtn.disabled=!ready||!marks.length||!!active;instruction.textContent=ready?(marks.length+' of 40 marks. '+(type.value==='note'?'Tap the photo to place a label.':'Drag to draw a route or arrow.')):'Loading source photo…';};
  const point=e=>{const rect=canvas.getBoundingClientRect();return [clamp((e.clientX-rect.left)/rect.width),clamp((e.clientY-rect.top)/rect.height)];};
  canvas.onpointerdown=e=>{if(!ready||active||marks.length>=40||e.button>0)return;if(type.value==='note'&&!label.value.trim()){instruction.textContent='Enter a label first.';return;}e.preventDefault();pointer=e.pointerId;try{canvas.setPointerCapture(pointer);}catch{}active={type:type.value,system:system.value,label:label.value.trim().slice(0,90),points:[point(e)]};if(active.type==='note'){marks.push(active);active=null;pointer=null;redraw();update();return;}redraw();update();};
  canvas.onpointermove=e=>{if(!active||e.pointerId!==pointer)return;e.preventDefault();const p=point(e);if(active.type==='arrow')active.points=[active.points[0],p];else if(active.points.length<300){const last=active.points.at(-1);if(Math.hypot(p[0]-last[0],p[1]-last[1])>.003)active.points.push(p);}redraw();};
  const finish=e=>{if(!active||e.pointerId!==pointer)return;if(e.type==='pointerup'){const p=point(e);if(active.type==='arrow')active.points=[active.points[0],p];else if(active.points.length<300)active.points.push(p);if(active.points.length>1&&Math.hypot(active.points[0][0]-active.points.at(-1)[0],active.points[0][1]-active.points.at(-1)[1])>.002)marks.push(active);}active=null;pointer=null;redraw();update();};
  canvas.onpointerup=finish;canvas.onpointercancel=finish;canvas.onlostpointercapture=finish;type.onchange=update;
  update();image.decode().then(()=>{ready=true;redraw();update();}).catch(()=>{instruction.textContent='The source photo could not be opened.';});
 }
 root.A1PhotoAnnotations={colors,validMark,drawAnnotations,openEditor};
})(globalThis);
