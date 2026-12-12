import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../contact-import.js';
const A=globalThis.A1ContactImport;
test('Apple vCard fields, escaped address, leading zero ZIP and private fields',()=>{
 const fixture=['BEGIN:VCARD','VERSION:3.0','FN:Sample Client','item1.TEL;TYPE=CELL:+1 (781) 555-0100','EMAIL:sample@example.test','item2.ADR;TYPE=HOME:;;12 Example St\\, Apt 2;Woburn;MA;01801;USA','NOTE:Private note','END:VCARD'].join('\r\n');
 const cards=A.parseVCards(fixture);assert.deepEqual(A.values(cards[0]),{name:'Sample Client',phone:'+1 (781) 555-0100',email:'sample@example.test',address:'12 Example St, Apt 2',city:'Woburn',state:'MA',zip:'01801'});assert.doesNotMatch(JSON.stringify(cards),/Private note/);
 assert.equal(A.matching(A.values(cards[0]),[{name:'Existing',phone:'7815550100'}]).length,1);
});
test('multiple contacts, preferred numbers, structured name and folded card',()=>{
 const cards=A.parseVCards(['BEGIN:VCARD','N:Client;Sample;;;','TEL:555-0101','TEL;PREF=1:555-0102','EMAIL:example@',' test.example','END:VCARD','BEGIN:VCARD','FN:Another Person','END:VCARD'].join('\n'));
 assert.equal(cards.length,2);assert.equal(cards[0].name,'Sample Client');assert.equal(cards[0].phones[0],'555-0102');assert.equal(cards[0].emails[0],'example@test.example');assert.throws(()=>A.parseVCards('not a card'),/No contact cards/);
});
test('picker data can fill the same client fields without guessing missing address',()=>{
 const v=A.values(A.fromPicker({name:['Example'],tel:['123'],email:['a@example.test'],address:[{addressLine:['1 Main'],city:'Boston',region:'MA',postalCode:'02108'}]}));assert.equal(v.zip,'02108');assert.equal(v.address,'1 Main');
 assert.equal(A.values(A.fromPicker({name:['Example']})).address,'');
});
