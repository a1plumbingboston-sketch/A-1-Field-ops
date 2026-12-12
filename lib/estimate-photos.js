import {normalizeGallery,normalizeRoomModel} from './document-gallery.js';
import {db,uuid,clean} from './db.js';
const categories=['existing','problem','reference','concept','completed'];
const metadata='id,estimate_id,category,caption,selected_for_proposal,created_at,layout_data';
export function validateEstimatePhoto(b){
 if(!uuid(b.id)||!uuid(b.estimate_id))throw Error('Choose a saved estimate and valid photo.');
 if(!categories.includes(b.category))throw Error('Choose a valid photo category.');
 const image_data=String(b.image_data||'');
 if(image_data.length>1400000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image_data))throw Error('Choose a compressed JPEG under 1 MB.');
 const bytes=Buffer.from(image_data.split(',')[1],'base64');
 if(bytes.length<8||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error('Invalid JPEG image.');
 return {id:b.id,estimate_id:b.estimate_id,category:b.category,caption:clean(b.caption,1000),image_data,selected_for_proposal:false,layout_data:normalizeRoomModel(b.layout_data,b.category)};
}
// Only called through the owner-authorized /api/documents route. All actions scope both IDs.
export async function estimatePhotos(b,query=db){
 if(!uuid(b.estimate_id))throw Error('Save the estimate before adding photos.');
 const estimate=(await query('estimates?id=eq.'+b.estimate_id+'&select=id,status,archived_at&limit=1'))[0];
 if(!estimate)throw Error('Estimate not found.');
 const scope='estimate_id=eq.'+b.estimate_id+'&deleted_at=is.null';
 if(b.op==='estimate-photos-list')return await query('fieldops_estimate_photos?'+scope+'&select='+metadata+'&order=created_at.desc&limit=100');
 if(!uuid(b.id))throw Error('Invalid photo.');
 const filter='fieldops_estimate_photos?'+scope+'&id=eq.'+b.id;
 if(b.op==='estimate-photos-get')return (await query(filter+'&select='+metadata+',image_data&limit=1'))[0]||null;
 if(estimate.archived_at)throw Error('Restore the archived estimate before changing its photos.');
 if(b.op==='estimate-photos-save'){
  const data=validateEstimatePhoto(b);
  const existing=(await query('fieldops_estimate_photos?id=eq.'+b.id+'&select=id,estimate_id,deleted_at&limit=1'))[0];
  if(existing){
   if(existing.estimate_id!==b.estimate_id||existing.deleted_at)throw Error('This photo ID cannot be reused.');
   return (await query(filter+'&select='+metadata+'&limit=1'))[0];
  }
  const list=await query('fieldops_estimate_photos?'+scope+'&select=id&limit=20');
  if(list.length>=20)throw Error('Maximum 20 photos per estimate. Remove one before uploading.');
  const saved=await query('fieldops_estimate_photos?select='+metadata,{method:'POST',body:data});
  if(!saved?.[0])throw Error('Photo save was not confirmed.');
  return saved[0];
 }
 if(b.op==='estimate-photos-select'){
  if(typeof b.selected!=='boolean')throw Error('Choose whether to include this photo.');
  if(b.selected){
   const candidate=(await query(filter+'&select='+metadata+',image_data&limit=1'))[0];
   if(!candidate)throw Error('Photo not found.');
   const existing=await query('fieldops_estimate_photos?'+scope+'&selected_for_proposal=eq.true&select='+metadata+',image_data&limit=21');
   normalizeGallery([...existing.filter(p=>p.id!==candidate.id),{...candidate,selected_for_proposal:true}],candidate.category==='completed'?'invoice':'estimate');
  }
  const updated=await query(filter+'&select='+metadata,{method:'PATCH',body:{selected_for_proposal:b.selected}});
  if(!updated?.[0])throw Error('Photo not found.');
  return updated[0];
 }
 if(b.op==='estimate-photos-remove'){
  const updated=await query(filter+'&select=id',{method:'PATCH',body:{deleted_at:new Date().toISOString(),selected_for_proposal:false}});
  if(!updated?.[0])throw Error('Photo not found.');
  return {removed:true};
 }
 throw Error('Unknown estimate photo action.');
}
