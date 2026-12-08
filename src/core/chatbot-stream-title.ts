/** Exact raw title policy. Do not trim, fold case, normalize Unicode, or use
 * the public display projection, which trims whitespace. The title must be
 * losslessly representable by the bounded signed channel.update projection.
 * Twitch Get Streams and channel.update v2 both publish title strings:
 * https://dev.twitch.tv/docs/api/reference/streams/#get-streams
 * https://dev.twitch.tv/docs/eventsub/reference/channel/#channel-update
 * Freeform tags are not part of channel.update v2 and are not inferred. */
export function exactChatbotStreamTitle(value:unknown):string|null{
 return typeof value==='string'&&value.length<=280&&value.trim().length>0&&
  !/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(value)?value:null;
}
