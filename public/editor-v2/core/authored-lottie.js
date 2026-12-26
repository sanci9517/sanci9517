// A bounded, self-hosted vector asset; never an arbitrary URL or script.
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const labelValid=value=>typeof value==='string'&&value.trim().length>0&&value.length<=160&&!/[\u0000-\u001f\u007f]/u.test(value);
export const lottieFields=field=>({lottie:[
 field('assetId','Lottie animáció a Médiatárból','asset',{mimes:['application/json'],selectedKind:'animation',help:'Vektoros Lottie JSON vagy egyetlen animációt tartalmazó .lottie v2 csomag (128 KiB). Képek, betűk, témák és állapotgépek nélkül. A mentés nem publikálja a fájlt.'}),
 field('ariaLabel','Animáció leírása','text',{max:160}),
 field('frameRatio','Képarány','select',{options:{square:'1:1',landscape:'16:9',portrait:'9:16'},help:'A keret mérete a betöltés előtt rögzített, a vektor torzítás nélkül illeszkedik.'}),
 field('playMode','Lejátszás','select',{options:{manual:'Kattintásra',inView:'Egyszer, amikor látható'},help:'A webhely és a látogató mozgáscsökkentési beállítása mindig elsőbbséget élvez.'})
]});
export const lottieDefaults=type=>type==='lottie'?{assetId:'',ariaLabel:'Vektoros animáció',playMode:'manual',frameRatio:'square'}:{};
export function lottieIssue(type,p){
 if(type!=='lottie')return null;
 if(typeof p?.assetId!=='string'||!idPattern.test(p.assetId))return {field:'assetId',message:'Válassz ellenőrzött Lottie-fájlt a Médiatárból.'};
 if(!labelValid(p.ariaLabel))return {field:'ariaLabel',message:'Adj meg érthető animációleírást.'};
 if(p.frameRatio!==undefined&&!['square','landscape','portrait'].includes(p.frameRatio))return {field:'frameRatio',message:'Válassz támogatott képarányt.'};
 if(!['manual','inView'].includes(p.playMode))return {field:'playMode',message:'Válassz támogatott lejátszást.'};
 return null;
}
export function lottieHtml(node,p,{esc,editor=false}={}){
 if(node?.type!=='lottie')return null;
 const issue=lottieIssue(node.type,p);
 if(issue)return '<span class="creator-media-empty">'+esc(editor?issue.message:'Az animáció nem érhető el.')+'</span>';
 return '<div class="creator-lottie" data-lottie-asset-id="'+esc(p.assetId.toLowerCase())+'" data-lottie-mode="'+esc(p.playMode)+'" data-lottie-ratio="'+esc(p.frameRatio||'square')+'"><div class="creator-lottie-frame" data-lottie-frame role="img" aria-label="'+esc(p.ariaLabel)+'"></div><button type="button" data-lottie-play aria-label="'+esc(p.ariaLabel+' – lejátszás')+'">Lejátszás</button><span data-lottie-status role="status" aria-live="polite"></span></div>';
}
