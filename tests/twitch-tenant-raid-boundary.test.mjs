import test from 'node:test';
import assert from 'node:assert/strict';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {tenantTwitchOAuthScopesAllowed} from '../src/core/twitch-tenant-oauth-policy.ts';

test('raid exact independent stage requires extra read + media write on both tenant hosts',()=>{
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY'];
 const env=Object.fromEntries(flags.map(f=>[f,'enabled']));const route='/api/integrations/twitch/raid',q=new URLSearchParams('kind=target&query=creator_1');
 for(const site of ['site-a','site-b']){
  assert.equal(tenantAdministrationAllowed(env,site,route,'GET',false,q),true);assert.equal(tenantAdministrationAllowed(env,site,route,'POST'),true);
  assert.equal(tenantAdministrationAllowed(env,site,route,'POST',false,q),false);assert.equal(tenantAdministrationAllowed(env,site,route,'GET',true,q),false);
  for(const f of flags){const off={...env,[f]:'disabled'};assert.equal(tenantAdministrationAllowed(off,site,route,'GET',false,q),false,f);assert.equal(tenantAdministrationAllowed(off,site,route,'POST'),false,f);}
  for(const bad of ['', 'kind=target', 'kind=target&query=Creator', 'kind=target&query=', 'kind=target&query=%20creator','kind=target&query=a&query=b','kind=target&kind=target&query=a','kind=target&query=a&siteId=site-b','kind=other&query=a'])assert.equal(tenantAdministrationAllowed(env,site,route,'GET',false,new URLSearchParams(bad)),false,bad);
  for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,site,route,method,false,q),false);
  const oauth={...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},scope=['channel:manage:raids'];assert.equal(tenantTwitchOAuthScopesAllowed(oauth,site,scope,true),true);assert.equal(tenantTwitchOAuthScopesAllowed(oauth,site,scope,false),false);
  for(const f of [...flags,'TWITCH_TENANT_MANAGEMENT_OAUTH_READY'])assert.equal(tenantTwitchOAuthScopesAllowed({...oauth,[f]:'disabled'},site,scope,true),false,f);
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,site,['moderator:manage:shoutouts'],true),false);assert.equal(tenantAdministrationAllowed(env,site,'/api/integrations/twitch/account-tools','POST'),false);
 }
});
