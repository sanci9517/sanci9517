/** Validates only a recorded exact owner-approved manual stage. This module
 * cannot apply D1, enable a bot release, or confer the owner's approval. */
export function validNamedCounterMutationStageProof(p){
 const fixed={
  migrationSha256:"3ad7d98a714e24c500e209b5c8c42178bfa39d86653011195caf758dde166efe",
  schemaObjectsVerified:4,definitionsExact:4,ledgerEntriesVerified:1,
  effectRows:0,activeMutationBindings:0,existingDataUnchanged:true,
  recoveryPointVerified:true,ownerApprovedExactSchema:true,
  signedBroadcasterOnly:true,fixedOperationOnly:true,
  secondaryTenantAccessRequiresExistingIndependentGate:true,
  explicitDraftActivationRequired:true,actualChatMutationAcceptance:"open",
  newServiceCost:0,isolatedSignedWorkerPass:true
 };
 if(!p||typeof p!=="object"||Array.isArray(p)||Object.keys(p).length!==Object.keys(fixed).length+4||!Object.entries(fixed).every(([k,v])=>Object.hasOwn(p,k)&&p[k]===v))return false;
 return Number.isSafeInteger(p.ledgerBefore)&&p.ledgerBefore>=83&&p.ledgerBefore<10000&&p.ledgerAfter===p.ledgerBefore+1&&Number.isSafeInteger(p.ledgerId)&&p.ledgerId>=p.ledgerAfter&&p.ledgerId<10000&&typeof p.checkedAt==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(p.checkedAt)&&Number.isFinite(Date.parse(p.checkedAt));
}
