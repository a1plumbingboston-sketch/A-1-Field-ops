// A-1 hourly-first fixed quote calculation. No AI, network or hidden charges.
function hourlyProposal({hours,rate,materialCost,markup,fittings,truckFee=0,discount=0,tax=0}){
 const n={hours,rate,materialCost,markup,fittings,truckFee,discount,tax};
 for(const [key,value] of Object.entries(n)){if(typeof value!=='number'||!Number.isFinite(value)||value<0)throw new Error('Invalid '+key);}
 if(hours>10000||rate>1000||materialCost>10000000||markup>1000||fittings>100||truckFee>1000000||discount>100000000||tax>100000000)throw new Error('Check pricing limits.');
 if(hours>0&&rate<=0)throw new Error('Enter a positive hourly selling rate.');
 const cents=x=>Math.round((x+Number.EPSILON)*100);
 const labor=cents(hours*rate),materials=cents(materialCost*(1+markup/100)),allowance=cents(materialCost*fittings/100*(1+markup/100)),fee=cents(truckFee);
 const subtotal=labor+materials+allowance+fee,off=cents(discount);
 if(off>subtotal)throw new Error('Discount exceeds calculated subtotal.');
 const items=[];
 if(hours>0)items.push({description:'Labor — estimated technician-hours',quantity:hours,unit_price:rate});
 if(materials>0)items.push({description:'Materials and equipment',quantity:1,unit_price:materials/100});
 if(allowance>0)items.push({description:'Miscellaneous fittings allowance',quantity:1,unit_price:allowance/100});
 if(fee>0)items.push({description:'Truck fee',quantity:1,unit_price:fee/100});
 return {items,labor:labor/100,materials:materials/100,allowance:allowance/100,truckFee:fee/100,subtotal:subtotal/100,discount:off/100,tax:cents(tax)/100,total:(subtotal-off+cents(tax))/100};
}

if(typeof globalThis!=='undefined')globalThis.A1HourlyProposal=hourlyProposal;
