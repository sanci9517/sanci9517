// Test process variant only. Worker build never uses this loader.
export async function load(url,context,nextLoad){
 const loaded=await nextLoad(url,context),mode=process.env.YOUFREELY_LOCAL_AUTHORED_FIXTURE;
 if(url.endsWith('/src/core/authored-breakpoint-security.ts')&&['1','freeze'].includes(mode)){
  let source=typeof loaded.source==='string'?loaded.source:Buffer.from(loaded.source).toString('utf8');
  for(const name of ['AUTHORED_BREAKPOINTS_READY','AUTHORED_BREAKPOINTS_READ_READY']){
   const off='export const '+name+'=false;',on='export const '+name+'=true;',target=mode==='1'||name==='AUTHORED_BREAKPOINTS_READ_READY'?on:off;
   if(source.split(target).length===2&&source.split(target===off?on:off).length===1)continue;
   const other=target===off?on:off;
   if(source.split(other).length!==2||source.includes(target))throw Error('Local test variant source constant mismatch');
   source=source.replace(other,target);
  }
  return {...loaded,source};
 }
 return loaded;
}
