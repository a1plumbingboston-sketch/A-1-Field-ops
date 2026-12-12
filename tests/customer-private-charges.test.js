import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../document-system.js';
const D=globalThis.A1Documents;
const cents=rows=>rows.reduce((n,i)=>n+Math.round(Number(i.line_total??i.quantity*i.unit_price)*100),0);
const rows=()=>[{description:'Labor — estimated technician-hours',quantity:3,unit_price:200},{description:'Materials and equipment',quantity:1,unit_price:250},{description:'Miscellaneous fittings allowance',quantity:1,unit_price:25},{description:'Truck fee',quantity:1,unit_price:75},{description:'Discount',quantity:1,unit_price:-50}];
test('internal costs are bundled into customer fixed-price scope without changing office rows or totals',()=>{
 const original=rows(),before=JSON.stringify(original),visible=D.customerItems(original);
 assert.equal(JSON.stringify(original),before);
 assert.equal(cents(visible),90000);
 assert.equal(cents(visible),cents(original));
 assert.equal(visible.length,3);
 assert.equal(visible.at(-1).unit_price,-50);
 assert.match(visible[0].description,/3 technician-hours included/);
 assert.ok(visible.every(i=>!D.containsPrivateCharge(i.description)));
});
test('HTML and PDF model share the same redacted prices across new document types',()=>{
 for(const kind of ['estimate','invoice','completion','change_order','receipt']){
  const s={kind,template_version:32,doc:{title:'Faucet replacement',description:'Install faucet and test connections.',total:900,subtotal:900,tax:0},items:rows()};
  assert.doesNotMatch(D.render(s),/truck fee|miscellaneous fittings allowance/i);
  assert.equal(cents(D.model(s).items),90000);
 }
});
test('legacy document rendering preserves the original itemization',()=>{
 const s={kind:'estimate',template_version:31,doc:{title:'Repair',total:900},items:rows()};
 assert.match(D.render(s),/Truck fee/);
 assert.match(D.render(s),/Miscellaneous fittings allowance/);
});
test('explicit internal labels cannot leak from free-text scope or mixed rows',()=>{
 assert.throws(()=>D.checkCustomerScope({description:'Install faucet plus truck fee'}),/office-only/);
 assert.throws(()=>D.customerItems([{description:'Faucet installation and truck fee',quantity:1,unit_price:100}]),/office-only/);
 assert.throws(()=>D.customerItems([{description:'Truck fee',quantity:1,unit_price:75}]),/priced work/);
 assert.deepEqual(D.customerItems([{description:'Truck fee',quantity:1,unit_price:0}]),[]);
});
test('rounding pennies preserves the total',()=>{
 const raw=[{description:'A',quantity:2,unit_price:0.03},{description:'B',quantity:3,unit_price:0.02},{description:'C',quantity:1,unit_price:0.07},{description:'Misc. fittings',quantity:1,unit_price:0.02}];
 assert.equal(cents(D.customerItems(raw)),cents(raw));
});
