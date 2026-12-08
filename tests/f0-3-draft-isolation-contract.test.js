import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const admin = readFileSync(new URL('../src/routes/admin/pages.ts', import.meta.url), 'utf8');
const publicRoute = readFileSync(new URL('../src/routes/public/pages.ts', import.meta.url), 'utf8');
const access = readFileSync(new URL('../src/core/auth/page-lifecycle-access.ts', import.meta.url), 'utf8');
const previewPolicy = readFileSync(new URL('../src/core/draft-preview.ts', import.meta.url), 'utf8');

test('page metadata PATCH must not automatically publish draft content', () => {
  assert.doesNotMatch(admin, /if\s*\(contentChanged\s*&&\s*existing\.is_published\)\s*statements\.push\(env\.DB\.prepare\('UPDATE pages SET published_content_json=/);
});

test('public page API reads published snapshot and gates draft preview', () => {
  assert.match(publicRoute, /useDraft\s*\?\s*row\.content_json\s*:\s*row\.published_content_json/);
  assert.match(publicRoute, /if\s*\(explicitPreview\)/);
  assert.match(publicRoute, /pageLifecycleAccess\(request,env,siteId\)/);
  assert.match(access, /hasRole\(actor,'editor'\)/);
});


test('preview requires authenticated editor and responses cannot be cached', () => {
  assert.match(publicRoute, /if\s*\(explicitPreview\)/);
  assert.match(access, /if\(!actor\)return error\('UNAUTHORIZED',401/);
  assert.match(access, /if\(!hasRole\(actor,'editor'\)\)return error\('FORBIDDEN',403/);
  assert.match(publicRoute, /headers\.set\('Cache-Control','private, no-store, max-age=0'\)/);
  assert.match(publicRoute, /headers\.set\('Vary','Cookie'\)/);
  assert.match(publicRoute,/const finish=explicitPreview\?withDraftPreviewHeaders:noStore/);
  assert.match(previewPolicy,/headers\.set\('Cache-Control','private, no-store, max-age=0'\)/);
  assert.match(previewPolicy,/headers\.set\('X-Robots-Tag','noindex, nofollow'\)/);
});


test('public slug and metadata come from the published snapshot', () => {
  assert.match(publicRoute, /published_slug/);
  assert.match(publicRoute, /published_title/);
  assert.match(publicRoute, /published_description/);
  assert.match(publicRoute, /useDraft\?'slug':'published_slug'/);
});

test('published response must never fall back to draft identity', () => {
  assert.doesNotMatch(publicRoute, /published_title\s*\?\?\s*row\.title/);
  assert.doesNotMatch(publicRoute, /published_slug\s*\?\?\s*row\.slug/);
  assert.doesNotMatch(publicRoute, /published_description\s*\?\?\s*row\.description/);
});
