// Simple measured rectangular-room diagram. All dimensions are owner-entered;
// no inferred dimensions, geometry, pipe sizing or clearances.
(function(root){
 const number=(v)=>typeof v==='string'&&v.trim()===''?NaN:Number(v);
 const validNumber=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
 function validateLayout(raw){
  const width=number(raw.width),depth=number(raw.depth);
  if(!validNumber(width,12,1200)||!validNumber(depth,12,1200))throw Error('Enter measured inside-room width and depth in inches (12–1200).');
  if(!Array.isArray(raw.fixtures)||raw.fixtures.length>16)throw Error('Use at most 16 fixture footprints.');
  const fixtures=raw.fixtures.map((f,i)=>{
   const label=String(f.label||'').trim().slice(0,45),w=number(f.width),d=number(f.depth),x=number(f.x),y=number(f.y);
   if(!label||!validNumber(w,1,width)||!validNumber(d,1,depth)||!validNumber(x,0,width)||!validNumber(y,0,depth)||x+w>width+.000001||y+d>depth+.000001)throw Error('Fixture '+(i+1)+' needs a label, dimensions and offsets that fit inside the room.');
   const height=f.height===undefined||String(f.height).trim()===''?null:number(f.height);if(height!==null&&!validNumber(height,0,1200))throw Error('Fixture '+(i+1)+' has an invalid measured height.');return {label,width:w,depth:d,x,y,height};
  });
  const overlaps=[];for(let i=0;i<fixtures.length;i++)for(let j=i+1;j<fixtures.length;j++){const a=fixtures[i],b=fixtures[j];if(a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.depth&&a.y+a.depth>b.y)overlaps.push(a.label+' / '+b.label);}
  return {width,depth,fixtures,overlaps,title:String(raw.title||'Measured room layout').trim().slice(0,100)||'Measured room layout'};
 }
 function draw(canvas,raw){
  const p=validateLayout(raw),w=1100,h=900,margin=100,top=130,areaW=w-margin*2,areaH=600,scale=Math.min(areaW/p.width,areaH/p.depth),rw=p.width*scale,rh=p.depth*scale,ox=(w-rw)/2,oy=top+(areaH-rh)/2;
  canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Diagram drawing unavailable.');
  ctx.fillStyle='#fbf9f4';ctx.fillRect(0,0,w,h);ctx.fillStyle='#382c25';ctx.font='bold 32px system-ui';ctx.textAlign='center';ctx.fillText(p.title,w/2,52,w-50);ctx.font='20px system-ui';ctx.fillText('Owner-entered dimensions · inches',w/2,86,w-50);
  ctx.fillStyle='#fff';ctx.fillRect(ox,oy,rw,rh);ctx.strokeStyle='#ded6c8';ctx.lineWidth=1;
  // Reference grid at one-foot intervals, if legible at this scale.
  if(scale*12>=14){ctx.beginPath();for(let x=12;x<p.width;x+=12){ctx.moveTo(ox+x*scale,oy);ctx.lineTo(ox+x*scale,oy+rh);}for(let y=12;y<p.depth;y+=12){ctx.moveTo(ox,oy+y*scale);ctx.lineTo(ox+rw,oy+y*scale);}ctx.stroke();}
  ctx.strokeStyle='#382c25';ctx.lineWidth=5;ctx.strokeRect(ox,oy,rw,rh);ctx.fillStyle='#382c25';ctx.font='bold 20px system-ui';ctx.fillText(p.width+' in',ox+rw/2,oy-18,areaW);
  ctx.save();ctx.translate(ox-25,oy+rh/2);ctx.rotate(-Math.PI/2);ctx.fillText(p.depth+' in',0,0,areaH);ctx.restore();
  for(const [i,f] of p.fixtures.entries()){
   const x=ox+f.x*scale,y=oy+f.y*scale,fw=f.width*scale,fd=f.depth*scale;
   ctx.fillStyle=['#dcc4a2','#bfd7e0','#c7d6bd','#e6c8c2'][i%4];ctx.fillRect(x,y,fw,fd);ctx.strokeStyle='#635144';ctx.lineWidth=2;ctx.strokeRect(x,y,fw,fd);
   ctx.fillStyle='#302820';ctx.font='bold '+Math.max(10,Math.min(19,Math.floor(Math.min(fw,fd)/3)))+'px system-ui';ctx.textBaseline='middle';ctx.fillText(f.label,x+fw/2,y+fd/2,Math.max(1,fw-6));ctx.textBaseline='alphabetic';
  }
  ctx.fillStyle='#382c25';ctx.fillRect(0,h-100,w,100);ctx.fillStyle='#fff';ctx.font='bold 18px system-ui';ctx.fillText('CONCEPTUAL ROOM LAYOUT — FIELD MEASUREMENTS PROVIDED BY CONTRACTOR',w/2,h-61,w-32);ctx.font='16px system-ui';ctx.fillText('Verify dimensions, access, clearances and code requirements before installation.',w/2,h-30,w-32);
  return p;
 }

 function modelGeometry(raw,angle=35,elevation=35){
  const p=validateLayout(raw);if(!Number.isFinite(angle)||!Number.isFinite(elevation)||elevation<15||elevation>80)throw Error('Invalid model angle.');
  const a=angle*Math.PI/180,e=elevation*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
  const point=(x,y,z=0)=>{const X=x-p.width/2,Y=y-p.depth/2;const rx=X*ca-Y*sa,ry=X*sa+Y*ca;return {x:rx,y:ry*se-z*ce,depth:ry*ce+z*se};};
  const floor=[[0,0],[p.width,0],[p.width,p.depth],[0,p.depth]].map(v=>point(...v));
  const faces=[],labels=[];
  const palette=['#d5b58a','#a6c8d3','#b8cba9','#d9b1a7'];
  for(const [i,f] of p.fixtures.entries()){
   const corners=[[f.x,f.y],[f.x+f.width,f.y],[f.x+f.width,f.y+f.depth],[f.x,f.y+f.depth]];
   const base=corners.map(v=>point(...v)),top=corners.map(v=>point(...v,f.height??0)),color=palette[i%palette.length];
   const add=(points,fill)=>faces.push({points,fill,depth:points.reduce((n,q)=>n+q.depth,0)/points.length});
   if(f.height>0){for(let k=0;k<4;k++)add([base[k],base[(k+1)%4],top[(k+1)%4],top[k]],k%2?'#958675':'#b5a38e');}
   add(top,color);labels.push({text:f.label+(f.height===null?' · footprint':''),point:point(f.x+f.width/2,f.y+f.depth/2,f.height??0)});
  }
  return {p,floor,faces:faces.sort((a,b)=>a.depth-b.depth),labels};
 }
 function drawModel(canvas,raw,angle=35,elevation=35){
  const g=modelGeometry(raw,angle,elevation),w=1100,h=900,pts=[...g.floor,...g.faces.flatMap(f=>f.points)],minX=Math.min(...pts.map(q=>q.x)),maxX=Math.max(...pts.map(q=>q.x)),minY=Math.min(...pts.map(q=>q.y)),maxY=Math.max(...pts.map(q=>q.y)),scale=Math.min(880/Math.max(1,maxX-minX),560/Math.max(1,maxY-minY));
  const map=q=>[w/2+(q.x-(minX+maxX)/2)*scale,430+(q.y-(minY+maxY)/2)*scale];canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('3D preview is unavailable.');
  ctx.fillStyle='#fbf9f4';ctx.fillRect(0,0,w,h);
  function polygon(points,fill,stroke='#786b5d',width=2){ctx.beginPath();for(const [i,q] of points.entries()){const p=map(q);if(i)ctx.lineTo(...p);else ctx.moveTo(...p);}ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
  polygon(g.floor,'#efe5d5','#382c25',4);for(const f of g.faces)polygon(f.points,f.fill);
  ctx.textAlign='center';ctx.font='bold 17px system-ui';ctx.textBaseline='middle';for(const l of g.labels){const [x,y]=map(l.point),text=l.text;const tw=Math.min(290,ctx.measureText(text).width+18),xx=Math.max(tw/2+4,Math.min(w-tw/2-4,x)),yy=Math.max(125,Math.min(755,y-9));ctx.fillStyle='#382c25';ctx.fillRect(xx-tw/2,yy-13,tw,26);ctx.fillStyle='#fff';ctx.fillText(text,xx,yy,tw-10);}
  ctx.textBaseline='alphabetic';ctx.fillStyle='#382c25';ctx.font='bold 30px system-ui';ctx.fillText(g.p.title,w/2,51,w-40);ctx.font='20px system-ui';ctx.fillText(g.p.width+' × '+g.p.depth+' in · schematic fixture blocks',w/2,86,w-40);
  ctx.fillStyle='#382c25';ctx.fillRect(0,h-100,w,100);ctx.fillStyle='#fff';ctx.font='bold 18px system-ui';ctx.fillText('CONCEPTUAL 3D PREVIEW — NOT AN INSTALLATION DRAWING',w/2,h-61,w-24);ctx.font='16px system-ui';ctx.fillText('Unknown heights shown as footprints. Verify dimensions, access and clearances.',w/2,h-30,w-24);
  return g.p;
 }

 function openEditor({parent,onExport,onClose}){
  const make=(tag,text,p=parent)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;p.append(el);return el;};
  const button=(text,p,fn)=>{const el=make('button',text,p);el.type='button';el.onclick=fn;return el;};
  const input=(label,p,{value='',type='text',max}={})=>{const l=make('label',label,p),el=make('input',undefined,l);el.type=type;el.value=value;if(type==='number'){el.min='0';el.step='.25';el.inputMode='decimal';}if(max)el.maxLength=max;return el;};
  parent.replaceChildren();make('h3','Measured room layout');make('p','Enter inside-wall dimensions from your tape measure. This version supports rectangular rooms and rectangular fixture footprints; it does not scan the room or verify clearances. Enter fixture heights only if known; unknown heights remain flat footprints in 3D.');
  const title=input('Room name',parent,{value:'Bathroom layout',max:100}),dims=make('div');dims.className='item-grid entry-grid';const width=input('Room width (inches)',dims,{type:'number'}),depth=input('Room depth (inches)',dims,{type:'number'});
  const list=make('div');const fixtures=[];const canvas=make('canvas');canvas.style.cssText='width:100%;height:auto;display:none;border:1px solid #ddd;border-radius:10px';canvas.setAttribute('aria-label','Room layout preview');
  const status=make('p','Enter measured room dimensions.');status.setAttribute('role','status');const toolbar=make('div');toolbar.className='job-toolbar';
  const read=()=>({title:title.value,width:width.value,depth:depth.value,fixtures:fixtures.map(f=>Object.fromEntries(Object.entries(f.fields).map(([k,v])=>[k,v.value])))});
  let checked=false,mode='plan';
  const viewLabel=make('label','Model rotation',parent),angle=make('input',undefined,viewLabel);angle.type='range';angle.min='0';angle.max='360';angle.step='5';angle.value='35';viewLabel.hidden=true;
  const elevLabel=make('label','Viewing angle',parent),elev=make('input',undefined,elevLabel);elev.type='range';elev.min='15';elev.max='80';elev.value='35';elevLabel.hidden=true;
  const renderView=()=>mode==='model'?drawModel(canvas,read(),Number(angle.value),Number(elev.value)):draw(canvas,read());
  const rotate=()=>{if(checked&&mode==='model')try{renderView();}catch(e){status.textContent=e.message;}};angle.oninput=rotate;elev.oninput=rotate;
  const preview=button('Preview layout',toolbar,()=>{try{mode='plan';viewLabel.hidden=true;elevLabel.hidden=true;const p=renderView();canvas.style.display='block';checked=true;exportBtn.disabled=!!p.overlaps.length;status.textContent=p.overlaps.length?'Overlapping footprints: '+p.overlaps.join(', ')+'. Correct positions before exporting.':'Preview based on your entered measurements. Review before saving.';}catch(e){checked=false;exportBtn.disabled=true;status.textContent=e.message;}});
  const modelBtn=button('Preview rotatable 3D model',toolbar,()=>{try{mode='model';const p=renderView();canvas.style.display='block';checked=true;viewLabel.hidden=false;elevLabel.hidden=false;exportBtn.disabled=!!p.overlaps.length;status.textContent=p.overlaps.length?'Resolve overlapping footprints before exporting.':'Rotate or tilt the schematic. Only entered heights are shown as 3D blocks.';}catch(e){checked=false;exportBtn.disabled=true;status.textContent=e.message;}});
  const dirty=()=>{checked=false;exportBtn.disabled=true;status.textContent='Layout changed. Preview again before exporting.';};
  const add=button('+ Add fixture footprint',toolbar,()=>{if(fixtures.length>=16)return;const card=make('section',undefined,list);card.className='estimate-form';const fields={label:input('Fixture / equipment name',card,{max:45}),width:input('Width (inches)',card,{type:'number'}),depth:input('Depth (inches)',card,{type:'number'}),x:input('Offset from left wall (inches)',card,{type:'number'}),y:input('Offset from top wall (inches)',card,{type:'number'}),height:input('Measured height (inches, optional)',card,{type:'number'})};const item={card,fields};fixtures.push(item);for(const el of Object.values(fields))el.oninput=dirty;button('Remove fixture',card,()=>{fixtures.splice(fixtures.indexOf(item),1);card.remove();dirty();});dirty();});
  const exportBtn=button('Save current view as private visual',toolbar,async()=>{if(!checked)return;exportBtn.disabled=true;try{const p=renderView();if(p.overlaps.length)throw Error('Resolve overlapping fixtures before exporting.');await onExport(canvas.toDataURL('image/jpeg',.85),(mode==='model'?'Conceptual 3D model — ':'Measured conceptual layout — ')+p.title+' ('+p.width+' × '+p.depth+' in)');parent.replaceChildren();onClose?.();}catch(e){status.textContent=e.message;exportBtn.disabled=false;}});exportBtn.className='convert';exportBtn.disabled=true;
  button('Close layout editor',toolbar,()=>{if(!confirm('Discard unsaved layout?'))return;parent.replaceChildren();onClose?.();});
  [title,width,depth].forEach(el=>el.oninput=dirty);
 }
 root.A1RoomLayout={validateLayout,draw,modelGeometry,drawModel,openEditor};
})(globalThis);
