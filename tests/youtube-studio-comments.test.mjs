import test from "node:test";
import {createYoutubeStudioClient as createClient} from "../src/core/youtube-studio.mjs";

const channelId="UC"+"A".repeat(22),videoId="Abcdefghijk",threadId="thread-A",commentId="comment-A";
const read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl";
function fixture({foreign=false,foreignVideo=false,canReply=true,scope=[read,write],deny=false,status=204}={}){
 const calls=[],audits=[];let revoked=false;
 const thread={id:threadId,etag:"thread-etag",snippet:{channelId:foreign?"UC"+"B".repeat(22):channelId,videoId,canReply,topLevelComment:{id:commentId,snippet:{videoId,textDisplay:"Hello"}}}};
 const client=createClient({accessToken:"mock",channelId,scopes:scope,checkAccess:async()=>{if(revoked)throw Error("REVOKED")},beforeWrite:async intent=>{audits.push(intent);if(deny)revoked=true},fetchImpl:async(url,init)=>{
   const resource=url.split("?")[0].split("/").pop(),body=init.body?JSON.parse(init.body):null;calls.push({url,method:init.method,body});
   if(init.method==="GET"){let items;if(resource==="channels")items=[{id:channelId}];else if(resource==="videos")items=[{id:videoId,snippet:{channelId:foreignVideo?"UC"+"B".repeat(22):channelId}}];else if(resource==="commentThreads")items=[thread];else if(resource==="comments")items=[{id:"reply-A",snippet:{parentId:commentId,videoId}},{id:"foreign-reply",snippet:{parentId:"other",videoId}}];else throw Error("resource");return {ok:true,status:200,json:async()=>({items,nextPageToken:"cursor"})}}
   if(resource==="setModerationStatus")return {ok:status===204,status,json:async()=>{throw Error("empty")}};
   return {ok:true,status:200,json:async()=>({id:"reply-A",snippet:{parentId:body.snippet.parentId,authorChannelId:{value:channelId}}})};
 }});
 return {client,calls,audits,writes:()=>calls.filter(x=>x.method!=="GET")};
}
const assert=x=>{if(!x)throw Error("assertion failed")};
const rejects=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.message}if(actual!==code)throw Error("expected "+code+" got "+actual)};
const conf={confirmed:true,expectedEtag:"thread-etag"};
const cases=[
["channel comment page filters foreign threads",async()=>{const f=fixture({foreign:true});const data=await f.client.listCommentThreads("published");assert(!data.items.length&&f.calls[1].url.includes("allThreadsRelatedToChannelId="+channelId))}],
["video-filtered held comments use own video",async()=>{const f=fixture();const data=await f.client.listCommentThreads("heldForReview",undefined,videoId);assert(data.items.length===1&&f.calls.at(-1).url.includes("moderationStatus=heldForReview"))}],
["reply list filters unrelated replies",async()=>{const f=fixture();const data=await f.client.listCommentReplies(threadId);assert(data.items.length===1&&data.items[0].id==="reply-A")}],
["reply uses verified top-level parent",async()=>{const f=fixture();await f.client.changeCommentThread(threadId,{reply:"Thanks!"},conf);assert(f.writes()[0].body.snippet.parentId===commentId&&f.audits[0].commentId===commentId&&!JSON.stringify(f.audits).includes("Thanks!"))}],
["moderation targets own comment and accepts 204",async()=>{const f=fixture();await f.client.changeCommentThread(threadId,{moderationStatus:"rejected"},conf);assert(f.writes()[0].url.includes("id="+commentId+"&moderationStatus=rejected")&&!f.writes()[0].url.includes("banAuthor"))}],
["foreign thread blocked",async()=>{const f=fixture({foreign:true});await rejects(()=>f.client.changeCommentThread(threadId,{reply:"Hi"},conf),"YOUTUBE_STUDIO_COMMENT_NOT_OWNED");assert(!f.writes().length)}],
["foreign video blocks thread mutation",async()=>{const f=fixture({foreignVideo:true});await rejects(()=>f.client.changeCommentThread(threadId,{reply:"Hi"},conf),"YOUTUBE_STUDIO_VIDEO_NOT_OWNED");assert(!f.writes().length)}],
["disabled reply blocked",async()=>{const f=fixture({canReply:false});await rejects(()=>f.client.changeCommentThread(threadId,{reply:"Hi"},conf),"YOUTUBE_STUDIO_COMMENT_REPLY_DISABLED");assert(!f.writes().length)}],
["stale thread blocked",async()=>{const f=fixture();await rejects(()=>f.client.changeCommentThread(threadId,{reply:"Hi"},{...conf,expectedEtag:"old"}),"YOUTUBE_STUDIO_STALE_RESOURCE");assert(!f.writes().length)}],
["unknown and combined actions blocked",async()=>{const f=fixture();await rejects(()=>f.client.changeCommentThread(threadId,{reply:"Hi",moderationStatus:"rejected"},conf),"YOUTUBE_STUDIO_INVALID_PATCH");assert(!f.calls.length)}],
["scope blocks write",async()=>{const f=fixture({scope:[read]});await rejects(()=>f.client.changeCommentThread(threadId,{reply:"Hi"},conf),"YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");assert(!f.calls.length)}],
["revocation after audit blocks effect",async()=>{const f=fixture({deny:true});await rejects(()=>f.client.changeCommentThread(threadId,{reply:"Hi"},conf),"REVOKED");assert(!f.writes().length)}],
["ambiguous moderation not retried",async()=>{const f=fixture({status:503});await rejects(()=>f.client.changeCommentThread(threadId,{moderationStatus:"rejected"},conf),"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");assert(f.writes().length===1)}]
];
for(const [name,run] of cases)test(name,run);
