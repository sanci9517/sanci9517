export type YoutubeStudioResource = {id:string;etag?:string;[key:string]:unknown};
export type YoutubeStudioIntent = {operation:string;channelId:string;videoId?:string;playlistId?:string;fields:string[]};
export type YoutubeStudioClient = {
 readChannel():Promise<YoutubeStudioResource>;
 readOwnedVideo(id:string):Promise<YoutubeStudioResource>;
 listVideos(pageToken?:string):Promise<{items:YoutubeStudioResource[];nextPageToken:string|null}>;
 updateVideoMetadata(id:string,patch:unknown,confirmation:{confirmed:boolean;expectedEtag:string}):Promise<YoutubeStudioResource>;
 updateVideoStatus(id:string,patch:unknown,confirmation:{confirmed:boolean;expectedEtag:string}):Promise<YoutubeStudioResource>;
 listPlaylists(pageToken?:string):Promise<{items:YoutubeStudioResource[];nextPageToken:string|null}>;
 readOwnedPlaylist(id:string):Promise<YoutubeStudioResource>;
 listPlaylistItems(id:string,pageToken?:string):Promise<{items:YoutubeStudioResource[];nextPageToken:string|null}>;
 updatePlaylist(id:string,patch:unknown,confirmation:{confirmed:boolean;expectedEtag:string}):Promise<YoutubeStudioResource>;
 createPlaylist(patch:unknown,confirmation:{confirmed:boolean}):Promise<YoutubeStudioResource>;
 addPlaylistVideo(id:string,videoId:string,confirmation:{confirmed:boolean;expectedEtag:string}):Promise<YoutubeStudioResource>;
 listChannelSections():Promise<{items:YoutubeStudioResource[]}>;
 updateChannelBranding(patch:unknown,confirmation:{confirmed:boolean;expectedEtag:string}):Promise<YoutubeStudioResource>;
};
export function createYoutubeStudioClient(input:{accessToken:string;channelId:string;scopes:string[];fetchImpl:typeof fetch;checkAccess:()=>Promise<void>;beforeWrite:(intent:YoutubeStudioIntent)=>Promise<void>}):YoutubeStudioClient;
