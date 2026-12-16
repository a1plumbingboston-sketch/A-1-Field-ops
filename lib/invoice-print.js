/* Render the same customer-facing invoice and proposal components as the browser preview.
 * The archived HTML and signature remain the authoritative agreement. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {chromium as playwright} from 'playwright-core';
import serverlessChromium from '@sparticuz/chromium';
import '../document-system.js';
const D=globalThis.A1Documents;
const presentation=fs.readFileSync(new URL('../proposal-presentation.js',import.meta.url),'utf8');
const portal=fs.readFileSync(new URL('../proposal-portal.js',import.meta.url),'utf8');
const presentationCss=fs.readFileSync(new URL('../proposal-presentation.css',import.meta.url),'utf8');
const baseCss=fs.readFileSync(new URL('../document-system.css',import.meta.url),'utf8');
const logo='data:image/png;base64,'+fs.readFileSync(new URL('../a1-logo.png',import.meta.url)).toString('base64');
const secure=url=>{try{return new URL(url).protocol==='https:'?url:undefined;}catch{return undefined;}};
export async function buildPresentationPdf(snapshot,signature,{signingUrl,paymentUrl}={}){
 const title=snapshot.kind==='estimate'?'A-1 Proposal':'A-1 Invoice';
 const embeddedLogo=snapshot.logo||logo;
 const slot=signature?'<img class="cd-signature" src="'+D.esc(signature.signature_data)+'" alt="Customer signature"><p>Signed by <b>'+D.esc(signature.customer_name)+'</b> · '+D.esc(new Date(signature.signed_at).toLocaleString('en-US',{timeZone:'America/New_York'}))+'</p>'+(signature.exceptions?'<p>Completion exceptions: '+D.esc(signature.exceptions)+'</p>':''):'<div class="cd-sign-line">Customer signature ______________________________ &nbsp; Date ______________</div>';
 const html=(snapshot.html||D.render(snapshot,{logo:embeddedLogo,signatureSlot:'<div id="signature-slot"></div>'})).replace(/<div id="signature-slot"><\/div>/,slot);
 // Always use the packaged binary in Vercel; use the installed browser for local tests.
 const local=process.env.FIELDOPS_CHROMIUM_PATH||null;
 const executablePath=local||await serverlessChromium.executablePath();
 const fontEnv=local?process.env:{...process.env,FONTCONFIG_PATH:path.join(os.tmpdir(),'fonts'),FONTCONFIG_FILE:path.join(os.tmpdir(),'fonts','fonts.conf')};
 const browser=await playwright.launch({executablePath,headless:true,env:fontEnv,args:local?['--no-sandbox','--disable-dev-shm-usage']:serverlessChromium.args,timeout:25000});
 try{
  const page=await browser.newPage({viewport:{width:780,height:1000},timezoneId:'America/New_York'});
  await page.route('**/*',route=>route.abort());
  await page.setContent('<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+title+'</title></head><body><main id="invoice-print"></main></body></html>');
  // Only the first-party component executes. Customer markup is inert; network access is blocked.
  await page.evaluate(({html,css,presentationCss,baseCss})=>{for(const value of [baseCss,css,presentationCss]){const el=document.createElement('style');el.textContent=value||'';document.head.append(el);}document.querySelector('#invoice-print').innerHTML=html;},{html,css:snapshot.css,presentationCss,baseCss});
  await page.evaluate(portal);
  await page.evaluate(presentation);
  const ok=await page.evaluate(({snapshot,signature,signingUrl,paymentUrl,logo})=>{
   const host=document.getElementById('invoice-print');
   const image=host.querySelector('.cd-logo');if(image&&!image.src.startsWith('data:'))image.src=logo;
   const render=snapshot.kind==='estimate'?A1ProposalPresentation.mount:A1ProposalPresentation.mountInvoice;return render(host,{...snapshot,logo},{signed:!!signature,printMode:true,signingUrl,paymentUrl});
  },{snapshot,signature:!!signature,signingUrl:secure(signingUrl),paymentUrl:secure(paymentUrl),logo:embeddedLogo});
  if(!ok)throw Error('Document presentation could not be rendered');
  await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode().catch(()=>{throw Error('Document image could not be rendered');})));await document.fonts.ready;});
  return Buffer.from(await page.pdf({format:'Letter',preferCSSPageSize:true,printBackground:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:'<div style="font:8px Arial;color:#746657;width:100%;padding:0 35px;display:flex;justify-content:space-between"><span>A-1 Plumbing &amp; Heating · Built on Trust.</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',margin:{top:'0.35in',bottom:'0.44in',left:'0.35in',right:'0.35in'},timeout:30000}));
 }finally{await browser.close();}
}

export const buildInvoicePdf=buildPresentationPdf;
