// Keep the only CSS value emitted here confined to two bounded integers.
export function normalizeCustomAspectRatio(value){
  if(typeof value==='string'&&!value.trim())return '';
  const match=typeof value==='string'&&value.length<=20&&value.trim().match(/^([1-9][0-9]{0,3})[ 	]*[:/][ 	]*([1-9][0-9]{0,3})$/u);
  if(!match||Number(match[1])>20*Number(match[2])||Number(match[2])>20*Number(match[1]))throw new Error('Adj meg 1–9999 közötti szélességet és magasságot, például 720:580. Az arány 1:20 és 20:1 közé essen.');
  return match[1]+' / '+match[2];
}

/** Try the active device override, then the base ratio; never trust persisted CSS. */
export function customAspectRatioForDevice(props={},device='desktop'){
  const override=device==='tablet'?props.ratioTabletCustom:device==='mobile'?props.ratioMobileCustom:undefined;
  for(const candidate of [override,props.ratioCustom]){
    if(typeof candidate!=='string'||!candidate.trim())continue;
    try{return normalizeCustomAspectRatio(candidate)}catch{/* Invalid data must never become CSS. */}
  }
  return '';
}
