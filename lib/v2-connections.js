import {db,uuid} from './db.js';
import {squareReady,checkSquare} from './square.js';
import {summarizePayment} from './customer-payment-status.js';

// Connection checks never create a checkout, submit a charge, send mail, or change data.
export async function connectionStatus({env=process.env,squareConfigured=squareReady,verifySquare=checkSquare,fetcher=globalThis.fetch}={}){
 const production=env.VERCEL_ENV==='production';
 const squareMissing=['SQUARE_ACCESS_TOKEN','SQUARE_LOCATION_ID','SQUARE_APPLICATION_ID','SQUARE_WEBHOOK_SIGNATURE_KEY','SQUARE_WEBHOOK_URL','FIELDOPS_PUBLIC_URL'].filter(k=>!env[k]);
 const mailMissing=['RESEND_API_KEY','FIELDOPS_FROM_EMAIL'].filter(k=>!env[k]);
 const payment={status:'not_configured',missing:squareMissing,environment:env.SQUARE_ENVIRONMENT==='sandbox'?'sandbox':'production'};
 if(!squareMissing.length&&squareConfigured()){try{await verifySquare();payment.status='verified';}catch{payment.status='verification_failed';}}
 const email={status:mailMissing.length?'not_configured':'configured_unverified',missing:mailMissing};
 if(!mailMissing.length){
  // A send-only Resend key can be valid while lacking domain-read permission.
  // Do not infer delivery from a successful read or a rejected domain-list request.
  const address=String(env.FIELDOPS_FROM_EMAIL).match(/<?([^<>\s]+@[^<>\s]+)>?$/)?.[1]||'';
  const domain=address.split('@').at(-1)?.toLowerCase();
  if(!domain){email.status='invalid_sender';}
  else try{
   const response=await fetcher('https://api.resend.com/domains',{method:'GET',headers:{Authorization:'Bearer '+env.RESEND_API_KEY},signal:AbortSignal.timeout(10000)});
   if(response.ok){const j=await response.json();const exact=(j.data||[]).find(x=>String(x.name||'').toLowerCase()===domain);email.status=exact?.status==='verified'?'sender_domain_verified':exact?'sender_domain_unverified':'configured_unverified';}
   else email.status='configured_unverified';
  }catch{email.status='configured_unverified';}
 }
 return {environment:production?'production':'preview',liveActions:production,payment,email,receipt:{emailConfigured:!mailMissing.length,smsConfigured:env.TWILIO_SMS_ENABLED==='true'&&!!(env.TWILIO_ACCOUNT_SID&&env.TWILIO_AUTH_TOKEN&&env.TWILIO_MESSAGING_SERVICE_SID)},checkedAt:new Date().toISOString()};
}

export async function invoiceConnections({invoice_id,customer_id},query=db){
 if(!uuid(invoice_id)||!uuid(customer_id))throw Error('Choose a valid client invoice');
 const [inv]=await query('invoices?id=eq.'+invoice_id+'&customer_id=eq.'+customer_id+'&select=id,status,total,credit_amount,amount_paid&limit=1');
 if(!inv)throw Error('Invoice is not available for this client');
 const payments=[];
 for(let offset=0;offset<10000;offset+=500){
  const batch=await query('payments?invoice_id=eq.'+invoice_id+'&select=amount,status&order=id.asc&limit=500&offset='+offset);
  payments.push(...batch);
  if(batch.length<500){
   const current=summarizePayment(inv,payments);
   const processing=await query('fieldops_square_checkouts?invoice_id=eq.'+invoice_id+'&status=eq.processing&select=id&limit=1');
   if(processing.length&&current.status==='due')current.status='pending';
   return {...current,processingCheckout:!!processing.length,checkedAt:new Date().toISOString()};
  }
 }
 return {status:'unavailable',checkedAt:new Date().toISOString()};
}
