import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium as playwright} from 'playwright-core';
import chromium from '@sparticuz/chromium';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=html.slice(html.indexOf('async function showFieldOpsPdf('),html.indexOf('window.printCurrentDocument=async()=>'));
const style=html.match(/<style id="fieldops-pdf-viewer-style">([\s\S]*?)<\/style>/)[1];
test('PDF viewer preserves the originating document and offers back, open and save on mobile',async()=>{
 const browser=await playwright.launch({executablePath:process.env.FIELDOPS_CHROMIUM_PATH||await chromium.executablePath(),args:chromium.args,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true});
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+style+'</style><button id="preview">View PDF</button><div id="proposal">Original proposal</div>');
  await page.evaluate(()=>{window.getAccessKey=()=> 'mock-auth';window.fetch=async()=>new Response(new Blob(['%PDF-1.4\n%%EOF'],{type:'application/pdf'}),{headers:{'content-disposition':'inline; filename="A1-Proposal.pdf"'}});});
  await page.evaluate(value=>eval(value),code+';window.showFieldOpsPdf=showFieldOpsPdf;');
  await page.evaluate(()=>{document.getElementById('preview').onclick=()=>showFieldOpsPdf('estimate','mock');});
  await page.getByRole('button',{name:'View PDF'}).click();
  const back=page.getByRole('button',{name:'Back to proposal'});
  await back.waitFor();await page.getByRole('link',{name:'Open PDF'}).waitFor();assert.equal(await page.getByRole('button',{name:'Save / share'}).isEnabled(),true);assert.equal(await page.locator('iframe').count(),1);
  const bounds=await back.boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=375&&bounds.y>=0);
  await back.click();assert.equal(await page.locator('.fieldops-pdf-viewer').count(),0);assert.equal(await page.locator('#proposal').textContent(),'Original proposal');assert.equal(await page.evaluate(()=>document.activeElement.id),'preview');
  await page.getByRole('button',{name:'View PDF'}).click();await page.keyboard.press('Escape');assert.equal(await page.locator('.fieldops-pdf-viewer').count(),0);
 }finally{await browser.close();}
});
