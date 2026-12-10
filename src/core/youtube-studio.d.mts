export type YoutubeStudioResource = {id:string;etag?:string;[key:string]:unknown};
export type YoutubeStudioIntent = {operation:string;channelId:string;videoId?:string;fields:string[]};
export type YoutubeStudioClient = {
 readChannel():Promise<YoutubeStudioResource>;
 readOwnedVideo(id:string):Promise<YoutubeStudioResource>;
 listVideos(pageToken?:string):Promise<{items:YoutubeStudioResource[];nextPageToken:string|null}>;
 updateVideoMetadata(id:string,patch:unknown,confirmation:{confirmed:boolean;expectedEtag:string}):Promise<YoutubeStudioResource>;
 updateChannelBranding(patch:unknown,confirmation:{confirmed:boolean;expectedEtag:string}):Promise<YoutubeStudioResource>;
};
export function createYoutubeStudioClient(input:{accessToken:string;channelId:string;scopes:string[];fetchImpl:typeof fetch;checkAccess:()=>Promise<void>;beforeWrite:(intent:YoutubeStudioIntent)=>Promise<void>}):YoutubeStudioClient;
