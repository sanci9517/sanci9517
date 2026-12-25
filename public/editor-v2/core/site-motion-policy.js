// The author may reduce decorative motion for the entire published site, but
// may never insist on animation over the visitor's operating-system setting.
export const SITE_MOTION_POLICIES=Object.freeze({system:'A látogató beállítása',subtle:'Finomított mozgás · 50%',static:'Vizuális animációk kikapcsolása'});
export function siteMotionPolicy(tokens){const value=tokens?.motion?.policy;return typeof value==='string'&&Object.hasOwn(SITE_MOTION_POLICIES,value)?value:'system'}
export function authorReducedMotion(root){return root?.closest?.('[data-creator-motion-policy="static"]')?.getAttribute?.('data-creator-motion-policy')==='static'}
export function effectiveReducedMotion(root,query){return authorReducedMotion(root)||query?.matches===true}

export function siteMotionFactor(root){return root?.closest?.('[data-creator-motion-policy]')?.getAttribute?.('data-creator-motion-policy')==='subtle' ? 0.5 : 1}
