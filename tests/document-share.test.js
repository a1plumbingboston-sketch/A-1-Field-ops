import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {customerSigningUrl} from '../lib/customer-link.js';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=html.slice(html.indexOf('const customerLinkRequests='),html.indexOf("\n$('#printDocumentBtn')?.addEventListener"));
const token='x'.repeat(43);
const link=customerSigningUrl(token,{});
test('share links point to production (not a preview), and local development is supported',()=>{
 assert.equal(new URL(link).hostname,'a1-fieldops-mobile-v31-customer-int.vercel.app');
 assert.equal(new URL(customerSigningUrl(token,{VERCEL_PROJECT_PRODUCTION_URL:'custom.vercel.app',VERCEL_URL:'private-preview.vercel.app'})).hostname,'custom.vercel.app');
 assert.equal(new URL(customerSigningUrl(token,{FIELDOPS_PUBLIC_URL:'https://fieldops.example.com'})).hostname,'fieldops.example.com');
 assert.equal(new URL(customerSigningUrl(token,{FIELDOPS_PUBLIC_URL:'http://127.0.0.1:4173'})).origin,'http://127.0.0.1:4173');
 assert.throws(()=>customerSigningUrl(token,{FIELDOPS_PUBLIC_URL:'http://insecure.example.com'}),/not configured/);
 assert.equal(new URL(link).searchParams.get('token'),token);
});
function context(reply={signing_url:link,signed:false}){
 const el={innerHTML:''},modal={style:{display:'none'}},status={textContent:''},copyLink={},copyMessage={},input={focus(){},select(){}},print={};
 const nodes={'#documentModal':modal,'#documentDetail':el,'#printDocumentBtn':print,'#opsCopyStatus':status,'#opsCopyLink':copyLink,'#opsCopyMessage':copyMessage,'#opsShareLink':input,'#opsShareMessage':input};
 const requests=[],copied=[],banners=[];
 const c=vm.createContext({window:{},URL,navigator:{userAgent:'iPhone',maxTouchPoints:5,clipboard:{writeText:async v=>copied.push(v)}},location:{origin:'https://example.com'},$:k=>nodes[k],getAccessKey:()=> 'office-only',estimateCache:[{id:'e',customer_id:'c'}],invoiceCache:[{id:'i',customer_id:'c'}],customerById:()=>({phone:'(617) 555-0101'}),cleanPhone:v=>String(v||'').replace(/[^+\d]/g,''),esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),showBanner:(...args)=>banners.push(args),fetch:async(u,o)=>{requests.push({u,o});return {ok:true,json:async()=>reply};}});
 vm.runInContext(code,c);
 return {c,el,modal,status,copyLink,copyMessage,requests,copied,banners};
}
for(const [kind,id,label] of [['estimate','e','quote'],['invoice','i','invoice']]){
 test(kind+' text prepares a token link without email, uses the saved phone and can copy the message',async()=>{
  const x=context();await x.c.window.createSigningLink(kind,id);
  assert.deepEqual(JSON.parse(x.requests[0].o.body),{kind,id,action:'link'});
  assert.equal(x.requests[0].o.headers['x-fieldops-key'],'office-only');
  assert.match(x.el.innerHTML,new RegExp('Share '+label+' link'));
  const href=x.el.innerHTML.match(/id="opsTextLink" href="([^"]+)"/)[1].replace(/&amp;/g,'&');
  assert.match(href,/^sms:6175550101&body=/);
  assert.match(decodeURIComponent(href),new RegExp(link.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.doesNotMatch(x.el.innerHTML,/office-only/);
  await x.copyLink.onclick();await x.copyMessage.onclick();
  assert.equal(x.copied[0],link);assert.ok(x.copied[1].includes(link));
 });
}
test('Android uses query separator; signed and missing-phone links still share; bad links do not',async()=>{
 const x=context({signing_url:link,signed:true});x.c.navigator.userAgent='Android';
 await x.c.window.createSigningLink('invoice','i','');
 assert.match(x.el.innerHTML,/sms:\?body=/);
 assert.match(x.el.innerHTML,/View your signed copy/);
 const bad=context({signing_url:'javascript:alert(1)'});
 await bad.c.window.createSigningLink('invoice','i');
 assert.doesNotMatch(bad.el.innerHTML,/Open Messages/);
 assert.match(bad.el.innerHTML,/invalid/);
});
test('estimate and invoice entry points use the document share flow',()=>{
 assert.match(html,/>Text Quote Link<\/button>/);assert.match(html,/>Text Invoice Link<\/button>/);
 assert.match(html,/>Share invoice link<\/button>/);
 assert.match(html,/method==='sms'&&\['estimate','invoice'\].*?window.createSigningLink/);
});
