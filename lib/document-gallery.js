import {db,uuid,clean} from './db.js';
import '../document-system.js';
const D=globalThis.A1Documents;
export const MAX_GALLERY_PHOTOS=3;
export const MAX_SHARED_IMAGE=350000;
const metadata='id,estimate_id,category,caption,image_data,selected_for_proposal';
export function galleryCategoryAllowed(kind,category){
 return kind==='estimate'?['existing','problem','reference','concept'].includes(category):['invoice','completion'].includes(kind)&&category==='completed';
}
export function normalizeGallery(rows,kind){
 const selected=rows.filter(p=>p.selected_for_proposal===true&&galleryCategoryAllowed(kind,p.category));
 if(selected.length>MAX_GALLERY_PHOTOS)throw Error('Choose at most three customer photos for each document. Remove extra photos from the shortlist.');
 return selected.map(p=>{
  const image=String(p.image_data||''),caption=clean(p.caption,1000);
  if(!uuid(p.id)||image.length>MAX_SHARED_IMAGE||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(image))throw Error('A selected photo is too large or invalid. Remove it from the shortlist and upload a smaller JPEG.');
  const bytes=Buffer.from(image.split(',')[1],'base64');
  if(bytes.length<8||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error('A selected photo is not a valid JPEG.');
  if(D.containsPrivateCharge(caption))throw Error('A selected photo caption contains office-only pricing wording. Replace it before sharing.');
  return {id:p.id,category:p.category,caption,image_data:image};
 });
}
export async function galleryForDocument(kind,id,data,query=db){
 if(!['estimate','invoice','completion'].includes(kind))return [];
 const estimateId=kind==='estimate'?id:data.doc?.estimate_id;
 if(!uuid(estimateId))return [];
 if(kind!=='estimate'){
  const estimate=(await query('estimates?id=eq.'+estimateId+'&select=id,customer_id,job_id&limit=1'))[0];
  if(!estimate||!uuid(data.doc?.customer_id)||estimate.customer_id!==data.doc.customer_id|| (estimate.job_id&&data.doc?.job_id!==estimate.job_id))throw Error('The invoice project link could not be verified. Review the estimate and job before sharing completed photos.');
 }
 const rows=await query('fieldops_estimate_photos?estimate_id=eq.'+estimateId+'&deleted_at=is.null&selected_for_proposal=eq.true&select='+metadata+'&order=created_at.asc,id.asc&limit=21');
 if(!Array.isArray(rows))throw Error('Project gallery is unavailable.');
 return normalizeGallery(rows,kind);
}
