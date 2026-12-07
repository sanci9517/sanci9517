import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access";
import {DEFAULT_SITE_ID} from "../../core/site-context";
import {managedLifecycleActor,managedLifecycleReadAllowed,managedLifecycleRequestFence,type ManagedLifecycleActor} from "../../core/twitch-managed-bot-admin-authorization";
import { error, ok } from "../../core/response";
import { compileDraft, readWorkspace, syntheticIdentity, type Draft } from "../../core/chatbot-workspace";
import type { Env } from "../../types/env";
import { readChatbotBody } from "./chatbot";

type Item = Record<string, unknown> & { id: string };
type Change = { id: string; label: string; kind: "added" | "removed" | "changed"; fields: string[] };
type Section = { key: string; draftCount: number; activeCount: number; orderChanged: boolean; changes: Change[] };
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return "{" + Object.keys(obj).sort().map(key => JSON.stringify(key) + ":" + canonical(obj[key])).join(",") + "}";
  }
  return JSON.stringify(value) ?? "undefined";
};
const equal = (a: unknown, b: unknown) => canonical(a) === canonical(b);
function fields(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => !equal(a[k], b[k])).sort();
}
function items(value: unknown[]): Item[] {
  const result = value as Item[];
  if (result.some(r => !r || typeof r.id !== "string") || new Set(result.map(r => r.id)).size !== result.length) throw Error("INVALID_CONFIG_SNAPSHOT");
  return result;
}
function itemLabel(key: string, value: Item): string {
  if (key === "commands") return String(value.trigger);
  if (key === "moderationRules") return String(value.kind);
  if (key === "flows") return String((value.trigger as Record<string, unknown>)?.kind ?? value.id);
  return value.id;
}
function section(key: string, draft: unknown[], active: unknown[]): Section {
  const d = items(draft), a = items(active), dm = new Map(d.map(x => [x.id, x])), am = new Map(a.map(x => [x.id, x]));
  const changes: Change[] = [];
  for (const [id, value] of dm) {
    const old = am.get(id);
    if (!old) changes.push({id, label: itemLabel(key,value), kind:"added", fields:[]});
    else if (!equal(value,old)) changes.push({id,label:itemLabel(key,value),kind:"changed",fields:fields(value,old)});
  }
  for (const [id, value] of am) if (!dm.has(id)) changes.push({id,label:itemLabel(key,value),kind:"removed",fields:[]});
  const orderChanged = !equal(d.filter(x=>am.has(x.id)).map(x=>x.id), a.filter(x=>dm.has(x.id)).map(x=>x.id));
  return {key,draftCount:d.length,activeCount:a.length,orderChanged,changes};
}
export function compareChatbotDrafts(draft: Draft, active: Draft) {
  const sections = [
    section("commands",draft.commands,active.commands),
    section("timers",draft.timers,active.timers),
    section("flows",draft.flows,active.flows),
    section("moderationRules",draft.moderation.rules,active.moderation.rules),
  ];
  const settings = [
    {key:"prefix",fields:draft.prefix===active.prefix?[]:["prefix"]},
    {key:"moderation",fields:fields({mode:draft.moderation.mode,allowUserIds:draft.moderation.allowUserIds},{mode:active.moderation.mode,allowUserIds:active.moderation.allowUserIds})},
    {key:"loyalty",fields:fields(draft.loyalty,active.loyalty)},
    {key:"viewerRewards",fields:fields(draft.viewerRewards,active.viewerRewards)},
  ];
  return {sections,settings,identical:sections.every(s=>!s.changes.length&&!s.orderChanged)&&settings.every(s=>!s.fields.length)};
}
const positiveRevision=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=1&&x<=2_147_483_647;
function compiledSnapshot(raw: string, siteId: string, revision: number): Draft {
  if (typeof raw !== "string" || raw.length > 65536) throw Error("INVALID_CONFIG_SNAPSHOT");
  let value: unknown;
  try { value=JSON.parse(raw); } catch { throw Error("INVALID_CONFIG_SNAPSHOT"); }
  const result=compileDraft(value,syntheticIdentity(siteId),revision);
  if(!result.ok)throw Error("INVALID_CONFIG_SNAPSHOT");
  // The graph compiler validates individual graphs; ensure the restored workspace also has unique IDs.
  items(result.draft.flows);
  return result.draft;
}
export async function adminChatbotHistoryRoute(request: Request, env: Env, siteId: string, action: string): Promise<Response> {
  // The legacy private-runtime snapshot is not the managed command release.
  // Secondary tenants use only managed-config-diff / restore-managed-commands.
  if(siteId!==DEFAULT_SITE_ID)return error("SITE_FEATURE_UNAVAILABLE",403);
  const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return user;
  let proof:ManagedLifecycleActor|null=null;
  const stillAuthorized=async()=>proof!==null&&await managedLifecycleReadAllowed(env,siteId,proof);
  const protectedOk=async(data:unknown)=>await stillAuthorized()?ok(data):error("SITE_ACCESS_DENIED",403);
  try {
    proof=await managedLifecycleActor(request,env,siteId,user.id,true);
    if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
    if(action==="config-diff"){
      if(request.method!=="GET")return error("METHOD_NOT_ALLOWED",405);
      const row=await readWorkspace(env,siteId);
      if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
      const draftRevision=row?.draft_revision??0,activeRevision=row?.active_revision??null;
      if(activeRevision===null)return await protectedOk({draftRevision,activeRevision,paused:row?.paused!==0,available:false,sections:[],settings:[],identical:null});
      if(!row||!positiveRevision(draftRevision)||!positiveRevision(activeRevision)||activeRevision>draftRevision||row.active_json===null)return error("CHATBOT_CONFIG_SNAPSHOT_INVALID",409);
      // Compile at a common revision; derived timer/flow revision metadata is not a content change.
      const draft=compiledSnapshot(row.draft_json,siteId,1),active=compiledSnapshot(row.active_json,siteId,1);
      return await protectedOk({draftRevision,activeRevision,paused:row.paused!==0,available:true,...compareChatbotDrafts(draft,active)});
    }
    if(action!=="restore-active")return error("NOT_FOUND",404);
    if(request.method!=="POST")return error("METHOD_NOT_ALLOWED",405);
    const body=await readChatbotBody(request);if(!body)return error("INVALID_ORIGIN_OR_JSON",400);
    if(Object.keys(body).some(k=>!["expectedDraftRevision","expectedActiveRevision","confirm"].includes(k))||body.confirm!==true||!positiveRevision(body.expectedDraftRevision)||!positiveRevision(body.expectedActiveRevision))return error("INVALID_REVISION_OR_CONFIRM",400);
    const expectedDraft=body.expectedDraftRevision,expectedActive=body.expectedActiveRevision;
    if(expectedDraft>=2_147_483_647)return error("CHATBOT_REVISION_LIMIT",409);
    if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
    const row=await readWorkspace(env,siteId);
    if(!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);
    if(!row||row.draft_revision!==expectedDraft||row.active_revision!==expectedActive||row.active_json===null||expectedActive>expectedDraft)return error("REVISION_CONFLICT",409);
    const draft=compiledSnapshot(row.active_json,siteId,expectedDraft+1);
    const now=Date.now(),fence=managedLifecycleRequestFence(env,siteId,proof!,now);
    const result=await env.DB.prepare("UPDATE chatbot_configs SET draft_revision=draft_revision+1,draft_json=?,updated_at=? WHERE site_id=? AND draft_revision=? AND active_revision=? AND active_json=? AND draft_json=? AND ("+fence.sql+")").bind(JSON.stringify(draft),now,siteId,expectedDraft,expectedActive,row.active_json,row.draft_json,...fence.values).run();
    if(result.meta.changes!==1)return !await stillAuthorized()?error("SITE_ACCESS_DENIED",403):error("REVISION_CONFLICT",409);
    return await protectedOk({revision:expectedDraft+1,activeRevision:expectedActive,draft});
  }catch(cause){try{if(proof&&!await stillAuthorized())return error("SITE_ACCESS_DENIED",403);}catch{return error("SITE_ACCESS_UNAVAILABLE",503);}return cause instanceof Error&&cause.message==="INVALID_CONFIG_SNAPSHOT"?error("CHATBOT_CONFIG_SNAPSHOT_INVALID",409):error("CHATBOT_STORAGE_UNAVAILABLE",503);}
}
