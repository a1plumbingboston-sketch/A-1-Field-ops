import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../hourly-proposal.js';
const price=globalThis.A1HourlyProposal, base={hours:3,rate:200,materialCost:200,markup:25,fittings:0};
test('hourly quote derives exact customer line items',()=>{
 const quote=price(base);
 assert.equal(quote.total,850);
 assert.deepEqual(quote.items.map(i=>[i.quantity,i.unit_price]),[[3,200],[1,250]]);
});
test('optional adjustments are applied once',()=>{
 assert.equal(price({...base,markup:0}).total,800);
 assert.equal(price({...base,fittings:10}).total,875);
 assert.equal(price({...base,truckFee:75}).total,925);
 assert.equal(price({...base,discount:50,tax:12.5}).total,812.5);
});
test('crew technician hours, invalid inputs and discounts',()=>{
 assert.equal(price({...base,hours:6}).total,1450);
 assert.throws(()=>price({...base,discount:900}),/Discount/);
 assert.throws(()=>price({...base,hours:NaN}),/Invalid/);
 assert.throws(()=>price({...base,rate:0}),/positive/);
});
