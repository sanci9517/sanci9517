/** Author-selectable official platform marks, not SANCI artwork.
 * A mark is rendered only beside an appropriate destination and label. */
const MARKS=Object.freeze({
 'youtube-official':{platform:'youtube',file:'youtube-red-22.svg',label:'YouTube · hivatalos'},
 'twitch-official':{platform:'twitch',file:'twitch-glitch-white.svg',label:'Twitch · hivatalos'},
 'discord-official':{platform:'discord',file:'discord-blurple.svg',label:'Discord · hivatalos'}
});
export const OFFICIAL_MARK_OPTIONS=Object.freeze(Object.fromEntries(Object.entries(MARKS).map(([id,{label}])=>[id,label])));
export function officialPlatformMark(glyph,href,label=''){
 const mark=Object.hasOwn(MARKS,glyph)?MARKS[glyph]:null;
 if(!mark||typeof href!=='string'||typeof label!=='string')return '';
 try{
  const url=new URL(href);
  if(url.protocol!=='https:'||url.port||url.username||url.password)return '';
  const host=url.hostname.toLowerCase(),path=url.pathname,parts=path.split('/').filter(Boolean);
  if(mark.platform==='youtube'&&['youtube.com','www.youtube.com','m.youtube.com'].includes(host)&&
     (/^\/@[A-Za-z0-9._-]+(?:\/|$)/.test(path)||/^\/channel\/UC[A-Za-z0-9_-]{22}(?:\/|$)/.test(path)))return '/assets/platform-marks/'+mark.file;
  if(mark.platform==='twitch'&&['twitch.tv','www.twitch.tv','m.twitch.tv'].includes(host)&&parts.length===1&&/^[A-Za-z0-9_]{3,25}$/.test(parts[0])&&label.toLowerCase().includes('twitch'))return '/assets/platform-marks/'+mark.file;
  if(mark.platform==='discord'&&label.toLowerCase().includes('discord')&&((host==='discord.gg'&&parts.length===1&&/^[A-Za-z0-9_-]+$/.test(parts[0]))||(['discord.com','www.discord.com'].includes(host)&&parts[0]==='invite'&&parts.length===2&&/^[A-Za-z0-9_-]+$/.test(parts[1]))))return '/assets/platform-marks/'+mark.file;
 }catch{}
 return '';
}
