/** Pinned acceptance of the owner-approved 0082 manual schema. This records
 * observed production facts, never authorizes chat mutation or automatic DDL. */
export const namedCounterStageExpected=Object.freeze({
  "migrationSha256": "8f3c16c2772ec8e0c6688341b7e4d9afbad4a28fddf8796c78c05ea53de828ff",
  "schemaObjectsVerified": 5,
  "definitionsExact": 5,
  "ledgerEntriesVerified": 1,
  "ledgerId": 83,
  "ledgerBefore": 82,
  "ledgerAfter": 83,
  "newHistoryRows": 0,
  "newQuotaRows": 0,
  "recoveryPointVerified": true,
  "existingDataUnchanged": true,
  "ownerApprovedExactSchema": true,
  "adminOnly": true,
  "secondaryTenantAccessRequiresExistingIndependentGate": true,
  "chatMutationReady": false,
  "maxCountersPerSite": 50,
  "historyRevisionsPerCounter": 100,
  "siteMinuteLimit": 20,
  "siteDayLimit": 200,
  "globalDayLimit": 5000,
  "newServiceCost": 0
});
export function validNamedCounterStageProof(value){
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===Object.keys(namedCounterStageExpected).length&&Object.entries(namedCounterStageExpected).every(([key,v])=>Object.hasOwn(value,key)&&value[key]===v);
}
