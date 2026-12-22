import {customAspectRatioForDevice} from './media-aspect-ratio.js?v=20261221-editor-image-aspect-ratio-v1';
import {mediaPath} from './media-path.js?v=20261214-creator-media-v1';
/* One source contract for legacy Page Model images in Editor and public pages.
 * Media-library image IDs have the same UUID shape as authored content fields.
 * A selected image takes precedence over any older external source URL.
 */
import {safeMediaUrl,safePublishedMediaUrl} from './element-content.js?v=20261222-res013-font-registry-v1';

const MEDIA_ASSET_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const legacySource=(src,editor)=>{
 if(typeof src!=='string')return '';
 return editor?safeMediaUrl(src):safePublishedMediaUrl(src);
};

/** Editable text for legacy media, without coercing malformed persisted JSON.
 * Reading the Inspector must never rewrite the original Page Model.
 */
export function legacyMediaInspectorValues(props){
  const p=props??{},values={},invalidFields=[];
  for(const key of ['src','poster','alt','assetId','posterAssetId']){
    const value=p[key];
    const numericAlt=key==='alt'&&typeof value==='number'&&Number.isFinite(value);
    const valid=typeof value==='string'||numericAlt;
    const id=key==='assetId'||key==='posterAssetId';
    const accepted=valid&&(!id||value===''||MEDIA_ASSET_ID.test(value));
    values[key]=accepted?(numericAlt?String(value):value):'';
    if(value!==undefined&&value!==null&&value!==''&&!accepted)invalidFields.push(key);
  }
  return {...values,invalidFields};
}

export function legacyImageSource(props,{editor=false}={}){
  const id=props?.assetId;
  if(typeof id==='string'&&MEDIA_ASSET_ID.test(id)){
    return mediaPath(id,editor);
  }
  // Old persisted Page Models can contain malformed structured src values.
  // Never coerce them to strings: custom conversion can throw or create a URL.
  return legacySource(props?.src,editor);
}

/** Optional tenant-owned art-direction assets for the existing tablet and mobile breakpoints.
 * The desktop image remains the <img> fallback; absent/invalid overrides inherit it.
 * Returning only Media Library paths keeps editor preview private and public output tenant scoped.
 */
export function legacyResponsiveImageSources(props,{editor=false}={}){
  const result=[];
  for(const [device,key,media] of [['tablet','tabletAssetId','(min-width: 641px) and (max-width: 1024px)'],['mobile','mobileAssetId','(max-width: 640px)']]){
    const id=props?.[key];
    if(typeof id==='string'&&MEDIA_ASSET_ID.test(id))result.push({device,media,src:mediaPath(id,editor)});
  }
  return result;
}

/** Width-descriptor candidates are explicitly selected tenant assets; this
 * renderer never invents transformation URLs or accepts a raw author URL. */
export function responsiveImageCandidates(props,{editor=false}={}){
  if(!Array.isArray(props?.responsiveAssets))return [];
  const seenIds=new Set(),seenWidths=new Set(),result=[];
  for(const item of props.responsiveAssets.slice(0,8)){
    if(!item||typeof item!=='object'||Array.isArray(item))continue;
    const id=item.assetId,width=item.width;
    if(typeof id!=='string'||!MEDIA_ASSET_ID.test(id)||typeof props?.assetId==='string'&&id.toLowerCase()===props.assetId.toLowerCase()||!Number.isInteger(width)||width<320||width>7680||seenIds.has(id.toLowerCase())||seenWidths.has(width))continue;
    seenIds.add(id.toLowerCase());seenWidths.add(width);
    result.push({assetId:id,width,src:mediaPath(id,editor)});
  }
  return result.sort((a,b)=>a.width-b.width).slice(0,8);
}

/** Shared, non-coercing source check for old video and audio elements. */
export function legacyPlayableSource(props,{editor=false}={}){
  const id=props?.assetId;
  if(typeof id==='string'&&MEDIA_ASSET_ID.test(id))return mediaPath(id,editor);
  return legacySource(props?.src,editor);
}

/** Same playback flags in legacy Editor Canvas and the published page. */
export function legacyPlaybackSettings(props,{video=false,editor=false,reducedMotion=false}={}){
  const p=props??{},muted=video&&p.muted===true;
  const requestedAutoplay=video&&p.autoplay===true&&muted;
  const suppressAutoplay=editor||reducedMotion===true;
  return {
    // A controls-free autoplay background must stay manually operable when
    // autoplay is suppressed for editing or reduced-motion preferences.
    controls:p.controls!==false||(requestedAutoplay&&suppressAutoplay),
    loop:p.loop===true,
    muted,
    autoplay:requestedAutoplay&&!suppressAutoplay,
    poster:video?legacyImageSource({assetId:p.posterAssetId,src:p.poster},{editor}):''
  };
}

/** Update only eligible muted autoplay videos when the system preference changes. */
export function applyReducedMotionVideoPlayback(root,{reducedMotion=false,editor=false}={}){
  if(!root?.querySelectorAll)return 0;
  const suppressAutoplay=reducedMotion===true||editor===true;
  const videos=root.querySelectorAll('video[data-reduced-motion-autoplay="true"]');
  for(const video of videos){
    const requestedAutoplay=video.dataset.reducedMotionAutoplay==='true'&&video.muted===true;
    video.autoplay=requestedAutoplay&&!suppressAutoplay;
    video.controls=video.dataset.reducedMotionControls==='true'||(requestedAutoplay&&suppressAutoplay);
    if(suppressAutoplay&&requestedAutoplay)video.pause();
  }
  return videos.length;
}

/**
 * Legacy image appearance shares the authored image vocabulary, while keeping
 * old objectFit, focalPoint and loading defaults. Return only allowlisted CSS
 * values: these are written into both DOM style and published inline styles.
 */
const IMAGE_FITS=new Set(['cover','contain','fill','none','scale-down']);
const IMAGE_RATIOS=new Set(['auto','16 / 9','4 / 3','1 / 1','3 / 4']);
const LEGACY_FOCAL_POINTS={center:[50,50],top:[50,0],bottom:[50,100],left:[0,50],right:[100,50]};
const focal=(value,fallback)=>{
  if(value===null||value===undefined||value==='')return fallback;
  // Persisted legacy documents may contain non-numeric JSON values. Never
  // coerce booleans, arrays, objects or whitespace into a valid focal point.
  if(typeof value!=='number'&&typeof value!=='string')return fallback;
  // Only plain decimal text is valid. Number() also accepts hexadecimal,
  // binary and octal strings, which are not Inspector percentage values.
  if(typeof value==='string'&&!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()))return fallback;
  const parsed=Number(value);
  return Number.isFinite(parsed)?Math.max(0,Math.min(100,Math.round(parsed))):fallback;
};

export function legacyImagePresentation(props,{device='desktop'}={}){
  const p=props??{},fit=IMAGE_FITS.has(p.objectFit)?p.objectFit:(IMAGE_FITS.has(p.fit)?p.fit:'cover');
  const customRatio=customAspectRatioForDevice(p,device),ratio=customRatio||(IMAGE_RATIOS.has(p.ratio)?p.ratio:'auto');
  // Never read inherited Object.prototype keys as preset coordinates.
  const preset=typeof p.focalPoint==='string'&&Object.hasOwn(LEGACY_FOCAL_POINTS,p.focalPoint)
    ?LEGACY_FOCAL_POINTS[p.focalPoint]:LEGACY_FOCAL_POINTS.center;
  const [oldX,oldY]=preset;
  const focalX=focal(p.focalX,oldX),focalY=focal(p.focalY,oldY);
  const decorative=p.decorative===true;
  return {
    fit,ratio,...(customRatio?{customRatio:true}:{}),focalX,focalY,objectPosition:`${focalX}% ${focalY}%`,
    loading:p.loading==='eager'?'eager':'lazy',
    // Invalid persisted structured values must not throw during Canvas/public rendering.
    alt:decorative?'':(typeof p.alt==='string'?p.alt:typeof p.alt==='number'&&Number.isFinite(p.alt)?String(p.alt):''),
    decorative
  };
}

/** User-visible caption, kept consistent between Canvas and public output. */
export function legacyImageCaption(props){
  return typeof props?.caption==='string' ? props.caption.trim().slice(0,1000) : '';
}
