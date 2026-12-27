/** Exact, Creator-approved revisions of existing literal quotes. No user arguments,
 * quote text history or active command mutation. Both explicitly gated bot modes use
 * separate mode-bound evidence; simulations only emit synthetic content. */
import type {Env} from "../types/env";
import type {ChatbotCommand} from "./chatbot-commands";
import {validQuoteId,validQuoteText,quoteLibraryCapability,type QuoteCapabilityEnv} from "./community-quote-library";
type QuoteEnv=QuoteCapabilityEnv&Pick<Env,"DB"|"TWITCH_MANAGED_BOT_QUOTE_COMMAND_READY"|"TWITCH_PRIVATE_BOT_QUOTE_COMMAND_READY">;
type Ref={quoteId:string;revision:number};
type Mode="managed"|"private";
type Evidence=Readonly<{mode:Mode;siteId:string;commandId:string;refs:string;quoteId:string;revision:number;text:string}>;
export type QuoteCommandEvidence=Evidence;
const issued=new WeakSet<object>();
export function quoteCommandReady(env:QuoteEnv,siteId:string,mode:Mode="managed"){return (mode==="managed"?env.TWITCH_MANAGED_BOT_QUOTE_COMMAND_READY==="enabled":mode==="private"&&env.TWITCH_PRIVATE_BOT_QUOTE_COMMAND_READY==="enabled")&&quoteLibraryCapability(env,siteId);}
export function quoteCommandTarget(c:ChatbotCommand|undefined):Ref[]|null{
 if(!c||!c.quoteBinding||c.quoteBinding.discloseToChat!==true||!Array.isArray(c.quoteBinding.quotes)||c.quoteBinding.quotes.length<1||c.quoteBinding.quotes.length>20||c.template!=="{{random.choice}}"||c.pointsCost!==0||c.actionRef!==null||c.availability!=="always"||c.replyMode==="none"||c.publicListed||c.argumentPolicy||c.counterBinding||c.counterMutation||c.replyPool||c.followAgeDisclosure||c.timeTarget||c.trigger.includes(" ")||c.aliases.length||c.globalCooldownSeconds<5||c.userCooldownSeconds<15)return null;
 const refs=c.quoteBinding.quotes;if(!refs.every(x=>x&&typeof x==="object"&&validQuoteId(x.quoteId)&&Number.isSafeInteger(x.revision)&&x.revision>=1&&x.revision<=2147483647)||new Set(refs.map(x=>x.quoteId)).size!==refs.length)return null;return refs;
}
const refsSql=(refs:Ref[])=>refs.map(()=>"(q.quote_id=? AND q.revision=?)").join(" OR ");
const refsArgs=(refs:Ref[])=>refs.flatMap(x=>[x.quoteId,x.revision]);
type Row={quote_id:string;revision:number;quote_text:string};
export async function readQuoteCommandEvidence(env:QuoteEnv,siteId:string,c:ChatbotCommand,mode:Mode="managed"):Promise<Evidence|undefined>{
 const refs=quoteCommandTarget(c);if(!refs||!c.enabled||!quoteCommandReady(env,siteId,mode))return;
 try{
  const result=await env.DB.prepare("SELECT q.quote_id,q.revision,q.quote_text FROM community_quote_library q JOIN sites s ON s.id=q.site_id AND s.status='active' WHERE q.site_id=? AND q.state='active' AND ("+refsSql(refs)+") ORDER BY q.quote_id").bind(siteId,...refsArgs(refs)).all<Row>();
  if(result.results.length!==refs.length||!result.results.every(r=>validQuoteText(r.quote_text)&&refs.some(x=>x.quoteId===r.quote_id&&x.revision===r.revision)))return;
  const n=result.results.length,limit=Math.floor(256/n)*n,byte=new Uint8Array(1);let index=-1;
  for(let i=0;i<16;i++){crypto.getRandomValues(byte);if(byte[0]<limit){index=byte[0]%n;break;}}
  if(index<0)return;const row=result.results[index];const proof=Object.freeze({mode,siteId,commandId:c.id,refs:JSON.stringify(refs),quoteId:row.quote_id,revision:row.revision,text:row.quote_text});issued.add(proof);return proof;
 }catch{return;}
}
export function quoteCommandEvidenceValid(e:Evidence|undefined,siteId:string,c:ChatbotCommand|undefined,mode:Mode="managed"):boolean{
 const refs=quoteCommandTarget(c);if(!refs)return e===undefined&&!c?.quoteBinding;
 return !!e&&issued.has(e)&&e.mode===mode&&e.siteId===siteId&&e.commandId===c?.id&&e.refs===JSON.stringify(refs)&&refs.some(x=>x.quoteId===e.quoteId&&x.revision===e.revision);
}
export function quoteCommandFinalFence(e:Evidence|undefined,siteId:string,c:ChatbotCommand|undefined,mode:Mode="managed"):{sql:string;args:(string|number)[]}{
 if(!quoteCommandEvidenceValid(e,siteId,c,mode))return {sql:"0",args:[]};if(!e)return {sql:"1",args:[]};const refs=quoteCommandTarget(c)!;
 return {sql:"(SELECT count(*) FROM community_quote_library q JOIN sites s ON s.id=q.site_id AND s.status='active' WHERE q.site_id=? AND q.state='active' AND ("+refsSql(refs)+"))=? AND EXISTS(SELECT 1 FROM community_quote_library q WHERE q.site_id=? AND q.quote_id=? AND q.revision=? AND q.state='active' AND q.quote_text=?)",args:[siteId,...refsArgs(refs),refs.length,siteId,e.quoteId,e.revision,e.text]};
}
