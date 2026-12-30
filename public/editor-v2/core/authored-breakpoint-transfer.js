import {inspectAuthoredBreakpointPage} from './authored-breakpoint-page-review.js';
import {compareAuthoredBreakpointRegistries,DEFAULT_AUTHORED_BREAKPOINTS} from './authored-breakpoint-registry.js';

// A read-only plan, not a transfer authorization. Existing component/template
// file formats have no registry. A source with different geometry cannot be
// represented by a legacy V1 payload even if its chosen subtree has no overrides.
// Compare full registries because inherited values and fallback visibility can
// change when a scope is added or reordered outside the selected subtree.
export function reviewAuthoredBreakpointTransfer(sourceDocument,sourceBinding,targetDocument,targetBinding){
  const source=inspectAuthoredBreakpointPage(sourceDocument,sourceBinding);
  const target=inspectAuthoredBreakpointPage(targetDocument,targetBinding);
  if(source.siteId!==target.siteId)throw new Error('Másik webhely töréspontjai nem használhatók.');
  const changes=compareAuthoredBreakpointRegistries(source.registry,target.registry);
  const legacyChanges=compareAuthoredBreakpointRegistries(DEFAULT_AUTHORED_BREAKPOINTS,source.registry);
  return {siteId:source.siteId,source:{pageId:source.pageId,documentRevision:source.documentRevision,pageRevision:source.pageRevision},target:{pageId:target.pageId,documentRevision:target.documentRevision,pageRevision:target.pageRevision},changes,compatibleRegistry:changes.compatibleForTransfer,representableByLegacyGeometry:legacyChanges.compatibleForTransfer,requiresExplicitMapping:!changes.compatibleForTransfer};
}
