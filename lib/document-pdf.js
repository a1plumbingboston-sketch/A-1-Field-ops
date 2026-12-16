import '../proposal-portal.js';
import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import '../document-system.js';
const D=globalThis.A1Documents;
const logo=fs.readFileSync(new URL('../a1-logo.png',import.meta.url));
export async function buildPdf(snapshot,signature,{signingUrl,paymentUrl}={}){
 if(['invoice','estimate'].includes(snapshot.kind)){const {buildPresentationPdf}=await import('./invoice-print.js');return buildPresentationPdf(snapshot,signature,{signingUrl,paymentUrl});}
 const m=D.model(snapshot),{d,c,job,items,kind,total,paid,quote}=m;
 const pdf=new PDFDocument({size:'LETTER',margin:28,bufferPages:true,info:{Title:`${c.name||'Customer'} — A-1 ${D.labels[kind]}`,Author:'A-1 Plumbing & Heating Co.'}}),chunks=[];
 const finished=new Promise((resolve,reject)=>{pdf.on('data',c=>chunks.push(c));pdf.on('end',()=>resolve(Buffer.concat(chunks)));pdf.on('error',reject);});
 let y=28;const left=28,width=556,bottom=738;
 function txt(t,x,yy,w,size=9,bold=false,color='#382923'){pdf.font(bold?'Helvetica-Bold':'Helvetica').fontSize(size).fillColor(color).text(String(t??''),x,yy,{width:w,lineGap:1});return pdf.y;}
 function height(t,w,size=9,bold=false){pdf.font(bold?'Helvetica-Bold':'Helvetica').fontSize(size);return pdf.heightOfString(String(t??''),{width:w,lineGap:1});}
 function rule(yy,color='#d9cbbc'){pdf.moveTo(left,yy).lineTo(584,yy).lineWidth(.6).strokeColor(color).stroke();}
 function header(continued=false){pdf.image(snapshot.logo?Buffer.from(snapshot.logo.split(',')[1],'base64'):logo,left,24,{fit:[100,55]});txt('A-1 Plumbing & Heating Co.',138,28,275,12,true);txt('339-224-4517 | a1plumbingboston@gmail.com',138,44,270,8);txt('Plumbing & HVAC | 24/7 Emergency Service',138,56,270,7);txt('BUILT ON TRUST.',138,69,260,7,true);txt(D.labels[kind],415,28,169,kind==='completion'?12:16,true);txt(`#${m.number||''}${continued?' / continued':''}`,415,51,165,9);txt(d.created_at?new Date(d.created_at).toLocaleDateString('en-US'):'',415,65,165,8);rule(85,'#9b7758');y=96;}
 function ensure(h){if(y+h>bottom){pdf.addPage();header(true);}}
 header();
 const customer=[c.name,c.phone,c.email].filter(Boolean).join('\n'), location=job.address||[c.address,c.city,c.state,c.zip].filter(Boolean).join(', ');
 txt('CUSTOMER',left,y,260,8,true);txt('JOB / SERVICE LOCATION',314,y,270,8,true);y+=13;
 const right=[location,kind==='receipt'?`Payment record for invoice #${m.number}`:kind==='estimate'?`Valid through: ${d.valid_until||'30 days from issue'}`:`Payment terms: ${d.payment_terms|| (d.due_at?new Date(d.due_at).toLocaleDateString('en-US'):'Due upon receipt, subject to applicable law')}`].filter(Boolean).join('\n');
 y=Math.max(txt(customer,left,y,264,9),txt(right,314,y,270,9))+9;
 if(kind==='receipt'){
  const {credits,balance,records,status,balanceLabel}=D.receiptSummary(snapshot);
  ensure(112);pdf.roundedRect(left,y,width,96,10).fill('#382923');
  txt('PAYMENT RECORD',left+16,y+14,310,9,true,'#f0e1ce');
  txt(D.money(paid),left+16,y+34,310,26,true,'#fffaf1');
  txt('Net payments recorded',left+16,y+68,310,9,false,'#f0e1ce');
  txt(status.toUpperCase(),360,y+20,200,10,true,'#fffaf1');
  txt('Thank you for choosing A-1.',360,y+43,200,9,false,'#f0e1ce');y+=112;
  for(const [label,value] of [['Invoice total',total],['Approved credits',credits],['Net payments received',paid],[balanceLabel,Math.abs(balance)]]){txt(label,left,y,350,10);txt(D.money(value),440,y,138,10,true);y+=23;}rule(y);y+=20;
  const service=D.receiptServiceDetails(snapshot);
  if(service.description||service.items.length){
   ensure(50);y=txt('WORK BILLED ON THE REFERENCED INVOICE',left,y,width,10,true)+10;
   if(service.description){y=txt(service.description,left,y,width,10)+12;}
   for(const [i,item] of service.items.entries()){const label=(i+1)+'. '+item.description;const h=Math.max(20,height(label,390,10)+8);ensure(h+8);txt(label,left,y,390,10);txt(D.money(item.amount),440,y,138,10,true);y+=h;rule(y);y+=8;}
   ensure(45);y=txt('These are the charges on the referenced invoice, not new charges or a confirmation that every task is complete.',left,y,width,9)+14;
  }
  ensure(40);
  txt('PAYMENT HISTORY',left,y,width,9,true);y+=20;
  if(!records.length){y=txt('No completed payments are recorded. This document does not confirm payment.',left,y,width,10)+14;}
  for(const p of records){const date=new Date(p.created_at);const dateText=p.created_at&&Number.isFinite(date.getTime())?date.toLocaleDateString('en-US',{timeZone:'America/New_York'}):'Date not recorded';const method=String(p.method||'Method not recorded').replace(/_/g,' ');const row=`${dateText}  |  ${method}${Number(p.amount)<0?'  |  Refund / reversal':''}`;const h=Math.max(20,height(row,390,10)+8);ensure(h+8);txt(row,left,y,390,10);txt(D.money(p.amount),440,y,138,10,true);y+=h;rule(y);y+=8;}
  ensure(90);y+=10;y=txt('This receipt records completed payments and any recorded refunds against the invoice. Pending or failed payments are excluded. It does not change your original invoice, signed agreement, or warranty terms.',left,y,width,9)+12;
  txt('Questions about a payment? Call 339-224-4517.',left,y,width,10,true);
  const pages=pdf.bufferedPageRange();for(let i=0;i<pages.count;i++){pdf.switchToPage(i);pdf.font('Helvetica').fontSize(7).fillColor('#555').text(`A-1 Plumbing & Heating Co. | Payment receipt | ${i+1} / ${pages.count}`,left,750,{width,lineBreak:false});}
  pdf.end();return finished;
 }
 if(kind==='change_order'){const change=`Original ${d.parent_kind} #${d.parent_number} | Current approved total ${D.money(d.base_total)} | Adjustment ${D.money(total)} | New approved total if accepted ${D.money(Number(d.base_total)+total)}`;ensure(height(change,width)+12);y=txt(change,left,y,width,9,true)+10;}
 const tableHeader=()=>{pdf.rect(left,y,width,19).fill('#382923');pdf.fillColor('white').font('Helvetica-Bold').fontSize(8);for(const [t,x,w]of[['Description',34,310],['Qty',353,35],[quote?.totalDiscount?'Unit (original)':'Unit price',401,76],[quote?.totalDiscount?'Net amount':'Amount',493,85]])pdf.text(t,x,y+5,{width:w});y+=22;};
 if(kind==='change_order'){ensure(18);y=txt('REVISED FULL SCOPE AND PRICING (REFERENCE)',left,y,width,8,true)+7;}tableHeader();for(const item of items){const h=Math.max(height(item.description,312,9),item.discount_amount>0?42:14)+8;if(y+h>bottom){pdf.addPage();header(true);tableHeader();}txt(item.description,34,y,312);txt(item.quantity,353,y,35);txt(D.money(item.unit_price),401,y,76);if(item.discount_amount>0){const original=D.money(item.original_line_total);txt(original,493,y,85,8,false,'#77685e');pdf.font('Helvetica').fontSize(8);pdf.moveTo(493,y+4).lineTo(493+Math.min(85,pdf.widthOfString(original)),y+4).lineWidth(.6).strokeColor('#b42331').stroke();txt(D.money(item.line_total),493,y+13,85,9,true);txt('Save '+D.money(item.discount_amount),493,y+27,85,8,true,'#a61f2d');}else txt(D.money(item.line_total??item.quantity*item.unit_price),493,y,85);y+=h;rule(y-4);}
 y+=8;const scope=[d.description||d.title||'As itemized above.',d.notes?'Notes / Exclusions: '+d.notes:''].filter(Boolean).join('\n');
 // Flow long scope text without cutting content. PDFKit paginates paragraphs automatically.
 ensure(70);txt(kind==='change_order'?'CHANGE IN SCOPE':kind==='invoice'?'WORK COVERED BY THIS INVOICE':'SCOPE OF WORK',left,y,310,8,true);y+=12;
 if(height(scope,310)>120){y=txt(scope,left,y,width,9)+10;ensure(120);}else {ensure(quote?.totalDiscount?120:70);const end=txt(scope,left,y,310);let ty=y;for(const [label,value]of[...(kind==='change_order'?[['Previous approved',d.base_total],['Revised full price',Number(d.base_total)+total]]:[...(quote?.totalDiscount>0?[['Original subtotal',quote.originalSubtotal],['Project savings',-quote.totalDiscount]]:[]),['Subtotal',d.subtotal??total],['Tax',d.tax||0]]),[kind==='change_order'?'Adjustment':'Total',total],...(['invoice','receipt','completion'].includes(kind)?[['Payments recorded',paid],['Approved credits',Number(d.credit_amount||0)],['Balance due',total-Number(d.credit_amount||0)-paid]]:[])]){txt(label,373,ty,115,9,label==='Total');txt(D.money(value),493,ty,85,9,true,label==='Project savings'?'#a61f2d':'#382923');ty+=15;}y=Math.max(end,ty)+8;}
 if(height(scope,310)>120){for(const [label,value]of[...(kind==='change_order'?[['Previous approved',d.base_total],['Revised full price',Number(d.base_total)+total]]:[...(quote?.totalDiscount>0?[['Original subtotal',quote.originalSubtotal],['Project savings',-quote.totalDiscount]]:[]),['Subtotal',d.subtotal??total],['Tax',d.tax||0]]),[kind==='change_order'?'Adjustment':'Total',total],...(['invoice','receipt','completion'].includes(kind)?[['Payments recorded',paid],['Approved credits',Number(d.credit_amount||0)],['Balance due',total-Number(d.credit_amount||0)-paid]]:[])]){txt(label,373,y,115,9);txt(D.money(value),493,y,85,9,true,label==='Project savings'?'#a61f2d':'#382923');y+=15;}}
 if(kind==='receipt'){ensure(25);txt('PAYMENT RECORD',left,y,width,8,true);y+=14;for(const p of m.payments.filter(p=>['paid','succeeded','completed'].includes(p.status))){ensure(18);y=txt(`${new Date(p.created_at).toLocaleDateString('en-US')} | ${p.method} | ${D.money(p.amount)}`,left,y,width,9)+4;}}
 const plan=kind==='estimate'&&Number(snapshot.template_version)>=34?globalThis.A1ProposalPortal.capture(snapshot.html):null;
 if(plan&&(plan.duration||plan.scheduleNote||plan.milestones.length)){
  ensure(70);rule(y);y+=10;y=txt('PROJECT TIMELINE & PAYMENT SCHEDULE',left,y,width,10,true)+8;
  if(plan.duration)y=txt('Estimated duration: '+plan.duration,left,y,width,10,true)+6;
  if(plan.scheduleNote)y=txt(plan.scheduleNote,left,y,width,9)+8;
  for(const m of globalThis.A1ProposalPortal.amounts(plan,total)){const description=m.title+' ('+m.percent+'%) — '+m.trigger;const h=Math.max(18,height(description,365,9)+6);ensure(h+8);txt(description,left,y,365,9);txt(D.money(m.amount),440,y,138,10,true);y+=h;rule(y);y+=5;}
  if(plan.milestones.length){ensure(38);y=txt('Payment is collected only through a separately issued invoice or authorized payment request. Viewing or approving this proposal does not charge you.',left,y,width,9)+12;}
 }
 const visuals=D.documentVisuals(snapshot);
 if(visuals.length){
  ensure(60);rule(y);y+=12;y=txt('PROJECT VISUALS',left,y,width,10,true)+10;
  for(const v of visuals){
   const caption=[v.label,v.caption,v.notice].filter(Boolean).join('\n');
   const captionHeight=height(caption,width,9)+8;ensure(230+captionHeight);
   pdf.image(Buffer.from(v.image_data.split(',')[1],'base64'),left,y,{fit:[width,215],align:'center',valign:'center'});
   y+=224;y=txt(caption,left,y,width,9)+16;
  }
 }
 // Render full preserved wording, not a shortened legal summary.
 ensure(52);rule(y);y+=12;y=txt('SERVICE AGREEMENT & TERMS AND CONDITIONS',left,y,width,13,true)+12;
 for(const [i,clause] of m.terms.entries()){
  const [heading,body]=clause,number=String(i+1).padStart(2,'0');
  const need=height(heading,width-40,11,true)+height(body,width-40,10)+20;
  ensure(Math.min(need,590));
  txt(number,left,y,30,10,true,'#8b6e4d');
  y=txt(heading,left+35,y,width-35,11,true)+5;
  y=txt(body,left+35,y,width-35,10)+10;
  if(y<bottom-8){rule(y);y+=9;}
 }
 const ah=height(m.authorization,width,10)+ (signature?107:signingUrl?105:60);ensure(ah);rule(y);y+=8;txt(kind==='receipt'?'PAYMENT ACKNOWLEDGMENT':'CUSTOMER AUTHORIZATION / E-SIGNATURE',left,y,width,8,true);y+=13;y=txt(m.authorization,left,y,width,10)+7;
 if(signature){pdf.image(Buffer.from(signature.signature_data.split(',')[1],'base64'),left,y,{fit:[180,60]});y+=63;y=txt(`${signature.customer_name} | Signed ${new Date(signature.signed_at).toISOString()}`,left,y,width,8)+5;if(signature.exceptions)y=txt('Completion exceptions: '+signature.exceptions,left,y,width,8)+5;}else if(kind!=='receipt'){
  if(signingUrl){
   pdf.rect(left,y,width,36).lineWidth(1).strokeColor('#9b7758').stroke();txt('TAP HERE TO REVIEW & SIGN',left+10,y+10,width-20,11,true);pdf.link(left,y,width,36,signingUrl+'#signature-slot');y+=42;
   y=txt('Sign in the designated box on the A-1 page using your full name and the displayed signature. A signed PDF is saved for you. If this link does not open, use Review & Sign in your email. No Google Docs or printing needed.',left,y,width,8)+7;
  }else y=txt('Customer signature ______________________________    Date ______________',left,y+14,width,9)+8;
 }
 const range=pdf.bufferedPageRange();for(let i=0;i<range.count;i++){pdf.switchToPage(i);pdf.font('Helvetica').fontSize(7).fillColor('#555').text(`A-1 Plumbing & Heating Co. | Built on Trust.                                              ${i+1} / ${range.count}`,left,750,{width, lineBreak:false});}
 pdf.end();return finished;
}

