/** The central bot admits only literal, one-action FAQ keyword flows. All
 * other graph types stay unavailable; no arbitrary action executor, new
 * provider scope, raw message retention, or separate quota is introduced. */
import {normalizeChatbotKeyword,chatbotKeywordWords} from "./chatbot-keywords";
import {normalizeTwitchChatMessage} from "./twitch-chat-message";
import {compileChatbotConfig,type ChatbotConfig} from "./chatbot-commands";
export const MANAGED_KEYWORD_COOLDOWN_SECONDS=60;
const FLOW_ID=/^[A-Za-z0-9_-]{1,123}$/u;
type RecordValue=Record<string,unknown>;
const obj=(x:unknown):x is RecordValue=>typeof x==="object"&&x!==null&&!Array.isArray(x);
const exact=(x:RecordValue,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export type ManagedKeywordReply=Readonly<{id:string;keyword:string;message:string}>;
const literal=(x:unknown):string|null=>{
 if(typeof x!=="string"||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(x))return null;
 const text=normalizeTwitchChatMessage(x);
 return text&&!text.startsWith("/")?text:null;
};
export function managedKeywordReplyFromFlow(raw:unknown):ManagedKeywordReply|null{
 if(!obj(raw)||raw.enabled!==true||typeof raw.id!=="string"||!FLOW_ID.test(raw.id)||
  !obj(raw.trigger)||raw.trigger.kind!=="chat.keyword"||!exact(raw.trigger,["kind","reference"])||
  !Array.isArray(raw.nodes)||raw.nodes.length!==1||!Array.isArray(raw.edges)||raw.edges.length!==0)return null;
 const node=raw.nodes[0];
 if(!obj(node)||node.kind!=="action"||node.id!==raw.entry||!obj(node.action)||node.action.kind!=="chat.reply"||!exact(node.action,["kind","text"]))return null;
 const keyword=normalizeChatbotKeyword(raw.trigger.reference),message=literal(node.action.text);
 return keyword&&message?{id:"flow:"+raw.id,keyword,message}:null;
}
/** Legacy snapshots remain byte-compatible. A versioned top-level extension is used
 * only when a release explicitly contains supported enabled FAQ flows. */
export function serializeManagedCommandConfig(config:ChatbotConfig,replies:readonly ManagedKeywordReply[]):string{
 return replies.length?JSON.stringify({...config,managedKeywordRepliesV1:replies}):JSON.stringify(config);
}
export function decodeManagedCommandConfig(raw:unknown):{config:ChatbotConfig;keywordReplies:ManagedKeywordReply[]}|null{
 let config:unknown=raw,keywordReplies:ManagedKeywordReply[]=[];
 if(obj(raw)&&Object.hasOwn(raw,"managedKeywordRepliesV1")){
  const {managedKeywordRepliesV1:rules,...commandConfig}=raw;
  if(!Array.isArray(rules)||!rules.length||rules.length>20)return null;
  config=commandConfig;
  const ids=new Set<string>();
  for(const entry of rules){
   if(!obj(entry)||!exact(entry,["id","keyword","message"])||typeof entry.id!=="string"||!entry.id.startsWith("flow:")||!FLOW_ID.test(entry.id.slice(5))||ids.has(entry.id)||
    typeof entry.keyword!=="string"||normalizeChatbotKeyword(entry.keyword)!==entry.keyword||typeof entry.message!=="string"||literal(entry.message)!==entry.message)return null;
   ids.add(entry.id);keywordReplies.push({id:entry.id,keyword:entry.keyword,message:entry.message});
  }
 }
 const compiled=compileChatbotConfig(config);
 if(!compiled.ok||keywordReplies.some(r=>compiled.config.commands.some(c=>c.id===r.id)))return null;
 return {config:compiled.config,keywordReplies};
}
/** A prefixed message is never a keyword, even when the command is unknown.
 * Exactly one matching flow in saved order may consume a delivery. */
export function selectManagedKeywordReply(replies:readonly ManagedKeywordReply[],prefix:string,text:string):ManagedKeywordReply|undefined{
 if(typeof text!=="string"||text.trimStart().startsWith(prefix))return;
 const words=chatbotKeywordWords(text);
 return replies.find(r=>words.has(r.keyword));
}
