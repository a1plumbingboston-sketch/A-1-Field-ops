import {db,rpc,uuid,tokenOK,clean} from './db.js';
import {session,usable} from './documents.js';
import '../proposal-portal.js';
const P=globalThis.A1ProposalPortal;
const requestFields='id,document_id,kind,selections,message,indicative_total,status,created_at,reviewed_at';
export async function loadProposalSettings(id,query=db){
 if(!uuid(id))throw Error('Invalid estimate.');
 const row=(await query('fieldops_proposal_settings?estimate_id=eq.'+id+'&select=details,updated_at&limit=1'))[0];
 return {details:P.validate(row?.details||{}),updated_at:row?.updated_at||null};
}
export async function ownerProposalTools(b,query=db){
 if(!uuid(b.estimate_id))throw Error('Choose a saved estimate.');
 const id=b.estimate_id;
 const estimate=(await query('estimates?id=eq.'+id+'&select=id,status,archived_at,total&limit=1'))[0];if(!estimate)throw Error('Estimate not found.');
 if(b.op==='proposal-settings-get'){
  const saved=await loadProposalSettings(id,query);
  const requests=await query('fieldops_proposal_requests?estimate_id=eq.'+id+'&select='+requestFields+'&order=created_at.desc&limit=100');
  return {...saved,requests,base_total:Number(estimate.total),locked:!!estimate.archived_at||['approved','converted'].includes(estimate.status)};
 }
 if(b.op==='proposal-settings-save'){
  if(estimate.archived_at||['approved','converted'].includes(estimate.status))throw Error('This approved or archived estimate is locked. Use a new quote or change order.');
  const signed=await query('fieldops_documents?kind=eq.estimate&source_id=eq.'+id+'&signed_at=not.is.null&select=id&limit=1');if(signed.length)throw Error('Signed proposals are locked.');
  const previous=await loadProposalSettings(id,query),details=P.validate(b.details||{});
  if((b.updated_at||null)!==previous.updated_at)throw Error('Proposal settings changed. Reopen and review the latest copy.');
  const row={details,updated_at:new Date().toISOString()};
  const saved=previous.updated_at?await query('fieldops_proposal_settings?estimate_id=eq.'+id+'&updated_at=eq.'+encodeURIComponent(previous.updated_at),{method:'PATCH',body:row}):await query('fieldops_proposal_settings',{method:'POST',body:{estimate_id:id,...row}});
  if(!saved?.[0])throw Error('Settings changed or could not save. Reopen the estimate.');
  return {details:P.validate(saved[0].details),updated_at:saved[0].updated_at};
 }
 if(b.op==='proposal-request-review'){
  if(!uuid(b.id))throw Error('Invalid request.');
  const rows=await query('fieldops_proposal_requests?estimate_id=eq.'+id+'&id=eq.'+b.id,{method:'PATCH',body:{status:'reviewed',reviewed_at:new Date().toISOString()}});
  if(!rows?.[0])throw Error('Request not found.');
  return {reviewed:true};
 }
 throw Error('Unknown proposal action.');
}
export function snapshotProposal(s){
 if(s?.kind!=='estimate'||Number(s.snapshot?.template_version||0)<34)return null;
 const details=P.capture(s.snapshot.html);
 return P.active(details)?details:null;
}
export async function publicProposalState(s,query=db){
 const details=snapshotProposal(s);
 if(!details)return null;
 if(s.signed_at)return {details,latest:null};
 const latest=(await query('fieldops_proposal_requests?document_id=eq.'+s.id+'&select=kind,status,created_at,indicative_total&order=created_at.desc,id.desc&limit=1'))[0]||null;
 return {details,latest};
}
export async function recordProposalRequest(b,{getSession=session,record=rpc}={}){
 if(!tokenOK(b.token)||!uuid(b.id)||!['approve_base','options','revision'].includes(b.kind))throw Error('Invalid proposal request.');
 const s=await getSession(b.token);usable(s);
 if(s.kind!=='estimate'||s.signed_at)throw Error('This proposal is already signed or unavailable.');
 const p=snapshotProposal(s);
 if(!p)throw Error('This proposal does not support online requests.');
 const ids=b.selected_ids??[];
 if(!Array.isArray(ids)||ids.some(id=>!uuid(id)))throw Error('Invalid option selection.');
 const message=clean(b.message,2000);
 if(String(b.message??'').trim().length>2000)throw Error('Keep your request under 2,000 characters.');
 if(b.kind==='approve_base'&&(ids.length||message))throw Error('Base approval cannot include changes.');
 if(b.kind==='options'&&!ids.length)throw Error('Choose at least one option.');
 if(b.kind==='revision'&&!message)throw Error('Describe the requested changes.');
 const result=P.selection(p,Number(s.snapshot.doc.total),ids);
 return record('fieldops_record_proposal_request',{p_token:b.token,p_id:b.id,p_kind:b.kind,p_selections:result.selected,p_message:message,p_total:result.total});
}
export async function requireBaseApproval(s,query=db){
 if(s?.signed_at||!snapshotProposal(s))return;
 const state=await publicProposalState(s,query);
 if(state?.latest?.kind!=='approve_base')throw Error('Confirm the original proposal before signing, or request a revised quote for selected changes.');
}
export async function customerProposalRequestHandler(req,res){
 if(req.method!=='POST')return res.status(405).json({error:'POST required'});
 try{const saved=await recordProposalRequest(req.body||{});return res.status(200).json(saved);}catch(e){return res.status(409).json({error:String(e.message||'Request could not be saved').slice(0,300)});}
}
