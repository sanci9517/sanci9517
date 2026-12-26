const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const labelValid=value=>typeof value==='string'&&value.trim().length>0&&value.length<=160&&!/[\u0000-\u001f\u007f]/u.test(value);
const machineValid=value=>typeof value==='string'&&value.trim().length>0&&value.length<=120&&!/[\u0000-\u001f\u007f]/u.test(value);
export const riveFields=field=>({rive:[
 field('assetId','Rive-fájl a Médiatárból','asset',{mimes:['application/octet-stream'],selectedKind:'animation',help:'Helyi .riv állomány, legfeljebb 4 MiB. A Rive runtime és a WASM saját originről tölt be; külső asset és beágyazott URL tiltva.'}),
 field('stateMachine','Állapotgép neve','text',{max:120,help:'A Rive-fájlban lévő, pontos állapotgépnév. Hibás vagy hiányzó névnél statikus hibajelzés jelenik meg.'}),
 field('ariaLabel','Animáció leírása','text',{max:160}),
 field('frameRatio','Képarány','select',{options:{square:'1:1',landscape:'16:9',portrait:'9:16'}})
]});
export const riveDefaults=type=>type==='rive'?{assetId:'',stateMachine:'',ariaLabel:'Interaktív Rive-animáció',frameRatio:'square'}:{};
export function riveIssue(type,p){
 if(type!=='rive')return null;
 if(typeof p?.assetId!=='string'||!idPattern.test(p.assetId))return {field:'assetId',message:'Válassz Rive-fájlt a Médiatárból.'};
 if(!machineValid(p.stateMachine))return {field:'stateMachine',message:'Add meg a Rive-fájlban szereplő állapotgép nevét.'};
 if(!labelValid(p.ariaLabel))return {field:'ariaLabel',message:'Adj meg érthető animációleírást.'};
 if(p.frameRatio!==undefined&&!['square','landscape','portrait'].includes(p.frameRatio))return {field:'frameRatio',message:'Válassz támogatott képarányt.'};
 return null;
}
export function riveHtml(node,p,{esc,editor=false}={}){
 if(node?.type!=='rive')return null;
 const issue=riveIssue(node.type,p);
 if(issue)return '<span class="creator-media-empty">'+esc(editor?issue.message:'Az animáció nem érhető el.')+'</span>';
 const label=esc(p.ariaLabel);
 return '<div class="creator-rive" data-rive-asset-id="'+esc(p.assetId.toLowerCase())+'" data-rive-machine="'+esc(p.stateMachine.trim())+'" data-rive-ratio="'+esc(p.frameRatio||'square')+'"><canvas data-rive-canvas role="img" aria-label="'+label+'" tabindex="0"></canvas><button type="button" data-rive-play aria-label="'+label+' – interakció indítása">Interakció indítása</button><span data-rive-status role="status" aria-live="polite"></span></div>';
}
