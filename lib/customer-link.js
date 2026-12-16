/* Customer links must point to the public production deployment, not a preview. */
export function customerSigningUrl(token,env=process.env){
 const base=env.FIELDOPS_PUBLIC_URL||(env.VERCEL_PROJECT_PRODUCTION_URL?'https://'+env.VERCEL_PROJECT_PRODUCTION_URL:'https://a1-fieldops-mobile-v31-customer-int.vercel.app');
 const url=new URL('/customer-sign.html',base);
 if((url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))||url.username||url.password)throw Error('Customer link domain is not configured correctly');
 url.searchParams.set('token',token);
 return url.href;
}
