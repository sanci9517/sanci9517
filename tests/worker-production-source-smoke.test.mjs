import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync(new URL('../.github/workflows/worker-production-source-smoke.yml', import.meta.url), 'utf8');
const sourceList = workflow.match(/^\s+source_files=\(([^\n]*)\)$/m)?.[1];
const sources = sourceList?.match(/"([^"]+)"/g)?.map(value => value.slice(1, -1)) ?? [];

test('production source smoke hashes changed public Editor runtime modules before rollout', () => {
  assert.ok(sourceList, 'workflow declares its exact public source hash set');
  assert.equal(new Set(sources).size, sources.length, 'source list contains no duplicate paths');
  for (const path of [
    'public/editor-v2/core/page-interactions.js',
    'public/editor-v2/command-palette.css',
    'public/editor-v2/ui/command-palette.js',
    'public/editor-v2/ui/action-catalog.js',
    'public/editor-v2/ui/action-icons.js',
    'public/assets/admin-forms.js',
    'public/editor-v2/core/authored-content.js',
    'public/editor-v2/core/schema.js',
    'public/editor-v2/core/canvas-engine.js',
    'public/editor-v2/core/motion-style.js',
    'public/editor-v2/core/property-registry.js',
    'public/editor-v2/core/inspector-style-contract.js',
    'public/editor-v2/core/state-styles.js',
    'public/editor-v2/editor-motion.css',
    'public/editor-v2/editor-templates.css',
    'public/editor-v2/diagnostics.js',
    'public/editor-v2/core/editor-templates.js',
    'public/editor-v2/core/design-system/template-catalog.js',
    'public/editor-v2/ui/page-interaction-controls.js',
    'public/editor-v2/tests/core.test.js',
    'public/editor-v2/ui/element-content-controls.js',
    'public/editor-v2/tests/capability-contract.test.js',
    'public/editor-v2/tests/inspector-richtext.test.js',
    'public/editor-v2/ui/geometry-presets.js',
    'public/editor-v2/ui/forms-inspector.js',
    'public/editor-v2/ui/canvas-pan.js',
    'public/editor-v2/index.html',
    'public/editor-v2/app.js',
    'public/assets/page-renderer.js'
  ]) {
    assert.ok(sources.includes(path), `${path} is checked against the live Worker bytes`);
    assert.doesNotThrow(() => readFileSync(new URL(`../${path}`, import.meta.url)));
  }
});

test('production source smoke does not fetch authentication-gated Admin HTML through its denied backing paths', () => {
  for (const path of ['public/admin-design.html', 'public/admin-forms.html', 'public/admin-pages.html', 'public/admin-home.html', 'public/admin-integrations.html', 'public/admin-schedule.html', 'public/admin-media.html']) {
    assert.ok(!sources.includes(path), `${path} is available only through its authenticated Admin route`);
  }
  assert.ok(sources.includes('public/assets/admin-media.js'));
  assert.ok(sources.includes('public/assets/admin-media-workspace.js'));
  assert.ok(sources.includes('public/assets/admin-media-integrity.js'));
  assert.ok(sources.includes('public/assets/admin-forms.js'), 'the browser-loadable Admin Forms behavior is verified byte-for-byte');
  assert.match(workflow, /Admin HTML entry points are deliberately served only by authenticated \/admin\/\* routes/u);
  assert.match(workflow, /public\/admin-\(design\|forms\|pages\|home\|integrations\|schedule\|media\|chatbot\|community\|tenant-home\|tenant-chatbot\|tenant-twitch\|youtube-studio\)\\\.html/u);
  assert.match(workflow, /Verify 410 for auth-gated Admin HTML/u);
  assert.match(workflow, /covered by browser\/auth route tests/u);
});

test('production source smoke checks Editor index through its routed public URL', () => {
  assert.match(
    workflow,
    /if \[\[ "\$file" == "public\/editor-v2\/index\.html" \]\]; then\s+relative_path="editor-v2\/"\s+fi/,
    'the Worker serves the Editor index at /editor-v2/; the literal /editor-v2/index.html path returns 410'
  );
});

test('production smoke verifies the personalized public shell by release assets, not an impossible static HTML hash', () => {
  assert.ok(!sources.includes('public/visual-page.html'), 'database-rendered page navigation and settings are not expected to byte-match the static template');
  assert.match(workflow, /if \[\[ "\$file" == "public\/visual-page\.html" \]\]; then[\s\S]*?verify_public_shell=1/u);
  assert.match(workflow, /expected_renderer="\$\(grep -oE 'src="\/assets\/page-renderer\\\.js\[\^"\]\+"' public\/visual-page\.html \| tail -1\)"/u);
  assert.match(workflow, /expected_native_style="\$\(grep -oE 'href="\/assets\/sanci-native-polish\\\.css\[\^"\]\+"' public\/visual-page\.html \| tail -1\)"/u);
  assert.match(workflow, /visual-page\.html\?release=\$GITHUB_SHA/u);
  assert.match(workflow, /personalized public shell is missing the exact source renderer\/style cache keys/u);
});

test('production source smoke automatically hashes every added or changed public asset in the push range', () => {
  assert.match(workflow, /fetch-depth:\s*0/u, 'the complete push range must be available to git diff');
  assert.match(workflow, /PUSH_BASE_SHA:\s*\$\{\{\s*github\.event\.before\s*\}\}/u);
  assert.match(
    workflow,
    /git diff --diff-filter=AM --name-only "\$PUSH_BASE_SHA" "\$GITHUB_SHA" -- public\//u,
    'added and modified public assets are collected from the actual push range'
  );
  assert.match(workflow, /source_files\+=\("\$file"\)/u, 'changed public assets join the source hash set');
  assert.match(workflow, /public\/admin-\(design\|forms\|pages\|home\|integrations\|schedule\|media\|chatbot\|community\|tenant-home\|tenant-chatbot\|tenant-twitch\|youtube-studio\)\\\.html/u, 'authenticated Admin HTML pages remain intentionally excluded');
  assert.match(workflow, /cache_ref="\$\(grep -RhoE/u, 'versioned asset keys referenced by authenticated Admin HTML avoid stale CDN cache entries');
  assert.match(workflow, /source-smoke=\$GITHUB_SHA/u, 'each asset read uses a commit-unique cache key');
  assert.match(workflow, /mapfile -t source_files/u, 'the merged source list is deduplicated before the smoke');
});

test('production smoke verifies the approved SANCI edition at its public routes', async () => {
  const file = readFileSync(new URL('../.github/workflows/worker-production-source-smoke.yml',import.meta.url), 'utf8');
  assert.match(file, /public\/_sanci-v3-pages\/home\.page" \]\]; then[\s\S]*?relative_path=""/);
  assert.match(file, /relative_path="\$\{file#public\/_sanci-v3-pages\/\}"/);
  assert.match(file, /relative_path="\$\{relative_path%\.page\}\/"/);
});

 test('protected community Admin HTML is checked for 410 and overlay HTML is hashed at its canonical route',()=>{
  assert.match(workflow,/guarded_admin_assets\+=\("\$file"\)/u);
  assert.match(workflow,/protected_status" != "410"/u);
  assert.match(workflow,/public\/chatbot-overlay\.html" \]\]; then[\s\S]*?relative_path="overlay\/chatbot"/u);
 });


test('tenant Admin shells always verify denial and tenant Twitch assets always verify deployed bytes',()=>{
 const denied=workflow.match(/^\s+guarded_admin_assets=\(([^\n]*)\)$/m)?.[1];
 assert.ok(denied);
 for(const path of ['public/admin-youtube-studio.html','public/admin-media.html','public/admin-tenant-home.html','public/admin-tenant-chatbot.html','public/admin-tenant-twitch.html']){
   assert.ok(denied.includes('"'+path+'"'),path);
   assert.ok(!sources.includes(path),path);
 }
 for(const path of ['public/assets/admin-tenant-home.js','public/assets/admin-tenant-twitch.js','public/assets/admin-tenant-twitch.css','public/admin-integrations.js','public/assets/admin-native-eventsub-review.js','public/assets/admin-native-eventsub-review.css','public/assets/twitch-authorization-diagnostic.js','public/assets/twitch-authorization-diagnostic.css','public/assets/admin-tenant-chatbot.js','public/assets/admin-tenant-chatbot.css','public/admin-chatbot.js','public/admin-chatbot-community.js','public/admin-chatbot-timer-authoring.js','public/admin-chatbot-faq-batch.js','public/admin-chatbot-flow.js','public/admin-chatbot-simulator.js','public/assets/admin-chatbot-command-flow.js','public/assets/admin-chatbot-stream-readiness.js','public/admin-managed-bot-registration.js','public/admin-chatbot.css','public/assets/admin-chatbot-community-review.css']){
   assert.ok(sources.includes(path),path);
 }
 assert.match(workflow,/protected_status" != "410"/u);
 assert.match(workflow,/"\$expected" != "\$actual"/u);
});

test('V3 workspaces always verify the shared shell and live site-library source bytes',()=>{
 for(const path of ["public/admin-shell.js","public/admin-shell.css","public/admin-pages-catalog.js","public/assets/admin-site-library.js","public/assets/admin-site-library.css"]) {
   assert.ok(sources.includes(path),path);
   assert.doesNotThrow(()=>readFileSync(new URL('../'+path,import.meta.url)));
 }
 const denied=workflow.match(/^\s+guarded_admin_assets=\(([^\n]*)\)$/m)?.[1];
 for(const path of ['public/admin-pages.html','public/admin-home.html']) {
   assert.ok(denied.includes('"'+path+'"'),path);
   assert.ok(!sources.includes(path),path);
 }
});


test('protected backing login and exact canonical auth entry are checked without impossible static hashing or bypassing auth',()=>{
 const denied=workflow.match(/^\s+guarded_admin_assets=\(([^\n]*)\)$/m)?.[1];assert.ok(denied.includes('"public/admin-login.html"'));assert.ok(!sources.includes('public/admin-login.html'));
 assert.match(workflow,/elif \[\[ "\$file" == "public\/admin-login\.html" \]\]; then[\s\S]*?guarded_admin_assets\+=\("\$file"\)/u);
 assert.match(workflow,/admin\/login\?release=\$GITHUB_SHA/u);assert.match(workflow,/cmp -s public\/admin-login\.html "\$login_html"/u);assert.ok(workflow.includes('<title>Youfreely · Belépés</title>'));assert.ok(workflow.includes('<form id="login-form" method="post" action="/creator">'));
 assert.ok(workflow.includes('"$session_status" != "200" || "$private_status" != "401" || "$design_status" != "302"'));assert.ok(workflow.includes('.ok == true and .data.authenticated == false'));assert.match(workflow,/protected_status" != "410"/u);
});
