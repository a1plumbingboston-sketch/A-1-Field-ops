import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../document-system.js';
const D=globalThis.A1Documents;
const row=(description,unit_price,quantity=1)=>({description,quantity,unit_price});
const sum=(rows,key='line_total')=>rows.reduce((n,i)=>n+Math.round((i[key]??(key==='line_total'?i.quantity*i.unit_price:0))*100),0);
test('whole-job discount allocates exactly across all paid quote items and leaves zero-price scope intact',()=>{
 const prices=[3750,3450,2050,1750,2500,2100,1450,1450,1350,1150,2500,2100,1450,1450,1350,1150,2400,1650,1450,1550,1100,1000,1350,2000,1500,0];
 const items=[...prices.map((p,i)=>row('Task '+i,p)),row('Discount',-5000)];
 const before=JSON.stringify(items);
 const result=D.quoteDiscount(items);
 assert.equal(result.originalSubtotal,45000);
 assert.equal(result.totalDiscount,5000);
 assert.equal(sum(result.items),4000000);
 assert.equal(sum(result.items,'discount_amount'),500000);
 assert.equal(result.items.length,26);
 assert.equal(result.items.filter(x=>x.discount_amount>0).length,25);
 assert.equal(result.items.at(-1).unit_price,0);
 assert.equal(JSON.stringify(items),before);
});
test('largest remainder is deterministic at the cent and cannot make a paid price negative',()=>{
 const items=[row('A',.01),row('B',.02),row('C',.03),row('Discount',-.01)];
 assert.deepEqual(D.quoteDiscount(items).items.map(i=>i.discount_amount||0),[0,0,.01]);
 const full=D.quoteDiscount([row('A',7,3),row('B',9),row('Discount',-30)]);
 assert.equal(sum(full.items),0);
 assert.throws(()=>D.quoteDiscount([row('A',2),row('Discount',-3)]),/cannot exceed/);
});
test('internal fee bundling and discount reconcile without leaking office-only charges',()=>{
 const rows=[row('A',100),row('B',200),row('Truck fee',30),row('Discount',-33)];
 const pricing=D.quoteDiscount(D.customerItems(rows));
 assert.equal(sum(pricing.items),29700);
 assert.equal(sum(pricing.items,'discount_amount'),3300);
 assert.ok(pricing.items.every(i=>!D.containsPrivateCharge(i.description)));
});
test('new estimate HTML includes original, net, red savings hooks and no standalone discount row; legacy model unchanged',()=>{
 const snapshot={kind:'estimate',template_version:35,doc:{title:'Example',total:80,subtotal:80,tax:0},items:[row('Install A',50),row('Install B',50),row('Discount',-20)]};
 const html=D.render(snapshot);
 assert.match(html,/cd-original-price/);
 assert.match(html,/cd-net-price/);
 assert.match(html,/Save \$10\.00/);
 assert.match(html,/Project savings/);
 assert.doesNotMatch(html,/>Discount<\/td>/);
 assert.equal(sum(D.model(snapshot).items),8000);
 const legacy={...snapshot,template_version:34};
 assert.equal(D.model(legacy).items.length,3);
 assert.match(D.render(legacy),/>Discount<\/td>/);
});
