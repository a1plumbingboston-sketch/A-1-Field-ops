import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../customer-locations.js';
import {estimatorContext} from '../lib/estimate-editor.js';
const P={id:'f553ea12-1f60-4524-a7ff-527d40fc6f0e',address:'8 Friendship Rd',city:'Hyde Park',state:'MA',zip:'02136'};
const L=globalThis.A1Locations;
test('property history uses the saved property identity and legacy exact address, not other properties',()=>{
 const data={jobs:[{id:'j1',service_location_id:P.id,address:'Prior street formatting'},{id:'j2',address:'8 Friendship Rd, Hyde Park, MA 02136'},{id:'j3',address:'259 Water St, Wakefield, MA'}],estimates:[{id:'e1',service_location_id:P.id,service_address:'8 Friendship Rd'},{id:'e2',job_id:'j2'},{id:'e3',service_location_id:'other',service_address:L.format(P)},{id:'e4',service_address:'259 Water St'}],invoices:[{id:'i1',estimate_id:'e2'},{id:'i2',job_id:'j3'},{id:'i3',service_location_id:P.id}]};
 const h=L.history(P,data);
 assert.deepEqual(h.jobs.map(x=>x.id),['j1','j2']);assert.deepEqual(h.estimates.map(x=>x.id),['e1','e2']);assert.deepEqual(h.invoices.map(x=>x.id),['i1','i3']);
});
test('service address and location ID persist through the quote save validator',()=>{
 const fields={estServiceAddress:L.format(P),estServiceLocationId:P.id,estPricingMode:'per_task'};
 assert.deepEqual(estimatorContext({version:1,fields}).fields,fields);
 assert.throws(()=>estimatorContext({version:1,fields:{estServiceLocationId:'not-a-uuid'}}),/valid property/);
 assert.throws(()=>estimatorContext({version:1,fields:{estServiceAddress:'x'.repeat(501)}}),/too long/);
});
