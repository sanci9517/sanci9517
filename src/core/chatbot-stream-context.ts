/** Private, bounded stream evidence shared by chatbot timers and commands.
 * The existing creator-live reader binds Helix results to the requested
 * site and exact broadcaster. Never infer a live category from a display
 * name, an old event, or an app-token response that omits the stream.
 */
import {exactChatbotStreamTitle} from "./chatbot-stream-title";
import type { Env } from "../types/env";
import {chatbotTemplateVariableNames,type ChatbotCommand} from "./chatbot-commands";
import { creatorLiveReader, LIVE_FRESH_MS } from "./creator-live";
import { safeLiveDetailText, safeLiveStartedAt } from "../../public/editor-v2/core/authored-live-content.js";

export type ChatbotStreamContext = {
  liveState: "live" | "offline" | "unknown";
  observedAt: number | null;
  gameId: string | null;
  gameName: string | null;
  startedAt: string | null;
  titleExact?: string | null;
};
type Options = { now?: () => number; read?: typeof creatorLiveReader.read; verifyCategory?: boolean; verifyTitle?: boolean };
export const unknownChatbotStreamContext = (): ChatbotStreamContext => ({
  liveState: "unknown", observedAt: null, gameId: null, gameName: null, startedAt: null,
});
const fresh = (observedAt: number, now: number): boolean =>
  Number.isSafeInteger(observedAt) && Number.isSafeInteger(now) && observedAt <= now && now - observedAt < LIVE_FRESH_MS;
export const isFreshChatbotStreamContext = (context: ChatbotStreamContext, now: number): boolean =>
  context.liveState !== "unknown" && context.observedAt !== null && fresh(context.observedAt, now);
const gameIdPattern = /^[1-9]\d{0,31}$/u;
const TITLE_CHANGED = `event_type='channel.update' AND
  (json_type(event_json,'$.title') IS NOT 'text' OR json_extract(event_json,'$.title') IS NOT ?)`;
const CATEGORY_CHANGED = `event_type='channel.update' AND
  (json_type(event_json,'$.category_id') IS NOT 'text' OR json_extract(event_json,'$.category_id') IS NOT ?)`;

/** Embed this read-only predicate in the existing final readiness SELECT.
 * The sample must still be fresh, and no contradictory signed event may
 * have arrived between the cached stream recheck and the final D1 gate.
 * Future-dated contradictions are also unsafe; do not treat them as proof.
 */
export function chatbotCategoryFinalFence(context: ChatbotStreamContext, siteId: string, broadcasterId: string, now: number, strictReceipt = false):
  { sql: string; args: string[] } {
  if (!isFreshChatbotStreamContext(context, now) || context.liveState !== "live" || context.observedAt === null ||
      typeof context.gameId !== "string" || !gameIdPattern.test(context.gameId)) return { sql: "0", args: [] };
  return {
    sql: `NOT EXISTS(SELECT 1 FROM twitch_eventsub_events WHERE site_id=? AND broadcaster_id=? AND received_at>=? AND ${strictReceipt?"(occurred_at>=? OR received_at>=?)":"occurred_at>=?"}
      AND (event_type IN ('stream.online','stream.offline') OR (${CATEGORY_CHANGED})))`,
    args: [siteId, broadcasterId, new Date(now - LIVE_FRESH_MS).toISOString(), new Date(context.observedAt).toISOString(), ...(strictReceipt?[new Date(context.observedAt).toISOString()]:[]), context.gameId],
  };
}

/** A title is only proven by a lossless current live Get Streams title. Any
 * recent matching-site signed transition or conflicting channel.update at
 * or received after that observation vetoes it, including delayed/future
 * events and missing event title. Where a category also matters, fold its
 * contradiction into the same bounded predicate (no extra D1 bind budget
 * from a duplicate final stream fence). Neither this nor the game fence
 * is a guarantee of Twitch's state after the final local gate. */
export function chatbotTitleFinalFence(context:ChatbotStreamContext,siteId:string,broadcasterId:string,now:number,requireCategory=false):{sql:string;args:string[]} {
 const title=exactChatbotStreamTitle(context.titleExact);
 if(!isFreshChatbotStreamContext(context,now)||context.liveState!=="live"||context.observedAt===null||title===null||requireCategory&&(!context.gameId||!gameIdPattern.test(context.gameId)))return {sql:"0",args:[]};
 const observed=new Date(context.observedAt).toISOString();
 return {sql:`NOT EXISTS(SELECT 1 FROM twitch_eventsub_events WHERE site_id=? AND broadcaster_id=? AND received_at>=?
   AND (occurred_at>=? OR received_at>=?) AND (event_type IN ('stream.online','stream.offline') OR (${TITLE_CHANGED})${requireCategory?` OR (${CATEGORY_CHANGED})`:""}))`,
  args:[siteId,broadcasterId,new Date(now-LIVE_FRESH_MS).toISOString(),observed,observed,title,...(requireCategory?[context.gameId!]:[])]};
}

/** Recheck signed transitions in the very same SQL claim as a managed chat
 * send. Empty Get Streams alone is never offline proof. */
export function chatbotCommandStreamFinalFence(context: ChatbotStreamContext|undefined, command: Pick<ChatbotCommand,"availability"|"template">, siteId: string, broadcasterId: string, now: number): {sql:string;args:string[]} {
  const deny={sql:"0",args:[]};
  if(!context||context.observedAt===null||!isFreshChatbotStreamContext(context,now))return deny;
  const names=chatbotTemplateVariableNames(command.template);
  const requiresUptime=names.has("stream.uptime")||names.has("stream.uptime_human")||names.has("stream.uptime_human_en");
  if(command.availability!=="always"&&context.liveState!==command.availability)return deny;
  if(requiresUptime&&(context.liveState!=="live"||!context.startedAt||!safeLiveStartedAt(context.startedAt,context.observedAt)))return deny;
  const requireCategory=names.has("stream.game")||names.has("stream.category_id");
  if(names.has("stream.game")&&!context.gameName)return deny;
  if(names.has("stream.title"))return chatbotTitleFinalFence(context,siteId,broadcasterId,now,requireCategory);
  if(requireCategory)return chatbotCategoryFinalFence(context,siteId,broadcasterId,now,names.has("stream.category_id"));
  if(context.liveState!=="live"&&context.liveState!=="offline")return deny;
  // The offline proof itself must still exist. Any contradictory online
  // event including an ambiguous timestamp tie blocks it.
  const cutoff=new Date(now-LIVE_FRESH_MS).toISOString(),observed=new Date(context.observedAt).toISOString(),until=new Date(now).toISOString();
  if(context.liveState==="offline")return {
    sql:"EXISTS(SELECT 1 FROM twitch_eventsub_events WHERE site_id=? AND broadcaster_id=? AND event_type='stream.offline' AND received_at>=? AND received_at<=? AND occurred_at>=? AND occurred_at<=?) AND NOT EXISTS(SELECT 1 FROM twitch_eventsub_events WHERE site_id=? AND broadcaster_id=? AND event_type='stream.online' AND received_at>=? AND occurred_at>=?)",
    args:[siteId,broadcasterId,observed,until,observed,until,siteId,broadcasterId,cutoff,observed]
  };
  return {
    sql:"NOT EXISTS(SELECT 1 FROM twitch_eventsub_events WHERE site_id=? AND broadcaster_id=? AND received_at>=? AND occurred_at>=? AND event_type IN ('stream.online','stream.offline'))",
    args:[siteId,broadcasterId,cutoff,observed]
  };
}

/** Reuse the same bounded/cache-aware Helix read. When verifying category
 * context, corroborate with the already persisted signed EventSub projection:
 * a newer stream transition invalidates that live sample, and a conflicting
 * channel.update invalidates its category. Never promote an EventSub event
 * alone to a live game (channel updates can occur while offline).
 */
export async function readChatbotStreamContext(env: Env, siteId: string, broadcasterId: string, options: Options = {}): Promise<ChatbotStreamContext> {
  const clock = options.now ?? Date.now, read = options.read ?? creatorLiveReader.read;
  if (!siteId || siteId.length > 180 || !gameIdPattern.test(broadcasterId)) return unknownChatbotStreamContext();
  try {
    const reading = await read(env, siteId, broadcasterId), now = clock();
    if (reading.state !== "fresh" || !reading.observedAt) return unknownChatbotStreamContext();
    const observedAt = Date.parse(reading.observedAt);
    if (!fresh(observedAt, now)) return unknownChatbotStreamContext();
    const cutoff = new Date(now - LIVE_FRESH_MS).toISOString(), until = new Date(now).toISOString();
    if (reading.streamStatus === "live") {
      let gameId = typeof reading.streamGameId === "string" && gameIdPattern.test(reading.streamGameId) ? reading.streamGameId : null;
      let gameName = gameId ? safeLiveDetailText(reading.streamCategory, "streamCategory") || null : null;
      let titleExact=options.verifyTitle?exactChatbotStreamTitle(reading.streamTitleExact):null;
      if (options.verifyCategory||options.verifyTitle) {
        const conflict = await env.DB.prepare(`SELECT
          coalesce(max(CASE WHEN event_type IN ('stream.online','stream.offline') THEN 1 ELSE 0 END),0) AS stream_changed,
          coalesce(max(CASE WHEN ${CATEGORY_CHANGED}
            THEN 1 ELSE 0 END),0) AS category_changed${options.verifyTitle?`,
          coalesce(max(CASE WHEN ${TITLE_CHANGED} THEN 1 ELSE 0 END),0) AS title_changed`:""}
          FROM twitch_eventsub_events WHERE site_id=? AND broadcaster_id=? AND received_at>=? AND received_at<=?
          AND occurred_at>=? AND occurred_at<=?`)
          .bind(gameId,...(options.verifyTitle?[titleExact]:[]), siteId, broadcasterId, cutoff, until, new Date(observedAt).toISOString(), until)
          .first<{ stream_changed: number; category_changed: number; title_changed?:number }>();
        if (!conflict || conflict.stream_changed !== 0 || !fresh(observedAt, clock())) return unknownChatbotStreamContext();
        if (conflict.category_changed !== 0) { gameId = null; gameName = null; }
        if(options.verifyTitle&&conflict.title_changed!==0)titleExact=null;
      }
      return { liveState: "live", observedAt, gameId, gameName, ...(options.verifyTitle?{titleExact}:{}), startedAt: safeLiveStartedAt(reading.streamStartedAt, observedAt) || null };
    }
    if (reading.streamStatus !== "not_listed") return unknownChatbotStreamContext();
    // Omission from app-token Get Streams is NOT proof of being offline.
    // Require a recent signed same-broadcaster offline notification, newer
    // than any other recent transition (online wins ambiguous ties).
    const event = await env.DB.prepare(`SELECT event_type,occurred_at,received_at FROM twitch_eventsub_events
      WHERE site_id=? AND broadcaster_id=? AND received_at>=? AND received_at<=? AND occurred_at>=? AND occurred_at<=?
      AND event_type IN ('stream.online','stream.offline') ORDER BY occurred_at DESC,CASE event_type WHEN 'stream.online' THEN 0 ELSE 1 END LIMIT 1`)
      .bind(siteId, broadcasterId, cutoff, until, cutoff, until)
      .first<{ event_type: string; occurred_at: string; received_at: string }>();
    if (event?.event_type !== "stream.offline") return unknownChatbotStreamContext();
    const evidence = Math.min(observedAt, Date.parse(event.occurred_at), Date.parse(event.received_at));
    if (!fresh(evidence, clock()) || !fresh(Date.parse(event.received_at), clock()) || !fresh(Date.parse(event.occurred_at), clock())) {
      return unknownChatbotStreamContext();
    }
    return { ...unknownChatbotStreamContext(), liveState: "offline", observedAt: evidence };
  } catch { return unknownChatbotStreamContext(); }
}
