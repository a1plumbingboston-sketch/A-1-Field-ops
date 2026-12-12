import {publicSession,customerProject} from '../lib/customer-project.js';
import {buildPdf} from '../lib/document-pdf.js';
import {customerPaymentStatus} from '../lib/customer-payment-status.js';
import {tokenOK,error} from '../lib/db.js';
import {session,usable} from '../lib/documents.js';
export default async function handler(req,res){res.setHeader('Cache-Control','no-store');if(req.method!=='GET')return res.status(405).json({error:'GET only'});try{const token=req.query.token;if(!tokenOK(token))return res.status(400).json({error:'Invalid signing link'});const s=await session(token);usable(s);if(req.query.download==='pdf'){if(!s.signed_pdf)return res.status(404).json({error:'No signed PDF yet'});res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="A1-Signed-Document.pdf"');return res.status(200).send(Buffer.from(s.signed_pdf,'base64'));}if(req.query.download==='proposal'){
 if(s.kind!=='estimate')return res.status(400).json({error:'Not a proposal'});
 const pdf=await buildPdf(s.snapshot,s.signed_at?{customer_name:s.customer_name,signature_data:s.signature_data,signed_at:s.signed_at,exceptions:s.exceptions}:undefined);
 res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="A1-Proposal.pdf"');return res.status(200).send(s.signed_at&&s.signed_pdf?Buffer.from(s.signed_pdf,'base64'):pdf);
}return res.status(200).json({...publicSession(s),current_payment:await customerPaymentStatus(s),project:await customerProject(s)});}catch(e){return error(res,e);}}
