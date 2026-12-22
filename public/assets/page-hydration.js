// Bounded, read-only JSON hydration. Keep all existing same-origin query
// binding and credentials; refuse redirects outside the endpoint contract.
export async function readHydrationJson(input,{timeoutMs=8000,fetchImpl=globalThis.fetch,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 const url=new URL(input,location.origin);
 if(url.origin!==location.origin||url.username||url.password||!['/api/public/pages','/api/public/presentation'].includes(url.pathname))throw new Error('invalid-hydration-endpoint');
 for(let attempt=0;attempt<2;attempt++){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  let retry=false;
  try{
   const response=await fetchImpl(url.pathname+url.search,{method:'GET',cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal});
   const status=response.status;
   if(!response.ok){
    retry=status===429||status>=500&&status<=599;
    // A long Retry-After must not be overridden by an immediate retry.
    const after=response.headers.get('Retry-After');
    if(after!==null){const wait=/^\d+$/.test(after)?Number(after)*1000:Date.parse(after)-Date.now();if(!Number.isFinite(wait)||wait>300)retry=false;}
    if(!retry||attempt===1)return {status,payload:null};
   }else{
    // A body that stalls after headers is covered by the same abort deadline.
    const payload=await response.json();
    return {status,payload};
   }
  }catch(error){
   // Invalid JSON is a content failure, not a transient request failure.
   if(error instanceof SyntaxError||attempt===1)throw error;
   retry=true;
  }finally{clearTimeout(timer);}
  if(retry)await delay(300);
 }
}
