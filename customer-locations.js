/* Property profiles are office-only. Record addresses are frozen at save time. */
(function(root){
 const format=x=>[x?.address,x?.city,x?.state,x?.zip].map(v=>String(v||'').trim()).filter(Boolean).join(', ');
 const key=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const match=(profile,row,address)=>Boolean(profile&&(row?.service_location_id===profile.id||(!row?.service_location_id&&key(address)&&key(address)===key(format(profile)))));
 function history(profile,data={}){
  const jobs=(data.jobs||[]).filter(j=>match(profile,j,j.address)),jobIds=new Set(jobs.map(j=>j.id));
  const estimates=(data.estimates||[]).filter(e=>match(profile,e,e.service_address)||(!e.service_location_id&&!e.service_address&&jobIds.has(e.job_id))),estimateIds=new Set(estimates.map(e=>e.id));
  const invoices=(data.invoices||[]).filter(i=>match(profile,i,i.service_address)||(!i.service_location_id&&!i.service_address&&(jobIds.has(i.job_id)||estimateIds.has(i.estimate_id))));
  return {jobs,estimates,invoices};
 }
 root.A1Locations={format,history,key};
})(globalThis);
