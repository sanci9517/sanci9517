// Fixed SELECT-only production D1 read transport; never expose tokens or raw error bodies.
import {readFileSync} from "node:fs";
export class D1ReadError extends Error {
 constructor(code,key){super(code+(key?":"+key:""));this.name="D1ReadError";}
}
export function productionDbId(){
 const config=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
 const matches=config.d1_databases.filter(x=>x.binding==="DB");
 if(matches.length!==1||matches[0].database_name!=="sanci9517-db"||matches[0].database_id!=="5a4a5e96-fdad-421a-a33c-143daaf33e98")throw new D1ReadError("D1_DATABASE_MISMATCH");
 return matches[0].database_id;
}
export async function readD1Selects(queries,{env=process.env,request=fetch,databaseId=productionDbId()}={}){
 const account=env.CLOUDFLARE_ACCOUNT_ID,token=env.CLOUDFLARE_D1_READ_API_TOKEN||env.CLOUDFLARE_API_TOKEN;
 if(typeof account!=="string"||!/^[a-f0-9]{32}$/iu.test(account))throw new D1ReadError("D1_ACCOUNT_ID_INVALID");
 if(typeof token!=="string"||!token.trim())throw new D1ReadError("D1_TOKEN_MISSING");
 if(!/^[a-f0-9-]{36}$/iu.test(databaseId))throw new D1ReadError("D1_DATABASE_MISMATCH");
 const snapshot={};
 for(const [key,sql] of Object.entries(queries)){
  if(!/^[a-zA-Z]+$/u.test(key)||typeof sql!=="string"||!/^SELECT /u.test(sql)||/[;\r\n]/u.test(sql))throw new D1ReadError("D1_QUERY_REJECTED");
  let response;try{
   response=await request("https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/"+databaseId+"/query",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({sql}),redirect:"error",signal:AbortSignal.timeout(60000)});
  }catch{throw new D1ReadError("D1_NETWORK_ERROR",key);}
  if(!response.ok)throw new D1ReadError("D1_HTTP_"+response.status,key);
  let body;try{body=await response.json();}catch{throw new D1ReadError("D1_INVALID_RESPONSE",key);}
  const x=body?.result?.[0];
  if(body?.success!==true||!Array.isArray(body.result)||body.result.length!==1||x?.success!==true||x.meta?.rows_written!==0||x.meta?.changed_db!==false||!Array.isArray(x.results))throw new D1ReadError("D1_READ_NOT_VERIFIED",key);
  snapshot[key]=x.results;
 }
 return snapshot;
}
export function safeD1Diagnostic(error){
 if(error instanceof D1ReadError)return error.message;
 const m=error instanceof Error?error.message:"";
 return /^(?:D1_(?:READ_FAILED|INVALID_RESPONSE|READ_NOT_VERIFIED):[a-zA-Z]+|[A-Z0-9_]+)$/u.test(m)?m:"INVALID_INPUT";
}
