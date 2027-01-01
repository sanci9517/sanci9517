import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile,readdir} from 'node:fs/promises';
import {resolve,dirname,relative} from 'node:path';

const root=resolve(import.meta.dirname,'../public/editor-v2');

function cacheKeyFor(source,asset){
  const escaped=asset.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const match=source.match(new RegExp(`${escaped}\\?v=([^\\"'\\s]+)`));
  assert.ok(match,`missing cache key for ${asset}`);
  return match[1];
}

test('the authenticated media admin entry and retention module request the refreshed cursor behavior',async()=>{
  const [html,entry]=await Promise.all([
    readFile(resolve(import.meta.dirname,'../public/admin-media.html'),'utf8'),
    readFile(resolve(import.meta.dirname,'../public/assets/admin-media.js'),'utf8')
  ]);
  const version='20261123-d06-retention-refresh-cursor-v1',entryVersion='20261226-dotlottie-v1&woff2-mime=v1&empty-filter=v1';
  assert.match(html,new RegExp(`<script type="module" src="/assets/admin-media\\.js\\?v=${entryVersion}"></script>`),
    'the protected media-admin HTML must request the cache-keyed entry');
  assert.match(entry,new RegExp(`from "\\./admin-media-retention\\.js\\?v=${version}"`),
    'the cache-keyed entry must request the fixed retention-pagination controller');
  assert.match(entry,/admin-media-organization\.js\?v=20261212-v3-organization/,'the entry requests the new organization workflow');
  assert.match(entry,/admin-media-retention-actions\.js\?v=20261208-library-usage-v1/);
  assert.match(entry,/admin-media-integrity\.js\?v=20261226-dotlottie-v1/,'the cache-keyed entry requests the explicit media-recovery controller');
  assert.match(html,/accept="[^"]*image\/svg\+xml[^"]*font\/woff2/u,'the upload control exposes the server-approved SVG and WOFF2 formats');
  assert.match(entry,/const supported = new Set\(\[[^\]]*image\/svg\+xml[^\]]*font\/woff2/u,'the upload controller accepts the supported SVG and WOFF2 MIME types');
});

test('the Editor and public renderer release tokens bust the structured accessibility assets',async()=>{
  const [html,css,baseCss,publicHtml,publicRenderer,app,commands,nodeClipboard]=await Promise.all([
    readFile(resolve(root,'index.html'),'utf8'),
    readFile(resolve(root,'editor-refresh.css'),'utf8'),
    readFile(resolve(root,'editor.css'),'utf8'),
    readFile(resolve(import.meta.dirname,'../public/visual-page.html'),'utf8'),
    readFile(resolve(import.meta.dirname,'../public/assets/page-renderer.js'),'utf8'),
    readFile(resolve(root,'app.js'),'utf8'),
    readFile(resolve(root,'core/commands.js'),'utf8'),
    readFile(resolve(root,'core/node-clipboard.js'),'utf8')
  ]);
  assert.match(html,/href="\/editor-v2\/editor-refresh\.css\?v=20270101-ui-more-menu-affordance-v1&historical-static=v2&visitor-compare=v2&d06-manual-repair=v1&d06-calendar-color=v1&d06-schedule-font=v1&ui07-short=v1&w15-list=v1&a11y04-compact=v1&layout-preset-preview=v1&authored-scope-feedback=v1&local-draft-compare=v1&inspector-shortcuts=v1&recent-layer-selection=v1&inspector-group-copy=v1&named-property-group-presets=v1&property-preset-transfer=v1&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?"/,
    'the deployed HTML must request the current Editor control-layout stylesheet');
  assert.match(html,/href="\/editor-v2\/editor-refresh\.css\?[^"]*&narrow-zoom=v1&short-zoom-reflow=v4"/,
    'the deployed shell must bust the stylesheet cache for the extreme-zoom canvas toolbar layout');
  assert.match(css,/\.layer-duplicate:disabled\{opacity:/,
    'the refreshed stylesheet must preserve a visible disabled state for locked hierarchy targets');
  assert.match(css,/\.top-actions:has\(\.more-actions\[open\]\) \.more-actions-menu\s*\{[^}]*inset:\s*144px 8px calc\(132px \+ env\(safe-area-inset-bottom,0px\)\)/s,
    'the zoomed overflow menu starts below the responsive header and above the mobile action bar');
  assert.match(baseCss,/\.editor-app\.account-context-changed \.workspace[^\{]*\{[^}]*visibility:hidden/s,
    'a session owner mismatch visually and accessibly blocks the prior tenant workspace behind a focused reload prompt');
  assert.match(baseCss,/\.editor-app\.account-context-changed #revisionConflict\{[^}]*position:fixed/s,
    'the account-change reload prompt covers the entire previous workspace');
  assert.match(html,/href="\/editor-v2\/command-palette\.css\?v=20261201-edt039-command-palette-v1"/,
    'the palette dialog must request its responsive, reduced-motion-aware stylesheet');
  assert.match(css,/\.element-favorite-toggle\s*\{/,
    'the stylesheet referenced by the versioned link must include the palette-favorites UI');
  assert.match(css,/--tool-rail-width:\s*60px/,'the refreshed Editor CSS must use the compact desktop rail width');
  assert.match(css,/--tool-rail-hit-size:\s*48px/,'the compact desktop rail preserves accessible tool hit targets');
  assert.match(html,/href="\/editor-v2\/workspace-color-mode\.css\?v=20261223-d06-aa-contrast-v1&a11y03-publish=v1&header-label-contrast=v1"/,
    'the Editor requests the cache-busted light/dark/system appearance module');
  const colorModeCss=await readFile(resolve(root,'workspace-color-mode.css'),'utf8');
  assert.match(colorModeCss,/@media \(prefers-color-scheme: light\)/,
    'system mode follows the operating-system color preference');
  assert.match(colorModeCss,/color-scheme:\s*light/,'native Editor controls follow the selected color mode');
  assert.match(colorModeCss,/\.editor-app\[data-workspace-color-mode="light"\] \.canvas-toolbar,/u,
    'native light color-scheme is applied to the Editor canvas toolbar');
  assert.match(colorModeCss,/button:not\(\.page-canvas \*\)/u,
    'chrome controls receive light styling while authored page controls are explicitly excluded');
  assert.doesNotMatch(colorModeCss,/\.editor-app\[data-workspace-color-mode="(?:light|system)"\]\s*\{\s*color-scheme/u,
    'the inherited page canvas never receives the Editor chrome color-scheme');

  const recoveryVersion='20261222-res013-font-registry-v2';
  const editorEntryVersion='20261222-res013-font-registry-v2';
  const editorScriptVersion='20261222-res013-font-registry-v2';
  const editorAppToken='20261222-d06-font-inherit-v2';
  const editorDocumentAppToken='20261226-rive-v1';
  const formInspectorVersion='20261222-res013-font-registry-v2';
  const authoredContentVersion='20261222-res013-font-registry-v2';
  const authoredContentSourceVersion='20261224-d06-icon-media-v1';
  const pageInteractionControlsVersion='20261222-res013-font-registry-v2';
  const editorTreeVersion='20261226-revision-compare-overlay-v1';
  const trustedFormSubmitVersion=authoredContentSourceVersion;
  const mediaPlaybackVersion='20261222-res013-font-registry-v2';
  const publicRendererVersion='20261226-rive-v1';
  assert.match(html,new RegExp(`src="/editor-v2/app\\.js\\?v=${editorDocumentAppToken}[^\"]*"`),
    'the deployed entry page must request the active canvas-alignment interaction module');
  assert.match(html,new RegExp(`href="/editor-v2/editor\\.css\\?v=${editorTreeVersion}(?:&[^\"]+)?"`),
    'the deployed entry page must request full-width nested tree groups and retain any feature cache key');
  assert.match(html,/src="\/editor-v2\/ui\/shell\.js\?v=20261231-d06-a11y02-single-describedby-v1&dock-breakpoint=v2&fit-selection=v1"/,
    'the deployed entry page must request the action-help deduplication module');
  const [shell,actionHelp,actionCatalog]=await Promise.all(['ui/shell.js','ui/action-help.js','ui/action-catalog.js'].map(path=>readFile(resolve(root,path),'utf8')));
  assert.match(shell,/action-help\.js\?v=20261231-d06-a11y02-single-describedby-v1&fit-selection=v1/);
  assert.match(app,/command-palette\.js\?v=20261205-public-parity-v1&fit-selection=v1/);
  assert.match(shell,/action-catalog\.js\?v=20261230-fit-selection-v1/);
  assert.match(actionHelp,/action-catalog\.js\?v=20261230-fit-selection-v1/);
  assert.match(actionCatalog,/Billentyűzettel fókuszáld a vásznat/u);
  assert.match(app,/core\/richtext-import\.js\?v=20261222-res013-font-registry-v2/,
    'the cache-keyed Editor entry must request the HTML-table no-silent-truncation guard');
  assert.match(app,new RegExp(`core/publication-recovery\\.js\\?v=${recoveryVersion}`),
    'the cache-keyed entry must request the targeted recovery module');
  assert.match(app,/legacyPlaybackSettings\(node\.props,\{video:node\.type===NODE_TYPES\.VIDEO,editor:true,reducedMotion:prefersReducedMotion\(\)\}\)/,
    'the Editor Canvas must honor reduced motion for legacy media');
  assert.match(app,/authoredNodeHtml\(node,\{device:physicalDevice,editor:true,reducedMotion:prefersReducedMotion\(\),formPreviewDefinition:[^}]+\}\)/,
    'the Editor Canvas must honor reduced motion for authored media');
  assert.match(app,new RegExp(`core/schema\\.js\\?v=${editorEntryVersion}`),'the Editor entry must request the cache-busted shared Page Model validator');
  assert.match(app,new RegExp(`core/state\\.js\\?v=${editorScriptVersion}`),'the Editor entry must request state validation using the node-count contract');
 assert.match(app,/core\/commands\.js\?v=20261224-d06-icon-media-v1/,'commands must request the layer-order-safe grouping core');
  assert.match(app,/ui\/command-palette\.js\?v=20261205-public-parity-v1/,'the editor entry must request the accessible command palette module');
  assert.match(app,/core\/node-clipboard\.js\?v=20261217-clipboard-tenant-fence-v1/,'the Editor entry must request the tenant-scoped clipboard policy');
  assert.match(app,/core\/icon-options\.js\?v=20261222-editor-icon-catalog-v1/,'the Editor entry must request the categorized icon registry');
  assert.match(app,/ui\/basic-content-inspector\.js\?v=20261224-d06-icon-media-v1/,'the Inspector entry must request the preview-capable searchable icon control');
  assert.match(commands,/node-clipboard\.js\?v=20261217-clipboard-tenant-fence-v1/,'the command engine must request the same clipboard policy');
  assert.match(nodeClipboard,/same site scope|same-site|site-scoped/u,'the clipboard source documents the tenant boundary');
  assert.match(app,new RegExp(`core/editor-templates\\.js\\?v=20261222-res013-font-registry-v2`),'templates must use the explicit tenant-scope contract');
  for(const path of ['core/state.js','core/commands.js','core/editor-templates.js']){const source=await readFile(resolve(root,path),'utf8');assert.match(source,new RegExp(`validation\\.js\\?v=${editorScriptVersion}`),`${path} must load the refreshed validator`)}
  assert.match(app,/core\/responsive\.js\?v=20261203-editor-components-responsive-v2/,
    'the versioned entry script must request the responsive resolver cache key');
  assert.match(app,/ui\/structured-inspector\.js\?v=20261222-res013-font-registry-v2/,
    'the versioned entry script must request the structured Inspector accessible-name controls, including Accordion');
  assert.match(app,/core\/structure-diagnostics\.js\?v=20261227-editor-d06-canvas-boundary-v1/,
    'the X-ray runtime requests the pure overflow diagnostics helper under its release key');
  assert.match(app,new RegExp(`ui\/forms-inspector\\.js\\?v=${formInspectorVersion}`),
    'the versioned entry script must request the save-locked Forms Inspector');
  assert.match(app,new RegExp(`ui\/page-interaction-controls\\.js\\?v=${pageInteractionControlsVersion}`),
    'the Editor loads the form-submit action controls');
  assert.match(app,new RegExp(`ui\/element-content-controls\\.js\\?v=20261222-res013-font-registry-v2`),
    'the Inspector loads the publication warning for visibly named authored links and buttons');
  assert.ok(app.includes('ui/template-preferences.js?v=20261208-edt041-template-preferences-v1'),'template favorites are loaded from their versioned module');
  assert.ok(html.includes('id="newPageTemplateView"'),'the template picker exposes all, favorites and recent views');
  assert.ok(html.includes('class="new-page-favorite"'),'the accessible favorite control is present in the template preview');
  assert.ok((await readFile(resolve(root,'editor-templates.css'),'utf8')).includes('.new-page-favorite[aria-pressed=true]'),'the active favorite state stays visible and usable');
  const pageActionControls = await readFile(resolve(root,'ui/page-interaction-controls.js'),'utf8');
  assert.match(pageActionControls,/core\/page-interactions\.js\?v=20261222-res013-font-registry-v2/,
    'the Inspector loads the Form submit action allowlist');
  assert.match(app,/if\(isAuthoredContent\(node\)&&\['button','form'\]\.includes\(node\.type\)\)/,
    'the selected bound Form exposes safe interaction controls');
  assert.match(publicRenderer,/creator-form-radio-group/);
  assert.match(publicRenderer,/updateConditionalFields/,
    'the public renderer evaluates v2 field conditions after source input and before submission');
  const formsContract = await readFile(resolve(root,'../../src/core/forms-contract.ts'),'utf8');
  assert.match(formsContract,/HIDDEN_FORM_FIELD_SUBMITTED/,
    'the runtime schema rejects forged values for fields hidden by the published condition');
  assert.match(publicRenderer,/emitAcceptedPublicFormSubmission\(form\)/,
    'the public renderer can notify Page Action dispatch only through the trusted success notifier');
  const authoredContent=await readFile(resolve(root,'core/authored-content.js'),'utf8');
  assert.match(authoredContent,/acceptedPublicFormSubmissions\.has\(form\)/,
    'the Page Action listener rejects spoofed custom events without a private accepted-response token');
  assert.match(publicRenderer,new RegExp(`authored-content\\.js\\?v=${trustedFormSubmitVersion}`));
  assert.match(publicRenderer,/field\.type==='date'\?'date'/);
  assert.match(publicRenderer,/field\.type==='url'\?'url'/);
  assert.match(publicRenderer,/field\.type==='radio'/);
  assert.match(app,new RegExp(`core/authored-content\\.js\\?v=${authoredContentSourceVersion}`),
    'the Editor must load the safe visible-label publication gate');
  assert.match(publicHtml,new RegExp(`page-renderer\\.js\\?v=${publicRendererVersion}`),
    'published pages must request the renderer version containing reduced-motion playback behavior');
  assert.match(publicRenderer,new RegExp(`authored-content\\.js\\?v=${trustedFormSubmitVersion}`),
    'the public renderer must request the cache-busted authored content timer and playback behavior');
  assert.match(publicRenderer,new RegExp(`legacy-media-source\\.js\\?v=${mediaPlaybackVersion}`),
    'the public renderer must request the cache-busted legacy media playback behavior');
  assert.match(publicRenderer,/matchMedia\('\(prefers-reduced-motion: reduce\)'\)/,
    'public playback must read the visitor reduced-motion preference');
  assert.match(publicRenderer,/reducedMotion:prefersReducedMotion\(\)/,
    'public renderers must pass the preference into authored and legacy media helpers');
  assert.match(publicRenderer,/applyReducedMotionVideoPlayback\(document\.getElementById\('content-canvas'\),\{reducedMotion:prefersReducedMotion\(\)\}\)/,
    'a changed operating-system preference updates only public video controls without replacing interactive page content');
  assert.match(app,/applyReducedMotionVideoPlayback\(canvas,\{reducedMotion:prefersReducedMotion\(\),editor:true\}\)/,
    'a changed operating-system preference updates only Editor Canvas video controls without rerendering the active workspace');
  assert.match(html,/selection-breadcrumb\.css\?v=20261202-editor-feature-batch-v1/);
  assert.match(app,/selection-breadcrumb\.js\?v=20261222-res013-font-registry-v2/);
  assert.match(app,/property-values\.js\?v=20261222-res013-font-registry-v2/);
  assert.match(publicRenderer,/canvas-engine\.js\?v=20261223-d06-root-layout-parity-v1/);
  for(const entry of [html,publicHtml])assert.match(entry,/element-content\.css\?v=20261226-rive-v1/);
  assert.match(publicRenderer,/element-content\.js\?v=20261222-res013-font-registry-v2/,
    'the public renderer must request the shared collision-resistant content DOM ID helper');
});

test('the canvas pan controller is cache-busted with its interactive-target guard',async()=>{
  const [html,pan]=await Promise.all([
    readFile(resolve(root,'index.html'),'utf8'),
    readFile(resolve(root,'ui/canvas-pan.js'),'utf8')
  ]);
  const version='20261127-edt007-interactive-pan-target-v1';
  assert.match(html,new RegExp(`canvas-pan\\.js\\?v=${version}`),
    'the Editor must request the fixed controller rather than a stale cached pan handler');
  assert.match(pan,/interactiveCanvasTarget\(event\.target\)\)return/,
    'pointer panning must leave interactive descendants available to their own pointer lifecycle');
});

test('the EDT-040 in-view trigger refreshes both renderers and the shared motion registry',async()=>{
  const [editorHtml,editor,canvasEngine,motionStyle,publicHtml,publicRenderer,css]=await Promise.all([
    readFile(resolve(root,'index.html'),'utf8'),
    readFile(resolve(root,'app.js'),'utf8'),
    readFile(resolve(root,'core/canvas-engine.js'),'utf8'),
    readFile(resolve(root,'core/motion-style.js'),'utf8'),
    readFile(resolve(import.meta.dirname,'../public/visual-page.html'),'utf8'),
    readFile(resolve(import.meta.dirname,'../public/assets/page-renderer.js'),'utf8'),
    readFile(resolve(root,'editor-motion.css'),'utf8')
  ]);
  const motionVersion='20261205-motion-components-v1';
  const motionCssVersion='20261205-motion-components-v1';
  const domIdVersion='20261125-d06-authored-carousel-slide-semantics-v1';
  const editorEntryVersion='20261222-res013-font-registry-v2';
  const editorScriptVersion='20261222-res013-font-registry-v2';
  const editorAppToken='20261226-rive-v1';
  const mediaPlaybackVersion='20261222-res013-font-registry-v2';
  const publicRendererVersion='20261226-rive-v1';
  assert.match(editorHtml,new RegExp(`editor-motion\\.css\\?v=${motionCssVersion}`));
  assert.match(editorHtml,new RegExp(`app\\.js\\?v=${editorAppToken}`));
  assert.match(editor,new RegExp(`core/property-registry\\.js\\?v=20261222-res013-font-registry-v2`));
  assert.match(editor,new RegExp(`core/motion-style\\.js\\?v=${motionVersion}`));
  assert.match(editor,/dataset\.motionTrigger=motionTrigger/);
  assert.match(canvasEngine,/motion-style\.js/);
  assert.match(motionStyle,/MOTION_TRIGGER_OPTIONS/);
  assert.match(publicHtml,new RegExp(`editor-motion\\.css\\?v=${motionCssVersion}`));
  assert.match(publicHtml,new RegExp(`page-renderer\\.js\\?v=${publicRendererVersion}`));
  assert.match(publicRenderer,new RegExp(`motion-style\\.js\\?v=${motionVersion}`));
  assert.match(publicRenderer,/data-motion-trigger="\$\{motionTrigger\}"/);
  assert.match(css,/animation-timeline:\s*view\(\)/);
  assert.match(css,/animation-range:\s*entry 0% entry 100%/);
});

test('new authored widgets refresh all public and editor renderers with shared cache identities',async()=>{
 const files=await Promise.all([readFile(resolve(root,'index.html'),'utf8'),readFile(resolve(root,'../visual-page.html'),'utf8'),readFile(resolve(root,'core/authored-content.js'),'utf8'),readFile(resolve(root,'core/authored-provider-content.js'),'utf8')]);
 for(const html of files.slice(0,2))for(const css of ['navigation-content','modal-content'])assert.ok(html.includes(css+'.css?v=20261202-editor-widgets-v1'),css);
 assert.ok(files[2].includes('authored-navigation.js?v=20261231-dropdown-escape-v1'),'the authored-content runtime must load the keyboard-aware disclosure controller');
 assert.ok(files[2].includes('authored-modal.js?v=20261202-editor-widgets-v1'),'the authored-content runtime must retain the modal cache identity');
 for(const html of files.slice(0,2)){for(const css of ['creator-widgets','form-appearance'])assert.ok(html.includes(css+'.css?v='+(css==='creator-widgets'?'20261221-handwritten-invitation-v1':'20261202-editor-advanced-v1')),css);assert.ok(html.includes('live-content.css?v=20261202-persistent-components-v1'));}
 for(const mod of ['authored-creator-widgets','form-appearance'])assert.ok(files[2].includes(mod+'.js?v='+(mod==='authored-creator-widgets'?'20261221-handwritten-invitation-v1':'20261222-res013-font-registry-v2')),mod);assert.ok(files[2].includes('authored-live-content.js?v=20261222-res013-font-registry-v2'));
 assert.ok(files[2].includes('authored-provider-content.js?v=20261222-res013-font-registry-v2'));
 assert.ok(files[3].includes('creator-embed.js?v=20261222-res013-font-registry-v2'));
});


test('persistent component library entrypoints share exact new cache identity',async()=>{
 const paths=['index.html','app.js','core/commands.js','core/capability-matrix.js','ui/component-library.js','core/component-instances.js'];
 const [html,app,commands,capability,ui,core]=await Promise.all(paths.map(file=>readFile(resolve(root,file),'utf8')));
 const token='20261222-res013-font-registry-v2';
 assert.ok(html.includes('component-library.css?v=20261222-res013-font-registry-v2'));
 assert.ok(app.includes('ui/component-library.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'));
 assert.ok(app.includes('component-instances.js?v=20261222-res013-font-registry-v2'));
 for(const source of [commands,capability,ui])assert.ok(source.includes('component-instances.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'));
 assert.ok(core.includes('capability-matrix.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'));
 assert.match(app,/block\.insert-library/);assert.match(app,/block\.refresh-library/);
});


test('expanded component, source and viewport controls retain exact runtime identities',async()=>{
 const token='20261205-runtime-parity-v1';
 const sourceToken='20261203-editor-components-responsive-v2';
 const [html,app,renderer,schedule,commands]=await Promise.all([readFile(resolve(root,'index.html'),'utf8'),readFile(resolve(root,'app.js'),'utf8'),readFile(resolve(root,'../assets/page-renderer.js'),'utf8'),readFile(resolve(root,'core/schedule-preview.js'),'utf8'),readFile(resolve(root,'core/commands.js'),'utf8')]);
 for(const source of [app,renderer])assert.ok(source.includes('viewport-width.js?v=20261230-editor-compare-dimensions-v1'));
 for(const source of [renderer,schedule])assert.ok(source.includes(`domain-source.js?v=20261222-res013-font-registry-v2`));
 assert.ok(renderer.includes(`form-field-validation.js?v=${sourceToken}`));
 assert.ok(html.includes(`schedule-preview.css?v=${token}`));
 assert.ok(commands.includes('property-registry.js?v=20261222-res013-font-registry-v2'));
});

test('save recovery, account viewport, mobile workspace and motion share the exact release closure',async()=>{
 const token='20261203-editor-pro-authoring-v1';
 const authoredContentSourceVersion='20261224-d06-icon-media-v1';
 const [html,app,shell,templates,renderer,commands]=await Promise.all([
  readFile(resolve(root,'index.html'),'utf8'),readFile(resolve(root,'app.js'),'utf8'),
  readFile(resolve(root,'ui/shell.js'),'utf8'),readFile(resolve(root,'core/editor-templates.js'),'utf8'),
  readFile(resolve(root,'../assets/page-renderer.js'),'utf8'),readFile(resolve(root,'core/commands.js'),'utf8')
 ]);
 const unchangedToken='20261203-editor-save-workspace-v1';
 assert.ok(html.includes('app.js?v=20261226-rive-v1&reference-search=v4&canvas-marquee=edt006-v1'),'Editor entrypoint keeps the existing bundle identity');assert.ok(html.includes('inspector-native-bad-input=v1'),'native numeric badInput feedback ships under a fresh Editor entrypoint cache identity');assert.ok(html.includes('palette-search-hu=v1'),'the Hungarian palette alias ships under a fresh Editor entrypoint cache identity');assert.ok(html.includes('viewport-resize=edt025-v5'),'keyboard resize focus behavior ships under a fresh Editor cache identity');assert.ok(html.includes('accordion-children=v1'),'nested Accordion children ship under fresh Editor and renderer cache identities');assert.ok(html.includes('create-account-fence=v2'),'owner-bound page creation ships under a fresh Editor cache identity');
 assert.ok(html.includes('ui/inspector-groups.js?v=20261215-editor-page-seo-v1'),'SEO Inspector first-open behavior bypasses the stale cached group module');
 assert.ok(html.includes('editor-motion.css?v=20261205-motion-components-v1'));
 assert.ok(html.includes('element-content.css?v=20261226-rive-v1'));assert.ok(html.includes('component-library.css?v=20261222-res013-font-registry-v2'));
 for(const asset of ['ui/shell.js','mobile-workspace.css'])assert.ok(html.includes(asset+'?v='+(asset==='ui/shell.js'?'20261231-d06-a11y02-single-describedby-v1&dock-breakpoint=v2&fit-selection=v1':unchangedToken)),asset);
 assert.ok(app.includes('persistence-recovery.js?v='+unchangedToken));
 assert.ok(app.includes('node-clipboard.js?v=20261217-clipboard-tenant-fence-v1'));
 assert.ok(app.includes('viewport-width.js?v=20261230-editor-compare-dimensions-v1'));
 for(const asset of ['richtext-table-operations.js','canvas-resize-geometry.js'])assert.ok(app.includes(asset+'?v='+'20261222-res013-font-registry-v2'),asset);
 for(const asset of ['local-draft-recovery.js'])assert.ok(app.includes(asset+'?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'),asset);
 assert.ok(app.includes('property-controls.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'));assert.match(app,/ui\/property-controls\.js\?[^"']+&box-shortcut-focus=v1&native-bad-input=v1/);
 assert.ok(templates.includes('template-catalog.js?v=20261222-res013-font-registry-v2'));
 assert.ok(commands.includes('node-clipboard.js?v=20261217-clipboard-tenant-fence-v1'));
 assert.ok(renderer.includes('authored-content.js?v='+authoredContentSourceVersion));
 assert.ok(renderer.includes('viewport-width.js?v=20261230-editor-compare-dimensions-v1'));
 assert.ok(renderer.includes('richtext-table-grid.js?v='+token));
 assert.match(shell,/visualViewport/);
});

test('professional authoring modules share the closed cache graph',async()=>{
 const v='20261203-editor-pro-authoring-v1';
 const deps={
  'core/schema.js':['richtext-table-grid.js'],
  'core/richtext-import.js':['richtext-table-grid.js'],
  'core/richtext-engine.js':['richtext-table-grid.js'],
  'core/richtext-table-operations.js':['richtext-table-grid.js'],
  'core/local-draft-recovery.js':['validation.js'],
  'core/property-values.js':['background-gradient.js'],
  'core/background-asset.js':['background-gradient.js'],
  'ui/property-controls.js':['background-gradient.js','property-values.js'],
  'core/canvas-alignment.js':['canvas-resize-geometry.js']
 };
 for(const [path,required] of Object.entries(deps)){
  const source=await readFile(resolve(root,path),'utf8');
  for(const name of required)assert.ok(source.includes(name+'?v='+(name==='validation.js'?'20261222-res013-font-registry-v2':['property-values.js','canvas-resize-geometry.js'].includes(name)?'20261222-res013-font-registry-v2':v)),path+' -> '+name);
 }
});


test('layer-drop UI, stylesheet and shared planner ship under the same cache contract',async()=>{
 const root=resolve(import.meta.dirname,'../public/editor-v2');
 const [html,app,css]=await Promise.all(['index.html','app.js','editor-layer-drop.css'].map(file=>readFile(resolve(root,file),'utf8')));
 assert.ok(html.includes('editor-layer-drop.css?v=20261220-edt011-isolation-v1'));
 assert.ok(app.includes('core/layer-drop.js?v=20261222-res013-font-registry-v2'));
 for(const placement of ['before','inside','after'])assert.ok(css.includes('data-layer-drop="'+placement+'"'));
});

test('brand authoring shares the new cache keys from both runtime entrypoints',async()=>{
 const token='20261205-public-parity-v1';
 const edges={
  'index.html':['app.js','editor-layer-drop.css'],
  'app.js':['core/editor-blocks.js','core/layer-selection.js','core/page-text-replace.js','core/commands.js','core/property-registry.js','core/canvas-engine.js'],
  'core/editor-blocks.js':['design-system/block-catalog.js'],
  'core/commands.js':['style-snapshot.js','property-registry.js'],
  '../visual-page.html':['page-renderer.js'],
  '../assets/page-renderer.js':['canvas-engine.js'],
 };
 for(const [path,deps] of Object.entries(edges)){
  const source=await readFile(resolve(root,path),'utf8');
  for(const name of deps){const expected=path==='index.html'&&name==='app.js'?'20261226-rive-v1':name==='editor-layer-drop.css'?'20261220-edt011-isolation-v1':name==='app.js'?'20261222-d06-font-inherit-v2':name==='core/commands.js'||name==='core/media-reference-navigation.js'?'20261224-d06-icon-media-v1':(path==='app.js'||path==='../assets/page-renderer.js')&&(name==='core/canvas-engine.js'||name==='canvas-engine.js')?'20261223-d06-root-layout-parity-v1':name==='core/canvas-engine.js'||name==='canvas-engine.js'?'20261222-d06-font-inherit-v2':name==='core/hierarchy-deletion-preview.js'?'20261220-edt011-deletion-fail-closed-v1':name==='core/page-text-replace.js'?'20261222-res013-font-registry-v2':name==='page-renderer.js'?'20261226-rive-v1':path==='app.js'&&name==='core/editor-blocks.js'?'20261222-res013-font-registry-v2':['page-renderer.js','core/editor-blocks.js','core/page-text-replace.js','core/canvas-engine.js','canvas-engine.js','core/layer-selection.js','core/property-registry.js','design-system/block-catalog.js','style-snapshot.js','property-registry.js'].includes(name)?'20261222-res013-font-registry-v2':'20261205-runtime-parity-v1';assert.ok(source.includes(name+'?v='+expected),path+' -> '+name);}
 }
});

test('Lottie and Rive retry runtimes use fresh shared cache keys and safe Editor diagnostics',async()=>{
 const [app,renderer]=await Promise.all([
  readFile(resolve(root,'app.js'),'utf8'),
  readFile(resolve(root,'../assets/page-renderer.js'),'utf8')
 ]);
 for(const source of [app,renderer]){
  assert.match(source,/lottie-vector-runtime\.js\?v=20261222-res013-font-registry-v2&yts=L&retry=edt042-v2/);
  assert.match(source,/rive-runtime\.js\?v=20261226-rive-v1&yts=L&retry=edt042-v2/);
 }
 assert.match(cacheKeyFor(await readFile(resolve(root,'index.html'),'utf8'),'app.js'),/&authored-breakpoints=v1&vector-retry=edt042-v2&layout-preset-preview=v1&container-rule-status=v1&base-view-reset-label=v1&box-shortcut-focus=v1&authored-scope-feedback=v1&authored-bulk-scope=v1&compare-dimensions=v1&local-draft-compare=v1&inspector-shortcuts=v1&recent-layer-selection=v1&inspector-group-copy=v1&named-property-group-presets=v1&property-preset-transfer=v1&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);
 for(const path of ['../visual-page.html','../../src/routes/public/sanci-brand.ts'])assert.match(cacheKeyFor(await readFile(resolve(root,path),'utf8'),'page-renderer.js'),/&authored-breakpoints=v1&vector-retry=edt042-v2&compare-dimensions=v1&compare-session-scope=v1&accordion-children=v1$/);
 assert.match(await readFile(resolve(root,'app.js'),'utf8'),/ui\/container-responsive\.js\?[^"']+&container-rule-status=v1/);
 for(const path of ['../visual-page.html','../../src/routes/public/sanci-brand.ts'])assert.match(cacheKeyFor(await readFile(resolve(root,path),'utf8'),'page-renderer.js'),/&site-consent-panel=v1&authored-breakpoints=v1&vector-retry=edt042-v2&compare-dimensions=v1&compare-session-scope=v1&accordion-children=v1$/);
 assert.match(app,/mountLottieVectors\(pc,\{editor:true,onError:rendererError\}\)/);
 assert.match(app,/mountRiveVectors\(pc,\{editor:true,onError:rendererError\}\)/);
 assert.match(app,/code:'SANCI-EDITOR-RENDER-E001',message:'A vektoranimáció betöltése nem sikerült\.'/);
 assert.doesNotMatch(app,/rendererError\s*=\s*\([^)]*error[^)]*\)\s*=>/i);
});

test('SANCI picker uses one versioned native template source and site-scoped selection',async()=>{
 const [html,app,templates]=await Promise.all(['index.html','app.js','core/editor-templates.js'].map(file=>readFile(resolve(root,file),'utf8')));
 assert.ok(html.includes(`app.js?v=${cacheKeyFor(html,'app.js')}"`));
 assert.ok(app.includes('core/editor-templates.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'));
 assert.ok(templates.includes('sanci-native-templates.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'));
 assert.ok(app.includes('...pageStartScope()'));
});

test('motion, interactive states and component alternatives use the shared runtime release',async()=>{
 const token='20261205-runtime-parity-v1';
 const [html,app,canvas,renderer,publicHtml,registry,componentUi]=await Promise.all([
  'index.html','app.js','core/canvas-engine.js','../assets/page-renderer.js','../visual-page.html','core/property-registry.js','ui/component-library.js'
 ].map(path=>readFile(resolve(root,path),'utf8')));
 for(const entry of [html,publicHtml])assert.ok(entry.includes('editor-motion.css?v=20261205-motion-components-v1'));
 for(const name of ['core/motion-batch.js','core/motion-style.js','core/state-styles.js','core/property-registry.js','ui/component-library.js'])assert.ok(app.includes(name+'?v='+(name==='core/motion-style.js'?'20261205-motion-components-v1':name==='core/state-styles.js'?'20261222-res013-font-registry-v2':['ui/component-library.js','core/motion-batch.js','core/property-registry.js'].includes(name)?(name==='ui/component-library.js'?'20261222-res013-font-registry-v2':'20261222-res013-font-registry-v2'):token)),name);
 for(const source of [canvas,renderer,registry])assert.ok(source.includes('motion-style.js?v=20261205-motion-components-v1'));
 assert.ok(renderer.includes('state-styles.js?v=20261222-res013-font-registry-v2'));
 assert.ok(componentUi.includes('component-instances.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'));
});

test('Brand Studio shares exact keyframe, audit, fluid and component runtime/cache boundaries',async()=>{
 const v='20261205-public-parity-v1';
 const edges={'index.html':['app.js','ui/shell.js','design-audit.css','motion-keyframes.css','creator-widgets.css'],'app.js':['core/motion-keyframes.js','ui/motion-keyframes.js','ui/design-audit.js','core/property-values.js','core/state-styles.js','core/component-instances.js'],'ui/design-audit.js':['core/design-audit.js'],'core/commands.js':['motion-keyframes.js'],'../visual-page.html':['motion-keyframes.css','creator-widgets.css','page-renderer.js'],'../assets/page-renderer.js':['motion-keyframes.js','state-styles.js']};
 for(const [path,deps] of Object.entries(edges)){
  const source=await readFile(resolve(root,path),'utf8');
 for(const name of deps){const expected=name==='creator-widgets.css'?'20261221-handwritten-invitation-v1':name==='ui/shell.js'?'20261231-d06-a11y02-single-describedby-v1':name==='app.js'?cacheKeyFor(source,name):name==='ui/motion-keyframes.js'?'20261229-motion-capability-properties-v1':path==='app.js'&&name==='ui/design-audit.js'?'20261222-res013-font-registry-v2':name==='core/component-instances.js'?'20261222-res013-font-registry-v2':name==='page-renderer.js'?'20261226-rive-v1':['ui/design-audit.js','core/design-audit.js'].includes(name)?'20261222-res013-font-registry-v2':(['page-renderer.js','ui/design-audit.js','core/design-audit.js','core/property-values.js','core/state-styles.js','state-styles.js'].includes(name)?'20261222-res013-font-registry-v2':name==='motion-keyframes.css'?'20261222-res013-font-registry-v2':name.endsWith('motion-keyframes.js')?'20261222-res013-font-registry-v2':['core/state-styles.js','state-styles.js'].includes(name)?'20261207-editor-fix-batch-v1':['ui/design-audit.js','core/property-values.js','core/design-audit.js'].includes(name)?'20261205-runtime-parity-v1':v);assert.ok(source.includes(name+'?v='+expected),path+' -> '+name);}
 }
});

test('canonical route and site shell use the same release keys in both entrypoints',async()=>{
 const files=await Promise.all(['index.html','app.js','core/editor-templates.js','core/sanci-native-templates.js','core/sanci-site-shell.js','../visual-page.html','../assets/page-renderer.js'].map(path=>readFile(resolve(root,path),'utf8')));
 const v='20261205-route-shell-v1';
 for(const source of [files[1],files[2],files[3],files[4],files[6]])assert.ok(source.includes('sanci-brand-routes.js?v='+v));
 for(const source of [files[1],files[2],files[6]])assert.ok(source.includes('sanci-site-shell.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1'));
 assert.ok(files[0].includes('editor-templates.css?v=20261231-reference-search-v4'));assert.ok(files[0].includes('create-account-fence=v2'));assert.ok(files[5].includes('sanci-native-route.css?v='+v));assert.ok(files[5].includes('sanci-site-shell.css?v=20261205-runtime-parity-v1'));
});

test('visual fidelity assets and static site shell have consistent cache keys',async()=>{
 const [editor,app,templates,publicHtml,renderer,worker]=await Promise.all(['index.html','app.js','core/sanci-native-templates.js','../visual-page.html','../assets/page-renderer.js','../../src/routes/public/sanci-brand.ts'].map(path=>readFile(resolve(root,path),'utf8')));
 for(const html of [editor,publicHtml])assert.ok(html.includes('/assets/sanci-v3/type/type.css'));
 const elementContentVersion='20261226-rive-v1&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&brand-fit=v1&avid-layout=v1&next-type=v1&yts=L&d06-manual-repair=v1';
 assert.equal(cacheKeyFor(editor,'element-content.css'),elementContentVersion);
 for(const html of [editor,publicHtml])assert.equal(cacheKeyFor(html,'element-content.css'),elementContentVersion);
 const authoredContentVersion='20261224-d06-icon-media-v1';
 const editorAuthoredContentCacheKey=authoredContentVersion+'&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
 const publicAuthoredContentCacheKey=authoredContentVersion+'&private-draft-media=v2&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&private-lightbox=v1&authored-breakpoints=v1&dropdown-escape=v1';
 const elementContentControls=await readFile(resolve(root,'ui/element-content-controls.js'),'utf8');
 assert.equal(cacheKeyFor(templates,'authored-content.js'),editorAuthoredContentCacheKey);
 for(const source of [templates,app])assert.equal(cacheKeyFor(source,'authored-content.js'),editorAuthoredContentCacheKey);
 assert.equal(cacheKeyFor(renderer,'authored-content.js'),publicAuthoredContentCacheKey);
 assert.equal(cacheKeyFor(elementContentControls,'authored-content.js'),editorAuthoredContentCacheKey+'&link-help-http=v1',
  'only the Inspector content-control module refreshes the authored-content help copy');
 assert.match(editor,/app\.js\?v=[^"']*&link-help-http=v1/, 'the Editor HTML requests the entrypoint that refreshes the content-control import');
 assert.match(app,/ui\/element-content-controls\.js\?v=[^"']*&link-help-http=v1/, 'the Editor entrypoint requests the refreshed Inspector content-controls module');
 for(const name of ['sanci-native-catalog-templates.js','sanci-native-creator-templates.js'])assert.ok(templates.includes(name+'?v=20261205-runtime-parity-v1'));
 assert.ok(worker.includes('page-renderer.js?v=20261226-rive-v1'));assert.match(worker,/page-renderer\.js\?v=[^"']+&twitch-adaptive=v7/);
 assert.ok(worker.includes('sanci-static-shell.css?v=20261205-runtime-parity-v1'));
});

test('editor lifecycle, counter and structured-text release is transitive across all public versioned imports',async()=>{
 const publicRoot=resolve(root,'..'),version='20261222-res013-font-registry-v2';
 const files=[];
 async function scan(folder){
  for(const entry of await readdir(folder,{withFileTypes:true})){
   const path=resolve(folder,entry.name);
   if(entry.isDirectory()&&entry.name!=='tests')await scan(path);
   else if(entry.isFile()&&/\.(?:js|html|page)$/.test(entry.name))files.push(path);
  }
 }
 await scan(publicRoot);const fileSet=new Set(files),links=[];
 for(const from of files){
  const source=await readFile(from,'utf8');
  for(const match of source.matchAll(/([./][^\s"'<>]*?\.js)\?v=([^\s"'<>;&]+)/g)){
   const to=match[1].startsWith('/')?resolve(publicRoot,match[1].slice(1)):resolve(dirname(from),match[1]);
   if(fileSet.has(to))links.push({from,to,version:match[2]});
  }
 }
 // The additive query keeps the existing per-module cache tokens above and
 // forces a re-fetch for every browser consumer of the revised Schedule model.
 const nativeStatesClosure=new Set(['core/authored-content.js','core/state-styles.js','app.js'].map(x=>resolve(root,x)));
 nativeStatesClosure.add(resolve(publicRoot,'assets/page-renderer.js'));
 for(let previous=-1;previous!==nativeStatesClosure.size;){previous=nativeStatesClosure.size;for(const {from,to} of links)if(nativeStatesClosure.has(to))nativeStatesClosure.add(from);}
 for(const {from,to} of links)if(nativeStatesClosure.has(to)){
  const source=await readFile(from,'utf8');
  const references=[...source.matchAll(/([./][^\s"'<>]*?\.js)\?v=([^\s"'<>;]+)/g)].filter(m=>(m[1].startsWith('/')?resolve(publicRoot,m[1].slice(1)):resolve(dirname(from),m[1]))===to);
  assert.ok(references.length&&references.every(m=>[resolve(root,'app.js'),resolve(publicRoot,'assets/page-renderer.js')].includes(to)?m[2].startsWith('20261226-rive-v1'):m[2].includes('&native-states=v1')),relative(publicRoot,from)+' -> '+relative(publicRoot,to)+' native-state cache');
 }
 const liveStateClosure=new Set(['core/authored-live-content.js','core/state-styles.js','app.js'].map(x=>resolve(root,x)));
 liveStateClosure.add(resolve(publicRoot,'assets/page-renderer.js'));
 for(let previous=-1;previous!==liveStateClosure.size;){previous=liveStateClosure.size;for(const {from,to} of links)if(liveStateClosure.has(to))liveStateClosure.add(from);}
 for(const {from,to} of links)if(liveStateClosure.has(to)){
  const source=await readFile(from,'utf8');const references=[...source.matchAll(/([./][^\s"'<>]*?\.js)\?v=([^\s"'<>;]+)/g)].filter(m=>(m[1].startsWith('/')?resolve(publicRoot,m[1].slice(1)):resolve(dirname(from),m[1]))===to);
  assert.ok(references.length&&references.every(m=>[resolve(root,'app.js'),resolve(publicRoot,'assets/page-renderer.js')].includes(to)?m[2].startsWith('20261226-rive-v1'):m[2].includes('&live-state=v1')),relative(publicRoot,from)+' -> '+relative(publicRoot,to)+' provider-state cache');
 }
 const mediaErrorClosure=new Set(['core/state-styles.js','app.js'].map(x=>resolve(root,x)));
 mediaErrorClosure.add(resolve(publicRoot,'assets/page-renderer.js'));
 for(let previous=-1;previous!==mediaErrorClosure.size;){previous=mediaErrorClosure.size;for(const {from,to} of links)if(mediaErrorClosure.has(to))mediaErrorClosure.add(from);}
 for(const {from,to} of links)if(mediaErrorClosure.has(to)){
  const source=await readFile(from,'utf8');const refs=[...source.matchAll(/([./][^\s"'<>]*?\.js)\?v=([^\s"'<>;]+)/g)].filter(m=>(m[1].startsWith('/')?resolve(publicRoot,m[1].slice(1)):resolve(dirname(from),m[1]))===to);
  assert.ok(refs.length&&refs.every(m=>m[2].includes('&media-error=v1')),relative(publicRoot,from)+' -> '+relative(publicRoot,to)+' native-media error cache');
 }
 const checkedChoiceClosure=new Set(['core/state-styles.js','core/form-appearance.js','core/authored-content.js','app.js'].map(x=>resolve(root,x)));
 checkedChoiceClosure.add(resolve(publicRoot,'assets/page-renderer.js'));
 for(let previous=-1;previous!==checkedChoiceClosure.size;){previous=checkedChoiceClosure.size;for(const {from,to} of links)if(checkedChoiceClosure.has(to))checkedChoiceClosure.add(from);}
 for(const {from,to} of links)if(checkedChoiceClosure.has(to)){
  const source=await readFile(from,'utf8');const refs=[...source.matchAll(/([./][^\s"'<>]*?\.js)\?v=([^\s"'<>;]+)/g)].filter(m=>(m[1].startsWith('/')?resolve(publicRoot,m[1].slice(1)):resolve(dirname(from),m[1]))===to);
  assert.ok(refs.length&&refs.every(m=>m[2].includes('&checked-choice=v1')),relative(publicRoot,from)+' -> '+relative(publicRoot,to)+' native checked choice cache');
 }
 const youtubeStateClosure=new Set(['core/authored-youtube-feed.js','core/state-styles.js','app.js'].map(x=>resolve(root,x)));
 youtubeStateClosure.add(resolve(publicRoot,'assets/page-renderer.js'));
 for(let previous=-1;previous!==youtubeStateClosure.size;){previous=youtubeStateClosure.size;for(const {from,to} of links)if(youtubeStateClosure.has(to))youtubeStateClosure.add(from);}
 for(const {from,to} of links)if(youtubeStateClosure.has(to)){
  const source=await readFile(from,'utf8');const refs=[...source.matchAll(/([./][^\s"'<>]*?\.js)\?v=([^\s"'<>;]+)/g)].filter(m=>(m[1].startsWith('/')?resolve(publicRoot,m[1].slice(1)):resolve(dirname(from),m[1]))===to);
  assert.ok(refs.length&&refs.every(m=>m[2].includes('&yts=L')),relative(publicRoot,from)+' -> '+relative(publicRoot,to)+' native YouTube state cache');
 }
 const formHierarchyClosure=new Set(['core/motion-keyframes.js','ui/motion-keyframes.js','core/text-reveal.js','core/motion-style.js','core/shared-motion-timeline.js','ui/shared-motion-timeline.js','core/schedule-preview.js','core/state-styles.js','core/service-form-hierarchy.js','core/schema.js','core/layer-drop.js','core/commands.js','core/authored-content.js','app.js'].map(x=>resolve(root,x)));
 formHierarchyClosure.add(resolve(publicRoot,'assets/page-renderer.js'));
 for(let previous=-1;previous!==formHierarchyClosure.size;){previous=formHierarchyClosure.size;for(const {from,to} of links)if(formHierarchyClosure.has(to))formHierarchyClosure.add(from);}
 for(const {from,to} of links)if(formHierarchyClosure.has(to)){
  const source=await readFile(from,'utf8');const refs=[...source.matchAll(/([./][^\s"'<>]*?\.js)\?v=([^\s"'<>;]+)/g)].filter(m=>(m[1].startsWith('/')?resolve(publicRoot,m[1].slice(1)):resolve(dirname(from),m[1]))===to);
  assert.ok(refs.length&&refs.every(m=>m[2].includes('&yts=L')),relative(publicRoot,from)+' -> '+relative(publicRoot,to)+' native Form hierarchy cache');
 }
 const scheduleClosure=new Set(['core/schedule-schema.js','core/schedule-week.js','app.js'].map(path=>resolve(root,path)));
 scheduleClosure.add(resolve(publicRoot,'assets/page-renderer.js'));
 for(let previous=-1;previous!==scheduleClosure.size;){
  previous=scheduleClosure.size;
  for(const {from,to} of links)if(scheduleClosure.has(to))scheduleClosure.add(from);
 }
 for(const {from,to,version} of links)if(scheduleClosure.has(to)){
  if([resolve(root,'app.js'),resolve(publicRoot,'assets/page-renderer.js')].includes(to))
   assert.equal(version,'20261226-rive-v1');
  else{
   const source=await readFile(from,'utf8');
   assert.ok(source.includes(to.split('/').pop()+'?v='+version+'&schedule=day-layout-v1')||version==='20261224-d06-icon-media-v1'&&source.includes(to.split('/').pop()+'?v='+version),`${relative(publicRoot,from)} -> ${relative(publicRoot,to)} schedule cache`);
  }
 }
 const embedClosure=new Set([resolve(root,'core/creator-embed.js')]);
 for(let previous=-1;previous!==embedClosure.size;){previous=embedClosure.size;for(const {from,to} of links)if(embedClosure.has(to))embedClosure.add(from)}
 for(const edge of links)if(embedClosure.has(edge.to)){
  const source=await readFile(edge.from,'utf8');
  const references=[...source.matchAll(/([./][^\s"'<>]*?\.js)\?v=([^\s"'<>;]+)/g)].filter(match=>(match[1].startsWith('/')?resolve(publicRoot,match[1].slice(1)):resolve(dirname(edge.from),match[1]))===edge.to);
  assert.ok(references.length&&references.every(match=>match[2].includes('&twitch-adaptive=v7')||match[2].includes('&live-state=v1')||match[2].replace('&native-states=v1','')==='20261224-d06-icon-media-v1'||match[2].replace('&native-states=v1','')==='20261224-d06-icon-media-v1&private-draft-media=v2'),relative(publicRoot,edge.from)+' -> adaptive Twitch cache');
 }
 for(const edge of links)if(embedClosure.has(edge.to)){
  let expected='20261222-res013-font-registry-v2';
  if(edge.to===resolve(root,'app.js')&&edge.from===resolve(root,'index.html'))expected='20261226-rive-v1';
  else if(edge.to===resolve(root,'core/commands.js')||edge.to===resolve(root,'core/media-reference-navigation.js')||edge.to===resolve(root,'core/media-reference-replacement.js')||edge.to===resolve(root,'ui/media-reference-replacement.js'))expected='20261224-d06-icon-media-v1';
  else if(edge.to===resolve(root,'ui/basic-content-inspector.js'))expected='20261224-d06-icon-media-v1';
  else if(edge.to===resolve(publicRoot,'assets/page-renderer.js')||edge.to===resolve(root,'app.js'))expected='20261226-rive-v1';
  else if(edge.to===resolve(root,'core/authored-content.js'))expected='20261224-d06-icon-media-v1';
  else if(edge.to===resolve(root,'core/canvas-engine.js')&&(edge.from===resolve(root,'app.js')||edge.from===resolve(publicRoot,'assets/page-renderer.js')))expected='20261223-d06-root-layout-parity-v1';
  assert.equal(edge.version,expected,relative(publicRoot,edge.from)+' -> '+relative(publicRoot,edge.to)+' refreshed Embed cache');
 }
 const closure=new Set(['core/carousel-drag.js','core/element-content.js','ui/structured-inspector.js','ui/component-usage.js','core/carousel-rotation.js','core/property-registry.js','core/canvas-engine.js','core/inspector-style-contract.js','core/style-snapshot.js','core/layout-presets.js','core/design-audit.js','core/authored-live-content.js','core/domain-source.js','core/page-text-replace.js','core/page-interactions.js','core/authored-content.js','ui/page-interaction-controls.js','ui/forms-inspector.js','core/component-instances.js','app.js','core/motion-batch.js','core/richtext-engine.js','core/richtext-import.js','core/richtext-paste.js','ui/component-library.js','core/canvas-alignment-account.js','core/canvas-alignment-preferences-contract.js','core/page-catalog-filter.js','core/page-reference-usages.js','core/media-reference-navigation.js','ui/media-reference-navigation.js','core/media-reference-replacement.js','ui/media-reference-replacement.js','core/motion-keyframes.js','ui/motion-keyframes.js','core/shared-motion-timeline.js','ui/shared-motion-timeline.js','core/state-styles.js','core/richtext-table-operations.js','core/richtext-table-clipboard.js','core/table-tsv.js','core/form-conditions.js','core/form-appearance.js','core/canvas-alignment.js','core/canvas-resize-geometry.js'].map(x=>resolve(root,x)));
 for(let previous=-1;previous!==closure.size;){
  previous=closure.size;
  for(const {from,to} of links)if(closure.has(to))closure.add(from);
 }
 assert.ok(closure.has(resolve(publicRoot,'visual-page.html')));
 assert.ok(closure.has(resolve(root,'index.html')));
 assert.ok(closure.size>=50,'includes dependent command, schema consumer and renderer paths');
 for(const edge of links)if(closure.has(edge.to)){let expected=edge.from===resolve(root,'ui/motion-keyframes.js')&&edge.to===resolve(root,'ui/named-motion-presets.js')?'20261229-named-preset-duplicate-v1':edge.from===resolve(root,'ui/motion-keyframes.js')&&edge.to===resolve(root,'core/motion-capabilities.js')?'20261229-motion-capability-properties-v1':edge.to===resolve(root,'ui/motion-keyframes.js')?'20261229-motion-capability-properties-v1':edge.to===resolve(root,'core/named-motion-presets.js')?'20261229-named-motion-duplicate-v1':(edge.to===resolve(publicRoot,'assets/page-renderer.js')||edge.to===resolve(root,'app.js')) ?'20261226-rive-v1':edge.to===resolve(root,'core/rive-runtime.js')?'20261226-rive-v1':edge.to===resolve(root,'core/structure-diagnostics.js')?'20261227-editor-d06-canvas-boundary-v1':edge.to===resolve(root,'core/canvas-engine.js')&&(edge.from===resolve(root,'app.js')||edge.from===resolve(publicRoot,'assets/page-renderer.js'))?'20261223-d06-root-layout-parity-v1':edge.to===resolve(root,'core/authored-content.js')||edge.to===resolve(root,'ui/basic-content-inspector.js')?'20261224-d06-icon-media-v1':edge.to===resolve(root,'core/commands.js')||edge.to===resolve(root,'core/media-reference-navigation.js')?'20261224-d06-icon-media-v1':edge.to===resolve(root,'core/media-reference-replacement.js')||edge.to===resolve(root,'ui/media-reference-replacement.js')?'20261224-d06-icon-media-v1':embedClosure.has(edge.to)?'20261222-res013-font-registry-v2':edge.to===resolve(root,'ui/element-content-controls.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'ui/legacy-media-inspector.js')?'20261218-video-captions-track-v1':edge.to===resolve(root,'core/page-reference-usages.js')?'20261231-stable-route-catalog-v4':edge.to===resolve(root,'core/media-reference-replacement.js')?'20261224-d06-icon-media-v1':edge.to===resolve(root,'ui/media-reference-replacement.js')?'20261224-d06-icon-media-v1':edge.to===resolve(root,'core/commands.js')?'20261224-d06-icon-media-v1':edge.to===resolve(root,'core/media-reference-navigation.js')?'20261224-d06-icon-media-v1':edge.to===resolve(root,'core/component-instances.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'core/canvas-engine.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'core/layout-presets.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'core/capability-matrix.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'ui/component-library.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'core/stretched-link.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'core/sanci-site-shell.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'core/hierarchy-deletion-preview.js')?'20261220-edt011-deletion-fail-closed-v1':edge.to===resolve(root,'core/page-anchor-references.js')?'20261220-edt011-anchor-deletion-v1':edge.to===resolve(root,'core/page-reference-usages.js')?'20261222-edt012-account-switch-layer-view-v1':edge.from===resolve(root,'app.js')&&edge.to===resolve(root,'core/editor-blocks.js')?'20261217-clipboard-tenant-fence-v1':edge.from===resolve(root,'app.js')&&edge.to===resolve(root,'core/component-instances.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'core/canvas-engine.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'core/layout-presets.js')?'20261222-res013-font-registry-v2':edge.from===resolve(root,'app.js')&&edge.to===resolve(root,'ui/design-audit.js')?'20261221-edt011-fresh-design-audit-page-catalog-v1':edge.to===resolve(root,'core/editor-templates.js')?'20261222-res013-font-registry-v2':edge.to===resolve(root,'core/schedule-preview.js')?'20261215-creator-schedule-source-v1':edge.to===resolve(root,'ui/shared-motion-timeline.js')?'20261209-editor-qa-round2-v1':['ui/design-audit.js','core/design-audit.js'].some(asset=>edge.to===resolve(root,asset))?'20261220-d06-cross-page-anchor-audit-v2':edge.to===resolve(root,'core/page-text-replace.js')?'20261209-editor-text-replace-name-safety-v2':version;if(edge.to===resolve(root,'app.js')&&edge.from===resolve(root,'index.html'))expected='20261226-rive-v1';assert.equal(edge.version,expected,relative(publicRoot,edge.from)+' -> '+relative(publicRoot,edge.to))}
});

test('custom disclosure defaults and portable component and motion workflows use the new exact cache generation',async()=>{
 const v='20261222-res013-font-registry-v2';
 const edges={'index.html':['app.js','motion-keyframes.css'],'app.js':['core/canvas-interaction-state.js','core/authored-content.js','ui/page-interaction-controls.js','ui/component-library.js','ui/motion-keyframes.js','ui/structured-inspector.js'],'core/authored-content.js':['element-content.js','page-interactions.js'],'ui/component-library.js':['component-instances.js'],'ui/motion-keyframes.js':['motion-keyframes.js'],'../visual-page.html':['page-renderer.js','motion-keyframes.css'],'../assets/page-renderer.js':['authored-content.js','element-content.js']};
 for(const [path,deps] of Object.entries(edges)){
  const source=await readFile(resolve(root,path),'utf8');
 for(const name of deps){const expected=name==='ui/motion-keyframes.js'?'20261229-motion-capability-properties-v1':name==='core/authored-content.js'||name==='authored-content.js'?'20261224-d06-icon-media-v1':name==='ui/component-library.js'?'20261222-res013-font-registry-v2':name==='component-instances.js'?'20261222-res013-font-registry-v2':path==='index.html'&&name==='app.js'?'20261226-rive-v1':name==='page-renderer.js'?'20261226-rive-v1':v;assert.ok(source.includes(name+'?v='+expected),path+' -> '+name)}
 }
 assert.ok((await readFile(resolve(root,'app.js'),'utf8')).includes('core/structure-diagnostics.js?v=20261227-editor-d06-canvas-boundary-v1'));
});

test('breakpoint batch preview requests the matching explicit scope helper',async()=>{const [app,html,css]=await Promise.all(['app.js','index.html','editor-refresh.css'].map(file=>readFile(resolve(root,file),'utf8')));assert.ok(app.includes('ui/responsive-group-reset.js?v=20261209-editor-breakpoint-batch-v1&authored-scope-feedback=v1&authored-bulk-scope=v1'));assert.ok(app.includes('ui/responsive-origin.js?v=20261203-editor-components-responsive-v2&authored-scope-feedback=v1'));assert.match(html,/app\.js\?[^"']+&authored-scope-feedback=v1/);assert.match(html,/editor-refresh\.css\?[^"']+&authored-scope-feedback=v1/);assert.match(css,/#canvasMode\[data-authored-scope\]/);});

test('the Creator media replacement authenticated HEAD route reaches the deployed entry with a fresh query key', async()=>{
 const [entry,app,replacement]=await Promise.all(['index.html','app.js','ui/media-reference-replacement.js'].map(file=>readFile(resolve(root,file),'utf8')));
 assert.match(entry,/\/editor-v2\/app\.js\?[^"']*&tenant-head=v2/);
 assert.match(app,/ui\/media-reference-replacement\.js\?[^"']*&tenant-head=v2/);
 assert.match(replacement,/creatorScope\?creatorScope\+'\/media':'\/api\/admin\/media'/);
});


test('rejected group drag and explicit dock selection at a breakpoint use fresh Editor entry modules', async()=>{const html=await readFile(resolve(root,'index.html'),'utf8');assert.match(html,/app\.js\?[^"']*&canvas-group-drag=edt006-v2/);assert.match(html,/ui\/shell\.js\?v=20261231-d06-a11y02-single-describedby-v1&dock-breakpoint=v2&fit-selection=v1/);});

test('both public page entrypoints request scoped Creator Forms and YouTube state runtime',async()=>{
 const entries=await Promise.all(['../public/visual-page.html','../src/routes/public/sanci-brand.ts'].map(path=>readFile(resolve(import.meta.dirname,path),'utf8')));
 for(const entry of entries){assert.match(cacheKeyFor(entry,'page-renderer.js'),/&creator-forms=v1(?:[;&]|$)/);assert.match(cacheKeyFor(entry,'page-renderer.js'),/&yts=L(?:[;&]|$)/);}
});

test('shared motion row authoring refreshes exact JS graph and all stylesheet shells',async()=>{
 for(const path of ['index.html','../visual-page.html','../../src/routes/public/sanci-brand.ts']){
  const source=await readFile(resolve(root,path),'utf8');assert.ok(/motion-keyframes\.css\?v=[^"\s]+&yts=L/.test(source),path);
 }
});

test('native text reveal runtime and motion stylesheet share fresh shell cache generation',async()=>{
 for(const path of ['index.html','../visual-page.html']){
  const source=await readFile(resolve(root,path),'utf8');assert.ok(/editor-motion\.css\?v=[^"\s]+&yts=L/.test(source),path);
 }
 for(const path of ['app.js','../assets/page-renderer.js']){
  const source=await readFile(resolve(root,path),'utf8');assert.match(source,/text-reveal\.js\?v=[^"\s]+&yts=L/);
 }
});

test('native modal motion shares the exact finite registry and CSS shell cache generation',async()=>{
 for(const path of ['index.html','../visual-page.html']){
  const source=await readFile(resolve(root,path),'utf8');assert.match(source,/modal-content\.css\?v=[^"\s]+&yts=L/);
 }
 const modal=await readFile(resolve(root,'core/authored-modal.js'),'utf8'),authored=await readFile(resolve(root,'core/authored-content.js'),'utf8');
 assert.match(modal,/motion-style\.js\?v=[^"\s]+&yts=L/);assert.match(authored,/authored-modal\.js\?v=[^"\s]+&yts=L/);
});

test('native state panel motion shares the versioned registry, native disclosure controller and public shell CSS',async()=>{
 for(const path of ['index.html','../visual-page.html','../../src/routes/public/sanci-brand.ts'])assert.match(await readFile(resolve(root,path),'utf8'),/element-content\.css\?v=[^"\s]+&yts=L/);
 const source=await readFile(resolve(root,'core/authored-content.js'),'utf8'),disclosure=await readFile(resolve(root,'core/disclosure-panel-motion.js'),'utf8');assert.match(source,/disclosure-panel-motion\.js\?v=[^"\s]+&yts=L/);assert.match(disclosure,/motion-style\.js\?v=[^"\s]+&yts=L/);
});

test('typed page transition and divider modules ship with the exact cache generation',async()=>{
 for(const path of ['core/schema.js','core/commands.js','core/component-instances.js','ui/page-seo-inspector.js'])assert.match(await readFile(resolve(root,path),'utf8'),/page-view-transition\.js\?v=20261222-res013-font-registry-v2&yts=L/);
 for(const path of ['app.js','core/authored-content.js','core/commands.js','core/component-instances.js','../assets/page-renderer.js'])assert.match(await readFile(resolve(root,path),'utf8'),/decorative-elements\.js\?v=20261222-res013-font-registry-v2&yts=L/);
 const source=await readFile(resolve(root,'../../src/core/page-view-transition.ts'),'utf8');assert.match(source,/page-view-transition\.js\?v=20261225-creator-transition-v1/);
});

test('named container layout rules use versioned shared Canvas/public source and CSS',async()=>{
 for(const path of ['app.js','core/schema.js','core/commands.js','core/component-instances.js','ui/container-responsive.js','../assets/page-renderer.js'])assert.match(await readFile(resolve(root,path),'utf8'),/container-responsive\.js\?v=20261222-res013-font-registry-v2&yts=L/);
 const css=await readFile(resolve(root,'element-content.css'),'utf8');
 for(const width of [360,480,640,800])for(const mode of ['stack','grid2'])assert.ok(css.includes('data-creator-container-rule="'+width+'-'+mode+'"'));
 for(const path of ['index.html','../visual-page.html','../../src/routes/public/sanci-brand.ts'])assert.match(await readFile(resolve(root,path),'utf8'),/element-content\.css\?v=[^"\s]+&yts=L/);
});

test('canonical hydration-safe arrival uses the fresh renderer and versioned, bounded public route module',async()=>{
 const source=await readFile(resolve(root,'../assets/page-renderer.js'),'utf8');
 assert.match(source,/sanci-route-arrival\.js\?v=20261225-sanci-arrival-v1/);
 for(const path of ['../visual-page.html','../../src/routes/public/sanci-brand.ts'])assert.match(cacheKeyFor(await readFile(resolve(root,path),'utf8'),'page-renderer.js'),/&yts=L(?:[;&]|$)/);
});

test('authenticated saved preview lazily requests the versioned local performance sampler',async()=>{
 const source=await readFile(resolve(root,'../assets/page-renderer.js'),'utf8');
 assert.match(source,/await import\('\.\.\/editor-v2\/core\/preview-performance\.js\?v=20261222-res013-font-registry-v2&yts=L'\)/);
 assert.match(source,/if\(!previewMedia\|\|params\.get\('preview'\)!=='1'\|\|params\.get\('embed'\)==='1'\)return false/);
 for(const path of ['../visual-page.html','../../src/routes/public/sanci-brand.ts'])assert.match(cacheKeyFor(await readFile(resolve(root,path),'utf8'),'page-renderer.js'),/&yts=L(?:[;&]|$)/);
});

test('W15 schedule presentation cache chain is shared by the Editor and visitor entry points',async()=>{
 const editor=await readFile(resolve(root,'index.html'),'utf8'),publicHtml=await readFile(resolve(root,'../visual-page.html'),'utf8'),legacy=await readFile(resolve(root,'../editor/preview.html'),'utf8'),server=await readFile(resolve(root,'../../src/routes/public/sanci-brand.ts'),'utf8');
 for(const [html,assets] of [[editor,['/editor-v2/app.js','/editor-v2/editor-refresh.css','/editor-v2/schedule-preview.css']],[publicHtml,['/assets/page-renderer.js','/assets/site.css']],[legacy,['/assets/site.css']],[server,['/assets/page-renderer.js']]])for(const asset of assets)assert.match(cacheKeyFor(html,asset),/w15-list=v1/);
 for(const file of ['app.js','../assets/page-renderer.js'])assert.match(await readFile(resolve(root,file),'utf8'),/schedule-presentation\.js\?v=20261229-w15-list-v1/);
});

test('all product motion-keyframe module imports and lease fixtures share one exact cache identity',async()=>{
 const suffix='v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1',paths=[];
 const walk=async dir=>{for(const entry of await readdir(dir,{withFileTypes:true})){if(entry.name==='tests')continue;const p=resolve(dir,entry.name);if(entry.isDirectory())await walk(p);else if(entry.isFile()&&entry.name.endsWith('.js'))paths.push(p);}};
 await walk(root);await walk(resolve(root,'../assets'));
 let direct=0,lease=0;
 for(const p of paths){const source=await readFile(p,'utf8');for(const m of source.matchAll(/['"]([^'"]*\/motion-keyframes\.js)(?:\?([^'"]*))?['"]/g)){
  if(resolve(dirname(p),m[1])!==resolve(root,'core/motion-keyframes.js'))continue;
  direct++;assert.equal(m[2],suffix,relative(root,p)+' must share one keyframe module identity');if(source.includes('reserveMotionSlot'))lease++;
 }}
 assert.ok(direct>=15,'covers runtime and pure helper imports');assert.ok(lease>=4,'covers reveal, SVG, vector and animation lease consumers');
 for(const name of ['editor-native-motion-budget.test.js','lottie-vector-runtime.test.js']){const source=await readFile(resolve(import.meta.dirname,'browser',name),'utf8'),refs=[...source.matchAll(/\/editor-v2\/core\/motion-keyframes\.js\?([^'"]+)/g)];assert.ok(refs.length);assert.ok(refs.every(m=>m[1]===suffix),name+' must exercise the exact deployed module identity');}
});


test('local draft visual comparison uses a versioned sandbox-only snapshot helper and fresh Editor assets',async()=>{const [app,html,helper,css]=await Promise.all(['app.js','index.html','core/local-draft-preview.js','editor-refresh.css'].map(file=>readFile(resolve(root,file),'utf8')));assert.ok(app.includes('core/local-draft-preview.js?v=20261230-local-draft-compare-v1'));assert.match(cacheKeyFor(html,'app.js'),/&local-draft-compare=v1&inspector-shortcuts=v1&recent-layer-selection=v1&inspector-group-copy=v1&named-property-group-presets=v1&property-preset-transfer=v1&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(cacheKeyFor(html,'editor-refresh.css'),/&local-draft-compare=v1&inspector-shortcuts=v1&recent-layer-selection=v1&inspector-group-copy=v1&named-property-group-presets=v1&property-preset-transfer=v1&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(app,/frame.setAttribute\('sandbox','allow-same-origin'\)/);assert.doesNotMatch(app,/frame.setAttribute\('sandbox','allow-same-origin allow-scripts'\)/);assert.match(helper,/Content-Security-Policy/);assert.match(helper,/LOCAL_PREVIEW_REQUIRES_DETACHED_DOCUMENT/);assert.match(css,/\.local-draft-compare-dialog/)});

test('Inspector shortcut modules and entrypoints use current asset versions',async()=>{const [app,html]=await Promise.all(['app.js','index.html'].map(file=>readFile(resolve(root,file),'utf8')));assert.ok(app.includes('core/inspector-property-preferences.js?v=20261230-inspector-shortcuts-v1'));assert.ok(app.includes('ui/inspector-shortcuts.js?v=20261230-inspector-shortcuts-v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&inspector-shortcuts=v1&recent-layer-selection=v1&inspector-group-copy=v1&named-property-group-presets=v1&property-preset-transfer=v1&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/)});

test('recent layer history uses a versioned module and entrypoints',async()=>{const [app,html]=await Promise.all(['app.js','index.html'].map(file=>readFile(resolve(root,file),'utf8')));assert.ok(app.includes('ui/recent-layer-selection.js?v=20261230-recent-layer-selection-v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&recent-layer-selection=v1&inspector-group-copy=v1&named-property-group-presets=v1&property-preset-transfer=v1&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/)});

test('Inspector group clipboard is independently versioned and entrypoints reference it',async()=>{const [app,html]=await Promise.all(['app.js','index.html'].map(file=>readFile(resolve(root,file),'utf8')));assert.ok(app.includes('ui/inspector-property-group-copy.js?v=20261230-inspector-group-copy-v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&inspector-group-copy=v1&named-property-group-presets=v1&property-preset-transfer=v1&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/)});

test('personal property presets use fresh versioned core/UI and entrypoints',async()=>{const [app,html]=await Promise.all(['app.js','index.html'].map(file=>readFile(resolve(root,file),'utf8')));for(const file of ['core/named-property-group-presets.js','ui/named-property-group-presets.js'])assert.ok(app.includes(file+'?v=20261230-named-property-group-presets-v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&named-property-group-presets=v1&property-preset-transfer=v1&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/)});

test('portable property preset transfer shares fresh core and UI asset identities',async()=>{const [app,html,group]=await Promise.all(['app.js','index.html','ui/inspector-property-group-copy.js'].map(file=>readFile(resolve(root,file),'utf8')));assert.ok(app.includes('core/named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1'));assert.ok(app.includes('ui/named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1'));assert.ok(group.includes('core/named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&property-preset-transfer=v1&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/)});

test('multi named property preset action ships fresh versioned UI and assets',async()=>{const [app,html]=await Promise.all(['app.js','index.html'].map(file=>readFile(resolve(root,file),'utf8')));assert.ok(app.includes('ui/named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1&multi=v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&named-property-multi=v1&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/)});

test('personal appearance preset libraries have independently versioned core/UI and entrypoints',async()=>{const [app,html,core]=await Promise.all(['app.js','index.html','core/named-style-presets.js'].map(file=>readFile(resolve(root,file),'utf8')));for(const file of ['core/named-style-presets.js','ui/named-style-presets.js'])assert.ok(app.includes(file+'?v=20261230-named-style-presets-v1'));assert.ok(core.includes('named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&named-style-presets=v1&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/)});

test('appearance preset transfer and multi UI have fresh cache identities',async()=>{const [app,html,css]=await Promise.all(['app.js','index.html','editor-refresh.css'].map(file=>readFile(resolve(root,file),'utf8')));for(const file of ['core/named-style-presets.js','ui/named-style-presets.js'])assert.ok(app.includes(file+'?v=20261230-named-style-presets-v1&transfer=v1&multi=v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&style-preset-transfer=v1&style-preset-multi=v1&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(css,/#inspectorNamedStyleMultiApply/)});

test('all-scope appearance apply uses fresh assets and explicit target registry commands',async()=>{const [app,html]=await Promise.all(['app.js','index.html'].map(file=>readFile(resolve(root,file),'utf8')));for(const file of ['core/named-style-presets.js','ui/named-style-presets.js'])assert.ok(app.includes(file+'?v=20261230-named-style-presets-v1&transfer=v1&multi=v1&all-scopes=v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&style-preset-all-scopes=v1&style-multi-ready=v1&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(app,/coreExecuteBatch\(state,plan\.targets\.map\(t=>\(\{type:'responsive\.set',payload:\{nodeId:ownerNode,device:t\.device/);});

test('distinct per-scope appearance presets ship fresh portable scope modules, UI and entrypoints',async()=>{const [app,html,core]=await Promise.all(['app.js','index.html','core/named-responsive-style-presets.js'].map(file=>readFile(resolve(root,file),'utf8')));for(const file of ['core/named-responsive-style-presets.js','ui/named-responsive-style-presets.js'])assert.ok(app.includes(file+'?v=20261230-responsive-style-presets-v1'));assert.ok(core.includes('named-style-presets.js?v=20261230-named-style-presets-v1&transfer=v1&multi=v1&all-scopes=v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&responsive-style-presets=v1&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/)});

test('unified named preset catalog uses versioned core/UI and current entrypoint keys',async()=>{const [app,html,css]=await Promise.all(['app.js','index.html','editor-refresh.css'].map(file=>readFile(resolve(root,file),'utf8')));for(const file of ['core/named-preset-shortcuts.js','ui/named-preset-catalog.js'])assert.ok(app.includes(file+'?v=20261230-named-preset-catalog-v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&named-preset-catalog=v1&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(css,/\.named-preset-catalog-results/)});
test('named layout presets use fresh command, core, UI and entrypoint cache keys',async()=>{const [app,html,commands]=await Promise.all(['app.js','index.html','core/commands.js'].map(file=>readFile(resolve(root,file),'utf8')));for(const file of ['core/named-layout-presets.js','ui/named-layout-presets.js'])assert.ok(app.includes(file+'?v=20261230-named-layout-presets-v1'));assert.match(app,/core\/commands\.js[^'"]*&named-layout-presets=v1/);assert.match(commands,/named-layout-presets\.js\?v=20261230-named-layout-presets-v1/);for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&named-layout-presets=v1&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/)});

test('all-scope multi preset application ships versioned UI and both entrypoints',async()=>{const [app,html,css]=await Promise.all(['app.js','index.html','editor-refresh.css'].map(file=>readFile(resolve(root,file),'utf8')));assert.ok(app.includes('ui/named-all-scope-multi.js?v=20261230-named-all-scope-multi-v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&named-all-scope-multi=v1&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(css,/\.named-all-scope-multi-target/)});

test('personal preset disclosure readiness uses fresh UI modules and shell assets',async()=>{const [app,html,css]=await Promise.all(['app.js','index.html','editor-refresh.css'].map(file=>readFile(resolve(root,file),'utf8')));for(const file of ['named-style-presets','named-responsive-style-presets','named-layout-presets','named-all-scope-multi'])assert.match(app,new RegExp('ui/'+file+'\\.js[^\'\"]*&disclosure-ready=v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&preset-disclosure-ready=v1&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(css,/box-sizing:border-box;min-width:0;max-width:100%/)});
test('private component shortcuts have fresh UI/core, stylesheet and shell entrypoints',async()=>{const [app,html,ui,css]=await Promise.all(['app.js','index.html','ui/component-library.js','component-library.css'].map(file=>readFile(resolve(root,file),'utf8')));assert.match(app,/ui\/component-library\.js[^'"]*&component-shortcuts=v1/);assert.ok(app.includes('core/component-library-shortcuts.js?v=20261230-component-shortcuts-v1'));assert.ok(ui.includes('component-library-shortcuts.js?v=20261230-component-shortcuts-v1'));for(const file of ['app.js','editor-refresh.css'])assert.match(cacheKeyFor(html,file),/&component-shortcuts=v1&fit-selection=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(cacheKeyFor(html,'component-library.css'),/&component-shortcuts=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27$/);assert.match(css,/component-library-favorite\{[^}]*min-width:44px/)});
test('site variant family library ships fresh canonical core, editor shell and UI assets',async()=>{const [app,html,ui,panel,css]=await Promise.all(['app.js','index.html','ui/component-library.js','ui/component-family-library.js','component-library.css'].map(file=>readFile(resolve(root,file),'utf8')));assert.match(app,/ui\/component-library\.js[^'"]*&component-families=v17/);assert.ok(ui.includes('component-family-library.js?v=20261222-res013-font-registry-v2')&&ui.includes('&component-families=v17'));assert.ok(panel.includes('component-families.js?v=20261231-component-families-v7'));for(const file of ['app.js','editor-refresh.css','component-library.css'])assert.match(cacheKeyFor(html,file),/&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(css,/component-family-library/)});

test('extreme-width selection-fit duplicates move to existing overflow while preserving zoom buttons',async()=>{const [html,css]=await Promise.all(['index.html','editor-refresh.css'].map(file=>readFile(resolve(root,file),'utf8')));assert.match(html,/id="fitSelectionMenu"[^>]*data-editor-action="fitSelection"/);assert.match(css,/@media\(max-width:240px\)\{\s*\.canvas-toolbar>\.center-tools :is\(#focusCanvas,#fitCanvas,#fitSelection\)\{display:none\}/)});
 test('direct family picker loads its strict planner and current asset generation',async()=>{const [app,html,ui,css]=await Promise.all(['app.js','index.html','ui/component-library.js','component-library.css'].map(file=>readFile(resolve(root,file),'utf8')));assert.match(app,/ui\/component-library\.js[^'"]*&family-picker=v6/);assert.ok(ui.includes('component-family-selection.js?v=20261230-family-picker-v6'));for(const file of ['app.js','editor-refresh.css','component-library.css'])assert.match(cacheKeyFor(html,file),/&family-picker=v6&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(css,/component-family-picker/)});

test('named family text slot modules and stylesheet use current generation',async()=>{const [app,html,ui,panel,css]=await Promise.all(['app.js','index.html','ui/component-library.js','ui/component-family-slot-library.js','component-library.css'].map(file=>readFile(resolve(root,file),'utf8')));assert.match(app,/ui\/component-library\.js[^'"]*&family-slots=v1/);assert.match(ui,/component-family-slot-library\.js[^'"]*&family-slots=v1/);assert.match(panel,/component-family-slots\.js[^'"]*&family-slots=v1/);for(const file of ['app.js','editor-refresh.css','component-library.css'])assert.match(cacheKeyFor(html,file),/&family-slots=v1&slot-overrides=v27(?:&narrow-zoom=v1(?:&short-zoom-reflow=v4)?)?(?:&link-help-http=v1)?(?:&inspector-native-bad-input=v1)?(?:&palette-search-hu=v1)?$/);assert.match(css,/component-family-slot-library/)});

test('slot-preserving switch updates canonical command, instance and UI cache closure',async()=>{const [app,html,commands,ui]=await Promise.all(['app.js','index.html','core/commands.js','ui/component-library.js'].map(file=>readFile(resolve(root,file),'utf8')));assert.match(app,/core\/commands\.js[^'"]*&slot-overrides=v27/);for(const source of [app,commands,ui])assert.match(source,/component-instances\.js[^'"]*&slot-overrides=v27/);assert.match(ui,/component-family-selection\.js[^'"]*&slot-overrides=v27/);assert.match(cacheKeyFor(html,'app.js'),/&slot-overrides=v27&link-help-http=v1&inspector-native-bad-input=v1&palette-search-hu=v1$/);assert.match(commands,/'block.switch-library-preserve-text'/)});

test('typed href family slots share one versioned finite field contract and refreshed switch dependencies',async()=>{
 const files=['core/component-instances.js','core/component-family-slots.js','core/component-family-selection.js'];
 for(const file of files)assert.match(await readFile(resolve(root,file),'utf8'),/component-family-slot-fields\.js\?v=20261230-typed-slots-v10/);
 const [app,html,ui]=await Promise.all(['app.js','index.html','ui/component-library.js'].map(file=>readFile(resolve(root,file),'utf8')));
 assert.match(app,/core\/commands\.js[^'"]*&slot-overrides=v27/);assert.match(ui,/component-family-slots\.js[^'"]*&slot-overrides=v27/);
 assert.match(cacheKeyFor(html,'app.js'),/&slot-overrides=v27&link-help-http=v1&inspector-native-bad-input=v1&palette-search-hu=v1$/);
});

test('short zoom reflow uses a fresh editor stylesheet generation',async()=>{const html=await readFile(resolve(root,'index.html'),'utf8');assert.match(cacheKeyFor(html,'editor-refresh.css'),/&narrow-zoom=v1&short-zoom-reflow=v4$/)});

test('v2 portable family blueprint ships the shared dual-registry helper through the transitive Editor cache generation',async()=>{
 const [app,html,library,panel,blueprint]=await Promise.all(['app.js','index.html','ui/component-library.js','ui/component-family-library.js','core/component-family-blueprint.js'].map(file=>readFile(resolve(root,file),'utf8')));
 assert.match(panel,/component-family-blueprint\.js\?v=20261222-res013-font-registry-v2[^'\"]*&slot-overrides=v27&family-blueprint=v3/);assert.match(blueprint,/component-family-slot-schema\.js\?v=20261231-family-slot-schema-v4/);assert.match(library,/component-family-library\.js\?v=20261222-res013-font-registry-v2[^'\"]*&component-families=v17/);assert.match(app,/ui\/component-library\.js[^'\"]*&component-families=v17/);assert.match(cacheKeyFor(html,'app.js'),/&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27/);
});

 test('reference inventory filters use fresh shell styles and app',async()=>{const html=await readFile(resolve(root,'index.html'),'utf8');assert.ok(html.includes('editor-templates.css?v=20261231-reference-search-v4'));assert.match(cacheKeyFor(html,'app.js'),/&reference-search=v4&/);});
