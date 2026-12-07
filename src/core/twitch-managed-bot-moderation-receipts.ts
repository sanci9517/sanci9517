/** Managed provenance for the shared moderation ledger (0044). The private
 * observer uses bare UUIDs. Version tagging lets future aggregate reads avoid
 * mixing those receipts, or attributing historical untagged receipts to this
 * managed release. The suffix remains an unguessable exclusive write claim. */
export const MANAGED_MODERATION_SAMPLE_MINUTE=100,MANAGED_MODERATION_SAMPLE_DAY=600;
const PREFIX='managed-v1:';
export function managedModerationReceiptNonce(activationVersion:number):string{
 if(!Number.isSafeInteger(activationVersion)||activationVersion<1)throw Error('invalid_activation_version');
 return `${PREFIX}${String(activationVersion).padStart(16,'0')}:${crypto.randomUUID()}`;
}
// SQLite expression over a receipt nonce. No raw UUID, message or user key
// is returned; malformed tags are not interpreted as managed provenance.
export const MANAGED_MODERATION_RECEIPT_VERSION_SQL=`CASE WHEN length(nonce)=64 AND substr(nonce,1,11)='${PREFIX}'
 AND substr(nonce,12,16) NOT GLOB '*[^0-9]*' AND CAST(substr(nonce,12,16) AS INTEGER) BETWEEN 1 AND 9007199254740991
 AND substr(nonce,28,1)=':' AND substr(nonce,29,36) GLOB '????????-????-????-????-????????????'
 AND length(replace(substr(nonce,29,36),'-',''))=32 AND replace(substr(nonce,29,36),'-','') NOT GLOB '*[^0-9a-f]*'
 THEN CAST(substr(nonce,12,16) AS INTEGER) END`;
