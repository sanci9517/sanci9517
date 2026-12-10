import assert from "node:assert/strict";
import test from "node:test";
import { tenantAdministrationAllowed, youtubeStudioReadAllowed, youtubeStudioWriteAllowed } from "../src/core/tenant-admin-boundary.ts";

const base={SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",YOUTUBE_STUDIO_READY:"enabled",YOUTUBE_STUDIO_WRITE_READY:"enabled"};
const site="tenant-other",route="/api/integrations/youtube/studio";
const query=s=>new URLSearchParams(s);
const tenant={...base,YOUTUBE_TENANT_STUDIO_READY:"enabled"};
const writer={...tenant,YOUTUBE_TENANT_STUDIO_WRITE_READY:"enabled"};

test("YouTube Studio secondary admission is independent of first-site and global write flags",()=>{
  assert.equal(youtubeStudioReadAllowed(base,"site-default"),true);
  assert.equal(youtubeStudioWriteAllowed(base,"site-default"),true);
  assert.equal(youtubeStudioReadAllowed(base,site),false);
  assert.equal(youtubeStudioWriteAllowed(tenant,site),false);
  assert.equal(youtubeStudioWriteAllowed(writer,site),true);
  for(const key of ["SITE_TENANT_ADMIN_ENABLED","SITE_MEMBERSHIP_ENFORCEMENT","SITE_SCOPED_SETTINGS_ENABLED","YOUTUBE_STUDIO_READY","YOUTUBE_TENANT_STUDIO_READY"]){
    assert.equal(youtubeStudioReadAllowed({...writer,[key]:"disabled"},site),false,key);
    assert.equal(youtubeStudioWriteAllowed({...writer,[key]:"disabled"},site),false,key);
  }
  assert.equal(youtubeStudioWriteAllowed({...writer,YOUTUBE_STUDIO_WRITE_READY:"disabled"},site),false);
  assert.equal(youtubeStudioReadAllowed(writer,"bad/site"),false);
});

test("secondary YouTube admission allows only precise routes and query shapes",()=>{
  const allow=(env,path,method,q="",preview=false)=>tenantAdministrationAllowed(env,site,path,method,preview,query(q));
  assert.equal(allow(tenant,"/admin/youtube","GET"),true);
  assert.equal(allow(tenant,route,"GET","kind=channel"),true);
  assert.equal(allow(tenant,route,"GET","kind=playlist-items&id=PLtest&cursor=next"),true);
  assert.equal(allow(tenant,route,"GET","kind=video"),false);
  for(const q of ["kind=comments","kind=comments&status=heldForReview&videoId=Abcdefghijk&cursor=next","kind=comment-replies&id=comment-A","kind=playlist-images&id=PLtest","kind=captions&id=Abcdefghijk","kind=caption-download&id=caption-A&videoId=Abcdefghijk&format=srt"])assert.equal(allow(tenant,route,"GET",q),true,q);
  for(const q of ["kind=comments&status=rejected","kind=comments&videoId=bad","kind=comments&siteId=site-default","kind=comment-replies","kind=playlist-images","kind=captions","kind=caption-download&id=caption-A&format=vtt","kind=caption-download&id=caption-A&videoId=Abcdefghijk","kind=caption-download&id=caption-A&videoId=Abcdefghijk&format=xml","kind=caption-download&id=caption-A&videoId=Abcdefghijk&format=srt&format=vtt"])assert.equal(allow(tenant,route,"GET",q),false,q);
  for(const q of ["kind=analytics&days=7","kind=analytics&days=28","kind=analytics&days=90","kind=broadcasts","kind=broadcasts&cursor=next","kind=broadcast&id=Abcdefghijk"])assert.equal(allow(tenant,route,"GET",q),true,q);
  for(const q of ["kind=analytics","kind=analytics&days=365","kind=analytics&days=28&ids=foreign","kind=analytics&days=28&days=7","kind=broadcast","kind=broadcasts&siteId=site-default"])assert.equal(allow(tenant,route,"GET",q),false,q);
  for(const q of ["kind=streams","kind=streams&cursor=next","kind=analytics&days=28&report=videos","kind=analytics&days=7&report=countries","kind=analytics&days=90&report=traffic","kind=analytics&days=7&report=devices","kind=analytics&days=28&report=subscribed"])assert.equal(allow(tenant,route,"GET",q),true,q);
  for(const q of ["kind=streams&id=foreign","kind=streams&siteId=site-default","kind=analytics&days=28&report=arbitrary","kind=analytics&days=28&report=videos&report=traffic","kind=analytics&report=videos"])assert.equal(allow(tenant,route,"GET",q),false,q);
  assert.equal(allow(tenant,route,"GET","kind=videos&siteId=site-default"),false);
  assert.equal(allow(tenant,route,"GET","kind=videos&kind=channel"),false);
  assert.equal(allow(tenant,route,"GET","kind=channel&cursor=next"),false);
  assert.equal(allow(tenant,route,"GET","kind=channel",true),false);
  assert.equal(allow(tenant,route,"POST"),false);
  assert.equal(allow(writer,route,"POST"),true);
  assert.equal(allow(writer,route,"POST","kind=video"),false);
  assert.equal(allow(writer,route,"DELETE"),false);
  assert.equal(allow(writer,"/api/integrations/youtube/connect","GET"),false,"secondary OAuth requires distinct release");
  assert.equal(allow(writer,"/api/integrations/tiktok/studio","GET","kind=channel"),false);
  assert.equal(allow(writer,"/admin-youtube-studio.html","GET"),false);
  assert.equal(allow(writer,"/admin-youtube-studio.js","GET","v=1"),true);
});
