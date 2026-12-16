import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {chromium as playwright} from 'playwright-core';
import chromium from '@sparticuz/chromium';
import {startServer} from './dev-server.js';
const signature='data:image/jpeg;base64,'+(await fs.readFile(new URL('./signature-fixture.jpg',import.meta.url))).toString('base64');
const plan={duration:'Two weeks',scheduleNote:'Coordinate rough and final inspections.',milestones:[{title:'Rough-in',trigger:'After rough inspection',percent:50},{title:'Finish',trigger:'After final inspection',percent:50}],options:[{id:'11111111-1111-4111-8111-111111111111',type:'upgrade',title:'Extra laundry connection',description:'Separate optional plumbing work.',price:500}]};
function pdfText(pdf){const r=spawnSync('pdftotext',['-','-'],{input:pdf,encoding:'utf8'});if(r.error?.code==='ENOENT')return null;assert.equal(r.status,0,r.stderr);return r.stdout;}
test('customer proposal: review before acceptance, typed signature, archived matching PDF, emails and project status',{timeout:60000},async()=>{
 const app=await startServer();let browser;
 try{
  const call=(url,body,auth=false)=>fetch(app.origin+url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(auth?{'x-fieldops-key':'test-key'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  await app.q("update estimates set total=2250,subtotal=2250 where id=$1",[app.estimate]);await app.q("insert into estimate_items(estimate_id,description,quantity,unit_price,line_total,sort_order) values($1,'Discount',1,-250,-250,3)",[app.estimate]);
  await app.q('insert into fieldops_proposal_settings(estimate_id,details) values($1,$2)',[app.estimate,plan]);
  await app.q("insert into fieldops_estimate_photos(id,estimate_id,category,caption,image_data,selected_for_proposal) values($1,$2,'concept','Test fixture concept',$3,true)",[crypto.randomUUID(),app.estimate,signature]);
  const linkResponse=await call('/api/send-document',{kind:'estimate',id:app.estimate,action:'link'},true);assert.equal(linkResponse.status,200,await linkResponse.clone().text());const link=(await linkResponse.json()).signing_url;const token=new URL(link).searchParams.get('token');
  const session=async()=>{const r=await call('/api/signing-session?token='+token);assert.equal(r.status,200,await r.clone().text());return r.json();};
  const pending=await session();assert.equal(pending.project.agreement,'awaiting_signature');assert.equal(pending.project.job,null);assert.equal(pending.proposal.latest,null);assert.match(pending.snapshot.html,/Test fixture concept/);assert.match(pending.snapshot.html,/\$250\.00/);
  let download=await call('/api/signing-session?token='+token+'&download=proposal');assert.equal(download.status,200,await download.clone().text());const unsigned=Buffer.from(await download.arrayBuffer());assert.equal(unsigned.toString('ascii',0,5),'%PDF-');assert.equal((await call('/api/signing-session?token='+token+'&download=pdf')).status,404);
  let rejected=await call('/api/sign-invoice',{token,customer_name:'Test Customer',signature_data:signature,total:1});assert.equal(rejected.status,409,await rejected.clone().text());assert.equal(app.mails.length,0);
  // The database must reject a stale or missing confirmation even when the API
  // check was previously satisfied (for example, while a PDF is rendering).
  assert.equal((await app.q("select snapshot from fieldops_documents where token=$1",[token]))[0].snapshot.template_version,35);
  await assert.rejects(app.q('select public.fieldops_sign_document($1,$2,$3,$4,now(),$5,$6)',[token,'Synthetic Test Signer',signature,'',unsigned.toString('base64'),'test-hash']),/Proposal review changed or was not confirmed/);
  assert.equal((await app.q('select status from estimates where id=$1',[app.estimate]))[0].status,'draft');

  const local=process.env.FIELDOPS_CHROMIUM_PATH;const executablePath=local||await chromium.executablePath();
  const fontEnv=local?process.env:{...process.env,FONTCONFIG_PATH:path.join(os.tmpdir(),'fonts'),FONTCONFIG_FILE:path.join(os.tmpdir(),'fonts','fonts.conf')};
  browser=await playwright.launch({executablePath,env:fontEnv,args:local?['--no-sandbox','--disable-dev-shm-usage']:chromium.args,headless:true});const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(link+'#signature-slot');await page.getByRole('button',{name:'Sign & Accept',exact:true}).waitFor({state:'visible'});assert.equal(await page.getByRole('button',{name:'Sign & Accept',exact:true}).isEnabled(),false);
  await page.locator('.ap-media-caption').getByText('Test fixture concept',{exact:true}).waitFor({state:'visible',timeout:5000});assert.equal(await page.locator('.ap-project-savings').getByText('Project savings $250.00',{exact:true}).isVisible(),true);
  page.once('dialog',async dialog=>dialog.accept());
  await page.getByRole('button',{name:'Confirm proposal for contract review',exact:true}).click();await page.getByText('Review confirmed. Continue to the separate agreement signature.').waitFor({state:'visible'});
  assert.equal((await session()).proposal.latest.kind,'approve_base');assert.equal((await app.q('select status from estimates where id=$1',[app.estimate]))[0].status,'draft');
  await page.getByRole('link',{name:'Review agreement and sign',exact:true}).click();await page.getByRole('textbox',{name:'Full name (required)'}).fill('Synthetic Test Signer');await page.waitForFunction(()=>hasInk===true);
  await page.getByRole('button',{name:'Sign & Accept',exact:true}).click();await page.getByText('Signed by Synthetic Test Signer',{exact:true}).waitFor({state:'attached',timeout:30000});
  assert.equal(errors.length,0,errors.join('; '));const signed=await session();assert.equal(signed.customer_name,'Synthetic Test Signer');assert.equal(signed.project.agreement,'signed');assert.equal(signed.project.job.status,'scheduled');
  const status=await call('/api/signature-status?kind=estimate&id='+app.estimate,undefined,true);assert.equal((await status.json()).signed,true);
  const saved=(await app.q('select snapshot,signed_pdf,signed_pdf_sha256,signature_data,customer_name,signed_at from fieldops_documents where token=$1',[token]))[0];
  assert.equal(Number(saved.snapshot.doc.total),2250);assert.equal((await app.q('select status from estimates where id=$1',[app.estimate]))[0].status,'approved');assert.equal(app.mails.length,2);assert.ok(app.mails.every(mail=>mail.attachments?.[0]?.content===saved.signed_pdf));
  const pdf=Buffer.from(saved.signed_pdf,'base64');assert.equal(crypto.createHash('sha256').update(pdf).digest('hex'),saved.signed_pdf_sha256);download=await call('/api/signing-session?token='+token+'&download=pdf');assert.deepEqual(Buffer.from(await download.arrayBuffer()),pdf);
  download=await call('/api/signing-session?token='+token+'&download=proposal');assert.deepEqual(Buffer.from(await download.arrayBuffer()),pdf);
  const text=pdfText(pdf);if(text!==null)for(const value of ['SIGNED PROPOSAL','Synthetic Test Signer','$2,250.00','$250.00','Test fixture concept','Rough-in','Finish','Extra laundry connection','Electronic agreement and completion'])assert.ok(text.includes(value),value);
  await fs.mkdir('test-results',{recursive:true});await fs.writeFile('test-results/proposal-signing-signed.pdf',pdf);
  const replay=await call('/api/sign-invoice',{token,customer_name:'Replacement Signer',signature_data:signature,total:1});assert.equal((await replay.json()).already_signed,true);assert.equal(app.mails.length,2);assert.deepEqual((await app.q('select snapshot,signed_pdf,signed_pdf_sha256,signature_data,customer_name,signed_at from fieldops_documents where token=$1',[token]))[0],saved);
 }finally{await browser?.close();await app.close();}
});

test('plain proposals without timeline or review settings can still be signed directly',{timeout:60000},async()=>{
 const app=await startServer();
 try{
  const link=await fetch(app.origin+'/api/send-document',{method:'POST',headers:{'Content-Type':'application/json','x-fieldops-key':'test-key'},body:JSON.stringify({kind:'estimate',id:app.estimate,action:'link'})});
  assert.equal(link.status,200,await link.clone().text());const token=new URL((await link.json()).signing_url).searchParams.get('token');
  const current=await (await fetch(app.origin+'/api/signing-session?token='+token)).json();assert.equal((await app.q("select snapshot from fieldops_documents where token=$1",[token]))[0].snapshot.template_version,35);assert.equal(current.proposal,null);
  const signed=await fetch(app.origin+'/api/sign-invoice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,customer_name:'Synthetic Plain Signer',signature_data:signature})});
  assert.equal(signed.status,200,await signed.clone().text());assert.equal((await signed.json()).signed,true);assert.equal(app.mails.length,2);
  assert.equal((await app.q('select status from estimates where id=$1',[app.estimate]))[0].status,'approved');
 }finally{await app.close();}
});
