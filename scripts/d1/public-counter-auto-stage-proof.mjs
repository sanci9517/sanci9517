// Reviewed readiness evidence is historical and cannot substitute for a site's
// current consent, grant, scope, actor or exact settings record at execution.
export function validPublicCounterAutoStageProof(proof) {
  return Boolean(proof && Object.keys(proof).length === 16 &&
    proof.checkedAt === "2026-12-26T21:57:00Z" &&
    proof.counterRecords === 1 && proof.automaticConsents === 0 &&
    proof.queueMarkers === 0 && proof.coordinatorRows === 0 &&
    proof.productionD1Writes === 0 &&
    proof.freeDailyRowsReadLimit === 5000000 && proof.freeDailyRowsWrittenLimit === 100000 &&
    proof.accountRowsRead === 376636 && proof.accountRowsWritten === 6897 &&
    proof.existingMinuteCron === true && proof.dailySampleLimit === 720 &&
    proof.maxProviderReadsPerSample === 3 &&
    proof.explicitSelectionBoundConsentRequired === true &&
    proof.providerWritesAllowed === false && proof.automaticOptInPerformed === false);
}
