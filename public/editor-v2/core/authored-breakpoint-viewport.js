import {compileAuthoredBreakpointRegistry,isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {inspectAuthoredBreakpointPage} from './authored-breakpoint-page-review.js';
import {deviceForViewportWidth} from './viewport-width.js';

// A revision-bound authoring model context is distinct from the physical
// CSS/widget viewport. No viewport preference or route query can create it.
// Derive the context once from the already verified active snapshot, then
// resolve author scope and independent physical behavior using actual width.
const verifiedBindings=new WeakSet();
export function bindAuthoredViewport(document,binding){
  const review=inspectAuthoredBreakpointPage(document,binding),registry=compileAuthoredBreakpointRegistry(review.registry);
  const context=Object.freeze({siteId:review.siteId,pageId:review.pageId,documentRevision:review.documentRevision,pageRevision:review.pageRevision,registry});verifiedBindings.add(context);return context;
}
// A projected snapshot is already selected/authorized server-side. This
// validates renderability and exact public page identity, never grants access
// to the document or any draft/private asset. The synthetic namespace is not
// an account/site identifier; the actual request origin owns authorization.
export function bindProjectedAuthoredViewport(page,{pageId,pageRevision}={}){
 if(!page||page.id!==pageId||page.revision!==pageRevision||page.settings?.authoredBreakpoints===undefined)throw Error('Érvénytelen szerkesztett töréspont-projekció.');
 const siteId='public-projection-render',document={type:'sanci-page-document',schemaVersion:1,siteId,activePageId:pageId,revision:pageRevision,pages:{[pageId]:page},metadata:{}};
 return bindAuthoredViewport(document,{siteId,pageId,expectedDocumentRevision:pageRevision,expectedPageRevision:pageRevision});
}
export function authoredViewportAtWidth(context,width){
 if(!context||typeof context!=='object'||!verifiedBindings.has(context)||!isCompiledAuthoredBreakpointRegistry(context?.registry)||typeof width!=='number'||!Number.isFinite(width)||width<0)return null;
 const authoredScope=context.registry.scopeForWidth(width);if(!authoredScope)return null;
 return Object.freeze({width,physicalDevice:deviceForViewportWidth(width),authoredScope,legacyAuthoredDefaults:context.registry.legacyScopeForScope(authoredScope)});
}
