import {officeBooks} from './office-books.js';
import {squareLink} from './square.js';
import {connectionStatus,invoiceConnections} from './v2-connections.js';
import {ownerProposalTools} from './proposal-requests.js';
import {generateEstimateConcept} from './project-concept.js';
import {estimatePhotos} from './estimate-photos.js';
import {db,uuid,clean} from './db.js';
import {financeTool} from './finance.js';
import {businessReview} from './business-review.js';
const valid=(condition,message)=>{if(!condition)throw new Error(message);};
// Called only after the existing business access-key authorization in documents.js.
export async function fieldTools(req,res){
 const b=req.body||{};valid(req.method==='POST','POST required');
 if(String(b.op||'').startsWith('office-'))return res.json(await officeBooks(b));
 if(b.op==='estimate-photos-generate')return res.json(await generateEstimateConcept(b));
 if(String(b.op||'').startsWith('estimate-photos-'))return res.json(await estimatePhotos(b));
 if(String(b.op||'').startsWith('proposal-'))return res.json(await ownerProposalTools(b));
 if(String(b.op||'').startsWith('finance-'))return res.json(await financeTool(b));
 switch(b.op){
 case 'v2-connections':return res.json(await connectionStatus());
 case 'v2-invoice-connections':return res.json(await invoiceConnections(b));
 case 'v2-payment-link':{
  valid(process.env.VERCEL_ENV==='production','Live checkout links are disabled in the development preview.');
  valid(b.confirmed===true,'Confirm the payment request.');
  const current=await invoiceConnections(b);
  valid(current.status==='due'&&!current.processingCheckout,'Confirm the current invoice balance before creating a payment link.');
  const amount=b.amount===undefined?current.balance:Number(b.amount);
  valid(Number.isFinite(amount)&&amount>0&&amount<=current.balance&&Math.abs(Math.round(amount*100)-amount*100)<.000001,'Enter a valid amount within the current balance.');
  return res.json(await squareLink(b.invoice_id,amount));
 }
 case 'v2-clients-list':{
  const rows=await db('customers?select=id,name,phone,email&order=name.asc,id.asc&limit=501');
  return res.json({clients:rows.slice(0,500),limited:rows.length>500});
 }
 case 'v2-client-history':{
  valid(uuid(b.customer_id),'Choose a valid client');
  const id=b.customer_id;
  const [client]=await db('customers?id=eq.'+id+'&select=id,name,email,phone,address,city,state,zip&limit=1');
  valid(client,'Client not found');
  const [jobs,estimates,invoices]=await Promise.all([
   db('jobs?customer_id=eq.'+id+'&select=id,title,status,scheduled_at,archived_at&order=created_at.desc&limit=101'),
   db('estimates?customer_id=eq.'+id+'&select=id,estimate_number,title,status,total,archived_at&order=created_at.desc&limit=101'),
   db('invoices?customer_id=eq.'+id+'&select=id,invoice_number,estimate_id,title,status,total,archived_at&order=created_at.desc&limit=101')
  ]);
  return res.json({client,jobs:jobs.slice(0,100),estimates:estimates.slice(0,100),invoices:invoices.slice(0,100),limited:[jobs,estimates,invoices].some(x=>x.length>100)});
 }
 case 'v2-estimates-list':{
  const rows=await db('estimates?archived_at=is.null&select=id,estimate_number,title,status,total,customer_id&order=created_at.desc&limit=100');
  return res.json({estimates:rows.map(({id,estimate_number,title,status,total})=>({id,estimate_number,title,status,total}))});
 }
 case 'v2-linked-invoices':{
  valid(uuid(b.estimate_id),'Choose a saved estimate');
  const estimate=(await db('estimates?id=eq.'+b.estimate_id+'&select=id,customer_id&limit=1'))[0];
  valid(estimate&&uuid(estimate.customer_id),'Estimate unavailable');
  const rows=await db('invoices?estimate_id=eq.'+estimate.id+'&customer_id=eq.'+estimate.customer_id+'&select=id,invoice_number,title,status,total&order=created_at.desc&limit=50');
  return res.json({invoices:rows});
 }
 case 'business-review':return res.json(await businessReview(b.with_ai===true));
 case 'lead-delete':valid(uuid(b.id)&&b.confirmed===true,'Confirm the lead to delete');await db('leads?id=eq.'+b.id,{method:'DELETE'});return res.json({deleted:true});
 case 'history':valid(uuid(b.customer_id),'Invalid customer');return res.json({jobs:await db(`jobs?customer_id=eq.${b.customer_id}&order=created_at.desc&limit=200`),estimates:await db(`estimates?customer_id=eq.${b.customer_id}&order=created_at.desc&limit=100`),invoices:await db(`invoices?customer_id=eq.${b.customer_id}&order=created_at.desc&limit=100`)});
 case 'prices': return res.json(await db('fieldops_pricebook?archived_at=is.null&order=category.asc,name.asc&limit=1000'));
 case 'price-save': {
  const name=clean(b.name,160),description=clean(b.description,2400),category=clean(b.category,100),quantity=Number(b.quantity),unit_price=Number(b.unit_price);
  valid(name&&Number.isFinite(quantity)&&quantity>0&&quantity<=1000000&&Number.isFinite(unit_price)&&unit_price>=0&&unit_price<=1000000000,'Enter a name, positive quantity, and valid price');
  if(b.id)valid(uuid(b.id),'Invalid price book item');
  return res.json(await db('fieldops_pricebook'+(b.id?'?id=eq.'+b.id:''),{method:b.id?'PATCH':'POST',body:{name,description,category,quantity,unit_price:Math.round(unit_price*100)/100}}));
 }
 case 'price-archive':valid(uuid(b.id),'Invalid price book item');return res.json(await db('fieldops_pricebook?id=eq.'+b.id,{method:'PATCH',body:{archived_at:new Date().toISOString()}}));
 case 'photos':valid(uuid(b.job_id),'Invalid job');return res.json(await db(`fieldops_job_photos?job_id=eq.${b.job_id}&deleted_at=is.null&select=id,caption,phase,created_at&order=created_at.desc&limit=200`));
 case 'photo':valid(uuid(b.id),'Invalid photo');return res.json((await db(`fieldops_job_photos?id=eq.${b.id}&deleted_at=is.null`))[0]||null);
 case 'photo-save': {
  valid(uuid(b.id)&&uuid(b.job_id),'Invalid photo or job');
  valid(['before','during','after'].includes(b.phase),'Choose a photo category');
  const data=String(b.image_data||'');valid(data.length<=1400000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(data),'Photo must be a JPEG under 1 MB');
  const bytes=Buffer.from(data.split(',')[1],'base64');valid(bytes.length>4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255,'Invalid JPEG photo');
  valid((await db('jobs?id=eq.'+b.job_id+'&select=id')).length,'Job not found');
  const existing=await db('fieldops_job_photos?id=eq.'+b.id+'&select=id,job_id');if(existing.length){valid(existing[0].job_id===b.job_id,'Photo belongs to a different job');return res.json(existing);}
  return res.json(await db('fieldops_job_photos',{method:'POST',body:{id:b.id,job_id:b.job_id,caption:clean(b.caption,1000),phase:b.phase,image_data:data}}));
 }
 case 'photo-remove':valid(uuid(b.id),'Invalid photo');return res.json(await db('fieldops_job_photos?id=eq.'+b.id,{method:'PATCH',body:{deleted_at:new Date().toISOString()}}));
 case 'deliveries': {
  valid(uuid(b.id)&&['estimate','invoice','receipt','completion','change_order'].includes(b.kind),'Invalid document');
  const rows=await db(`fieldops_deliveries?kind=eq.${b.kind}&source_id=eq.${b.id}&order=created_at.desc&limit=20`);
  let warning='';
  if(b.refresh)for(const row of rows.slice(0,5)){
   if(!row.provider_id)continue;
   try{if(/^SM[0-9a-f]{32}$/i.test(row.provider_id)){const account=process.env.TWILIO_ACCOUNT_SID;const response=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account}/Messages/${row.provider_id}.json`,{headers:{Authorization:'Basic '+Buffer.from(account+':'+process.env.TWILIO_AUTH_TOKEN).toString('base64')},signal:AbortSignal.timeout(8000)});const message=await response.json();if(!response.ok)throw Error('Text delivery status unavailable');if(['queued','sending','sent','delivered','undelivered','failed','canceled'].includes(message.status)){row.status=message.status;row.checked_at=new Date().toISOString();await db('fieldops_deliveries?id=eq.'+row.id,{method:'PATCH',body:{status:row.status,checked_at:row.checked_at}});}continue;}const r=await fetch('https://api.resend.com/emails/'+encodeURIComponent(row.provider_id),{headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY},signal:AbortSignal.timeout(8000)});const j=await r.json();if(!r.ok)throw new Error('Email provider status unavailable');
    const statuses=['sent','delivered','delivery_delayed','bounced','complained','opened','clicked','failed','suppressed','scheduled'];
    if(statuses.includes(j.last_event)){row.status=j.last_event;row.checked_at=new Date().toISOString();await db('fieldops_deliveries?id=eq.'+row.id,{method:'PATCH',body:{status:row.status,checked_at:row.checked_at}});}
   }catch{warning='Some delivery statuses could not refresh. Showing the last saved status.';}
  }
  return res.json({rows,warning});
 }
 default:return res.status(400).json({error:'Unknown tool action'});
 }
}

