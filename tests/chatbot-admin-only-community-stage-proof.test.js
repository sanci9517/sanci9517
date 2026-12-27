import test from 'node:test';
import assert from 'node:assert/strict';
import { adminOnlyCommunityStageNames, expectedAdminOnlyCommunitySchema, validAdminOnlyCommunityStageProof } from '../scripts/d1/admin-only-community-stage-proof.mjs';
function syntheticFixture(name) {
 const schema=expectedAdminOnlyCommunitySchema(name);
 return {migrationSha256:schema.migrationSha256,schemaObjectsVerified:schema.objects.length,objects:schema.objects,ledgerEntriesVerified:1,newRowsAtReadback:0,existingDataUnchanged:true,recoveryPointVerified:true,ownerApprovedExactSchema:true,privateAdminOnly:true,downstreamRuntimeFlagsAbsent:true,secondaryTenantAuthorizationUnchanged:true,newServiceCost:0,actualAdminAcceptance:'open',ledgerBefore:84,ledgerAfter:85,ledgerId:85,checkedAt:'2026-01-01T00:00:00Z'};
}
test('six independent exact local schema expectations, not production evidence',()=>{
 assert.equal(adminOnlyCommunityStageNames.length,6);
 assert.equal(new Set(adminOnlyCommunityStageNames).size,6);
 assert.equal(adminOnlyCommunityStageNames.reduce((n,k)=>n+expectedAdminOnlyCommunitySchema(k).objects.length,0),36);
 assert.equal(expectedAdminOnlyCommunitySchema('constructor'),null);
 for(const name of adminOnlyCommunityStageNames){
  const fixture=syntheticFixture(name);assert.equal(validAdminOnlyCommunityStageProof(name,fixture),true);
  assert.equal(validAdminOnlyCommunityStageProof(name,{...fixture,objects:[...fixture.objects].reverse()}),true);
  for(const [field,value] of Object.entries({ownerApprovedExactSchema:false,existingDataUnchanged:false,recoveryPointVerified:false,newRowsAtReadback:1,ledgerEntriesVerified:2,ledgerAfter:86,ledgerId:80,privateAdminOnly:false,downstreamRuntimeFlagsAbsent:false,secondaryTenantAuthorizationUnchanged:false,newServiceCost:1,actualAdminAcceptance:'passed',checkedAt:'not-a-date',objects:[...fixture.objects.slice(1),null],migrationSha256:'0'.repeat(64)}))assert.equal(validAdminOnlyCommunityStageProof(name,{...fixture,[field]:value}),false,field);
  const tampered=structuredClone(fixture);tampered.objects[0].definitionHash='0'.repeat(64);assert.equal(validAdminOnlyCommunityStageProof(name,tampered),false);
  assert.equal(validAdminOnlyCommunityStageProof(name,{...fixture,unexpected:true}),false);
  for(const other of adminOnlyCommunityStageNames.filter(k=>k!==name))assert.equal(validAdminOnlyCommunityStageProof(other,fixture),false);
 }
});
