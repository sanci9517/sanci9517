// The author may reduce decorative motion for the entire published site, but
// may never insist on animation over the visitor's operating-system setting.
export const SITE_MOTION_POLICIES=Object.freeze({system:'A látogató beállítása',subtle:'Finomított mozgás · 50%',adaptive:'Automatikus kímélő mód',static:'Vizuális animációk kikapcsolása'});
export function siteMotionPolicy(tokens){const value=tokens?.motion?.policy;return typeof value==='string'&&Object.hasOwn(SITE_MOTION_POLICIES,value)?value:'system'}
export function authorReducedMotion(root){return root?.closest?.('[data-creator-motion-policy="static"]')?.getAttribute?.('data-creator-motion-policy')==='static'}
export function effectiveReducedMotion(root,query){return authorReducedMotion(root)||query?.matches===true}

export function siteMotionFactor(root){return root?.closest?.('[data-creator-motion-policy]')?.getAttribute?.('data-creator-motion-policy')==='subtle' ? 0.5 : 1}

// The opt-in adaptive policy only resolves decorative presentation locally.
// No device report, identifier, storage, header, network request or measured
// performance claim. Unknown capabilities preserve normal motion.
export function visitorMotionPolicy(tokens,environment){
 const configured=siteMotionPolicy(tokens);
 if(configured!=='adaptive')return configured;
 try{const concurrency=environment?.navigator?.hardwareConcurrency;if(Number.isInteger(concurrency)&&concurrency>=1&&concurrency<=2)return 'static'}catch{}
 try{if(environment?.matchMedia?.('(update: slow)')?.matches===true)return 'static'}catch{}
 return 'system';
}
export function visitorMotionTokens(tokens,environment){
 if(siteMotionPolicy(tokens)!=='adaptive')return tokens;
 return {...tokens,motion:{...tokens.motion,policy:visitorMotionPolicy(tokens,environment)}};
}
