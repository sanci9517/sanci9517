/** Closed set of authored component-family override fields. No caller-supplied
 * JSON path, coercion, arbitrary prop, anchor, legacy URL or style transfer. */
export const FAMILY_SLOT_KINDS=Object.freeze(['plain-text','link-url','desktop-text-color']);
export function componentFamilySlotField(kind,nodeType){
 if(kind==='plain-text'&&['heading','text','button','link'].includes(nodeType))return 'text';
 if(kind==='link-url'&&['button','link'].includes(nodeType))return 'href';
 if(kind==='desktop-text-color'&&['heading','text','button','link'].includes(nodeType))return 'desktop-color';
 return null;
}
export function isSafeComponentFamilyHref(value){
 if(typeof value!=='string'||value.length<1||value.length>2048||/[\s#\u0000-\u001f\u007f\\]/u.test(value))return false;
 if(value.startsWith('/')&&!value.startsWith('//'))return true;
 if(!/^https:\/\/[^/?:#]/u.test(value))return false;
 try{const u=new URL(value);return u.protocol==='https:'&&Boolean(u.hostname)&&!u.username&&!u.password;}catch{return false;}
}
export const isSafeComponentFamilyDesktopColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/u.test(value);
export function isComponentFamilySlotNode(kind,node){
 const field=componentFamilySlotField(kind,node?.type),props=node?.props;
 if(!field||node?.metadata?.contentVersion!==1||node.locked)return false;
 if(kind==='desktop-text-color')return Object.hasOwn(node.responsive?.desktop||{},'color')&&isSafeComponentFamilyDesktopColor(node.responsive.desktop.color);
 if(!Object.hasOwn(props||{},field)||typeof props[field]!=='string')return false;
 if(kind==='plain-text')return props.text.length<=20000;
 // A legacy or special-provider navigation contract cannot be inferred from href.
 if(!isSafeComponentFamilyHref(props.href)||Object.hasOwn(props,'url')||Object.hasOwn(props,'newWindow')||props.twitchSiteConsentChannel)return false;
 // Callers independently validate the complete stored master or normalize the
 // actual value with the canonical authored content contract.
 return true;
}
