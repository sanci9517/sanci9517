#!/usr/bin/env python3
"""Rebuild the 396-row SOURCE crosswalk, not a completion/acceptance report."""
from pathlib import Path
import argparse
import hashlib
import json
import re
from plan_contract import catalog, TRACE

ROOT = Path(__file__).resolve().parents[1]
# Manually reviewed module source boundaries. Narrow ID assignments below keep
# e.g. a template-library requirement from inheriting token-editor evidence.
SOURCES = {
 'ADM': ['public/admin-home.html','src/index.ts'],
 'WEB': ['src/routes/admin/pages.ts','src/routes/admin/editor.ts','src/core/editor-publication.ts','src/routes/admin/navigation.ts','src/routes/public/pages.ts','src/core/page-redirects.ts','src/index.ts'],
 'EDT': ['public/editor-v2/index.html','public/editor-v2/editor-refresh.css','public/editor-v2/action-help.css','public/editor-v2/workspace-appearance.css','public/editor-v2/workspace-color-mode.css','public/editor-v2/app.js','public/editor-v2/ui/canvas-pan.js','public/editor-v2/ui/action-icons.js','public/editor-v2/ui/action-catalog.js','public/editor-v2/ui/action-help.js','public/editor-v2/ui/palette-preferences.js','public/editor-v2/ui/workspace-appearance.js','public/editor-v2/ui/workspace-dock-tree.js','public/editor-v2/ui/workspace-dock-renderer.js','public/editor-v2/ui/shell.js','public/editor-v2/core/schema.js','public/editor-v2/core/validation.js','public/editor-v2/core/commands.js','public/editor-v2/core/property-registry.js','public/editor-v2/ui/property-controls.js','public/assets/page-renderer.js','src/core/editor-validation.ts','src/core/editor-publication.ts'],
 'DSN': ['src/core/site-presentation.ts','src/routes/admin/presentation.ts','public/assets/admin-design.js','public/editor-v2/core/design-tokens.js'],
 'RES': ['src/routes/admin/media.ts','public/admin-media.html','public/assets/admin-media.js','public/assets/admin-media-organization.js','public/assets/admin-media-workspace.js','public/editor-v2/ui/element-content-controls.js','src/core/media-retention-policy.js'],
 'INT': ['src/routes/integrations/twitch.ts','src/core/twitch-oauth.ts','src/core/twitch-site-ownership.ts','src/core/schedule/twitch-adapter.ts','src/core/twitch-channel-schedule.ts'],
 'SCH': ['src/routes/admin/schedule.ts','src/core/schedule-read.ts','src/core/schedule/twitch-sync.ts','public/editor-v2/core/schedule-schema.js'],
 'SEC': ['src/core/auth/require-auth.ts','src/core/auth/site-access.ts','src/core/auth/admin-tenant-gate.ts','src/core/twitch-oauth.ts','src/core/audit.ts'],
 'OPS': ['src/routes/health.ts','src/routes/db-health.ts','scripts/web013-migration-safety-gate.mjs','scripts/d1/ledger-reconciliation.py'],
 'QA': ['.github/workflows/editor-core-test.yml','.github/workflows/f0-baseline.yml','tests/f0-3-route-integration.test.js'],
 'SET': ['src/routes/admin/settings.ts','src/core/site-scoped-settings.ts','src/core/site-domain.ts'],
 'SEO': ['src/routes/public/seo.ts','src/index.ts','src/routes/admin/link-report.ts'],
 'DYN': ['src/core/schedule-read.ts','src/routes/public/pages.ts'],
 'HELP': ['public/editor-v2/ui/property-controls.js'],
 'TEAM': ['src/core/auth/site-access.ts','src/core/site-domain.ts'],
}
PARTIAL = {
 'ADM': [1,3,7,8,9,10,11], 'WEB': list(range(1,15))+[16,20,28,29,30,31,32],
 'EDT': list(range(1,40))+[40,41,42,43,44], 'DSN':[1,2,4,5,6,7],
 'RES':[1,2,3,4,5,6,7,8,9,10,11,12,13,15], 'INT':list(range(1,12))+[19,20],
 'SCH':[1,2,3,5,7,8,9,10,11], 'SEC':[1,2,3,4,5,6,8,10],
 'OPS':[1,2,4,5,6,7,9], 'QA':list(range(1,10)), 'SET':[1,2,3,4],
 'SEO':[1,2,4,5], 'DYN':[5,6,7], 'HELP':[1], 'TEAM':[3,5],
}
# Reviewed YouTube/TikTok OAuth and central-admin source slices. This is source
# traceability only; end-to-end API activation still requires provider
# credentials, hosted/live release acceptance and public data-widget lifecycle.
PARTIAL['INT'] += [13, 14]
SOCIAL_INTEGRATION_SOURCES = [
 'public/admin-integrations.html','public/admin-integrations.css','public/admin-integrations.js',
 'public/admin-home.html','public/editor-v2/index.html','public/editor-v2/app.js',
 'public/editor-v2/ui/action-catalog.js','public/editor-v2/ui/action-help.js','public/editor-v2/ui/shell.js',
 'src/core/integration-crypto.ts','src/core/social-integrations.ts','src/core/twitch-insights.ts','src/core/twitch-broadcast.ts','src/core/twitch-clips.ts',
 'src/core/twitch-recent-videos.ts','src/routes/public/twitch-videos.ts','src/routes/integrations/social.ts','src/core/twitch-channel-schedule.ts','src/core/twitch-polls.ts','src/core/twitch-predictions.ts','src/core/twitch-channel-points.ts','src/core/twitch-chat-settings.ts','src/core/twitch-chatters.ts','src/core/twitch-chat-message.ts','src/core/twitch-chat-announcement.ts','src/core/twitch-moderation.ts','src/core/twitch-moderation-blocked-terms.ts','src/core/twitch-unban-requests.ts','src/core/twitch-channel-roles.ts','src/core/twitch-commercial.ts','src/core/twitch-eventsub.ts','src/core/twitch-eventsub-webhook.ts','src/routes/integrations/twitch-eventsub-webhook.ts','src/core/auth/admin-tenant-gate.ts','src/index.ts',
 'scripts/pending/0042_twitch_eventsub_delivery_log.sql',
 'public/assets/sanci-twitch-videos.js','public/assets/sanci-v3/release.js','public/assets/sanci-v3/video-wall.css','public/_sanci-v3-pages/twitch.page',
 'src/types/env.ts','scripts/pending/0035_social_provider_integrations.sql','scripts/pending/0036_site_twitch_connections.sql',
 'scripts/d1/review-only-candidates.json','scripts/web013-migration-safety-gate.mjs'
]
SOCIAL_INTEGRATION_TESTS = [
 'tests/integration-crypto.test.js','tests/social-provider-integrations.test.js',
 'tests/social-provider-migration-release.test.js','tests/twitch-site-migration-release.test.js','tests/integrations-admin-contract.test.js',
 'tests/twitch-insights.test.js','tests/twitch-insights-route.test.js','tests/twitch-oauth.test.js','tests/twitch-site-ownership.test.js',
 'tests/twitch-clips.test.js','tests/twitch-recent-videos.test.js','tests/twitch-videos-route.test.js','tests/browser/sanci-twitch-videos.test.js','tests/twitch-channel-schedule.test.js','tests/twitch-broadcast.test.js','tests/twitch-broadcast-route.test.js',
 'tests/browser/admin-integrations.test.js','tests/admin-home-contract.test.js','tests/twitch-polls.test.js','tests/twitch-polls-route.test.js','tests/twitch-predictions.test.js','tests/twitch-predictions-route.test.js','tests/twitch-channel-points.test.js','tests/twitch-channel-points-route.test.js','tests/twitch-chat-settings.test.js','tests/twitch-chat-settings-route.test.js','tests/twitch-chatters.test.js','tests/twitch-chat-message.test.js','tests/twitch-chat-announcement.test.js','tests/twitch-moderation.test.js','tests/twitch-moderation-route.test.js','tests/twitch-moderation-blocked-terms.test.js','tests/twitch-unban-requests.test.js','tests/twitch-channel-roles.test.js','tests/twitch-commercial.test.js','tests/twitch-eventsub.test.js','tests/twitch-eventsub-webhook.test.js','tests/twitch-eventsub-migration-candidate.test.js'
]
# Narrow references for requirements whose evidence is outside their module shell.
EXACT_SOURCES = {
 'EDT-010':['public/editor-v2/core/canvas-alignment.js','public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/editor-refresh.css','public/editor-v2/tests/canvas-alignment.test.js','tests/browser/editor-canvas-alignment.test.js','tests/browser/editor-canvas-keyboard-move.test.js'],
 'EDT-035':['public/editor-v2/index.html','public/editor-v2/editor-refresh.css','public/editor-v2/command-palette.css','public/editor-v2/app.js','tests/browser/editor-layout.test.js'],
 'EDT-036':['public/editor-v2/ui/shell.js','public/editor-v2/ui/workspace-appearance.js','public/editor-v2/index.html','public/editor-v2/workspace-appearance.css','public/editor-v2/workspace-color-mode.css','src/routes/admin/editor-preferences.ts','tests/editor-workspace-appearance.test.js','tests/editor-preferences-route.test.js','tests/editor-public-asset-cache-bust.test.js','tests/browser/editor-workspace-appearance.test.js'],
 'EDT-037':['public/editor-v2/ui/selection-breadcrumb.js','public/editor-v2/selection-breadcrumb.css','public/editor-v2/tests/selection-breadcrumb.test.js','tests/browser/editor-selection-breadcrumb.test.js','public/editor-v2/index.html','public/editor-v2/editor-refresh.css','public/editor-v2/command-palette.css','public/editor-v2/app.js','public/editor-v2/ui/action-catalog.js','public/editor-v2/ui/action-icons.js','public/editor-v2/ui/command-palette.js','public/editor-v2/ui/action-help.js','tests/browser/editor-action-help.test.js','tests/browser/editor-layout.test.js','tests/editor-action-catalog.test.js','tests/editor-public-asset-cache-bust.test.js'],
 'WEB-020':['src/core/forms-contract.ts','src/core/forms-upload-policy.ts','src/core/forms-upload-schema.ts','src/core/forms-retention.ts','src/routes/admin/forms.ts','src/routes/admin/form-uploads.ts','src/routes/public/forms.ts','src/routes/public/form-uploads.ts','public/assets/page-renderer.js','public/visual-page.html','public/admin-forms.html','public/assets/admin-forms.js','public/editor-v2/ui/forms-inspector.js','scripts/pending/0032_forms_service.sql','scripts/pending/0033_forms_submission_uploads.sql','scripts/d1/manual-migrations.json','scripts/d1/review-only-candidates.json','tests/review/prepare-0033-release.mjs','tests/forms-contract.test.js','tests/forms-routes.test.js','tests/forms-retention.test.js','tests/forms-public-uploads.test.js','tests/forms-upload-admin.test.js','tests/forms-upload-policy.test.js','tests/forms-upload-migration-candidate.test.js','tests/forms-upload-migration-release.test.js','tests/web013-manual-migration-chain.test.js','tests/web013-live-activation-contract.test.js','tests/browser/editor-form-public-page.test.js','tests/browser/editor-forms-inspector.test.js','tests/browser/editor-forms-uploads.test.js','tests/browser/editor-forms-publication-flow.test.js','tests/browser/admin-forms-inbox.test.js'],
 'EDT-016':['public/editor-v2/core/hierarchy-limits.js','public/editor-v2/core/hierarchy-limits.d.ts','public/editor-v2/core/schema.js','public/editor-v2/core/validation.js','public/editor-v2/app.js','public/editor-v2/core/state.js','public/editor-v2/core/commands.js','public/editor-v2/core/editor-templates.js','public/editor-v2/core/design-system/template-catalog.js','src/core/editor-validation.ts','src/routes/admin/editor.ts','src/routes/admin/pages.ts','public/editor-v2/tests/core.test.js','tests/f0-3-route-integration.test.js','tests/editor-public-asset-cache-bust.test.js'],
 'EDT-038':['public/editor-v2/core/node-clipboard.js','public/editor-v2/core/commands.js','public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/editor-refresh.css'],
 'RES-006':['public/editor-v2/ui/element-content-controls.js','tests/browser/editor-media-picker-pagination.test.js','src/routes/admin/media.ts','public/admin-media.html','public/assets/admin-media.js','public/assets/admin-media-organization.js','public/assets/admin-media-workspace.js','scripts/pending/0030_media_library_organization.sql','tests/media-api.test.js','tests/browser/admin-media-organization.test.js'],
 'EDT-034':['public/editor-v2/core/canvas-engine.js','public/editor-v2/core/background-asset.js','public/assets/page-renderer.js'],
 'EDT-015':['public/editor-v2/core/element-insertion.js','tests/browser/editor-element-insertion.test.js','public/editor-v2/core/capability-matrix.js','public/editor-v2/core/schema.js','public/editor-v2/ui/palette-preferences.js','public/editor-v2/app.js'],
 'EDT-019':['public/editor-v2/core/authored-content.js','public/editor-v2/element-content.css','public/editor-v2/ui/element-content-controls.js','tests/browser/editor-breadcrumb.test.js','tests/browser/editor-content-system.test.js','public/editor-v2/index.html','public/editor-v2/app.js','public/editor-v2/ui/forms-inspector.js','src/core/forms-contract.ts','tests/forms-contract.test.js','public/editor-v2/editor-refresh.css','public/editor-v2/core/capability-matrix.js','public/editor-v2/core/element-content.js','public/editor-v2/core/publication-recovery.js','public/editor-v2/core/schema.js','public/editor-v2/core/validation.js','public/editor-v2/core/commands.js','public/editor-v2/core/property-registry.js','public/editor-v2/ui/structured-inspector.js','public/editor-v2/tests/element-content.test.js','public/editor-v2/tests/structured-inspector-invalid-content.test.js','public/editor-v2/ui/property-controls.js','src/core/editor-validation.ts','src/core/editor-publication.ts','public/assets/page-renderer.js','public/visual-page.html','tests/editor-public-asset-cache-bust.test.js','tests/browser/editor-structured-content.test.js'],
 'EDT-021':['public/editor-v2/core/property-registry.js','public/editor-v2/core/capability-matrix.js'],
 'EDT-022':['public/editor-v2/core/property-values.js','public/editor-v2/core/legacy-media-source.js','public/editor-v2/core/authored-content.js','public/editor-v2/ui/property-controls.js','public/editor-v2/core/content-profiles.js','public/editor-v2/ui/legacy-media-inspector.js','public/editor-v2/app.js','public/editor-v2/index.html','public/assets/page-renderer.js','public/visual-page.html','src/core/editor-validation.ts','tests/editor-content-profiles.test.js','tests/f0-3-route-integration.test.js','tests/editor-public-asset-cache-bust.test.js','tests/browser/editor-legacy-media-parity.test.js','public/editor-v2/tests/element-content.test.js'],
 'EDT-024':['public/editor-v2/core/layout-presets.js','public/editor-v2/core/property-registry.js','public/editor-v2/core/property-values.js','tests/browser/editor-responsive-layout.test.js','public/editor-v2/core/responsive.js','public/editor-v2/core/commands.js','public/editor-v2/core/canvas-engine.js','public/editor-v2/core/state-styles.js','public/editor-v2/ui/responsive-origin.js','public/editor-v2/ui/responsive-group-reset.js','public/editor-v2/app.js','public/editor-v2/index.html','tests/browser/editor-inspector-breakpoint-lifecycle.test.js','public/editor-v2/tests/core.test.js','tests/editor-public-asset-cache-bust.test.js'],
 'EDT-043':['public/editor-v2/core/richtext-engine.js','public/editor-v2/core/richtext-import.js','public/editor-v2/core/richtext-links.js','public/editor-v2/app.js'],
 'EDT-039':['public/editor-v2/core/page-interactions.js','public/editor-v2/core/authored-content.js','public/editor-v2/core/schema.js','public/editor-v2/ui/page-interaction-controls.js','public/editor-v2/app.js','public/assets/page-renderer.js'],
 'EDT-040':['public/editor-v2/core/motion-style.js','public/editor-v2/core/motion-capabilities.js','public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/motion-audit.js','public/editor-v2/core/property-registry.js','public/editor-v2/core/canvas-engine.js','public/editor-v2/core/capability-matrix.js','public/editor-v2/core/inspector-style-contract.js','public/editor-v2/core/state-styles.js','public/editor-v2/editor-motion.css','public/editor-v2/index.html','public/editor-v2/app.js','public/assets/page-renderer.js','public/visual-page.html'],
 'EDT-041':['public/editor-v2/core/design-system/template-catalog.js','public/editor-v2/core/editor-templates.js','public/editor-v2/core/sanci-native-templates.js','public/editor-v2/tests/editor-templates.test.js','public/editor-v2/editor-templates.css','public/editor-v2/index.html','public/editor-v2/app.js','tests/browser/editor-template-start.test.js'],
 'EDT-042':['public/editor-v2/diagnostics.js','public/editor-v2/editor.css','public/editor-v2/tests/diagnostics.test.js','public/editor-v2/app.js','public/editor-v2/index.html','tests/browser/editor-diagnostics-redaction.test.js','tests/browser/editor-page-load-recovery.test.js'],
 'EDT-044':['src/routes/admin/editor-preferences.ts','src/index.ts','migrations/0002_editor_platform.sql','public/editor-v2/ui/palette-preferences.js','public/editor-v2/ui/workspace-preference-storage.js','public/editor-v2/ui/workspace-appearance.js','public/editor-v2/ui/shell.js','public/editor-v2/app.js','public/editor-v2/index.html','tests/editor-preferences-route.test.js','tests/browser/editor-element-insertion.test.js','tests/editor-palette-preferences.test.js','tests/browser/editor-workspace-appearance.test.js'],
 'RES-011':['public/editor-v2/core/icon-options.js','public/editor-v2/ui/basic-content-inspector.js'],
 'RES-012':['src/core/sanitize-svg.ts','src/routes/admin/media.ts','tests/svg-sanitizer.test.js','tests/media-api.test.js'],
 'RES-013':['public/editor-v2/core/font-registry.js','public/editor-v2/core/property-values.js','public/editor-v2/core/property-registry.js','public/editor-v2/core/schema.js','public/editor-v2/core/canvas-engine.js','public/editor-v2/creator-widgets.css','public/assets/page-renderer.js','public/assets/sanci-v3/type/type.css','public/assets/sanci-v3/type/inter-latin.woff2','public/assets/sanci-v3/type/inter-latin-ext.woff2','public/assets/sanci-v3/type/bricolage-latin.woff2','public/assets/sanci-v3/type/bricolage-latin-ext.woff2','public/assets/sanci-v3/type/caveat-latin.woff2','public/assets/sanci-v3/type/caveat-latin-ext.woff2','public/assets/sanci-v3/type/notices/inter-OFL.txt','public/assets/sanci-v3/type/notices/bricolagegrotesque-OFL.txt','public/assets/sanci-v3/type/notices/caveat-OFL.txt','public/editor-v2/index.html','public/visual-page.html','public/editor-v2/tests/font-registry.test.js','tests/browser/editor-inspector-partial-types.test.js','tests/browser/editor-inspector-typography-partial-types.test.js','tests/editor-public-asset-cache-bust.test.js'],
 'DSN-007':['public/editor-v2/core/property-values.js','public/editor-v2/ui/property-controls.js'],
 'SEC-001':['src/routes/auth/login.ts','src/routes/auth/logout.ts','src/core/auth/session.ts'],
 'SEC-003':['src/index.ts','src/core/site-domain.ts','src/core/auth/site-access.ts'],
 'SEC-005':['src/core/editor-validation.ts','public/editor-v2/core/richtext-links.js','public/editor-v2/core/creator-embed.js'],
 'SEC-006':['src/core/page-redirects.ts','public/editor-v2/core/richtext-links.js'],
}
# 2026-12-02 authored-widget slices: partial source only; neither a dynamic
# integration nor complete element/visitor-search acceptance is certified.
EXACT_SOURCES['EDT-015'] += [
 'public/editor-v2/core/authored-content.js','public/editor-v2/core/authored-navigation.js',
 'public/editor-v2/core/authored-modal.js','public/editor-v2/core/authored-provider-content.js',
 'public/editor-v2/core/authored-creator-widgets.js','public/editor-v2/core/publication-recovery.js',
 'public/editor-v2/core/commands.js','src/core/editor-validation.ts',
 'public/editor-v2/navigation-content.css','public/editor-v2/modal-content.css','public/editor-v2/creator-widgets.css'
]
EXACT_SOURCES['EDT-018'] = SOURCES['EDT'] + [
 'public/editor-v2/core/authored-content.js','public/editor-v2/core/creator-embed.js',
 'public/editor-v2/core/authored-provider-content.js','public/editor-v2/core/authored-creator-widgets.js',
 'src/routes/admin/media.ts'
]
EXACT_SOURCES['EDT-018'] += [
 'public/editor-v2/ui/creator-embed-inspector.js',
 'public/editor-v2/tests/authored-provider-content.test.js',
 'public/editor-v2/tests/core.test.js',
 'tests/browser/editor-provider-content.test.js',
 'tests/editor-public-asset-cache-bust.test.js'
]
EXACT_SOURCES['EDT-019'] += ['public/editor-v2/core/authored-modal.js','public/editor-v2/modal-content.css']
EXACT_SOURCES['WEB-029'] = ['src/routes/public/pages.ts','public/editor-v2/core/authored-navigation.js',
 'public/editor-v2/core/authored-content.js','public/assets/page-renderer.js','public/editor-v2/navigation-content.css']
EXACT_SOURCES['WEB-032'] = SOURCES['WEB'] + [
 'src/core/editor-validation.ts','public/editor-v2/core/creator-embed.js',
 'public/editor-v2/core/authored-provider-content.js','public/editor-v2/core/authored-creator-widgets.js',
 'public/editor-v2/core/authored-modal.js','public/assets/page-renderer.js'
]
EXACT_SOURCES['SEC-005'] += ['public/editor-v2/core/authored-provider-content.js','public/editor-v2/core/authored-creator-widgets.js','src/routes/admin/media.ts']
# Advanced editor slices: versioned detached sections, canonical form styling,
# and typed Twitch public reads are source-level partials, not master sync or
# general dynamic-binding certification.
PARTIAL['DSN'] += [10, 11, 12, 14, 15]
PARTIAL['DYN'] += [2]
BLOCK_SOURCES = ['public/editor-v2/core/design-system/block-catalog.js','public/editor-v2/core/editor-blocks.js','public/editor-v2/core/commands.js','public/editor-v2/core/capability-matrix.js','public/editor-v2/app.js','public/assets/page-renderer.js']
FORM_APPEARANCE_SOURCES = ['public/editor-v2/core/form-appearance.js','public/editor-v2/ui/form-appearance-inspector.js','public/editor-v2/form-appearance.css','public/editor-v2/ui/forms-inspector.js','src/core/forms-contract.ts','public/editor-v2/app.js','public/assets/page-renderer.js']
LIVE_SOURCES = ['src/core/creator-live.ts','src/routes/public/creator-live.ts','src/index.ts','public/editor-v2/core/authored-live-content.js','public/editor-v2/live-content.css','public/assets/page-renderer.js','public/editor-v2/core/authored-content.js']
COMPONENT_REGISTRY_SOURCES = ['public/editor-v2/core/component-instances.js','public/editor-v2/ui/component-library.js','public/editor-v2/component-library.css','src/routes/admin/editor-components.ts','src/routes/public/pages.ts','scripts/pending/0034_editor_components_site_registry.sql','scripts/d1/manual-migrations.json','src/index.ts']
for requirement in ['DSN-010','DSN-011','DSN-012','DSN-014','DSN-015']:
    EXACT_SOURCES[requirement] = BLOCK_SOURCES + COMPONENT_REGISTRY_SOURCES
EXACT_SOURCES['EDT-015'] += BLOCK_SOURCES + COMPONENT_REGISTRY_SOURCES + ['public/editor-v2/ui/forms-inspector.js']
EXACT_SOURCES['EDT-019'] += FORM_APPEARANCE_SOURCES
EXACT_SOURCES['WEB-020'] += FORM_APPEARANCE_SOURCES
EXACT_SOURCES['EDT-020'] = SOURCES['EDT'] + LIVE_SOURCES
EXACT_SOURCES['EDT-013'] = SOURCES['EDT'] + ['tests/browser/editor-selection-draft-guard.test.js']
for requirement in ['DYN-002','DYN-005','DYN-006','DYN-007']:
    EXACT_SOURCES[requirement] = list(dict.fromkeys(SOURCES['DYN'] + LIVE_SOURCES))
EXACT_TESTS = {
 'WEB-029':['tests/public-page-catalog.test.js','public/editor-v2/tests/authored-navigation.test.js','tests/browser/editor-authored-navigation.test.js'],

 'EDT-010':['public/editor-v2/tests/canvas-alignment.test.js','tests/browser/editor-canvas-alignment.test.js','tests/browser/editor-canvas-keyboard-move.test.js'],
 'EDT-035':['tests/browser/editor-layout.test.js'],
 'EDT-036':['tests/editor-workspace-appearance.test.js','tests/editor-preferences-route.test.js','tests/editor-public-asset-cache-bust.test.js','tests/browser/editor-workspace-appearance.test.js'],
 'EDT-037':['public/editor-v2/tests/selection-breadcrumb.test.js','tests/browser/editor-selection-breadcrumb.test.js','tests/browser/editor-action-help.test.js','tests/browser/editor-layout.test.js','tests/editor-action-catalog.test.js','tests/editor-public-asset-cache-bust.test.js'],
 'WEB-020':['tests/forms-contract.test.js','tests/forms-routes.test.js','tests/forms-retention.test.js','tests/forms-public-uploads.test.js','tests/forms-upload-admin.test.js','tests/forms-upload-policy.test.js','tests/forms-upload-migration-candidate.test.js','tests/browser/editor-form-public-page.test.js','tests/browser/editor-forms-inspector.test.js','tests/browser/editor-forms-uploads.test.js','tests/browser/editor-forms-publication-flow.test.js','tests/browser/admin-forms-inbox.test.js'],
 'EDT-042':['tests/browser/editor-diagnostics-redaction.test.js','tests/browser/editor-page-load-recovery.test.js'],
}
BLOCK_TESTS = ['public/editor-v2/tests/editor-blocks.test.js','tests/browser/editor-blocks.test.js','tests/browser/editor-streamer-templates.test.js','tests/browser/editor-component-library.test.js','public/editor-v2/tests/component-library-ui.test.js','public/editor-v2/tests/component-instances.test.js','tests/editor-components-migration.test.js','tests/editor-components-routes.test.js','tests/web013-tenant-preview.test.js','tests/web013-manual-migration-chain.test.js']
FORM_TESTS = ['tests/forms-palette-contract.test.js','tests/forms-routes.test.js','public/editor-v2/tests/form-appearance.test.js','tests/browser/editor-form-field-palette.test.js','tests/browser/editor-form-appearance.test.js']
LIVE_TESTS = ['tests/creator-live-route.test.js','public/editor-v2/tests/authored-live-content.test.js','tests/browser/editor-live-content.test.js','tests/browser/editor-visitor-mode.test.js']
for requirement in ['DSN-010','DSN-011','DSN-012','DSN-014','DSN-015','EDT-015']:
    EXACT_TESTS[requirement] = BLOCK_TESTS + (['tests/browser/editor-element-insertion.test.js','tests/editor-palette-capability.test.js','public/editor-v2/tests/authored-widget-contract.test.js','tests/browser/editor-form-field-palette.test.js'] if requirement == 'EDT-015' else [])
EXACT_TESTS['WEB-020'] += FORM_TESTS
EXACT_TESTS['EDT-019'] = FORM_TESTS + ['tests/browser/editor-structured-content.test.js','tests/browser/editor-modal.test.js','public/editor-v2/tests/element-content.test.js','public/editor-v2/tests/tooltip-interactions.test.js','tests/browser/editor-content-system.test.js']
EXACT_SOURCES['EDT-019'] += ['public/editor-v2/core/table-tsv.js','public/editor-v2/editor-refresh.css']
EXACT_TESTS['EDT-013'] = ['tests/browser/editor-selection-draft-guard.test.js','tests/browser/editor-selection-breadcrumb.test.js','tests/browser/editor-inspector-richtext-controls.test.js']
for requirement in ['EDT-020','DYN-002','DYN-005','DYN-006','DYN-007']:
    EXACT_TESTS[requirement] = LIVE_TESTS + ['public/editor-v2/tests/schedule-source.test.js']
# 2026-12-03 scoped component/viewport/owner-source improvements; source only, not a PASS claim.
EXACT_SOURCES['EDT-019'] += ['public/editor-v2/core/element-content.js','public/editor-v2/ui/structured-inspector.js','public/editor-v2/core/form-field-validation.js','public/editor-v2/core/canvas-interaction-state.js']
EXACT_SOURCES['WEB-020'] += ['public/editor-v2/core/form-field-validation.js']
EXACT_SOURCES['EDT-020'] += ['public/editor-v2/core/domain-source.js','public/editor-v2/core/schedule-preview.js','public/editor-v2/schedule-preview.css']
EXACT_SOURCES['EDT-021'] += ['public/editor-v2/core/commands.js','public/editor-v2/core/inspector-style-contract.js','public/editor-v2/core/property-values.js']
EXACT_SOURCES['EDT-025'] = SOURCES['EDT'] + ['public/editor-v2/core/viewport-width.js','public/editor-v2/core/canvas-interaction-state.js','public/assets/page-renderer.js','src/routes/admin/editor-preferences.ts']
EXACT_SOURCES['EDT-026'] = SOURCES['EDT'] + ['public/editor-v2/core/viewport-width.js','public/editor-v2/core/canvas-interaction-state.js','public/assets/page-renderer.js']
EXACT_TESTS['EDT-020'] += ['tests/browser/editor-domain-sources.test.js']
EXACT_TESTS['EDT-021'] = ['public/editor-v2/tests/viewport-size.test.js','public/editor-v2/tests/capability-contract.test.js','public/editor-v2/tests/style-snapshot.test.js']
EXACT_TESTS['EDT-025'] = ['public/editor-v2/tests/viewport-size.test.js','tests/editor-preferences-route.test.js','tests/browser/editor-responsive-layout.test.js','tests/browser/editor-layout.test.js']
EXACT_TESTS['EDT-026'] = ['tests/browser/editor-responsive-layout.test.js','tests/browser/editor-form-public-page.test.js','tests/browser/editor-structured-content.test.js']
# 2026-12-03 save/recovery, revision-bound preview and workspace controls.
SAVE_SOURCES = ['public/editor-v2/app.js','public/editor-v2/core/state.js','public/editor-v2/core/persistence-recovery.js','public/editor-v2/index.html','src/routes/admin/editor.ts','src/routes/admin/pages.ts','src/core/editor-validation.ts','src/core/editor-publication.ts']
SAVE_TESTS = ['public/editor-v2/tests/persistence-recovery.test.js','tests/browser/editor-save-recovery.test.js','tests/f0-3-route-integration.test.js','tests/editor-sqlite-concurrency.test.js','tests/f0-3-sqlite-parallel-publish.test.js']
for requirement in ['EDT-027','EDT-028','EDT-029','EDT-030','EDT-031','EDT-033']:
    EXACT_SOURCES[requirement] = SOURCES['EDT'] + SAVE_SOURCES
    EXACT_TESTS[requirement] = SAVE_TESTS
EXACT_SOURCES['EDT-032'] = SOURCES['EDT'] + ['src/core/draft-preview.ts','src/index.ts','src/routes/public/pages.ts','src/routes/public/presentation.ts','public/assets/page-renderer.js']
EXACT_TESTS['EDT-032'] = ['tests/web013-tenant-preview.test.js','tests/web013-runtime.test.js','tests/site-presentation.test.js','tests/browser/editor-draft-preview-binding.test.js']
EXACT_SOURCES['EDT-034'] += ['public/editor-v2/core/authored-content.js','public/editor-v2/core/page-interactions.js','public/editor-v2/core/viewport-width.js']
EXACT_TESTS['EDT-034'] = ['tests/browser/editor-responsive-runtime.test.js','tests/browser/editor-draft-preview-binding.test.js','tests/browser/editor-responsive-layout.test.js']
for requirement in ['EDT-035','EDT-036','EDT-037']:
    EXACT_SOURCES[requirement] += ['public/editor-v2/ui/shell.js','public/editor-v2/mobile-workspace.css']
    EXACT_TESTS[requirement] += ['tests/browser/editor-mobile-workspace-focus.test.js']
EXACT_TESTS['EDT-038'] = ['public/editor-v2/tests/clipboard-selection.test.js','tests/browser/editor-node-clipboard.test.js']
EXACT_TESTS['EDT-039'] = ['public/editor-v2/tests/page-interactions.test.js','tests/browser/editor-page-interactions.test.js','tests/browser/editor-responsive-runtime.test.js']
EXACT_TESTS['EDT-040'] = ['public/editor-v2/tests/motion.test.js','public/editor-v2/tests/capability-contract.test.js','tests/browser/editor-motion.test.js','tests/browser/editor-motion-keyframes.test.js','tests/browser/editor-responsive-runtime.test.js','tests/editor-motion-state-validation.test.js','tests/editor-public-asset-cache-bust.test.js']
EXACT_SOURCES.setdefault('EDT-041',[]).extend(['public/editor-v2/core/editor-templates.js','public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/editor-templates.css','src/routes/admin/editor-templates.ts','src/core/auth/tenant-mutation-fence.ts','src/index.ts','scripts/pending/0066_editor_site_template_library.sql','scripts/d1/review-only-candidates.json','scripts/web013-migration-safety-gate.mjs'])
EXACT_SOURCES['EDT-041'] += ['public/editor-v2/core/component-instances.js','public/editor-v2/core/component-instances.d.ts','public/editor-v2/ui/template-preferences.js','src/routes/admin/editor-preferences.ts']
EXACT_TESTS['EDT-041'] = ['public/editor-v2/tests/editor-templates.test.js','tests/browser/editor-template-start.test.js','tests/editor-templates-routes.test.js','tests/editor-templates-migration.test.js','tests/editor-public-asset-cache-bust.test.js','tests/integrations-admin-contract.test.js','tests/f0-3-route-integration.test.js']
EXACT_TESTS['EDT-041'] += ['tests/editor-template-preferences.test.js','tests/editor-preferences-route.test.js']
EXACT_SOURCES['EDT-042'] += SAVE_SOURCES
EXACT_TESTS['EDT-042'] += SAVE_TESTS
EXACT_TESTS['EDT-043'] = ['public/editor-v2/tests/inspector-richtext.test.js','tests/browser/editor-inspector-richtext-controls.test.js','tests/browser/editor-richtext-nested-paste.test.js','tests/browser/editor-richtext-hardbreak-clipboard.test.js','tests/browser/editor-richtext-save-publish.test.js']
EXACT_SOURCES['EDT-044'] += ['public/editor-v2/core/viewport-width.js','public/editor-v2/core/viewport-width.d.ts']
EXACT_TESTS['EDT-044'] = ['tests/editor-preferences-route.test.js','tests/browser/editor-workspace-appearance.test.js','public/editor-v2/tests/viewport-size.test.js']
# 2026-12-03 follow-up: transactional history, geometry, recovery, effects,
# reusable component archive/restore, anchor interaction and native Rich Text tables.
ADDITIVE_EDITOR_TESTS = set()
def add_editor_scope(requirements, sources, tests):
    for requirement in requirements:
        EXACT_SOURCES.setdefault(requirement, list(SOURCES['EDT'])).extend(sources)
        if requirement not in EXACT_TESTS:
            ADDITIVE_EDITOR_TESTS.add(requirement)
        EXACT_TESTS.setdefault(requirement, ['public/editor-v2/tests/core.test.js']).extend(tests)
add_editor_scope(['EDT-001','EDT-002','EDT-003','EDT-004','EDT-005','EDT-006'],
    ['public/editor-v2/core/commands.js','public/editor-v2/core/state.js'],
    ['public/editor-v2/tests/command-history-regression.test.js'])
add_editor_scope(['EDT-006'],
    ['public/editor-v2/ui/canvas-marquee.js','public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/editor-refresh.css'],
    ['tests/browser/editor-canvas-marquee.test.js','tests/browser/editor-canvas-multi-drag.test.js'])
add_editor_scope(['EDT-001','EDT-002'],
    ['src/core/page-model.ts'],
    ['tests/web013-tenant-pages-editor.test.js'])
add_editor_scope(['EDT-007','EDT-008','EDT-009','EDT-010','EDT-037'],
    ['public/editor-v2/core/canvas-resize-geometry.js','public/editor-v2/core/canvas-alignment.js','public/editor-v2/app.js','public/editor-v2/index.html'],
    ['public/editor-v2/tests/canvas-alignment.test.js','tests/browser/editor-canvas-resize-geometry.test.js','tests/browser/editor-canvas-keyboard-move.test.js'])
# 2026-12-08 hierarchy admission and saved-library mutation isolation; scoped source, not acceptance.
add_editor_scope(['EDT-011','EDT-012'],
    ['public/editor-v2/core/layer-drop.js','public/editor-v2/core/layer-search.js','public/editor-v2/core/layer-isolation.js','public/editor-v2/core/commands.js'],
    ['public/editor-v2/tests/layer-drop.test.js','public/editor-v2/tests/layer-search.test.js','public/editor-v2/tests/layer-isolation.test.js','tests/browser/editor-element-insertion.test.js','tests/browser/editor-layer-tree-persistence.test.js'])
# 2026-12-20 current-page Page Action and same-page anchor usage inventory.
add_editor_scope(['EDT-011','WEB-011'],
    ['public/editor-v2/core/page-reference-usages.js'],
    ['public/editor-v2/tests/core.test.js','tests/browser/editor-page-interactions.test.js'])
# 2026-12-29 isolated expiring single-page Creator QA capacity lease.
add_editor_scope(['EDT-011','WEB-011','QA-005'],
    ['src/core/creator-page-capacity.ts','src/routes/auth/creator-workspace.ts','src/routes/admin/pages.ts','public/editor-v2/app.js','public/editor-v2/index.html'],
    ['tests/browser/creator-editor-page-lifecycle-regression.test.mjs','tests/web013-tenant-pages-editor.test.js'])
# 2026-12-21 published snapshot route dependency preview and tenant endpoint.
add_editor_scope(['EDT-011','WEB-011'],
    ['public/editor-v2/core/page-reference-usages.js','public/editor-v2/core/page-reference-usages.d.ts','public/editor-v2/app.js','src/routes/admin/pages.ts','src/routes/auth/creator-workspace.ts'],
    ['public/editor-v2/tests/core.test.js','tests/web013-tenant-pages-editor.test.js','tests/browser/creator-workspace.test.mjs'])
add_editor_scope(['EDT-015','EDT-038','DSN-010','DSN-011'],
    ['src/routes/admin/editor-components.ts','src/core/auth/tenant-mutation-fence.ts'],
    ['tests/editor-components-routes.test.js'])
add_editor_scope(['EDT-015'],
    ['src/routes/admin/editor-components.ts','public/editor-v2/ui/component-library.js','public/editor-v2/component-library.css'],
    ['tests/editor-components-routes.test.js','tests/browser/editor-component-library.test.js'])
add_editor_scope(['EDT-021','EDT-022','EDT-023','EDT-024','EDT-034'],
    ['public/editor-v2/core/background-gradient.js','public/editor-v2/core/property-values.js','public/editor-v2/core/background-asset.js','public/editor-v2/core/style-snapshot.js','public/editor-v2/ui/property-controls.js'],
    ['public/editor-v2/tests/visual-effects.test.js','tests/browser/editor-custom-visual-effects.test.js'])
add_editor_scope(['EDT-027','EDT-029','EDT-030','EDT-031','EDT-042'],
    ['public/editor-v2/core/local-draft-recovery.js','public/editor-v2/app.js','src/routes/admin/editor.ts'],
    ['public/editor-v2/tests/local-draft-recovery.test.js','tests/browser/editor-local-draft-recovery.test.js','tests/f0-3-route-integration.test.js'])
add_editor_scope(['EDT-019','EDT-033'],
    ['src/core/editor-publication.ts','src/routes/admin/editor.ts','src/routes/admin/pages.ts'],
    ['tests/f0-3-route-integration.test.js'])
# Editor session and role commit-time fencing; narrow existing lifecycle IDs.
add_editor_scope(['EDT-027','EDT-029','EDT-030','EDT-031','EDT-033'],
    ['src/core/auth/require-auth.ts','src/core/auth/session.ts','src/core/auth/tenant-mutation-fence.ts','src/core/auth/site-access.ts','src/routes/admin/editor.ts'],
    ['tests/web013-tenant-pages-editor.test.js'])
add_editor_scope(['EDT-039','EDT-040'],
    ['public/editor-v2/core/page-interactions.js','public/editor-v2/core/authored-content.js','public/editor-v2/ui/page-interaction-controls.js','public/editor-v2/editor-motion.css'],
    ['tests/browser/editor-page-anchor.test.js'])
add_editor_scope(['EDT-043'],
    ['public/editor-v2/core/richtext-table-grid.js','public/editor-v2/core/richtext-table-operations.js','src/core/editor-validation.ts','public/assets/page-renderer.js'],
    ['public/editor-v2/tests/richtext-tables.test.js','tests/editor-richtext-table-validation.test.js','tests/browser/editor-richtext-table-operations.test.js'])
# Keep the new social-provider implementation visible in the existing
# integration requirements without upgrading their status to acceptance PASS.
for requirement in ['INT-003','INT-004','INT-005','INT-006','INT-007','INT-012','INT-013','INT-014','INT-019','INT-020']:
    EXACT_SOURCES[requirement] = list(dict.fromkeys(SOURCES['INT'] + SOCIAL_INTEGRATION_SOURCES))
    EXACT_TESTS[requirement] = SOCIAL_INTEGRATION_TESTS
# First tenant boundary: evidence of staged source, not a SaaS acceptance certificate.
EXACT_SOURCES['WEB-013'] = SOURCES['WEB'] + ['src/core/site-domain.ts','src/core/tenant-admin-boundary.ts','src/core/auth/require-auth.ts','src/core/auth/session.ts','src/core/auth/site-access.ts','src/core/auth/auth-route-context.ts','src/core/auth/admin-tenant-gate.ts','src/core/auth/tenant-mutation-fence.ts','src/routes/auth/login.ts','src/routes/auth/logout.ts','src/routes/auth/session.ts','src/routes/admin/settings.ts','src/routes/admin/schedule.ts','src/routes/admin/schedule-media.ts','src/routes/admin/link-report.ts','public/admin-tenant-home.html','public/assets/admin-tenant-home.js','public/assets/admin-tenant-home.css','public/assets/site.js','public/assets/page-renderer.js','public/editor-v2/core/editor-templates.js']
EXACT_TESTS['WEB-013'] = ['tests/web013-runtime.test.js','tests/web013-site-membership.test.js','tests/web013-site-scoped-settings.test.js','tests/web013-admin-tenant-gate.test.js','tests/web013-tenant-auth-lifecycle.test.mjs','tests/web013-tenant-native-d1.test.mjs','tests/web013-tenant-admin-stage.test.js','tests/web013-tenant-pages-editor.test.js','tests/web013-tenant-navigation.test.js','tests/web013-tenant-preview.test.js','tests/browser/web013-tenant-public-brand.test.js','tests/browser/web013-tenant-admin-ui.test.js','tests/schedule-sync-tenant-fence.test.js']
# INT-011 owns live channel-management and stream markers; INT-012 owns VOD and clip metadata/actions.
EXACT_SOURCES['INT-011'] = list(dict.fromkeys(SOURCES['INT'] + SOCIAL_INTEGRATION_SOURCES + ['src/core/twitch-channel-grant-renewal.ts']))
EXACT_TESTS['INT-011'] = SOCIAL_INTEGRATION_TESTS
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-webhook-routing.ts','src/core/chatbot-private-execution-fence.ts','src/core/tenant-admin-boundary.ts']

# 2026-12-06 expanded owner-facing Helix adapters. Source references are not
# catalog-wide acceptance; EventSub and provider account eligibility stay OPEN.
EXACT_SOURCES['INT-011'] += [
    'src/core/twitch-account-tools.ts','src/core/twitch-channel-policy.ts',
    'src/core/twitch-chat-actions.ts','src/core/twitch-discovery.ts',
    'src/core/twitch-extra-scopes.ts','src/core/twitch-guest-star.ts',
    'src/core/twitch-moderation-extra.ts','src/core/twitch-user-extras.ts',
    'src/routes/integrations/twitch-extra.ts']
EXACT_TESTS['INT-011'] = list(dict.fromkeys(EXACT_TESTS['INT-011'] + [
    'tests/twitch-account-tools.test.js','tests/twitch-channel-policy.test.js',
    'tests/twitch-chat-actions.test.js','tests/twitch-discovery.test.js',
    'tests/twitch-guest-star.test.js','tests/twitch-moderation-extra.test.js',
    'tests/twitch-user-extras.test.js','tests/twitch-extra-route.test.js',
    'tests/browser/admin-integrations.test.js']))
# Chatbot foundation: source availability rather than live feature acceptance.
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-commands.ts','src/core/chatbot-timers.ts','src/core/chatbot-moderation.ts','src/core/chatbot-flows.ts','src/core/chatbot-workspace.ts','src/core/chatbot-runtime.ts','src/core/chatbot-tenant-context.ts','src/core/twitch-chatbot-sender.ts','src/core/twitch-chatbot-eventsub.ts','src/core/twitch-chatbot-oauth.ts','src/routes/admin/chatbot.ts','src/routes/integrations/twitch-chatbot.ts','public/admin-chatbot.html','public/admin-chatbot.js','public/admin-chatbot.css','scripts/pending/0043_chatbot_foundation.sql']
EXACT_TESTS['INT-011'] += ['tests/chatbot-commands.test.js','tests/chatbot-timers.test.js','tests/chatbot-moderation.test.js','tests/chatbot-flows.test.js','tests/chatbot-workspace.test.js','tests/twitch-chatbot-transport.test.js','tests/twitch-chatbot-oauth.test.js']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-timer-runtime.ts','src/core/chatbot-moderation-runtime.ts','src/core/chatbot-loyalty.ts','src/core/chatbot-flow-runtime.ts','src/core/chatbot-flow-dispatch.ts','src/core/chatbot-community.ts','src/core/chatbot-overlay.ts','public/chatbot-overlay.html','public/chatbot-overlay.js','public/chatbot-overlay.css','scripts/pending/0044_chatbot_automation.sql']
EXACT_TESTS['INT-011'] += ['tests/chatbot-timer-runtime.test.js','tests/chatbot-moderation-runtime.test.js','tests/chatbot-loyalty.test.js','tests/chatbot-flow-runtime.test.js','tests/chatbot-community.test.js','tests/chatbot-overlay.test.js','tests/browser/admin-chatbot.test.js']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-moderation-dispatch.ts','src/core/chatbot-rewards.ts','src/core/chatbot-provider-events.ts','public/admin-chatbot-controls.js','public/admin-chatbot-flow.js','public/admin-chatbot-flow.css','scripts/pending/0045_chatbot_rewards.sql','scripts/pending/0046_chatbot_provider_events.sql']
EXACT_TESTS['INT-011'] += ['tests/chatbot-admin-advanced.test.js','tests/chatbot-moderation-dispatch.test.js','tests/chatbot-rewards.test.js','tests/chatbot-provider-events.test.js','tests/browser/admin-chatbot-flow.test.js']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-ingress.ts', 'src/core/chatbot-viewer-rewards.ts', 'src/core/chatbot-health.ts', 'src/core/community-participation.ts', 'src/core/community-twitch-bridge.ts', 'src/routes/admin/community-participation.ts', 'public/admin-community.html', 'public/assets/admin-community.js', 'public/assets/sanci-v3/community-participation.js', 'public/admin-chatbot-enhancements.js', 'public/admin-chatbot-health.js', 'scripts/pending/0041_community_participation.sql', 'scripts/pending/0047_community_chatbot.sql', 'scripts/pending/0049_chatbot_overlay_alerts.sql', 'scripts/pending/0050_chatbot_chat_inbox.sql']
EXACT_TESTS['INT-011'] += ['tests/chatbot-ingress.test.js', 'tests/chatbot-viewer-rewards.test.js', 'tests/chatbot-health.test.js', 'tests/browser/chatbot-overlay.test.js', 'tests/community-participation.test.js', 'tests/community-participation-worker.test.mjs', 'tests/browser/admin-community.test.js']
EXACT_SOURCES['INT-011'] += ['public/admin-stream-workspace.css','scripts/pending/0051_chatbot_provider_redemptions.sql']
EXACT_SOURCES['INT-011'] += ['public/admin-chatbot-import.js','src/core/chatbot-keywords.ts','src/core/chatbot-stream-context.ts','src/core/twitch-automod-review.ts','src/core/twitch-automod-review-eventsub.ts','src/routes/integrations/twitch-automod-review.ts','scripts/pending/0052_twitch_automod_review.sql','scripts/pending/0053_chatbot_provider_aggregates.sql']
EXACT_TESTS['INT-011'] += ['tests/chatbot-command-import.test.js','tests/chatbot-command-context.test.js','tests/chatbot-keywords.test.js','tests/twitch-automod-review.test.js']
EXACT_TESTS['INT-011'] += ['tests/twitch-extension-discovery-route.test.js']
# Managed moderator onboarding: scoped source mapping, not provider acceptance.
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-registration-recovery.ts','scripts/pending/0060_twitch_managed_registration_recovery.sql']
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-moderator.ts','src/core/twitch-managed-bot-registration-preflight.ts','src/routes/admin/managed-bot-moderator.ts','public/admin-managed-bot-registration.js']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-moderator.test.mjs','tests/twitch-managed-bot-registration-preflight.test.mjs','tests/browser/chatbot-managed-registration.test.mjs','tests/browser/twitch-permission-picker.test.mjs']

# Managed-first readiness, server-side compatibility, confirmed count, actionable Twitch directory.
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-command-activation.ts','src/core/twitch-managed-bot-command-runtime.ts','src/routes/admin/managed-bot-command-runtime.ts','public/admin-integrations.js','public/admin-integrations.css','public/admin-integrations.html']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-command-activation.test.mjs','tests/twitch-managed-bot-command-runtime.test.mjs','tests/twitch-managed-bot-command-runtime-route.test.mjs','tests/browser/chatbot-studio-onboarding.test.mjs','tests/browser/chatbot-managed-command-runtime.test.mjs']


# 2026-12-07 managed static FAQ, stream-aware scheduled replies and Twitch chat catalog.
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-keyword-replies.ts','src/core/twitch-managed-bot-timer-capability.ts','src/core/twitch-managed-bot-timer-runtime.ts','src/core/twitch-managed-bot-timer-store.ts','src/routes/integrations/twitch-extra.ts','scripts/pending/0059_twitch_managed_chatbot_timers.sql']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-timer-capability.test.mjs','tests/twitch-managed-bot-timer-runtime.test.mjs','tests/twitch-managed-bot-timer-store.test.mjs','tests/twitch-extra-route.test.js','tests/browser/chatbot-managed-timer-runtime.test.mjs','tests/browser/chatbot-studio-flow-quickstart.test.mjs','tests/browser/twitch-content-library.test.mjs']


# Managed moderation observation, bounded OAuth renewal and public discovery.
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-moderation-observer.ts','src/core/twitch-oauth.ts','src/core/twitch-discovery.ts','src/core/twitch-managed-bot-keyword-replies.ts']
EXACT_TESTS['INT-011'] += ['tests/twitch-oauth-lifecycle.test.mjs','tests/twitch-discovery.test.js','tests/browser/twitch-permission-picker.test.mjs','tests/browser/twitch-content-library.test.mjs']


# Paired-generation managed registration restoration (immutable, explicit).
EXACT_SOURCES['INT-011'] += ['scripts/pending/0069_twitch_managed_operator_same_epoch_refresh.sql','scripts/pending/0061_twitch_managed_registration_paired_recovery.sql','scripts/pending/0067_twitch_managed_registration_reconnect_recovery.sql','src/core/twitch-managed-bot-registration-recovery.ts','src/core/twitch-managed-bot-registration-service.ts','src/core/twitch-managed-bot-registration-store.ts','src/core/twitch-managed-bot-command-activation.ts']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0068_twitch_managed_global_send_budget.sql','src/core/twitch-managed-bot-tenant-policy.ts','src/core/twitch-managed-bot-tenant-cron.ts','src/core/twitch-managed-bot-webhook-routing.ts','src/core/tenant-admin-boundary.ts','public/admin-tenant-chatbot.html','public/assets/admin-tenant-chatbot.js','public/assets/admin-tenant-chatbot.css']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-global-budget.test.mjs','tests/twitch-managed-bot-tenant-cron.test.mjs','tests/twitch-managed-bot-tenant-workspace.test.mjs','tests/web013-tenant-admin-stage.test.js','tests/browser/chatbot-managed-tenant-workspace.test.mjs']
# Scoped Twitch tenant management; explicit broadcast and native schedule/chat-settings write stages, no tenant rollout acceptance.
EXACT_SOURCES['INT-011'] += ['src/routes/integrations/twitch-eventsub-admin.ts','public/admin-tenant-twitch.html','public/assets/admin-tenant-twitch.js','public/assets/admin-tenant-twitch.css','public/admin-tenant-home.html','public/assets/admin-tenant-home.js','src/core/twitch-tenant-oauth-policy.ts','src/core/twitch-managed-bot-admin-authorization.ts']
EXACT_TESTS['INT-011'] += ['tests/twitch-tenant-management-read.test.mjs','tests/browser/twitch-tenant-management.test.mjs','tests/twitch-tenant-management-write.test.mjs','tests/chatbot-managed-config-history.test.mjs','tests/twitch-tenant-interactive-write.test.mjs','tests/twitch-tenant-moderation-write.test.mjs','tests/twitch-tenant-media-write.test.mjs','tests/twitch-connection-projection.test.mjs','tests/chatbot-managed-points-read.test.mjs','tests/browser/twitch-channel-targets.test.mjs','tests/browser/twitch-channel-points-bulk.test.mjs','tests/browser/twitch-interactions-history.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0064_twitch_managed_chatbot_timer_activity_v2.sql','src/core/twitch-managed-bot-timer-activity.ts','src/core/twitch-managed-bot-moderation-receipts.ts','src/core/twitch-managed-bot-moderation-diagnostics.ts','src/routes/admin/managed-bot-moderation-diagnostics.ts']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-moderation-diagnostics.test.mjs','tests/twitch-managed-bot-migration-candidates.test.mjs','tests/browser/chatbot-studio-command-organization.test.mjs','tests/twitch-eventsub.test.js','tests/twitch-eventsub-admin-route.test.js','tests/twitch-eventsub-webhook.test.js','tests/twitch-account-tools.test.js','tests/twitch-clips.test.js']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-registration-service.test.mjs','tests/twitch-managed-bot-registration-store.test.mjs','tests/twitch-managed-bot-command-activation.test.mjs','tests/twitch-managed-bot-command-runtime.test.mjs','tests/twitch-managed-bot-timer-store.test.mjs','tests/twitch-managed-bot-timer-runtime.test.mjs','tests/twitch-managed-bot-migration-candidates.test.mjs']

# Managed cost command execution, explicit regular IDs and native raid boundary.
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-cost-command-capability.ts']
EXACT_TESTS['INT-011'] += ['tests/chatbot-moderation-regulars.test.js','tests/twitch-tenant-raid-boundary.test.mjs','tests/browser/chatbot-managed-cost-authoring-ui.test.mjs']

# 2026-12-07 managed loyalty + conditional keyword graph + explicit moderator consent.
EXACT_SOURCES['INT-011'] += ['scripts/pending/0065_twitch_managed_chatbot_loyalty.sql','src/core/twitch-managed-bot-loyalty-capability.ts','src/core/twitch-managed-bot-loyalty.ts','src/core/twitch-managed-bot-keyword-flow.ts','src/core/twitch-content-library.ts','src/core/twitch-audience.ts','src/core/twitch-managed-bot-credentials.ts','src/core/twitch-managed-bot-operator-store.ts','src/core/twitch-managed-bot-operator-oauth.ts','src/core/twitch-managed-bot-renewal.ts','src/routes/admin/managed-bot-operator.ts','public/admin-managed-bot-operator.js','public/admin-chatbot-enhancements.js','public/admin-chatbot-flow.js','public/admin-integrations.js']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-keyword-flow.test.mjs','tests/twitch-managed-bot-loyalty.test.mjs','tests/twitch-managed-bot-operator-oauth.test.mjs','tests/twitch-managed-bot-credentials.test.mjs','tests/twitch-managed-bot-renewal.test.mjs','tests/twitch-managed-bot-operator-store.test.mjs','tests/twitch-content-library.test.mjs','tests/twitch-audience.test.mjs','tests/browser/chatbot-managed-operator.test.mjs','tests/browser/chatbot-studio-onboarding.test.mjs','tests/browser/chatbot-studio-flow-quickstart.test.mjs','tests/browser/twitch-audience.test.mjs','tests/browser/twitch-content-library.test.mjs','tests/twitch-managed-bot-moderation-diagnostics.test.mjs','tests/integrations-admin-contract.test.js']

# 2026-12-08 tenant reward administration and moderation UI, source-only.
EXACT_SOURCES['INT-011'] += ['public/assets/admin-tenant-chatbot-rewards.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-managed-rewards.test.js','tests/browser/chatbot-managed-rewards.test.mjs','tests/browser/chatbot-managed-tenant-moderation-ui.test.mjs']
# 2026-12-08 fourth tenant tranche: exact native channel policy and conditional FAQ UI.
EXACT_TESTS['INT-011'] += ['tests/browser/chatbot-managed-tenant-automation-ui.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0070_twitch_managed_viewer_rewards.sql','src/core/twitch-managed-bot-viewer-rewards-capability.ts','src/core/twitch-managed-bot-viewer-rewards.ts']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-loyalty.test.mjs']
# 2026-12-08 fifth tranche: verified 0070 manually applied, 0071 escrow primitive
# strictly review-only, explicit viewer opt-in and own community insight reads.
EXACT_SOURCES['INT-011'] += ['scripts/pending/0071_twitch_managed_cost_command_escrow.sql','scripts/d1/manual-migrations.json','scripts/d1/review-only-candidates.json','scripts/web013-migration-safety-gate.mjs','wrangler.jsonc']
EXACT_TESTS['INT-011'] += ['tests/browser/chatbot-managed-tenant-viewer-rewards-ui.test.mjs','tests/web013-live-activation-contract.test.js']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0072_twitch_managed_cost_hold_review.sql','src/core/twitch-managed-bot-cost-hold-review.ts','public/assets/admin-chatbot-cost-holds.js']
EXACT_TESTS['INT-011'] += ['tests/browser/chatbot-managed-cost-holds-ui.test.mjs']
# 2026-12-08 shared synthetic rehearsal and stale-response fencing.
EXACT_SOURCES['INT-011'] += ['public/admin-chatbot-simulator.js']
EXACT_SOURCES['INT-011'] += ['public/assets/admin-chatbot-command-flow.js']
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-stream-rules.ts','src/core/twitch-managed-bot-stream-runtime.ts','scripts/pending/0081_twitch_managed_stream_receipts.sql']
EXACT_SOURCES['INT-011'] += ['scripts/d1/native-eventsub-stage-acceptance.json','scripts/d1/managed-stream-stage-acceptance.json']
EXACT_TESTS['INT-011'] += ['tests/browser/chatbot-studio-command-builder.test.mjs']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-calculations.ts','src/core/chatbot-scalar-transforms.ts']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-public-aggregate-context.ts']
EXACT_TESTS['INT-011'] += ['tests/chatbot-public-aggregate-context.test.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-temporal-calculations.test.js']
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-welcome.ts']
EXACT_TESTS['INT-011'] += ['tests/chatbot-managed-welcome.test.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-managed-keyword-aliases.test.js']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-followage.ts','src/core/twitch-managed-bot-followage.ts']
EXACT_TESTS['INT-011'] += ['tests/chatbot-self-followage.test.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-calculations.test.js','tests/chatbot-scalar-transforms.test.js']
EXACT_SOURCES['INT-011'] += ['scripts/d1/named-counter-stage-acceptance.json','scripts/d1/named-counter-stage-proof.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0082_chatbot_named_integer_counters.sql','src/core/chatbot-named-counters.ts','src/routes/admin/chatbot-named-counters.ts','public/assets/admin-chatbot-named-counters.js','public/assets/admin-chatbot-named-counters.css']
EXACT_TESTS['INT-011'] += ['tests/chatbot-named-counters.test.js','tests/browser/chatbot-named-counters.test.mjs']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-provider-ad-break.ts','scripts/pending/0084_chatbot_provider_ad_break.sql']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-provider-shoutouts.ts','src/core/chatbot-provider-schema-health.ts','scripts/pending/0085_chatbot_provider_shoutouts.sql']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-provider-hype-progress.ts','scripts/pending/0086_chatbot_provider_hype_progress.sql']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-provider-goals.ts','scripts/pending/0087_chatbot_provider_goals.sql']
EXACT_SOURCES['INT-011'] += ['src/core/community-quote-library.ts','src/routes/admin/community-quotes.ts','scripts/pending/0088_community_quote_library.sql','public/assets/admin-community-quote-library.js','public/assets/admin-community-quote-library.css']
EXACT_TESTS['INT-011'] += ['tests/chatbot-community-quote-library.test.js','tests/browser/chatbot-community-quote-library.test.mjs']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-quote-command-context.ts','public/assets/admin-chatbot-quote-command.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-quote-command.test.js']
EXACT_SOURCES['INT-011'] += ['src/core/community-point-drop-drafts.ts','src/routes/admin/community-point-drop-drafts.ts','scripts/pending/0089_community_point_drop_drafts.sql','public/assets/admin-community-point-drop-drafts.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-point-drop-drafts.test.js','tests/browser/chatbot-point-drop-drafts.test.mjs']
EXACT_SOURCES['INT-011'] += ['src/core/community-point-drop-runtime.ts','src/routes/admin/community-point-drop-sessions.ts','scripts/pending/0090_community_point_drop_sessions.sql','public/assets/admin-community-point-drop-sessions.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-point-drop-runtime.test.js','tests/browser/chatbot-point-drop-sessions.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0091_community_point_drop_overlay_grants.sql','src/core/chatbot-overlay.ts','public/chatbot-overlay.js','public/chatbot-overlay.css','public/chatbot-overlay.html']
EXACT_TESTS['INT-011'] += ['tests/chatbot-overlay.test.js','tests/browser/chatbot-overlay.test.js']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0092_community_point_drop_public_grants.sql','src/routes/public/point-drop.ts','src/routes/auth/creator-workspace.ts','public/assets/community-point-drop-public.js']
EXACT_TESTS['INT-011'] += ['tests/browser/community-point-drop-public.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0093_community_point_drop_chat_controls.sql','src/core/community-point-drop-chat-controls.ts','src/routes/admin/community-point-drop-chat-controls.ts','public/assets/admin-community-point-drop-chat-controls.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-point-drop-chat-controls.test.js','tests/browser/chatbot-point-drop-chat-controls.test.mjs']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-point-drop-status-context.ts','public/assets/admin-chatbot-point-drop-status.js','src/core/chatbot-commands.ts','src/core/twitch-managed-bot-command-activation.ts','src/core/chatbot-workspace.ts']
EXACT_TESTS['INT-011'] += ['tests/chatbot-point-drop-status.test.js']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0094_community_reward_web_grants.sql','src/core/community-reward-web.ts','src/routes/admin/community-reward-web.ts','src/routes/public/reward-web.ts','public/assets/admin-chatbot-reward-web.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-reward-web.test.js','tests/browser/chatbot-reward-web.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0095_community_reward_web_covers.sql','src/core/community-reward-web-cover.ts','src/routes/admin/community-reward-web-cover.ts','public/assets/admin-chatbot-reward-cover.js','public/assets/community-reward-web.js']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0096_chatbot_reward_self_status_index.sql','src/core/chatbot-reward-status-context.ts','public/assets/admin-chatbot-reward-status.js','tests/chatbot-reward-status.test.js']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0097_twitch_viewer_identity_sessions.sql','src/core/twitch-viewer-oauth.ts','src/core/twitch-viewer-session.ts','src/core/twitch-viewer-auth-grant.ts','src/routes/admin/viewer-auth.ts','src/routes/public/viewer-auth.ts','public/assets/admin-chatbot-viewer-auth.js','tests/twitch-viewer-oauth.test.js','tests/twitch-viewer-session.test.js']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0098_twitch_viewer_private_history_grants.sql','src/core/twitch-viewer-history-grant.ts','src/core/twitch-viewer-reward-history.ts','src/routes/admin/viewer-history.ts','public/assets/admin-chatbot-viewer-history.js','tests/browser/chatbot-viewer-history.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0100_community_queue_maintenance_audit.sql','src/core/twitch-managed-bot-community-maintenance.ts']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0101_community_quiz_drafts.sql','src/core/community-quiz-drafts.ts','src/routes/admin/community-quiz-drafts.ts','public/assets/admin-community-quiz-drafts.js']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0110_community_poll_drafts.sql','src/core/community-poll-drafts.ts','src/routes/admin/community-poll-drafts.ts','public/assets/admin-community-poll-drafts.js','tests/chatbot-poll-drafts.test.js','tests/browser/chatbot-poll-drafts.test.mjs','docs/evidence/2026-12-27-community-poll-drafts.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0111_community_poll_sessions.sql','src/core/community-poll-sessions.ts','src/routes/admin/community-poll-sessions.ts','public/assets/admin-community-poll-sessions.js','tests/chatbot-poll-drafts.test.js','tests/browser/chatbot-poll-sessions.test.mjs','docs/evidence/2026-12-27-community-poll-sessions.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0112_community_poll_votes.sql','src/core/community-poll-chat.ts','src/core/twitch-managed-bot-command-activation.ts','src/core/twitch-managed-bot-command-runtime.ts','public/admin-chatbot-community.js','tests/chatbot-poll-drafts.test.js','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-poll-chat.md']
EXACT_SOURCES['INT-011'] += ['src/core/community-poll-results.ts','src/routes/admin/community-poll-results.ts','public/assets/admin-community-poll-sessions.js','tests/chatbot-poll-drafts.test.js','tests/browser/chatbot-poll-sessions.test.mjs','docs/evidence/2026-12-27-community-poll-results.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0113_community_poll_public_grants.sql','scripts/pending/0114_community_poll_overlay_grants.sql','src/core/community-poll-public.ts','src/routes/public/poll.ts','src/routes/admin/community-poll-public.ts','src/routes/admin/community-poll-overlay.ts','public/assets/community-poll-public.js','public/assets/admin-community-poll-public.js','public/chatbot-overlay.js','tests/browser/chatbot-poll-public.test.mjs','docs/evidence/2026-12-27-community-poll-display.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0115_community_visual_choice_audit.sql','src/core/community-visual-choice.ts','src/routes/admin/community-visual-choice.ts','public/assets/admin-community-visual-choice.js','tests/chatbot-visual-choice.test.js','tests/browser/chatbot-visual-choice.test.mjs','docs/evidence/2026-12-27-community-visual-choice.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0116_community_media_request_catalog.sql','src/core/community-media-request-catalog.ts','src/routes/admin/community-media-request-catalog.ts','public/assets/admin-community-media-request-catalog.js','tests/chatbot-media-request-catalog.test.js','tests/browser/chatbot-media-request-catalog.test.mjs','docs/evidence/2026-12-27-community-media-request-catalog.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0117_community_media_requests.sql','src/core/community-media-request-chat.ts','src/core/twitch-managed-bot-command-activation.ts','src/core/twitch-managed-bot-command-runtime.ts','public/admin-chatbot-community.js','tests/chatbot-media-request-catalog.test.js','docs/evidence/2026-12-27-community-media-request-chat.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0118_community_media_request_reviews.sql','src/core/community-media-request-review.ts','src/routes/admin/community-media-request-review.ts','public/assets/admin-community-media-request-review.js','tests/chatbot-media-request-catalog.test.js','tests/browser/chatbot-media-request-review.test.mjs','docs/evidence/2026-12-27-community-media-request-review.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0119_community_media_playback_grants.sql','src/core/community-media-playback.ts','src/routes/admin/community-media-playback.ts','public/assets/admin-community-media-playback.js','tests/chatbot-media-request-catalog.test.js','tests/browser/chatbot-media-playback.test.mjs','docs/evidence/2026-12-27-community-media-playback.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0120_community_media_playback_usage.sql','src/core/community-media-playback-stream.ts','src/routes/admin/community-media-playback-stream.ts','public/assets/admin-community-media-playback.js','tests/chatbot-media-request-catalog.test.js','tests/browser/chatbot-media-playback.test.mjs','docs/evidence/2026-12-27-community-media-playback-stream.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0121_community_media_obs_grants.sql','src/core/community-media-obs-grant.ts','src/routes/admin/community-media-obs-grant.ts','public/assets/admin-community-media-obs.js','public/chatbot-overlay.js','tests/chatbot-media-request-catalog.test.js','tests/browser/chatbot-media-obs.test.mjs','docs/evidence/2026-12-27-community-media-obs-grant.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0122_community_media_obs_transport.sql','src/core/community-media-obs-transport.ts','src/routes/admin/community-media-obs-transport.ts','public/assets/admin-community-media-transport.js','public/chatbot-overlay.js','tests/chatbot-media-request-catalog.test.js','tests/browser/chatbot-media-transport.test.mjs','docs/evidence/2026-12-27-community-media-obs-transport.md']
EXACT_SOURCES['INT-011'] += ['src/core/community-media-obs-stream.ts','tests/chatbot-media-request-catalog.test.js','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-media-obs-stream.md']
EXACT_SOURCES['INT-011'] += ['public/chatbot-overlay.js','public/chatbot-overlay.css','public/chatbot-overlay.html','tests/browser/chatbot-overlay.test.js','docs/evidence/2026-12-27-community-media-obs-player.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0123_community_media_queue_priorities.sql','src/core/community-media-queue-priority.ts','src/routes/admin/community-media-queue-priority.ts','public/assets/admin-community-media-priority.js','tests/chatbot-media-request-catalog.test.js','tests/browser/chatbot-media-priority.test.mjs','docs/evidence/2026-12-27-community-media-queue-priority.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0124_community_media_queue_public_grants.sql','src/core/community-media-queue-public.ts','src/routes/admin/community-media-queue-public.ts','src/routes/public/media-queue.ts','public/assets/admin-community-media-queue-public.js','public/assets/community-media-queue-public.js','tests/chatbot-media-request-catalog.test.js','tests/browser/chatbot-media-queue-public.test.mjs','docs/evidence/2026-12-27-community-media-queue-public.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0125_community_media_obs_reports.sql','src/core/community-media-obs-report.ts','src/routes/admin/community-media-obs-transport.ts','tests/chatbot-media-request-catalog.test.js','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-media-obs-report.md']
EXACT_SOURCES['INT-011'] += ['src/core/community-media-obs-report.ts','public/chatbot-overlay.js','public/chatbot-overlay.html','public/assets/admin-community-media-transport.js','tests/browser/chatbot-overlay.test.js','tests/browser/chatbot-media-transport.test.mjs','docs/evidence/2026-12-27-community-media-obs-report-client.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0126_community_media_now_playing_grants.sql','src/core/community-media-now-playing.ts','src/routes/admin/community-media-now-playing.ts','src/routes/public/media-now-playing.ts','tests/chatbot-media-request-catalog.test.js','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-media-now-playing.md']
EXACT_SOURCES['INT-011'] += ['public/assets/admin-community-media-now-playing.js','public/assets/community-media-now-playing.js','src/routes/public/media-now-playing.ts','tests/browser/chatbot-media-now-playing.test.mjs','docs/evidence/2026-12-27-community-media-now-playing-ui.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0127_community_tts_profile_drafts.sql','src/core/community-tts-draft.ts','src/routes/admin/community-tts-draft.ts','public/assets/admin-community-tts-draft.js','tests/browser/chatbot-tts-draft.test.mjs','tests/chatbot-tts-draft.test.js','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-tts-draft.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0128_community_tts_admission_grants.sql','src/core/community-tts-admission.ts','src/routes/admin/community-tts-admission.ts','public/assets/admin-community-tts-admission.js','tests/browser/chatbot-tts-admission.test.mjs','tests/chatbot-tts-draft.test.js','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-tts-admission.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0129_community_tts_candidates.sql','src/core/community-tts-candidates.ts','src/routes/admin/community-tts-candidates.ts','src/core/twitch-managed-bot-command-runtime.ts','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-tts-candidates.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0130_community_tts_candidate_reviews.sql','src/core/community-tts-review.ts','src/routes/admin/community-tts-review.ts','public/assets/admin-community-tts-review.js','tests/browser/chatbot-tts-review.test.mjs','tests/chatbot-tts-draft.test.js','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-tts-review.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0131_community_tts_speech_grants.sql','src/core/community-tts-speech-grant.ts','src/routes/admin/community-tts-speech-grant.ts','tests/chatbot-tts-draft.test.js','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-tts-speech-grant.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0132_community_tts_speech_claims.sql','src/core/community-tts-speech-claim.ts','src/core/chatbot-overlay.ts','tests/chatbot-tts-draft.test.js','tests/twitch-managed-bot-community-worker.test.mjs','docs/evidence/2026-12-27-community-tts-speech-claim.md']
EXACT_SOURCES['INT-011'] += ['public/chatbot-overlay.js','public/chatbot-overlay.html','public/assets/admin-community-tts-speech-grant.js','tests/browser/chatbot-overlay.test.js','tests/browser/chatbot-tts-speech-grant.test.mjs','docs/evidence/2026-12-27-community-tts-local-player.md']
EXACT_SOURCES['INT-011'] += ['docs/evidence/2026-12-27-community-tts-voice-test.md','docs/evidence/2026-12-27-community-tts-emergency.md','docs/evidence/2026-12-27-community-tts-private-expiry.md']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0133_community_tts_speech_transport.sql','src/core/community-tts-speech-transport.ts','src/routes/admin/community-tts-speech-transport.ts','public/assets/admin-community-tts-transport.js','tests/browser/chatbot-tts-transport.test.mjs','docs/evidence/2026-12-27-community-tts-transport.md']
EXACT_SOURCES['INT-011'] += ['docs/evidence/2026-12-27-community-tts-source-readiness.md']
EXACT_SOURCES['INT-011'] += ['docs/evidence/2026-12-27-community-tts-voice-readiness.md']
EXACT_SOURCES['INT-011'] += ['docs/evidence/2026-12-27-community-tts-receipt-status.md']
EXACT_SOURCES['INT-011'] += ['docs/evidence/2026-12-27-community-subathon-clock.md']
EXACT_TESTS['INT-011'] += ['tests/chatbot-quiz-drafts.test.js','tests/browser/chatbot-quiz-drafts.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0102_community_quiz_sessions.sql','src/core/community-quiz-sessions.ts','src/routes/admin/community-quiz-sessions.ts','public/assets/admin-community-quiz-sessions.js']
EXACT_TESTS['INT-011'] += ['tests/browser/chatbot-quiz-sessions.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0103_community_quiz_answers.sql','src/core/community-quiz-chat.ts']
EXACT_SOURCES['INT-011'] += ['src/core/community-quiz-results.ts','src/routes/admin/community-quiz-results.ts']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0104_community_quiz_public_grants.sql','src/core/community-quiz-public.ts','src/routes/admin/community-quiz-public.ts','src/routes/public/quiz.ts','public/assets/admin-community-quiz-public.js','public/assets/community-quiz-public.js']
EXACT_TESTS['INT-011'] += ['tests/browser/chatbot-quiz-public.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0105_community_quiz_overlay_grants.sql','src/routes/admin/community-quiz-overlay.ts','src/core/chatbot-overlay.ts','public/chatbot-overlay.html','public/chatbot-overlay.js','public/chatbot-overlay.css']
EXACT_TESTS['INT-011'] += ['tests/browser/chatbot-overlay.test.js']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0106_community_round_authoring_audit.sql','src/core/community-round-authoring.ts','src/routes/admin/community-round-authoring.ts','public/assets/admin-community-round-authoring.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-round-authoring.test.js','tests/browser/chatbot-round-authoring.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0107_community_giveaway_managed_draws.sql','src/core/community-giveaway-draw.ts','src/routes/admin/community-giveaway-draw.ts','public/assets/admin-community-giveaway-draw.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-giveaway-draw.test.js','tests/browser/chatbot-giveaway-draw.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0108_community_giveaway_public_grants.sql','src/core/community-giveaway-public.ts','src/routes/admin/community-giveaway-public.ts','src/routes/public/giveaway.ts','public/assets/admin-community-giveaway-public.js','public/assets/community-giveaway-public.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-giveaway-public.test.js','tests/browser/chatbot-giveaway-public.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0109_community_giveaway_overlay_grants.sql','src/routes/admin/community-giveaway-overlay.ts','src/core/chatbot-overlay.ts','public/chatbot-overlay.html','public/chatbot-overlay.js','public/chatbot-overlay.css']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0099_twitch_viewer_web_reward_redemption.sql','src/core/twitch-viewer-web-redeem.ts','src/core/twitch-viewer-web-redeem-grant.ts','src/routes/admin/viewer-redeem.ts','public/assets/admin-chatbot-viewer-redeem.js','tests/twitch-viewer-web-redeem-wip.test.js','tests/browser/chatbot-viewer-redeem.test.mjs']
EXACT_TESTS['INT-011'] += ['tests/chatbot-reward-cover.test.js','tests/browser/chatbot-reward-cover.test.mjs','tests/browser/community-reward-live.test.mjs']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-counter-command-context.ts','public/assets/admin-chatbot-public-catalogue.js','scripts/d1/named-counter-command-read-stage-acceptance.json','scripts/d1/named-counter-command-read-stage-proof.mjs']
EXACT_TESTS['INT-011'] += ['tests/chatbot-named-counter-command-context.test.js','tests/browser/chatbot-studio-command-builder.test.mjs','tests/browser/chatbot-managed-tenant-workspace.test.mjs']
EXACT_SOURCES['INT-011'] += ['scripts/pending/0083_chatbot_named_counter_command_effects.sql','src/core/chatbot-counter-command-mutation.ts']
EXACT_TESTS['INT-011'] += ['tests/chatbot-named-counter-command-effects.test.js']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-global-budget.test.mjs','tests/twitch-native-eventsub-correlation-worker.test.mjs']
EXACT_TESTS['INT-011'] += ['tests/browser/admin-chatbot-flow.test.js','tests/browser/chatbot-managed-tenant-workspace.test.mjs','tests/twitch-managed-bot-command-runtime.test.mjs','tests/twitch-managed-bot-command-activation.test.mjs','tests/twitch-managed-bot-keyword-flow.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs']
EXACT_TESTS['INT-011'] += ['tests/chatbot-onboarding-simulator.test.js']
EXACT_TESTS['INT-011'] += ['tests/chatbot-managed-workspace-lifecycle.test.js']
# 2026-12-08 activity timeline, held AutoMod and staged native EventSub/queue/argument capability.
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-private-activity-timeline.ts','src/core/twitch-native-eventsub-correlation.ts','scripts/pending/0074_twitch_native_eventsub_correlation.sql','src/core/twitch-managed-bot-community-capability.ts','public/admin-chatbot-arguments.js']
EXACT_TESTS['INT-011'] += ['tests/browser/chatbot-private-activity-timeline.test.js','tests/twitch-managed-bot-community-worker.test.mjs','tests/chatbot-command-arguments.test.js','tests/browser/chatbot-command-arguments.test.js']
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-community-authoring.ts','public/admin-chatbot-community.js']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-community-authoring.test.mjs','tests/browser/chatbot-community-authoring.test.js','tests/twitch-native-eventsub-correlation-worker.test.mjs','tests/twitch-tenant-suspicious-status.test.mjs']
EXACT_SOURCES['INT-011'] += ['src/core/twitch-managed-bot-community-lifecycle.ts','src/core/twitch-managed-bot-moderation-delete.ts','src/core/twitch-managed-bot-moderation-delete-policy.ts']
EXACT_TESTS['INT-011'] += ['tests/twitch-managed-bot-community-lifecycle.test.mjs','tests/twitch-tenant-account-catalog.test.mjs','tests/twitch-managed-bot-moderation-delete.test.mjs','tests/twitch-managed-bot-moderation-delete-worker.test.mjs']


# BR-02/BR-16 opt-in command catalogue: narrow public versioned read.
EXACT_SOURCES['INT-011'] += ['src/routes/public/chatbot-commands.ts','src/routes/auth/creator-workspace.ts','public/assets/admin-tenant-chatbot.js','public/admin-tenant-chatbot.html','public/admin-chatbot-import.js']
EXACT_SOURCES['INT-011'] += ['src/core/chatbot-command-clock.ts','public/admin-chatbot.js']
EXACT_SOURCES['INT-011'] += ['public/assets/admin-chatbot-public-catalogue.js']
EXACT_SOURCES['INT-011'] += ['public/assets/twitch-account-block-management.js','public/assets/twitch-account-block-management.css','public/assets/twitch-vod-delete-management.js','public/assets/twitch-vod-delete-management.css','public/assets/twitch-authorization-diagnostic.js','public/assets/twitch-authorization-diagnostic.css','public/assets/twitch-whisper-management.js','public/assets/twitch-whisper-management.css']
EXACT_TESTS['INT-011'] += ['tests/chatbot-commands.test.js','tests/chatbot-command-import.test.js','tests/browser/chatbot-studio-command-library.test.mjs','tests/browser/chatbot-studio-command-builder.test.mjs','tests/browser/chatbot-managed-tenant-workspace.test.mjs','tests/twitch-managed-bot-timer-capability.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs']
EXACT_SOURCES.setdefault('DEV-001',[]).extend(['src/routes/public/chatbot-commands.ts','src/routes/auth/creator-workspace.ts'])
EXACT_TESTS.setdefault('DEV-001',[]).append('tests/twitch-managed-bot-cost-worker.test.mjs')

# Shared Twitch chat transport regression coverage.
EXACT_TESTS['INT-011'] += ['tests/twitch-chat-transport-hardening.test.mjs']

# 2026-12-29 D06 exact owner-reproduced local repairs, separate evidence.
add_editor_scope(['EDT-027','EDT-028','EDT-029','EDT-030','EDT-042'],
    ['public/editor-v2/app.js','public/editor-v2/index.html'],
    ['tests/browser/editor-page-load-recovery.test.js','tests/browser/editor-save-recovery.test.js','tests/browser/editor-layer-rename-draft.test.js'])
add_editor_scope(['EDT-007','EDT-025','EDT-035','EDT-036'],
    ['public/editor-v2/editor-refresh.css','public/editor-v2/index.html'],
    ['tests/browser/editor-mobile-workspace-focus.test.js','tests/browser/editor-layout.test.js'])
add_editor_scope(['EDT-018','EDT-032','EDT-034','RES-001','RES-002','RES-003'],
    ['public/editor-v2/core/authored-content.js','public/assets/page-renderer.js','public/visual-page.html'],
    ['tests/browser/editor-draft-preview-binding.test.js','tests/browser/editor-gallery-crop-parity.test.js'])
add_editor_scope(['EDT-017','EDT-021','EDT-025','EDT-034'],
    ['public/editor-v2/core/structure-diagnostics.js','public/assets/page-renderer.js','public/editor-v2/app.js'],
    ['tests/browser/editor-public-parity-compare.test.js','tests/browser/editor-root-style.test.js','public/editor-v2/tests/structure-diagnostics.test.js','tests/browser/editor-malformed-public-text-links.test.js'])

# 2026-12-29 D06 PRE-09 canonical published initial projection and recovery.
add_editor_scope(['EDT-034','EDT-040','EDT-042'],
    ['src/routes/public/sanci-brand.ts','src/routes/public/sanci-initial-markup.ts','src/routes/public/pages.ts','src/index.ts','public/visual-page.html','public/assets/page-renderer.js','public/assets/page-hydration-watchdog.js','public/editor-v2/core/canvas-engine.js','public/editor-v2/core/canvas-engine.d.ts','public/editor-v2/core/visibility.js'],
    ['tests/sanci-canonical-routes.test.js','tests/browser/sanci-route-arrival.test.mjs','tests/browser/editor-public-parity.test.js','tests/browser/editor-draft-preview-binding.test.js'])

# 2026-12-05 Brand Studio partial source; existing capability IDs only.
add_editor_scope(['EDT-039','EDT-040','EDT-034'],
    ['public/editor-v2/core/motion-keyframes.js','public/editor-v2/ui/motion-keyframes.js','public/editor-v2/motion-keyframes.css','public/editor-v2/core/state-styles.js','src/core/editor-validation.ts'],
    ['public/editor-v2/tests/motion-keyframes.test.js','tests/browser/editor-motion-keyframes.test.js','public/editor-v2/tests/expanded-interaction-states.test.js','tests/browser/editor-expanded-interaction-states.test.js','tests/editor-motion-state-validation.test.js'])
add_editor_scope(['EDT-021','EDT-024','EDT-025','EDT-026','EDT-038'],
    ['public/editor-v2/core/property-registry.js','public/editor-v2/core/property-values.js','public/editor-v2/core/canvas-engine.js','public/editor-v2/core/style-snapshot.js','public/editor-v2/ui/property-controls.js'],
    ['public/editor-v2/tests/fluid-design.test.js','tests/browser/editor-fluid-design.test.js'])
add_editor_scope(['EDT-015','EDT-038','EDT-041','DSN-015'],
    ['public/editor-v2/core/component-instances.js','public/editor-v2/ui/component-library.js','public/editor-v2/core/commands.js'],
    ['public/editor-v2/tests/component-instances.test.js','tests/browser/editor-component-library.test.js'])
add_editor_scope(['EDT-015','EDT-018','EDT-040'],
    ['public/editor-v2/core/authored-creator-widgets.js','public/editor-v2/creator-widgets.css'],
    ['public/editor-v2/tests/creator-widgets.test.js','tests/browser/editor-creator-widgets.test.js'])
add_editor_scope(['EDT-037','EDT-042'],
    ['public/editor-v2/core/design-audit.js','public/editor-v2/ui/design-audit.js','public/editor-v2/design-audit.css','public/editor-v2/ui/action-catalog.js','public/editor-v2/ui/command-palette.js','public/editor-v2/core/structure-diagnostics.js','public/editor-v2/app.js','public/editor-v2/editor-refresh.css'],
    ['public/editor-v2/tests/design-audit.test.js','public/editor-v2/tests/structure-diagnostics.test.js','tests/browser/editor-design-audit.test.js'])
# Native bounded SVG draw, compatible morph and original curve travel.
add_editor_scope(['EDT-018','EDT-040'],
    ['public/editor-v2/core/outline-icon.js','public/editor-v2/core/svg-line-draw.js','public/editor-v2/core/motion-style.js','public/editor-v2/editor-motion.css'],
    ['public/editor-v2/tests/motion.test.js','tests/browser/editor-motion-keyframes.test.js','tests/editor-motion-state-validation.test.js','tests/browser/creator-native-interaction-states.test.mjs'])
# Native named inline-size container queries and scoped atomic rule clipboard.
add_editor_scope(['EDT-020','EDT-021','EDT-023','EDT-024'],
    ['public/editor-v2/core/container-responsive.js','public/editor-v2/ui/container-responsive.js','public/editor-v2/core/schema.js','public/editor-v2/core/commands.js','public/editor-v2/core/component-instances.js','public/editor-v2/app.js','public/assets/page-renderer.js','public/editor-v2/element-content.css','src/core/editor-validation.ts','src/routes/public/pages.ts','src/routes/public/sanci-brand.ts'],
    ['public/editor-v2/tests/fluid-design.test.js','public/editor-v2/tests/command-history-regression.test.js','public/editor-v2/tests/editor-templates.test.js','tests/browser/editor-fluid-design.test.js','tests/browser/creator-container-responsive.test.mjs','tests/editor-motion-state-validation.test.js'])
# Native public header transitions, original typed shape dividers.
add_editor_scope(['EDT-040'],
    ['public/editor-v2/core/page-view-transition.js','public/editor-v2/ui/page-seo-inspector.js','public/assets/page-view-transition.js','src/core/page-view-transition.ts','src/routes/auth/creator-editor.ts','src/routes/public/pages.ts'],
    ['public/editor-v2/tests/command-history-regression.test.js','public/editor-v2/tests/editor-templates.test.js','tests/browser/editor-root-style.test.js','tests/browser/creator-page-view-transition.test.mjs','tests/editor-motion-state-validation.test.js'])
add_editor_scope(['EDT-018','EDT-019','EDT-024'],
    ['public/editor-v2/core/decorative-elements.js','public/editor-v2/app.js','public/editor-v2/core/authored-content.js','public/editor-v2/ui/element-content-controls.js','public/assets/page-renderer.js','src/core/editor-validation.ts'],
    ['tests/browser/editor-decorative-elements.test.js','tests/browser/creator-native-interaction-states.test.mjs','tests/editor-motion-state-validation.test.js'])
# Private account named motion preset library and validated portable transfer.
add_editor_scope(['EDT-040'],
    ['public/editor-v2/core/named-motion-presets.js','public/editor-v2/ui/named-motion-presets.js','src/routes/admin/editor-preferences.ts'],
    ['tests/editor-preferences-route.test.js','tests/browser/editor-motion-keyframes.test.js','tests/browser/creator-native-interaction-states.test.mjs'])
# 2026-12-05 public-route parity starter templates and native public widgets.
add_editor_scope(['EDT-041'],
    ['public/editor-v2/core/sanci-native-templates.js','public/editor-v2/core/sanci-native-catalog-templates.js','public/editor-v2/core/sanci-native-creator-templates.js','public/assets/sanci-v3/sanci-signature.svg'],
    ['public/editor-v2/tests/editor-templates.test.js','tests/browser/editor-public-parity.test.js'])
add_editor_scope(['EDT-019','EDT-018'],
    ['public/editor-v2/core/catalog-filter.js','public/editor-v2/core/authored-twitch-chat.js','public/editor-v2/core/authored-content.js','public/editor-v2/element-content.css'],
    ['public/editor-v2/tests/element-content.test.js','public/editor-v2/tests/authored-twitch-chat.test.js','tests/browser/editor-twitch-chat.test.js','tests/browser/editor-public-parity.test.js'])
add_editor_scope(['EDT-020','DYN-002'],
    ['public/editor-v2/core/authored-twitch-feed.js','public/editor-v2/core/authored-community-state.js','public/assets/page-renderer.js'],
    ['public/editor-v2/tests/authored-twitch-feed.test.js','public/editor-v2/tests/authored-community-state.test.js','tests/browser/editor-twitch-feed.test.js'])
# Site-bound public YouTube Atom projection and native editor widget.
add_editor_scope(['EDT-018','EDT-020','DYN-002','INT-013'],
    ['public/editor-v2/core/authored-youtube-feed.js','public/editor-v2/core/authored-content.js','public/assets/page-renderer.js','public/editor-v2/element-content.css','src/core/youtube-public-feed.ts','src/routes/public/youtube-feed.ts','src/routes/auth/creator-workspace.ts','src/routes/auth/creator-editor.ts'],
    ['public/editor-v2/tests/authored-youtube-feed.test.js','tests/youtube-public-feed.test.mjs','tests/browser/editor-youtube-feed.test.js'])
# 2026-12-05 canonical route and site-wide shell authoring partial source.
add_editor_scope(['EDT-041','WEB-011','WEB-029'],
    ['public/editor-v2/core/sanci-brand-routes.js','public/editor-v2/core/sanci-site-shell.js','public/editor-v2/sanci-site-shell.css','public/assets/sanci-native-route.css','public/editor-v2/core/editor-templates.js','public/editor-v2/app.js','public/assets/page-renderer.js','public/visual-page.html','src/routes/public/sanci-brand.ts','src/routes/public/pages.ts','src/routes/public/seo.ts','src/routes/admin/pages.ts','src/core/editor-validation.ts','src/index.ts'],
    ['public/editor-v2/tests/editor-templates.test.js','public/editor-v2/tests/sanci-site-shell.test.js','tests/sanci-canonical-routes.test.js','tests/browser/editor-sanci-route-shell.test.js'])
# 2026-12-05 editable visual fidelity and fixed-route shared shell.
add_editor_scope(['EDT-041','WEB-011','WEB-029'],
    ['public/editor-v2/core/sanci-native-templates.js','public/editor-v2/core/sanci-native-catalog-templates.js','public/editor-v2/core/sanci-native-creator-templates.js','public/assets/sanci-static-shell.css','public/assets/page-renderer.js','src/routes/public/sanci-brand.ts'],
    ['public/editor-v2/tests/sanci-catalog-visual.test.js','public/editor-v2/tests/sanci-creator-visual.test.js','tests/sanci-fixed-shell.test.js','tests/browser/editor-sanci-fixed-shell.test.js','tests/browser/editor-sanci-catalog-visual.test.js','tests/browser/editor-sanci-creator-visual.test.js'])
add_editor_scope(['EDT-018','EDT-019','EDT-025'],
    ['public/editor-v2/core/authored-content.js','public/editor-v2/element-content.css','public/editor-v2/core/property-registry.js','public/editor-v2/core/property-values.js','src/core/editor-publication.ts','src/routes/admin/media.ts'],
    ['public/editor-v2/tests/element-content.test.js','tests/media-api.test.js'])
# Runtime parity: native schedule/list and iCalendar, link glyphs, pill
# carousel navigation, bounded single-anchor whole-card links and current route.
add_editor_scope(['EDT-018','EDT-019','EDT-041','WEB-011','WEB-029'],
    ['public/editor-v2/core/stretched-link.js','public/editor-v2/core/canvas-interaction-state.js','public/editor-v2/core/authored-content.js','public/editor-v2/element-content.css','public/editor-v2/core/sanci-native-templates.js','public/editor-v2/core/sanci-native-catalog-templates.js','public/editor-v2/core/sanci-site-shell.js','public/editor-v2/sanci-site-shell.css','public/assets/page-renderer.js'],
    ['public/editor-v2/tests/element-content.test.js','public/editor-v2/tests/carousel-pills-link-glyph.test.js','public/editor-v2/tests/stretched-link.test.js','public/editor-v2/tests/sanci-catalog-visual.test.js','tests/browser/editor-sanci-catalog-visual.test.js','tests/browser/editor-sanci-fixed-shell.test.js','public/editor-v2/tests/sanci-site-shell.test.js'])
add_editor_scope(['EDT-020','EDT-041','DYN-002'],
    ['public/editor-v2/core/schedule-schema.js','public/editor-v2/core/schedule-week.js','public/editor-v2/core/schedule-preview.js','public/editor-v2/schedule-preview.css','public/assets/site.css','public/editor-v2/core/domain-source.js','public/editor-v2/app.js','public/assets/page-renderer.js'],
    ['public/editor-v2/tests/schedule-source.test.js','public/editor-v2/tests/schedule-week.test.js','tests/browser/editor-schedule-visibility.test.js'])
# 2026-12-08 D lifecycle slice: static structured replacement, exact session
# fences for saved libraries, explicit owner-approved aggregate publication.
add_editor_scope(['EDT-017','EDT-038','EDT-043'],
    ['public/editor-v2/core/page-text-replace.js','public/editor-v2/app.js','public/editor-v2/core/authored-content.js','public/editor-v2/core/element-content.js'],
    ['public/editor-v2/tests/page-text-replace.test.js','tests/browser/editor-layer-tree-persistence.test.js'])
add_editor_scope(['EDT-041','WEB-013','DSN-010','DSN-011'],
    ['src/core/auth/editor-library-session-fence.ts','src/routes/admin/editor-templates.ts','src/routes/admin/editor-components.ts'],
    ['tests/editor-templates-routes.test.js','tests/editor-components-routes.test.js'])
add_editor_scope(['EDT-020','DYN-002','INT-007','WEB-013'],
    ['src/core/twitch-public-counters.ts','src/routes/admin/twitch-public-counters.ts','src/routes/public/creator-live.ts','public/editor-v2/core/authored-live-content.js','public/editor-v2/core/domain-source.js','public/assets/admin-twitch-public-counters.js','public/assets/admin-twitch-public-counters.css','public/admin-integrations.html','public/admin-tenant-twitch.html'],
    ['tests/twitch-public-counters.test.mjs','public/editor-v2/tests/authored-live-content.test.js','tests/browser/editor-live-content.test.js','tests/browser/twitch-tenant-management.test.mjs','tests/editor-public-asset-cache-bust.test.js'])
add_editor_scope(['EDT-039','EDT-020','DYN-002','DYN-005','DYN-006','INT-007','WEB-013'],
    ['public/editor-v2/core/state-styles.js','public/editor-v2/core/authored-live-content.js','public/editor-v2/app.js','public/assets/page-renderer.js','src/routes/auth/creator-workspace.ts','src/routes/auth/creator-editor.ts','src/routes/public/creator-live.ts','src/core/twitch-public-counters.ts'],
    ['tests/browser/creator-native-live-states.test.mjs','tests/browser/editor-live-content.test.js','tests/creator-live-route.test.js','tests/twitch-public-counters.test.mjs','tests/editor-motion-state-validation.test.js','public/editor-v2/tests/expanded-interaction-states.test.js','public/editor-v2/tests/authored-live-content.test.js'])
# D lifecycle: success-triggered safe page actions, complete conditional form
# authoring, private portable page templates, and opt-in aggregate scheduling.
add_editor_scope(['EDT-039','EDT-019','WEB-020'],
    ['public/editor-v2/core/page-interactions.js','public/editor-v2/core/authored-content.js','public/editor-v2/ui/page-interaction-controls.js'],
    ['public/editor-v2/tests/page-interactions.test.js','public/editor-v2/tests/page-interaction-timer-lifecycle.test.js','tests/browser/editor-form-public-page.test.js'])
add_editor_scope(['EDT-019','WEB-020'],
    ['src/core/forms-contract.ts','public/editor-v2/ui/forms-inspector.js'],
    ['tests/forms-palette-contract.test.js','tests/forms-routes.test.js','tests/browser/editor-form-field-palette.test.js'])
add_editor_scope(['EDT-020','DYN-002','INT-007','WEB-013'],
    ['src/core/twitch-public-counter-cron.ts','src/core/twitch-public-counters.ts','scripts/d1/public-counter-auto-stage-proof.mjs','scripts/d1/public-counter-auto-stage-acceptance.json','scripts/web013-migration-safety-gate.mjs','wrangler.jsonc','src/routes/admin/twitch-public-counters.ts','src/index.ts','src/types/env.ts','public/assets/admin-twitch-public-counters.js','public/assets/admin-twitch-public-counters.css','public/admin-integrations.html','public/admin-tenant-twitch.html'],
    ['tests/twitch-public-counters.test.mjs','tests/browser/twitch-tenant-management.test.mjs','tests/integrations-admin-contract.test.js'])
add_editor_scope(['EDT-041','DSN-015','WEB-013'],
    ['public/editor-v2/core/component-instances.js','public/editor-v2/core/component-instances.d.ts','public/editor-v2/app.js','src/routes/admin/editor-templates.ts'],
    ['public/editor-v2/tests/editor-templates.test.js','tests/editor-templates-routes.test.js','tests/browser/editor-template-start.test.js'])
# 2026-12-08 D lifecycle continuation; specific source and regression additions.
add_editor_scope(['EDT-040'],
    ['public/editor-v2/core/motion-batch.js','public/editor-v2/app.js'],
    ['public/editor-v2/tests/motion-batch.test.js','tests/browser/editor-motion-keyframes.test.js'])
add_editor_scope(['EDT-043'],
    ['public/editor-v2/core/richtext-engine.js','public/editor-v2/core/richtext-import.js','public/editor-v2/core/richtext-paste.js','public/editor-v2/app.js'],
    ['public/editor-v2/tests/inspector-richtext.test.js','tests/browser/editor-richtext-nested-paste.test.js'])
add_editor_scope(['EDT-018','RES-009','RES-015','WEB-013'],
    ['src/routes/admin/media.ts','public/assets/admin-media-integrity.js','public/assets/admin-media.js','public/admin-media.html'],
    ['tests/media-api.test.js','tests/browser/admin-media-integrity.test.js'])
add_editor_scope(['EDT-044'],
    ['src/routes/admin/editor-preferences.ts','public/editor-v2/core/canvas-alignment-account.js','public/editor-v2/core/canvas-alignment-preferences-contract.js','public/editor-v2/core/canvas-alignment-preferences-contract.d.ts','public/editor-v2/app.js','public/editor-v2/index.html'],
    ['tests/editor-preferences-route.test.js','public/editor-v2/tests/canvas-alignment-account.test.js','tests/browser/editor-workspace-appearance.test.js'])
add_editor_scope(['EDT-041','DSN-010','DSN-011','DSN-015'],
    ['src/routes/admin/editor-components.ts','public/editor-v2/core/component-instances.js','public/editor-v2/core/component-instances.d.ts','public/editor-v2/ui/component-library.js'],
    ['tests/editor-components-routes.test.js','public/editor-v2/tests/component-library-ui.test.js','tests/browser/editor-component-library.test.js'])
add_editor_scope(['EDT-027','EDT-028','EDT-029','EDT-030','EDT-032','EDT-033','WEB-013'],
    ['src/core/auth/page-lifecycle-access.ts','src/routes/admin/editor.ts','src/routes/admin/pages.ts','src/routes/public/pages.ts'],
    ['tests/admin-pages-sort.test.js','tests/f0-3-route-integration.test.js','tests/f1-1-page-archive.test.js','tests/f1-1-page-duplicate.test.js','tests/f1-1-page-navigation-usage.test.js','tests/web013-tenant-pages-editor.test.js','tests/web013-tenant-preview.test.js'])
# D completion: precise authored workflow and multi-tenant lifecycle regressions.
add_editor_scope(['EDT-040'],
    ['public/editor-v2/core/shared-motion-timeline.js','public/editor-v2/ui/shared-motion-timeline.js','public/editor-v2/motion-keyframes.css'],
    ['public/editor-v2/tests/shared-motion-timeline.test.js','tests/browser/editor-motion-keyframes.test.js'])
add_editor_scope(['EDT-043'],
    ['public/editor-v2/core/richtext-table-operations.js','public/editor-v2/app.js'],
    ['public/editor-v2/tests/richtext-tables.test.js','tests/browser/editor-richtext-table-operations.test.js'])
add_editor_scope(['EDT-018','RES-009','RES-015'],
    ['public/editor-v2/core/media-reference-replacement.js','public/editor-v2/ui/media-reference-replacement.js','public/editor-v2/core/commands.js'],
    ['public/editor-v2/tests/media-reference-replacement.test.js','tests/browser/editor-media-picker-pagination.test.js'])
add_editor_scope(['EDT-027','EDT-028','EDT-029','EDT-030','EDT-031','EDT-032','EDT-033','WEB-013'],
    ['src/core/page-lifecycle-epoch.ts','src/routes/admin/pages.ts','src/routes/admin/editor.ts','public/editor-v2/core/page-lifecycle-token.js','public/editor-v2/core/local-draft-recovery.js','public/editor-v2/app.js'],
    ['public/editor-v2/tests/page-lifecycle-token.test.js','public/editor-v2/tests/local-draft-recovery.test.js','tests/web013-tenant-pages-editor.test.js','tests/browser/editor-save-recovery.test.js'])
add_editor_scope(['EDT-041','DSN-010','DSN-011','DSN-015'],
    ['scripts/pending/0073_editor_component_revision_history.sql','src/routes/admin/editor-components.ts','public/editor-v2/core/component-instances.js','public/editor-v2/ui/component-library.js'],
    ['tests/editor-components-routes.test.js','tests/editor-components-migration.test.js','tests/browser/editor-component-library.test.js'])
# D continuation: bounded scroll/state/content authoring, media location and batch refresh.
add_editor_scope(['EDT-040'],
    ['public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/motion-keyframes.d.ts','public/editor-v2/ui/motion-keyframes.js','public/editor-v2/core/shared-motion-timeline.js','public/editor-v2/ui/shared-motion-timeline.js'],
    ['public/editor-v2/tests/motion-keyframes.test.js','public/editor-v2/tests/shared-motion-timeline.test.js','tests/editor-motion-state-validation.test.js','tests/browser/editor-motion-keyframes.test.js'])
add_editor_scope(['EDT-039','EDT-019','WEB-020'],
    ['public/editor-v2/core/state-styles.js','public/editor-v2/core/state-styles.d.ts','public/assets/page-renderer.js','public/editor-v2/app.js'],
    ['public/editor-v2/tests/expanded-interaction-states.test.js','tests/editor-motion-state-validation.test.js','tests/browser/editor-form-public-page.test.js'])
add_editor_scope(['EDT-039','EDT-019'],
    ['public/editor-v2/core/authored-content.js','public/editor-v2/core/state-styles.js','public/editor-v2/app.js','public/assets/page-renderer.js'],
    ['tests/browser/creator-native-interaction-states.test.mjs','tests/browser/editor-expanded-interaction-states.test.js','tests/editor-motion-state-validation.test.js','public/editor-v2/tests/expanded-interaction-states.test.js'])
add_editor_scope(['EDT-018','EDT-039'],
    ['public/editor-v2/core/state-styles.js','public/editor-v2/core/state-styles.d.ts','public/editor-v2/app.js','public/assets/page-renderer.js'],
    ['public/editor-v2/tests/expanded-interaction-states.test.js','tests/editor-motion-state-validation.test.js','tests/browser/editor-expanded-interaction-states.test.js','tests/browser/creator-native-interaction-states.test.mjs'])
add_editor_scope(['EDT-019','EDT-039','WEB-020'],
    ['public/editor-v2/core/state-styles.js','public/editor-v2/core/state-styles.d.ts','public/editor-v2/core/form-appearance.js','public/editor-v2/core/form-appearance.d.ts','public/editor-v2/core/authored-content.js','public/editor-v2/app.js','public/assets/page-renderer.js'],
    ['public/editor-v2/tests/expanded-interaction-states.test.js','public/editor-v2/tests/form-appearance.test.js','tests/editor-motion-state-validation.test.js','tests/browser/editor-form-appearance.test.js','tests/browser/creator-native-interaction-states.test.mjs'])
add_editor_scope(['EDT-043','EDT-038'],
    ['public/editor-v2/core/richtext-import.js','public/editor-v2/core/richtext-table-operations.js','public/editor-v2/app.js'],
    ['public/editor-v2/tests/core.test.js','public/editor-v2/tests/richtext-tables.test.js','tests/browser/editor-richtext-nested-paste.test.js','tests/browser/editor-richtext-table-operations.test.js'])
add_editor_scope(['EDT-018','RES-008','RES-009','RES-015'],
    ['public/editor-v2/core/media-reference-navigation.js','public/editor-v2/ui/media-reference-navigation.js','public/editor-v2/ui/media-reference-replacement.js','public/editor-v2/app.js'],
    ['public/editor-v2/tests/media-reference-navigation.test.js','tests/browser/editor-media-picker-pagination.test.js'])
add_editor_scope(['EDT-041','DSN-010','DSN-011','DSN-015'],
    ['public/editor-v2/core/component-instances.js','public/editor-v2/core/component-instances.d.ts','public/editor-v2/core/commands.js','public/editor-v2/ui/component-library.js','src/routes/admin/editor-components.ts'],
    ['public/editor-v2/tests/component-instances.test.js','tests/editor-components-routes.test.js','tests/browser/editor-component-library.test.js'])
add_editor_scope(['EDT-027','EDT-033','EDT-037','WEB-011','WEB-013'],
    ['public/editor-v2/core/page-catalog-filter.js','public/editor-v2/index.html','public/editor-v2/app.js','public/editor-v2/editor-refresh.css'],
    ['public/editor-v2/tests/page-catalog-filter.test.js','tests/f1-1-page-publication-ui.test.js','tests/browser/editor-page-paths.test.js'])
# Next D continuation: source-only candidates; complete lifecycle stays unverified.
add_editor_scope(['EDT-019','EDT-038'],
    ['public/editor-v2/core/carousel-drag.js','public/editor-v2/core/carousel-rotation.js','public/editor-v2/core/element-content.js','public/editor-v2/core/authored-content.js','public/editor-v2/ui/structured-inspector.js','public/assets/page-renderer.js'],
    ['public/editor-v2/tests/element-content.test.js','tests/browser/editor-structured-content.test.js'])
add_editor_scope(['EDT-041','DSN-010','DSN-011','DSN-015'],
    ['src/core/component-usage.ts','src/routes/admin/editor-components.ts','public/editor-v2/ui/component-usage.js','public/editor-v2/ui/component-library.js','public/editor-v2/app.js'],
    ['tests/editor-components-routes.test.js','tests/browser/editor-component-library.test.js'])
# Integrated D continuation: exact new native controls, carousel, form history,
# component checkpoints and library-aware media protection. Source only.
add_editor_scope(['EDT-020','EDT-021','EDT-023','EDT-024'],
    ['public/editor-v2/core/property-registry.js','public/editor-v2/core/canvas-engine.js','public/editor-v2/core/inspector-style-contract.js','public/editor-v2/core/style-snapshot.js','public/editor-v2/core/design-audit.js','public/editor-v2/core/layout-presets.js','public/editor-v2/core/commands.js','src/core/editor-validation.ts'],
    ['public/editor-v2/tests/visual-effects.test.js','public/editor-v2/tests/design-audit.test.js','public/editor-v2/tests/layout-presets.test.js','public/editor-v2/tests/capability-contract.test.js','tests/browser/editor-responsive-layout.test.js'])
add_editor_scope(['EDT-019','EDT-038'],
    ['public/editor-v2/core/carousel-rotation.js','public/editor-v2/core/authored-content.js','public/editor-v2/element-content.css'],
    ['public/editor-v2/tests/element-content.test.js','tests/editor-d-content-contract.test.js','tests/browser/editor-structured-content.test.js'])
add_editor_scope(['EDT-019','WEB-020'],
    ['public/editor-v2/ui/forms-inspector.js','src/routes/admin/forms.ts','public/editor-v2/editor-refresh.css'],
    ['tests/forms-routes.test.js','tests/forms-palette-contract.test.js','tests/browser/editor-forms-inspector.test.js'])
add_editor_scope(['EDT-018','EDT-041','RES-008','RES-010'],
    ['src/core/media-reference-sql.js','src/core/media-retention-queries.js','src/routes/admin/media.ts','src/routes/admin/editor-templates.ts','public/assets/admin-media-retention-actions.js','public/assets/admin-media.js'],
    ['tests/media-api.test.js','tests/media-retention-queries.test.js','tests/editor-templates-routes.test.js','tests/browser/admin-media-library.test.js','tests/browser/media-worker-storage.test.mjs'])
# Deep D continuation: exact new workflow implementations; no lifecycle promotion.
add_editor_scope(['EDT-019','WEB-020'],
    ['public/editor-v2/core/form-conditions.js','public/editor-v2/core/form-conditions.d.ts','public/editor-v2/core/form-appearance.js','public/editor-v2/ui/forms-inspector.js','src/core/forms-contract.ts','public/assets/page-renderer.js'],
    ['tests/forms-contract.test.js','tests/forms-palette-contract.test.js','tests/forms-routes.test.js','public/editor-v2/tests/form-appearance.test.js','tests/browser/editor-form-public-page.test.js','tests/browser/editor-forms-inspector.test.js'])
add_editor_scope(['EDT-043','EDT-038'],
    ['public/editor-v2/core/richtext-table-clipboard.js','public/editor-v2/core/table-tsv.js','public/editor-v2/core/richtext-table-operations.js','public/editor-v2/app.js'],
    ['public/editor-v2/tests/richtext-tables.test.js','tests/browser/editor-richtext-table-operations.test.js'])
add_editor_scope(['EDT-019','EDT-038'],
    ['public/editor-v2/core/authored-content.js','public/editor-v2/element-content.css'],
    ['public/editor-v2/tests/carousel-pills-link-glyph.test.js','tests/browser/editor-structured-content.test.js'])
add_editor_scope(['EDT-041','DSN-010','DSN-011','DSN-015'],
    ['src/core/component-usage.ts','src/routes/admin/editor-components.ts','public/editor-v2/ui/component-usage.js','public/editor-v2/core/component-instances.js','public/editor-v2/core/commands.js','public/editor-v2/ui/component-library.js'],
    ['tests/editor-components-routes.test.js','public/editor-v2/tests/component-instances.test.js','tests/browser/editor-component-library.test.js'])
add_editor_scope(['EDT-020','EDT-021','EDT-023','EDT-024'],
    ['public/editor-v2/core/property-registry.js','public/editor-v2/core/canvas-engine.js','public/editor-v2/core/style-snapshot.js','public/editor-v2/core/inspector-style-contract.js','public/assets/page-renderer.js'],
    ['public/editor-v2/tests/visual-effects.test.js','public/editor-v2/tests/capability-contract.test.js','tests/browser/editor-responsive-layout.test.js'])
# Native D continuation: source coverage of explicit authoring and restored owner fences.
add_editor_scope(['EDT-009','EDT-020','EDT-021','EDT-022','EDT-023','EDT-024','EDT-026','EDT-034'],
    ['public/editor-v2/core/property-registry.js','public/editor-v2/core/canvas-engine.js','public/editor-v2/core/canvas-resize-geometry.js','public/editor-v2/app.js','public/assets/page-renderer.js'],
    ['public/editor-v2/tests/visual-effects.test.js','public/editor-v2/tests/canvas-alignment.test.js','public/editor-v2/tests/capability-contract.test.js','tests/browser/editor-responsive-layout.test.js'])
add_editor_scope(['EDT-041','DSN-010','DSN-011','DSN-015'],
    ['public/editor-v2/core/component-instances.js','public/editor-v2/core/component-instances.d.ts','public/editor-v2/core/commands.js','public/editor-v2/ui/component-library.js','public/editor-v2/component-library.css'],
    ['public/editor-v2/tests/component-instances.test.js','tests/browser/editor-component-library.test.js'])
add_editor_scope(['EDT-019','EDT-039','WEB-020'],
    ['public/editor-v2/core/form-conditions.js','public/editor-v2/core/form-conditions.d.ts','public/editor-v2/ui/forms-inspector.js','src/core/forms-contract.ts'],
    ['public/editor-v2/tests/form-appearance.test.js','tests/forms-contract.test.js','tests/forms-palette-contract.test.js','tests/forms-routes.test.js','tests/browser/editor-forms-inspector.test.js','tests/browser/editor-form-public-page.test.js'])
add_editor_scope(['EDT-040'],
    ['public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/motion-keyframes.d.ts','public/editor-v2/ui/motion-keyframes.js','public/editor-v2/motion-keyframes.css'],
    ['public/editor-v2/tests/motion-keyframes.test.js','tests/browser/editor-motion-keyframes.test.js'])
add_editor_scope(['EDT-043','EDT-038'],
    ['public/editor-v2/core/richtext-table-operations.js','public/editor-v2/app.js'],
    ['public/editor-v2/tests/richtext-tables.test.js','tests/browser/editor-richtext-table-operations.test.js'])
add_editor_scope(['EDT-019','EDT-034','EDT-038'],
    ['public/editor-v2/core/authored-content.js','public/editor-v2/element-content.css'],
    ['public/editor-v2/tests/carousel-pills-link-glyph.test.js','tests/editor-d-content-contract.test.js','tests/browser/editor-structured-content.test.js','tests/browser/editor-gallery-crop-parity.test.js'])
add_editor_scope(['EDT-044','EDT-010','WEB-013'],
    ['src/routes/admin/editor-preferences.ts','public/editor-v2/core/canvas-alignment-account.js','public/editor-v2/core/canvas-alignment.js','public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/editor-refresh.css'],
    ['tests/editor-preferences-route.test.js','public/editor-v2/tests/canvas-alignment.test.js','public/editor-v2/tests/canvas-alignment-account.test.js','tests/browser/editor-workspace-appearance.test.js'])
# D-06 A11Y04 compact phone canvas usable hit area and control containment.
add_editor_scope(['EDT-010','EDT-025','EDT-036','QA-005'],
    ['public/editor-v2/editor-refresh.css','public/editor-v2/index.html'],
    ['tests/browser/editor-workspace-appearance.test.js','tests/browser/editor-mobile-workspace-focus.test.js','tests/editor-public-asset-cache-bust.test.js'])
# D-06 A11Y03 light/system-light chrome control contrast, release-gated.
add_editor_scope(['EDT-036','EDT-044','QA-005'],
    ['public/editor-v2/workspace-color-mode.css','public/editor-v2/index.html'],
    ['tests/browser/editor-workspace-appearance.test.js','tests/editor-public-asset-cache-bust.test.js'])
# D-06 W15 actual authored upcoming schedule text and painted surface.
add_editor_scope(['EDT-020','EDT-034','QA-005'],
    ['public/editor-v2/core/schedule-presentation.js','public/editor-v2/schedule-preview.css','public/editor-v2/editor-refresh.css','public/assets/site.css','public/assets/page-renderer.js','public/editor-v2/app.js','public/editor-v2/index.html','public/visual-page.html'],
    ['tests/browser/editor-domain-sources.test.js','tests/browser/sanci-schedule-fallback.test.js','tests/editor-public-asset-cache-bust.test.js'])
# 2026-12-15 saved-preview revision pin: scoped lifecycle and private-route evidence.
add_editor_scope(['EDT-035','EDT-036','EDT-042','WEB-011'],
    ['public/editor-v2/app.js','public/editor-v2/index.html','src/routes/auth/creator-editor.ts','src/routes/auth/creator-workspace.ts','src/core/draft-preview.ts'],
    ['tests/browser/creator-workspace.test.mjs','tests/browser/editor-draft-preview-binding.test.js','tests/editor-public-asset-cache-bust.test.js'])
# D-06 current site-motion policy, canonical hydration-safe header arrival,
# and the actual scoped site-settings single-row storage contract.
add_editor_scope(['EDT-039','EDT-040'],
    ['public/editor-v2/core/site-motion-policy.js','public/editor-v2/core/site-motion-policy.d.ts','public/editor-v2/core/design-tokens.js','public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/motion-style.js','public/assets/sanci-route-arrival.js','public/assets/page-renderer.js','src/routes/auth/creator-editor.ts','src/core/site-presentation.ts'],
    ['public/editor-v2/tests/motion-keyframes.test.js','tests/editor-motion-state-validation.test.js','tests/browser/creator-site-motion-policy.test.mjs','tests/browser/sanci-route-arrival.test.mjs','tests/browser/editor-sanci-route-shell.test.js','tests/browser/editor-sanci-fixed-shell.test.js'])
add_editor_scope(['DSN-001','DSN-002','DSN-004','SET-001','SET-002'],
    ['public/editor-v2/core/design-tokens.js','public/editor-v2/core/site-motion-policy.js','public/assets/admin-design.js','src/core/site-presentation.ts','src/routes/admin/presentation.ts','src/core/site-scoped-settings.ts'],
    ['tests/site-presentation.test.js','tests/web013-site-scoped-settings.test.js','tests/browser/creator-site-motion-policy.test.mjs','tests/browser/sanci-route-arrival.test.mjs'])
# D-06 M4 exact existing authenticated OBS browser-alert motion inheritance.
add_editor_scope(['EDT-040','OBS-005'],
    ['src/core/chatbot-overlay.ts','src/index.ts','public/chatbot-overlay.html','public/chatbot-overlay.css','public/chatbot-overlay.js','public/editor-v2/core/site-motion-policy.js'],
    ['tests/chatbot-overlay.test.js','tests/browser/chatbot-overlay.test.js','tests/browser/creator-overlay-motion.test.mjs'])
# D-06 M3 narrow, validated, self-hosted Lottie vector media.
add_editor_scope(['EDT-040'],
    ['public/editor-v2/core/authored-lottie.js','public/editor-v2/core/lottie-vector.js','public/editor-v2/core/lottie-vector-runtime.js','public/assets/vendor/lottie-light-5.13.0/lottie.min.js','public/assets/vendor/lottie-light-5.13.0/LICENSE.md','public/editor-v2/app.js','public/assets/page-renderer.js','public/editor-v2/element-content.css'],
    ['public/editor-v2/tests/lottie-vector.test.js','tests/browser/lottie-vector-runtime.test.js','tests/browser/creator-lottie-vector.test.mjs'])
add_editor_scope(['RES-001','RES-002','RES-003','RES-008','RES-009','RES-010'],
    ['public/editor-v2/core/lottie-vector.js','public/editor-v2/core/authored-lottie.js','public/editor-v2/core/media-reference-replacement.js','public/editor-v2/core/media-reference-navigation.js','public/editor-v2/ui/element-content-controls.js','src/routes/admin/media.ts','src/core/editor-publication.ts'],
    ['public/editor-v2/tests/lottie-vector.test.js','tests/media-api.test.js','tests/f0-3-route-integration.test.js','tests/browser/creator-lottie-vector.test.mjs'])
# D-06 typed single-animation dotLottie v2 import (canonical JSON only).
add_editor_scope(['EDT-040','RES-001','RES-002','RES-003','RES-006','RES-008','RES-009','RES-010'],
    ['src/core/dotlottie-vector.ts','src/routes/admin/media.ts','public/editor-v2/core/authored-lottie.js','public/editor-v2/ui/element-content-controls.js','public/admin-media.html','public/assets/admin-media.js','public/assets/admin-media-integrity.js'],
    ['tests/dotlottie-vector.test.js','tests/helpers/dotlottie-vector-fixture.mjs','tests/media-api.test.js','tests/browser/creator-lottie-vector.test.mjs','tests/browser/media-worker-storage.test.mjs'])
# D-06 motion design advisory budget, actual native sticky release and opt-in visitor fallback.
add_editor_scope(['EDT-040'],
    ['public/editor-v2/core/motion-audit.js','public/editor-v2/core/design-audit.js','public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/motion-keyframes.d.ts','public/editor-v2/core/commands.js','public/editor-v2/ui/motion-keyframes.js','public/editor-v2/ui/shared-motion-timeline.js','public/editor-v2/core/site-motion-policy.js','public/editor-v2/core/site-motion-policy.d.ts','public/editor-v2/core/design-tokens.js','public/assets/admin-design.js','public/assets/page-renderer.js','public/chatbot-overlay.js','public/chatbot-overlay.html'],
    ['public/editor-v2/tests/design-audit.test.js','tests/browser/editor-design-audit.test.js','public/editor-v2/tests/motion-keyframes.test.js','tests/editor-motion-state-validation.test.js','tests/browser/editor-motion-keyframes.test.js','tests/browser/editor-sticky-motion-release.test.js','tests/browser/creator-sticky-release.test.mjs','tests/site-presentation.test.js','tests/browser/creator-site-motion-policy.test.mjs','tests/browser/sanci-route-arrival.test.mjs','tests/browser/editor-sanci-fixed-shell.test.js','tests/chatbot-overlay.test.js','tests/browser/chatbot-overlay.test.js','tests/browser/creator-overlay-motion.test.mjs'])
add_editor_scope(['QA-005'],
    ['public/editor-v2/core/motion-audit.js','public/editor-v2/core/design-audit.js','public/editor-v2/ui/design-audit.js'],
    ['public/editor-v2/tests/design-audit.test.js','tests/browser/editor-design-audit.test.js'])
add_editor_scope(['OBS-005'],
    ['public/chatbot-overlay.js','public/chatbot-overlay.html','public/editor-v2/core/site-motion-policy.js'],
    ['tests/chatbot-overlay.test.js','tests/browser/chatbot-overlay.test.js','tests/browser/creator-overlay-motion.test.mjs'])
# D-06 bounded native decorated element concurrency, not CSS/global WAAPI counts.
add_editor_scope(['EDT-040','QA-005'],
    ['public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/motion-audit.js','public/editor-v2/core/text-reveal.js','public/editor-v2/core/svg-line-draw.js','public/editor-v2/core/lottie-vector-runtime.js','public/assets/page-renderer.js'],
    ['tests/browser/editor-native-motion-budget.test.js','tests/browser/lottie-vector-runtime.test.js','tests/browser/creator-native-interaction-states.test.mjs','tests/browser/creator-lottie-vector.test.mjs','tests/browser/creator-sticky-release.test.mjs'])
# BR-13 OBS-006 exact managed provider alert source slice; acceptance remains
# unverified for natural events/real display. Do not equate this with Editor or
# broad device metadata, recording only source and test references.
PARTIAL['OBS'] = sorted(set(PARTIAL.get('OBS',[])+[6]))
EXACT_SOURCES['OBS-006'] = ['src/core/managed-provider-source-policy.ts','src/core/twitch-managed-provider-source-store.ts','src/core/twitch-managed-bot-registration-preflight.ts','src/core/chatbot-provider-events.ts','src/core/managed-provider-overlay-alerts.ts','src/routes/admin/managed-provider-source.ts','src/core/tenant-admin-boundary.ts','public/assets/admin-managed-provider-source.js','src/core/chatbot-overlay.ts','public/chatbot-overlay.js','scripts/pending/0138_twitch_managed_provider_source_attempts.sql','scripts/pending/0140_managed_provider_overlay_alerts.sql','scripts/pending/0141_managed_raid_source_and_overlay.sql']
EXACT_TESTS['OBS-006'] = ['tests/twitch-managed-bot-community-worker.test.mjs','tests/twitch-managed-bot-registration-preflight.test.mjs','tests/browser/chatbot-subathon-clock.test.mjs','tests/browser/chatbot-overlay.test.js','tests/web013-tenant-admin-stage.test.js']
# OBS-008 read-only managed stream readiness slice, not actual display
# receipt/complete replay or live stream acceptance.
PARTIAL['OBS'] = sorted(set(PARTIAL.get('OBS',[])+[8]))
EXACT_SOURCES['OBS-008'] = ['src/routes/admin/managed-stream-readiness.ts','src/core/twitch-managed-provider-source-store.ts','src/core/managed-provider-overlay-alerts.ts','src/core/managed-obs-token.ts','src/core/twitch-managed-bot-command-activation.ts','src/core/twitch-managed-bot-timer-capability.ts','src/core/tenant-admin-boundary.ts','public/assets/admin-chatbot-stream-readiness.js']
EXACT_TESTS['OBS-008'] = ['tests/twitch-managed-bot-community-worker.test.mjs','tests/browser/chatbot-subathon-clock.test.mjs','tests/web013-tenant-admin-stage.test.js']
# OBS-005 private visual presets are a narrow source slice; real account
# application, OBS and wider browser-source lifecycle remain distinct.
PARTIAL['OBS'] = sorted(set(PARTIAL.get('OBS',[])+[5]))
EXACT_SOURCES['OBS-005'] = ['src/core/managed-obs-visual.ts','src/routes/admin/managed-obs-visual.ts','src/core/chatbot-overlay.ts','src/core/managed-obs-settings.ts','src/core/managed-obs-token.ts','src/core/tenant-admin-boundary.ts','public/chatbot-overlay.html','public/chatbot-overlay.js','public/chatbot-overlay.css','public/assets/chatbot-overlay-visual.css','public/assets/admin-managed-obs-visual.js','scripts/pending/0142_managed_obs_visual_presets.sql']
EXACT_TESTS['OBS-005'] = ['tests/chatbot-overlay.test.js','tests/twitch-managed-bot-community-worker.test.mjs','tests/browser/admin-managed-obs-settings.test.mjs','tests/browser/chatbot-overlay.test.js','tests/browser/creator-overlay-motion.test.mjs']
# D-06 actual Chromium effective zoom and additional engine acceptance harness.
add_editor_scope(['EDT-040','QA-005'],
    ['public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/lottie-vector-runtime.js'],
    ['tests/browser/editor-motion-keyframes.test.js','tests/browser/editor-sticky-motion-release.test.js','tests/browser/lottie-vector-runtime.test.js'])
# D-06 explicit local authenticated saved-preview timing sample.
add_editor_scope(['EDT-040','EDT-032','QA-005'],
    ['public/editor-v2/core/preview-performance.js','public/assets/page-renderer.js'],
    ['tests/browser/editor-draft-preview-binding.test.js','tests/browser/preview-performance-runtime.test.js','tests/editor-public-asset-cache-bust.test.js'])
# D-06 finite cue labels and playback speed preserve exact motion clocks.
add_editor_scope(['EDT-040','QA-005'],
    ['public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/motion-keyframes.d.ts','public/editor-v2/core/motion-audit.js','public/editor-v2/ui/motion-keyframes.js','public/editor-v2/ui/shared-motion-timeline.js'],
    ['public/editor-v2/tests/motion-keyframes.test.js','public/editor-v2/tests/design-audit.test.js','tests/browser/editor-motion-keyframes.test.js','tests/browser/creator-native-interaction-states.test.mjs'])
# D-06 bounded common-load timed sequence with explicit local Apply/Undo.
add_editor_scope(['EDT-040'],
    ['public/editor-v2/core/shared-motion-timeline.js','public/editor-v2/ui/shared-motion-timeline.js','public/editor-v2/motion-keyframes.css','public/editor-v2/app.js'],
    ['public/editor-v2/tests/shared-motion-timeline.test.js','tests/browser/editor-motion-keyframes.test.js','tests/browser/creator-native-interaction-states.test.mjs'])
# D-06 finite page-local causal chain, natural native finish only.
add_editor_scope(['EDT-040','EDT-041','QA-005'],
    ['public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/shared-motion-timeline.js','public/editor-v2/ui/shared-motion-timeline.js','public/editor-v2/core/commands.js','public/editor-v2/core/component-instances.js','public/editor-v2/core/editor-templates.js','src/routes/admin/pages.ts','src/routes/public/pages.ts'],
    ['public/editor-v2/tests/shared-motion-timeline.test.js','public/editor-v2/tests/editor-templates.test.js','tests/editor-motion-state-validation.test.js','tests/browser/editor-motion-keyframes.test.js','tests/browser/editor-native-motion-budget.test.js','tests/browser/creator-native-interaction-states.test.mjs','tests/web013-tenant-pages-editor.test.js','tests/public-page-catalog.test.js'])
# D-06 optional typed 3D perspective/tilt track; native bounded geometry gate.
add_editor_scope(['EDT-040','QA-005'],
    ['public/editor-v2/core/motion-keyframes.js','public/editor-v2/core/motion-keyframes.d.ts','public/editor-v2/core/shared-motion-timeline.js','public/editor-v2/core/motion-audit.js','public/editor-v2/ui/motion-keyframes.js'],
    ['public/editor-v2/tests/motion-keyframes.test.js','public/editor-v2/tests/shared-motion-timeline.test.js','tests/editor-motion-state-validation.test.js','tests/browser/editor-motion-keyframes.test.js','tests/browser/editor-native-motion-budget.test.js','tests/browser/creator-native-interaction-states.test.mjs','.github/workflows/editor-core-test.yml'])
# Preserve every referenced existing check and avoid repeated source paths.
for entries in (EXACT_SOURCES, EXACT_TESTS):
    for key, paths in entries.items():
        entries[key] = list(dict.fromkeys(paths))
TEST_GLOBS = {
 'ADM':['tests/admin-home*'], 'WEB':['tests/f1-1-*','tests/f0-3-route*','tests/web013-runtime*'],
 'EDT':['public/editor-v2/tests/*.test.js','tests/browser/editor-*.test.js','tests/editor-*.test.js','tests/f0-3-route*'],
 'DSN':['tests/site-presentation*','tests/browser/editor-design-tokens*'],
 'RES':['tests/media-*.test.js','tests/browser/admin-media*.test.js','tests/browser/editor-media*.test.js'],
 'INT':['tests/twitch-*.test.js'], 'SCH':['public/editor-v2/tests/schedule*','tests/twitch-*.test.js'],
 'SEC':['tests/*ownership*.test.js','tests/web013-*tenant*.test.js','tests/web013-site-membership*','tests/auth-session*'],
 'OPS':['tests/d1-*.py','tests/d1-*.mjs','tests/web013-manual*'],
 'QA':['tests/f0-3-route*','tests/browser/editor-layout*','tests/d1-*.py'],
 'SET':['tests/web013-site-scoped-settings*','tests/web013-runtime*'],
 'SEO':['tests/web013-runtime*','tests/f1-1-public-route*'],
 'DYN':['public/editor-v2/tests/schedule*','tests/f0-3-route*'],
 'HELP':['tests/browser/editor-ux-p0*'], 'TEAM':['tests/web013-tenant-*.test.js','tests/web013-site-membership*'],
}

# YouTube management is partial source, not a live-acceptance certificate.
EXACT_SOURCES['INT-013'] += ['src/core/youtube-studio.mjs','src/core/youtube-studio.d.mts','src/routes/integrations/youtube-studio.ts','public/admin-youtube-studio.html','public/admin-youtube-studio.css','public/admin-youtube-studio.js']
EXACT_TESTS['INT-013'] = list(dict.fromkeys(EXACT_TESTS['INT-013'] + ['tests/youtube-studio.test.mjs','tests/youtube-studio-expanded.test.mjs','tests/youtube-studio-images.test.mjs','tests/youtube-studio-layout.test.mjs','tests/youtube-studio-branding.test.mjs','tests/youtube-studio-comments.test.mjs','tests/youtube-studio-bulk.test.mjs','tests/youtube-studio-media.test.mjs','tests/youtube-studio-live-analytics.test.mjs','tests/youtube-studio-live-control.test.mjs','tests/youtube-studio-upload.test.mjs','tests/youtube-studio-reports.test.mjs','tests/youtube-studio-tenant-admission.test.mjs']))

# 2026-12-25 WOFF2 descriptor slice: explicit registry and public-delivery sources;
# these mappings remain source/test candidates, not feature acceptance.
EXACT_SOURCES['RES-013'] = SOURCES['RES'] + ['public/assets/admin-media.js','public/admin-media.html','src/routes/auth/creator-workspace.ts','src/routes/auth/creator-editor.ts','src/core/domain/contracts.ts','public/editor-v2/core/font-registry.js','public/editor-v2/app.js','public/assets/page-renderer.js','scripts/pending/0079_media_font_face_descriptors.sql','scripts/d1/manual-migrations.json','scripts/web013-migration-safety-gate.mjs']
EXACT_TESTS['RES-013'] = ['tests/browser/creator-font-lifecycle.test.mjs','tests/browser/media-worker-storage.test.mjs','tests/media-api.test.js','tests/media-font-face-migration.test.js','tests/web013-live-activation-contract.test.js','tests/browser/editor-font-asset-picker.test.js','tests/browser/admin-media-library.test.js','tests/editor-public-asset-cache-bust.test.js']

# BR-02/03/18 bilingual starter catalogue, reviewed source and tests only.
EXACT_SOURCES['INT-011'] = list(dict.fromkeys(EXACT_SOURCES['INT-011'] + ['public/admin-chatbot-presets.js']))
EXACT_TESTS['INT-011'] = list(dict.fromkeys(EXACT_TESTS['INT-011'] + ['tests/chatbot-command-presets.test.js','tests/browser/chatbot-managed-tenant-automation-ui.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs']))

# 2026-12-28 reconciliation: exact narrow released/fixture slices; none
# certifies the complete domain contract. Preserve existing source paths.
PARTIAL['INT'] = sorted(set(PARTIAL['INT']+[17]))
PARTIAL['LIV'] = sorted(set(PARTIAL.get('LIV',[])+[6]))
PARTIAL['ADM'] = sorted(set(PARTIAL['ADM']+[13]))
PARTIAL['OBS'] = sorted(set(PARTIAL['OBS']+[7,10]))
PARTIAL['AUT'] = sorted(set(PARTIAL.get('AUT',[])+[1,2,3,4,6,8,9]))
_alerts = ['src/core/managed-provider-source-policy.ts','src/core/twitch-managed-provider-source-store.ts','src/core/managed-provider-overlay-alerts.ts','src/routes/admin/managed-provider-source.ts','src/core/tenant-admin-boundary.ts','public/assets/admin-managed-provider-source.js','scripts/pending/0138_twitch_managed_provider_source_attempts.sql','scripts/pending/0140_managed_provider_overlay_alerts.sql','scripts/pending/0141_managed_raid_source_and_overlay.sql']
_alert_tests = ['tests/twitch-managed-bot-registration-preflight.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/browser/chatbot-subathon-clock.test.mjs']
_readiness = ['src/routes/admin/managed-stream-readiness.ts','public/assets/admin-chatbot-stream-readiness.js','src/core/tenant-admin-boundary.ts','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/admin-community.html']
_readiness_tests = ['tests/twitch-managed-bot-community-worker.test.mjs','tests/browser/chatbot-studio-command-library.test.mjs','tests/browser/chatbot-subathon-clock.test.mjs']
_starter = ['src/core/chatbot-commands.ts','src/core/chatbot-workspace.ts','src/core/twitch-managed-bot-command-activation.ts','public/admin-chatbot-presets.js','public/admin-chatbot.js','public/assets/admin-tenant-chatbot.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html']
_starter_tests = ['tests/chatbot-command-presets.test.js','tests/chatbot-commands.test.js','tests/twitch-managed-bot-command-activation.test.mjs','tests/browser/chatbot-managed-tenant-automation-ui.test.mjs']
_appearance = ['src/core/managed-obs-visual.ts','src/routes/admin/managed-obs-visual.ts','src/core/chatbot-overlay.ts','public/chatbot-overlay.js','public/assets/chatbot-overlay-visual.css','public/assets/admin-managed-obs-visual.js','public/assets/admin-overlay-alert-preview.js','scripts/pending/0142_managed_obs_visual_presets.sql']
_appearance_tests = ['tests/twitch-managed-bot-community-worker.test.mjs','tests/browser/admin-managed-obs-settings.test.mjs','tests/browser/admin-overlay-alert-preview.test.mjs','tests/browser/chatbot-studio-command-library.test.mjs']
for _id,_src,_tests in [
 ('INT-011',_alerts+_readiness+_starter+_appearance,_alert_tests+_readiness_tests+_starter_tests+_appearance_tests),
 ('INT-017',_alerts,_alert_tests),('INT-020',_alerts+_readiness,_alert_tests+_readiness_tests),('LIV-006',_alerts,_alert_tests),('ADM-013',_readiness,_readiness_tests),
 ('OBS-005',_appearance+_readiness,_appearance_tests+_readiness_tests),('OBS-006',_alerts,_alert_tests),('OBS-007',_starter+_readiness,_starter_tests+_readiness_tests),('OBS-008',_readiness+_alerts,_readiness_tests+_alert_tests),('OBS-010',_appearance,_appearance_tests),
 ('AUT-001',_alerts,_alert_tests),('AUT-002',_alerts,_alert_tests),('AUT-003',_starter+['src/core/chatbot-flows.ts','src/core/twitch-managed-bot-keyword-flow.ts'],_starter_tests+['tests/chatbot-flows.test.js','tests/twitch-managed-bot-keyword-flow.test.mjs']),
 ('AUT-004',_alerts+_starter,_alert_tests+_starter_tests),('AUT-006',_alerts,_alert_tests),('AUT-008',_readiness+['src/core/chatbot-private-activity-timeline.ts'],_readiness_tests),('AUT-009',_starter+_appearance,_starter_tests+_appearance_tests),
]:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id, []) + _src))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id, []) + _tests))

# 49.7.A E/P0.1 existing readiness guidance and canonical task navigation.
# The same API and synthetic components are reused; this is not full onboarding.
_guided = ['public/assets/admin-chatbot-stream-readiness.js','public/assets/admin-managed-provider-source.js','public/assets/admin-managed-obs-token.js','public/assets/admin-overlay-alert-preview.js','public/admin-chatbot-simulator.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/admin-community.html']
_guided_tests = ['tests/browser/chatbot-studio-command-library.test.mjs','tests/browser/chatbot-subathon-clock.test.mjs','tests/browser/admin-managed-obs-token.test.mjs','tests/browser/admin-overlay-alert-preview.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs']
for _id in ['ADM-011','ADM-013','INT-011','INT-020','OBS-007','OBS-008','AUT-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _guided))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _guided_tests))
for _id,_path in [('INT-017','public/assets/admin-managed-provider-source.js'),('OBS-006','public/assets/admin-managed-provider-source.js'),('OBS-005','public/assets/admin-managed-obs-token.js'),('OBS-010','public/assets/admin-overlay-alert-preview.js')]:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,[]) + [_path]))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _guided_tests))

# 49.7.A E/P0.2: shared fail-closed, tenant-scoped stored moderation review.
PARTIAL['COM'] = sorted(set(PARTIAL.get('COM',[])+[9,12]))
# This is the diagnostic read-only slice, not policy/enforcement parity.
_mod_review = ['public/admin-chatbot-moderation-review.js','public/admin-chatbot-moderation-review.css','public/admin-chatbot-health.js','public/assets/admin-tenant-chatbot.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html','src/core/tenant-admin-boundary.ts','src/core/twitch-managed-bot-moderation-diagnostics.ts','src/routes/admin/managed-bot-moderation-diagnostics.ts']
_mod_review_tests = ['tests/chatbot-managed-activity-timeline.test.js','tests/chatbot-moderation-review.test.mjs','tests/twitch-managed-bot-moderation-diagnostics.test.mjs','tests/browser/admin-chatbot.test.js','tests/browser/chatbot-managed-tenant-moderation-ui.test.mjs','tests/browser/chatbot-private-activity-timeline.test.js','tests/twitch-managed-bot-community-worker.test.mjs']
for _id in ['ADM-011','ADM-013','INT-011','INT-020','OBS-007','AUT-008','AUT-009','COM-009','COM-012']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _mod_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _mod_review_tests))

# 49.7.A E/P0.3: strict shared native EventSub read-only inventory/history UX.
_native_review = ['public/assets/admin-native-eventsub-review.js','public/assets/admin-native-eventsub-review.css','public/admin-integrations.html','public/admin-integrations.js','public/admin-tenant-twitch.html','public/assets/admin-tenant-twitch.js','src/routes/integrations/twitch-eventsub-admin.ts','src/core/twitch-eventsub.ts']
_native_review_tests = ['tests/browser/twitch-content-library.test.mjs','tests/native-eventsub-review.test.mjs','tests/browser/admin-integrations.test.js','tests/browser/twitch-tenant-management.test.mjs','tests/twitch-native-eventsub-correlation-worker.test.mjs','tests/twitch-tenant-management-read.test.mjs','tests/twitch-eventsub-admin-route.test.js','tests/integrations-admin-contract.test.js','tests/worker-production-source-smoke.test.mjs']
for _id in ['ADM-013','INT-011','INT-017','INT-020','AUT-008']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _native_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _native_review_tests))

# 49.7.A E/P1.1: existing own community target/lifecycle/maintenance read and local preview review.
_community_review = ['public/admin-chatbot-community.js','public/assets/admin-chatbot-community-review.css','public/admin-chatbot.html','public/admin-chatbot.js','public/admin-tenant-chatbot.html','public/assets/admin-tenant-chatbot.js','src/routes/admin/chatbot.ts','src/core/twitch-managed-bot-community-authoring.ts','src/core/twitch-managed-bot-community-lifecycle.ts','src/core/twitch-managed-bot-community-maintenance.ts']
_community_review_tests = ['tests/chatbot-community-review.test.mjs','tests/browser/chatbot-community-authoring.test.js','tests/twitch-managed-bot-community-worker.test.mjs','tests/twitch-managed-bot-community-authoring.test.mjs','tests/twitch-managed-bot-community-lifecycle.test.mjs','tests/worker-production-source-smoke.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _community_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _community_review_tests))

# 49.7.A E/P1.2: shared typed bot timer local authoring and exact compiler schedule preview.
PARTIAL['AUT'] = sorted(set(PARTIAL.get('AUT',[])+[5]))
_timer_authoring = ['public/admin-chatbot-timer-authoring.js','public/admin-chatbot.css','public/admin-chatbot.html','public/admin-chatbot.js','public/admin-tenant-chatbot.html','public/assets/admin-tenant-chatbot.js','public/assets/admin-chatbot-timer-preview.js','src/core/tenant-admin-boundary.ts','src/core/chatbot-timers.ts','src/routes/admin/chatbot.ts']
_timer_authoring_tests = ['tests/chatbot-timer-authoring.test.js','tests/chatbot-timers.test.js','tests/browser/admin-chatbot.test.js','tests/browser/chatbot-studio-timer-library.test.mjs','tests/browser/chatbot-studio-timer-agenda.test.mjs','tests/browser/chatbot-timer-schedule-preview.test.js','tests/twitch-managed-bot-community-worker.test.mjs','tests/worker-production-source-smoke.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-003','AUT-005','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _timer_authoring))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _timer_authoring_tests))

# 49.7.A E/P1.2 continuation: bound, normalized own stored timer release vs saved draft comparison.
_timer_compare = ['src/core/twitch-managed-bot-timer-comparison.ts','src/core/twitch-managed-bot-timer-store.ts','src/routes/admin/managed-bot-timer-runtime.ts','src/core/chatbot-workspace.ts','src/core/twitch-managed-bot-timer-capability.ts','public/admin-managed-bot-registration.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html']
_timer_compare_tests = ['tests/twitch-managed-bot-tenant-workspace.test.mjs','tests/twitch-managed-bot-timer-store.test.mjs','tests/twitch-managed-bot-timer-runtime-route.test.mjs','tests/browser/chatbot-managed-timer-runtime.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/worker-production-source-smoke.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-003','AUT-005','AUT-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _timer_compare))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _timer_compare_tests))

# 49.7.A E/P1.2 FAQ batch shared exact local Unicode phrase/alias authoring.
_faq_batch = ['public/admin-chatbot-faq-batch.js','public/admin-chatbot-flow.js','public/admin-chatbot.css','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/assets/admin-tenant-chatbot.js','src/core/tenant-admin-boundary.ts','src/core/chatbot-keywords.ts','src/core/chatbot-workspace.ts']
_faq_batch_tests = ['tests/chatbot-faq-batch.test.js','tests/browser/chatbot-studio-flow-quickstart.test.mjs','tests/browser/chatbot-managed-tenant-automation-ui.test.mjs','tests/browser/chatbot-managed-tenant-workspace.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/worker-production-source-smoke.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-002','AUT-003','AUT-004','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _faq_batch))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _faq_batch_tests))


# 49.7.A E/P1.3 narrow advisory native Twitch capability and scope/stage review.
PARTIAL['INT'] = sorted(set(PARTIAL['INT']+[18]))
_capability_review = ['src/core/twitch-native-capability-review.ts','src/core/twitch-permission-catalog.ts','src/core/twitch-permission-state.ts','src/core/tenant-admin-boundary.ts','src/routes/integrations/twitch-extra.ts','public/assets/twitch-authorization-diagnostic.js','public/assets/twitch-authorization-diagnostic.css','public/admin-integrations.html','public/admin-tenant-twitch.html']
_capability_review_tests = ['tests/twitch-native-capability-review.test.mjs','tests/fixtures/twitch-native-capability-review.json','tests/twitch-tenant-account-catalog.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs','tests/browser/twitch-tenant-management.test.mjs','tests/worker-production-source-smoke.test.mjs']
for _id in ['ADM-013','INT-011','INT-018','INT-020']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _capability_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _capability_review_tests))



# 49.7.A E/P1.4 exact shared native stream chat literal and own local dependency readiness.
_native_stream_flow = ['src/routes/admin/managed-stream-readiness.ts','src/core/twitch-managed-bot-stream-rules.ts','src/core/twitch-managed-bot-command-activation.ts','src/core/twitch-managed-bot-registration-store.ts','public/assets/admin-chatbot-command-flow.js','public/assets/admin-chatbot-stream-readiness.js','public/admin-chatbot-flow.js','public/assets/admin-tenant-chatbot.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/admin-community.html']
_native_stream_flow_tests = ['tests/chatbot-native-stream-readiness.test.js','tests/browser/chatbot-studio-flow-quickstart.test.mjs','tests/browser/chatbot-managed-tenant-automation-ui.test.mjs','tests/browser/chatbot-subathon-clock.test.mjs','tests/browser/chatbot-studio-command-library.test.mjs','tests/browser/chatbot-overlay.test.js','tests/twitch-managed-bot-cost-worker.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/worker-production-source-smoke.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','OBS-008','AUT-002','AUT-004','AUT-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _native_stream_flow))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _native_stream_flow_tests))



# 49.7.A E/P1.4 continuation: shared own synthetic flow result and source-family review.
_synthetic_flow_review = ['src/core/chatbot-workspace.ts','src/core/chatbot-flows.ts','src/core/chatbot-provider-events.ts','src/core/managed-provider-source-policy.ts','src/core/twitch-managed-bot-stream-rules.ts','src/core/tenant-admin-boundary.ts','public/admin-chatbot-simulator.js','public/admin-chatbot.css','public/admin-chatbot-flow.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html']
_synthetic_flow_review_tests = ['tests/chatbot-flow-simulation-review.test.js','tests/chatbot-onboarding-simulator.test.js','tests/chatbot-workspace.test.js','tests/browser/chatbot-studio-flow-quickstart.test.mjs','tests/browser/admin-chatbot.test.js','tests/browser/admin-chatbot-flow.test.js','tests/browser/chatbot-managed-tenant-workspace.test.mjs','tests/web013-tenant-admin-stage.test.js','tests/twitch-managed-bot-community-worker.test.mjs','tests/worker-production-source-smoke.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','OBS-008','AUT-002','AUT-004','AUT-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _synthetic_flow_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _synthetic_flow_review_tests))


# 49.7.A E/P1.4 exact existing native stream receipt projection and shared health timeline.
_native_stream_receipt_review = ['src/core/twitch-managed-bot-activity-timeline.ts','src/core/twitch-managed-bot-stream-rules.ts','src/core/twitch-managed-bot-stream-runtime.ts','src/core/chatbot-health.ts','src/routes/admin/chatbot.ts','scripts/pending/0081_twitch_managed_stream_receipts.sql','public/admin-chatbot-health.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html']
_native_stream_receipt_review_tests = ['tests/chatbot-managed-activity-timeline.test.js','tests/browser/chatbot-private-activity-timeline.test.js','tests/twitch-managed-bot-cost-worker.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','OBS-008','AUT-002','AUT-004','AUT-008']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _native_stream_receipt_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _native_stream_receipt_review_tests))


# 49.7.A E/P1.5 exact bounded virtual-point hold review and separate spendable sample.
_virtual_cost_review = ['src/core/twitch-managed-bot-cost-hold-review.ts','src/routes/admin/chatbot.ts','scripts/pending/0071_twitch_managed_cost_command_escrow.sql','scripts/pending/0072_twitch_managed_cost_hold_review.sql','public/assets/admin-chatbot-cost-holds.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html']
_virtual_cost_review_tests = ['tests/browser/chatbot-managed-cost-holds-ui.test.mjs','tests/twitch-managed-bot-tenant-workspace.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-004','AUT-008']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _virtual_cost_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _virtual_cost_review_tests))


# 49.7.A E/P2.1 existing shared disabled timer presets and atomic session pack.
_session_timer_presets = ['public/admin-chatbot-presets.js','.github/workflows/twitch-integration-check.yml','public/admin-chatbot-timer-authoring.js','public/admin-chatbot.css','public/admin-chatbot.html','public/admin-chatbot.js','public/admin-tenant-chatbot.html','public/assets/admin-tenant-chatbot.js','public/assets/admin-chatbot-timer-preview.js','src/core/chatbot-timers.ts','src/core/chatbot-workspace.ts','src/routes/admin/chatbot.ts']
_session_timer_preset_tests = ['tests/chatbot-command-presets.test.js','tests/browser/chatbot-studio-timer-library.test.mjs','tests/browser/chatbot-studio-timer-agenda.test.mjs','tests/browser/chatbot-managed-tenant-automation-ui.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/chatbot-timer-authoring.test.js','tests/chatbot-timers.test.js']
for _id in ['ADM-013','INT-011','OBS-007','AUT-003','AUT-005','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _session_timer_presets))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _session_timer_preset_tests))

# 49.7.A E/P2.1 BR-11: exact own sampled media moderation review lifecycle.
_media_review = ['public/assets/admin-community-media-request-review.js','public/assets/admin-community-quote-library.css','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/admin-community.html','src/core/community-media-request-review.ts','src/routes/admin/community-media-request-review.ts','src/core/tenant-admin-boundary.ts','scripts/pending/0118_community_media_request_reviews.sql']
_media_review_tests = ['tests/browser/chatbot-media-request-review.test.mjs','tests/chatbot-media-request-catalog.test.js','tests/twitch-managed-bot-community-worker.test.mjs','tests/browser/chatbot-media-request-catalog.test.mjs','tests/browser/chatbot-media-playback.test.mjs','tests/browser/chatbot-media-priority.test.mjs','tests/browser/chatbot-media-queue-public.test.mjs','tests/browser/chatbot-media-transport.test.mjs','tests/browser/chatbot-media-obs.test.mjs','tests/browser/chatbot-media-now-playing.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','OBS-008','AUT-004','AUT-008','RES-007']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _media_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _media_review_tests))

# 49.7.A E/P2.1 BR-12: exact private local TTS voice chooser.
_tts_voice_review = ['public/assets/admin-community-tts-draft.js','public/assets/admin-community-quote-library.css','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/admin-community.html','src/core/community-tts-draft.ts','src/routes/admin/community-tts-draft.ts','src/core/private-admin-ready-pack.mjs','src/core/tenant-admin-boundary.ts','scripts/pending/0127_community_tts_profile_drafts.sql']
_tts_voice_review_tests = ['tests/browser/chatbot-media-request-review.test.mjs','tests/browser/chatbot-media-request-catalog.test.mjs','tests/browser/chatbot-tts-draft.test.mjs','tests/chatbot-tts-draft.test.js','tests/twitch-managed-bot-community-worker.test.mjs','tests/browser/chatbot-tts-admission.test.mjs','tests/browser/chatbot-tts-review.test.mjs','tests/browser/chatbot-tts-speech-grant.test.mjs','tests/browser/chatbot-tts-transport.test.mjs']
for _id in ['ADM-013','INT-011','OBS-005','OBS-006','OBS-007','OBS-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _tts_voice_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _tts_voice_review_tests))

# 49.7.A E/P2.1 BR-04: exact own sampled integer counter history integrity.
_counter_review = ['public/assets/admin-chatbot-named-counters.js','public/assets/admin-chatbot-named-counters.css','public/admin-chatbot.html','public/admin-tenant-chatbot.html','src/core/chatbot-named-counters.ts','src/routes/admin/chatbot-named-counters.ts','src/core/private-admin-ready-pack.mjs','src/core/tenant-admin-boundary.ts','scripts/pending/0082_chatbot_named_integer_counters.sql']
_counter_review_tests = ['tests/chatbot-named-counters.test.js','tests/browser/chatbot-named-counters.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs','tests/browser/chatbot-studio-command-builder.test.mjs','tests/browser/chatbot-managed-tenant-workspace.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-004','AUT-006','AUT-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _counter_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _counter_review_tests))

# 49.7.A E/P2.1 BR-02/04 exact private quote review, source and existing command boundaries.
_quote_review = ['public/assets/admin-community-quote-library.js','public/assets/admin-community-quote-library.css','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/admin-community.html','src/core/community-quote-library.ts','src/routes/admin/community-quotes.ts','src/core/private-admin-ready-pack.mjs','src/core/tenant-admin-boundary.ts','scripts/pending/0088_community_quote_library.sql','public/assets/admin-chatbot-quote-command.js']
_quote_review_tests = ['tests/chatbot-community-quote-library.test.js','tests/browser/chatbot-community-quote-library.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/browser/chatbot-studio-command-builder.test.mjs','tests/browser/chatbot-media-request-review.test.mjs','tests/browser/chatbot-tts-draft.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-004','AUT-006','AUT-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _quote_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _quote_review_tests))

# 49.7.A E/P2.1 BR-02 exact quote command binding sample, no-code draft boundary.
_quote_binding_review = ['public/assets/admin-community-quote-sample.js','public/assets/admin-community-quote-library.js','public/assets/admin-community-quote-library.css','public/assets/admin-chatbot-quote-command.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/admin-community.html','src/core/community-quote-library.ts','src/routes/admin/community-quotes.ts','src/core/chatbot-quote-command-context.ts','src/core/tenant-admin-boundary.ts','public/admin-chatbot.js','public/assets/admin-tenant-chatbot.js']
_quote_binding_tests = ['tests/chatbot-quote-command.test.js','tests/chatbot-community-quote-library.test.js','tests/browser/chatbot-community-quote-library.test.mjs','tests/browser/chatbot-studio-command-builder.test.mjs','tests/browser/chatbot-managed-tenant-workspace.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-004','AUT-006','AUT-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _quote_binding_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _quote_binding_tests))

# 49.7.A E/P2.1 BR-10 shared private quiz/poll draft review, not live session/vote/result.
_game_draft_review = ['public/assets/admin-community-game-drafts.js','public/assets/admin-community-quiz-drafts.js','public/assets/admin-community-poll-drafts.js','public/assets/admin-community-quote-library.css','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/admin-community.html','src/core/community-quiz-drafts.ts','src/core/community-poll-drafts.ts','src/routes/admin/community-quiz-drafts.ts','src/routes/admin/community-poll-drafts.ts','src/core/tenant-admin-boundary.ts','src/core/private-admin-ready-pack.mjs','scripts/pending/0101_community_quiz_drafts.sql','scripts/pending/0110_community_poll_drafts.sql']
_game_draft_tests = ['tests/chatbot-quiz-drafts.test.js','tests/chatbot-poll-drafts.test.js','tests/browser/chatbot-quiz-drafts.test.mjs','tests/browser/chatbot-poll-drafts.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-004','AUT-006','AUT-008','AUT-009','COM-004']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _game_draft_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _game_draft_tests))

# 49.7.A E/P2.1 BR-08 private point-drop draft lifecycle, exact schema and existing CAS.
_drop_draft_review = ['public/assets/admin-community-point-drop-drafts.js','public/assets/admin-community-quote-library.css','public/admin-chatbot.html','public/admin-tenant-chatbot.html','public/admin-community.html','src/core/community-point-drop-drafts.ts','src/routes/admin/community-point-drop-drafts.ts','src/core/community-point-drop-runtime.ts','src/core/community-point-drop-chat-controls.ts','src/core/tenant-admin-boundary.ts','src/core/private-admin-ready-pack.mjs','scripts/pending/0089_community_point_drop_drafts.sql']
_drop_draft_tests = ['tests/chatbot-point-drop-drafts.test.js','tests/browser/chatbot-point-drop-drafts.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/browser/chatbot-point-drop-sessions.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-004','AUT-005','AUT-006','AUT-008','AUT-009','COM-012']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _drop_draft_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _drop_draft_tests))

# 49.7.A E/P2.1 BR-07 private sampled points leaderboard; not public rank or watchtime.
_rank_review = ['public/assets/admin-chatbot-points-rank.js','public/admin-chatbot.js','public/assets/admin-tenant-chatbot.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html','src/core/chatbot-workspace.ts','src/core/tenant-admin-boundary.ts','src/routes/admin/chatbot.ts','src/core/chatbot-loyalty.ts','scripts/pending/0044_chatbot_automation.sql']
_rank_tests = ['tests/chatbot-managed-points-read.test.mjs','tests/browser/chatbot-managed-tenant-workspace.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-008']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _rank_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _rank_tests))

# 49.7.A E/P2.1 BR-07 private sampled own viewer account, not public/actual watchtime.
_account_review = ['public/assets/admin-chatbot-points-account.js','public/admin-chatbot.js','public/assets/admin-tenant-chatbot.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html','src/core/chatbot-workspace.ts','src/core/tenant-admin-boundary.ts','src/routes/admin/chatbot.ts','src/core/chatbot-rewards.ts','src/core/chatbot-loyalty.ts','scripts/pending/0044_chatbot_automation.sql']
_account_tests = ['tests/chatbot-managed-points-read.test.mjs','tests/browser/chatbot-managed-tenant-workspace.test.mjs','tests/browser/chatbot-managed-cost-authoring-ui.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs']
for _id in ['ADM-013','INT-011','OBS-007','AUT-008']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _account_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _account_tests))


# 49.7.A E/P2.1 BR-09 private reward catalog, selected historical review; not public shop.
_reward_review = ['public/assets/admin-chatbot-reward-review.js','public/admin-chatbot-controls.js','public/assets/admin-tenant-chatbot-rewards.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html','src/core/tenant-admin-boundary.ts','src/routes/admin/chatbot.ts','src/core/chatbot-rewards.ts','scripts/pending/0045_chatbot_rewards.sql','scripts/pending/0070_twitch_managed_viewer_rewards.sql']
_reward_tests = ['tests/chatbot-reward-review.test.js','tests/chatbot-managed-rewards.test.js','tests/browser/chatbot-managed-rewards.test.mjs','tests/browser/admin-chatbot.test.js','tests/browser/chatbot-managed-tenant-workspace.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs']
for _id in ['ADM-013','OBS-007','AUT-004','AUT-008']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _reward_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _reward_tests))


# 49.7.A E/P2.1 BR-09 own self-only reward status: separate source stage and disabled local sample.
_reward_status_review = ['public/assets/admin-chatbot-reward-status.js','public/admin-chatbot.js','public/assets/admin-tenant-chatbot.js','public/admin-chatbot.html','public/admin-tenant-chatbot.html','src/core/tenant-admin-boundary.ts','src/routes/admin/chatbot.ts','src/core/chatbot-reward-status-context.ts','src/core/chatbot-health.ts','src/core/twitch-managed-bot-command-activation.ts','scripts/pending/0096_chatbot_reward_self_status_index.sql']
_reward_status_tests = ['tests/chatbot-reward-status-review.test.js','tests/browser/chatbot-studio-command-builder.test.mjs','tests/browser/chatbot-managed-tenant-workspace.test.mjs','tests/twitch-managed-bot-community-worker.test.mjs','tests/twitch-managed-bot-cost-worker.test.mjs']
for _id in ['ADM-013','OBS-007','AUT-004','AUT-008','AUT-009']:
    EXACT_SOURCES[_id] = list(dict.fromkeys(EXACT_SOURCES.get(_id,SOURCES.get(_id.split('-')[0],[])) + _reward_status_review))
    EXACT_TESTS[_id] = list(dict.fromkeys(EXACT_TESTS.get(_id,[]) + _reward_status_tests))


# Youfreely competitive P1: current saved read-only token reference map only.
PARTIAL['DSN'] += [3]
EXACT_SOURCES['DSN-003'] = ['src/core/design-token-usage.ts','src/routes/admin/presentation.ts','src/routes/auth/creator-workspace.ts','src/routes/admin/editor-components.ts','src/routes/admin/editor-templates.ts','public/editor-v2/core/design-tokens.js','public/editor-v2/core/design-tokens.d.ts','public/admin-design.html','public/assets/admin-design.js','public/assets/admin-design.css']
EXACT_TESTS['DSN-003'] = ['tests/site-presentation.test.js','tests/editor-components-routes.test.js','tests/editor-templates-routes.test.js','tests/browser/creator-workspace.test.mjs','tests/browser/admin-v3-brand-styles.test.mjs','tests/browser/editor-design-tokens.test.js']

# D-06: explicit same saved revision comparison and per-device dimensions, no implicit publish.
add_editor_scope(['EDT-025','EDT-032','RES-001'],
    ['public/editor-v2/app.js','public/editor-v2/core/viewport-width.js','public/assets/page-renderer.js','src/routes/auth/creator-editor.ts'],
    ['public/editor-v2/tests/viewport-size.test.js','tests/browser/editor-draft-preview-binding.test.js','tests/browser/editor-responsive-layout.test.js','tests/editor-public-asset-cache-bust.test.js'])

# D-06: authenticated preview session preferences and actual frame-bound author scope.
add_editor_scope(['EDT-025','EDT-032'],
    ['public/assets/page-renderer.js','public/visual-page.html','src/routes/public/sanci-brand.ts'],
    ['tests/browser/editor-draft-preview-binding.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])

# D-06: local three-viewport draft snapshot, no script/network writes/publish.
add_editor_scope(['EDT-025','EDT-032'],
    ['public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/core/local-draft-preview.js','public/editor-v2/editor-refresh.css'],
    ['tests/browser/editor-responsive-layout.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])


# Inspector preferences remain private, revision-fenced canonical property identifiers.
add_editor_scope(['EDT-021','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/core/inspector-property-preferences.js','public/editor-v2/ui/inspector-shortcuts.js','src/routes/admin/editor-preferences.ts'],
    ['tests/editor-preferences-route.test.js','tests/editor-palette-preferences.test.js','tests/browser/editor-workspace-appearance.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])


# D-06: current-page ephemeral canonical selection navigation.
add_editor_scope(['EDT-006','EDT-025','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/ui/recent-layer-selection.js','public/editor-v2/editor-refresh.css'],
    ['public/editor-v2/tests/selection-breadcrumb.test.js','tests/browser/editor-selection-breadcrumb.test.js','tests/browser/editor-layer-tree-persistence.test.js','tests/browser/editor-selection-draft-guard.test.js','tests/editor-public-asset-cache-bust.test.js'])


# D-06: explicit current-scope typed Inspector property group clipboard.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/ui/inspector-property-group-copy.js','public/editor-v2/editor-refresh.css'],
    ['public/editor-v2/tests/style-snapshot.test.js','tests/editor-multi-validation.test.js','tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/browser/editor-layer-tree-persistence.test.js','tests/browser/editor-selection-draft-guard.test.js','tests/editor-public-asset-cache-bust.test.js'])


# D-06: bounded, private and portable named property-group presets.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/core/named-property-group-presets.js','public/editor-v2/ui/named-property-group-presets.js','src/routes/admin/editor-preferences.ts'],
    ['public/editor-v2/tests/style-snapshot.test.js','tests/editor-preferences-route.test.js','tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])


# D-06: explicit portable property preset export/import, target preview and disclosure race.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/core/named-property-group-presets.js','public/editor-v2/ui/named-property-group-presets.js','public/editor-v2/ui/inspector-property-group-copy.js','public/editor-v2/editor-refresh.css'],
    ['public/editor-v2/tests/style-snapshot.test.js','tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/browser/editor-layer-tree-persistence.test.js','tests/editor-public-asset-cache-bust.test.js'])


# D-06: personal property presets applied to explicit compatible multi-selection.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/ui/named-property-group-presets.js','public/editor-v2/editor-refresh.css'],
    ['tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-multi-validation.test.js','tests/editor-public-asset-cache-bust.test.js'])


# D-06: independent per-account current-scope appearance presets.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/core/named-style-presets.js','public/editor-v2/core/named-style-presets.d.ts','public/editor-v2/ui/named-style-presets.js','src/routes/admin/editor-preferences.ts'],
    ['public/editor-v2/tests/style-snapshot.test.js','tests/editor-preferences-route.test.js','tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])


# D-06: personal appearance transfer and explicit atomic multi-selection.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/core/named-style-presets.js','public/editor-v2/core/named-style-presets.d.ts','public/editor-v2/ui/named-style-presets.js','public/editor-v2/editor-refresh.css'],
    ['public/editor-v2/tests/style-snapshot.test.js','tests/editor-preferences-route.test.js','tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/browser/editor-layer-tree-persistence.test.js','tests/editor-multi-validation.test.js','tests/editor-public-asset-cache-bust.test.js'])


# D-06: explicit all-authored-scope uniform appearance preset application.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/core/named-style-presets.js','public/editor-v2/ui/named-style-presets.js','public/editor-v2/core/commands.js'],
    ['public/editor-v2/tests/style-snapshot.test.js','tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])


# D-06: portable distinct per-scope personal appearance preset.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/core/named-responsive-style-presets.js','public/editor-v2/core/named-responsive-style-presets.d.ts','public/editor-v2/ui/named-responsive-style-presets.js','public/editor-v2/editor-refresh.css','src/routes/admin/editor-preferences.ts'],
    ['public/editor-v2/tests/style-snapshot.test.js','tests/editor-preferences-route.test.js','tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/browser/editor-layer-tree-persistence.test.js','tests/editor-public-asset-cache-bust.test.js'])


# D-06: unified own preset catalog search and account-scoped shortcut IDs.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/core/named-preset-shortcuts.js','public/editor-v2/core/named-preset-shortcuts.d.ts','public/editor-v2/ui/named-preset-catalog.js','public/editor-v2/editor-refresh.css','src/routes/admin/editor-preferences.ts'],
    ['public/editor-v2/tests/style-snapshot.test.js','tests/editor-preferences-route.test.js','tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/browser/editor-layer-tree-persistence.test.js','tests/editor-public-asset-cache-bust.test.js'])


# D-06: personal named responsive container layout recipes.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/core/commands.js','public/editor-v2/core/named-layout-presets.js','public/editor-v2/core/named-layout-presets.d.ts','public/editor-v2/core/named-preset-shortcuts.js','public/editor-v2/ui/named-layout-presets.js','public/editor-v2/ui/named-preset-catalog.js','public/editor-v2/editor-refresh.css','src/routes/admin/editor-preferences.ts'],
    ['public/editor-v2/tests/layout-presets.test.js','tests/editor-preferences-route.test.js','tests/browser/editor-responsive-layout.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])

# D-06: explicit all-authored-scope named batch applications on selected targets.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/ui/named-all-scope-multi.js','public/editor-v2/editor-refresh.css','public/editor-v2/core/commands.js','public/editor-v2/core/named-layout-presets.js','public/editor-v2/core/named-responsive-style-presets.js'],
    ['public/editor-v2/tests/layout-presets.test.js','tests/browser/editor-responsive-layout.test.js','tests/browser/editor-style-copy.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])

# D-06: deterministic native disclosure readiness and bounded lazy multi preview.
add_editor_scope(['EDT-021','EDT-024','EDT-038','EDT-044'],
    ['public/editor-v2/app.js','public/editor-v2/ui/named-style-presets.js','public/editor-v2/ui/named-responsive-style-presets.js','public/editor-v2/ui/named-layout-presets.js','public/editor-v2/ui/named-all-scope-multi.js','public/editor-v2/editor-refresh.css','public/editor-v2/index.html'],
    ['tests/browser/editor-style-copy.test.js','tests/browser/editor-responsive-layout.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])

# D-06: private site-scoped component favorites and actual-use recency.
add_editor_scope(['EDT-015','EDT-038','EDT-041'],
    ['public/editor-v2/app.js','public/editor-v2/ui/component-library.js','public/editor-v2/component-library.css','public/editor-v2/core/component-library-shortcuts.js','public/editor-v2/core/component-library-shortcuts.d.ts','src/routes/admin/editor-preferences.ts'],
    ['public/editor-v2/tests/component-library-ui.test.js','tests/editor-preferences-route.test.js','tests/browser/editor-component-library.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])

# D-06: shared site variant-family catalogue, fenced CAS and explicit clean switch.
add_editor_scope(['EDT-015','EDT-038','EDT-041'],
    ['public/editor-v2/app.js','public/editor-v2/ui/component-library.js','public/editor-v2/ui/component-family-library.js','public/editor-v2/component-library.css','public/editor-v2/core/component-families.js','public/editor-v2/core/component-families.d.ts','public/editor-v2/core/component-family-blueprint.js','public/editor-v2/core/component-family-blueprint.d.ts','public/editor-v2/core/component-family-slot-schema.js','public/editor-v2/core/component-family-slot-schema.d.ts','src/core/component-family-slots.ts','src/core/component-families.ts','src/routes/admin/editor-components.ts'],
    ['public/editor-v2/tests/component-library-ui.test.js','tests/editor-components-routes.test.js','tests/site-presentation.test.js','tests/browser/editor-component-library.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])

# D-06: direct selected-instance variant picker, exact family/source/target checkpoint.
add_editor_scope(['EDT-015','EDT-038','EDT-041'],
    ['public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/ui/component-library.js','public/editor-v2/component-library.css','public/editor-v2/core/component-family-selection.js','public/editor-v2/core/component-family-selection.d.ts','src/core/component-families.ts','src/routes/admin/editor-components.ts'],
    ['public/editor-v2/tests/component-library-ui.test.js','tests/editor-components-routes.test.js','tests/browser/editor-component-library.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])

# D-06: C1 named typed text slots, strict per-master revision mapping.
add_editor_scope(['EDT-015','EDT-038','EDT-041'],
    ['public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/ui/component-library.js','public/editor-v2/ui/component-family-slot-library.js','public/editor-v2/component-library.css','public/editor-v2/core/component-family-slots.js','public/editor-v2/core/component-family-slots.d.ts','public/editor-v2/core/component-family-slot-fields.js','public/editor-v2/core/component-family-slot-fields.d.ts','src/core/component-family-slots.ts','src/routes/admin/editor-components.ts'],
    ['public/editor-v2/tests/component-library-ui.test.js','tests/editor-components-routes.test.js','tests/browser/editor-component-library.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])

# D-06: exact pinned-source/target read gate and canonical preserved text slots.
add_editor_scope(['EDT-015','EDT-038','EDT-041'],
    ['public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/ui/component-library.js','public/editor-v2/core/component-family-selection.js','public/editor-v2/core/component-family-selection.d.ts','public/editor-v2/core/component-instances.js','public/editor-v2/core/component-instances.d.ts','public/editor-v2/core/commands.js','src/core/component-family-slots.ts','src/routes/admin/editor-components.ts'],
    ['public/editor-v2/tests/component-instances.test.js','public/editor-v2/tests/component-library-ui.test.js','tests/editor-components-routes.test.js','tests/browser/editor-component-library.test.js','tests/browser/creator-workspace.test.mjs','tests/editor-public-asset-cache-bust.test.js'])

# D-06: concurrently released viewport-only fit selection, retained on rebase.
add_editor_scope(['EDT-006','EDT-007'],
    ['public/editor-v2/app.js','public/editor-v2/index.html','public/editor-v2/core/canvas-fit-selection.js','public/editor-v2/ui/action-catalog.js','public/editor-v2/ui/action-help.js','public/editor-v2/ui/action-icons.js','public/editor-v2/ui/command-palette.js','public/editor-v2/ui/shell.js'],
    ['public/editor-v2/tests/canvas-alignment.test.js','tests/browser/editor-canvas-alignment.test.js','tests/editor-public-asset-cache-bust.test.js'])

# D-06 QA-W2-01: nested authored children in Accordion details, including the
# native palette and Layers movement routes. These are candidate regressions,
# not acceptance or release evidence.
add_editor_scope(['EDT-015'],
    ['public/editor-v2/core/schema.js','public/editor-v2/core/element-insertion.js','public/editor-v2/core/layer-drop.js','public/editor-v2/app.js'],
    ['tests/browser/editor-qa-w2-01.test.js','tests/editor-public-asset-cache-bust.test.js'])
add_editor_scope(['EDT-019'],
    ['public/editor-v2/core/schema.js','public/editor-v2/app.js','public/assets/page-renderer.js','public/visual-page.html','src/routes/public/sanci-brand.ts'],
    ['tests/browser/editor-qa-w2-01.test.js','tests/editor-public-asset-cache-bust.test.js'])
add_editor_scope(['WEB-011'],
    ['public/editor-v2/app.js','public/assets/page-renderer.js','public/visual-page.html','src/routes/public/sanci-brand.ts'],
    ['tests/browser/editor-qa-w2-01.test.js','tests/editor-public-asset-cache-bust.test.js'])

def build(root=ROOT):
    rows = catalog(root)
    contracts = {}
    path = root / 'docs/creator-master/part-03-of-12.md'
    for n,line in enumerate(path.read_text(encoding='utf-8').splitlines(),1):
        cells = [c.strip() for c in line.strip('|').split('|')]
        if len(cells) == 7:
            cells = [cells[0], *cells[2:]]
        if len(cells) == 6 and re.fullmatch(r'[A-Z]+-\d{3}',cells[0]):
            if cells[0] in contracts: raise ValueError('Duplicate contract '+cells[0])
            contracts[cells[0]] = (cells, {'path':str(path.relative_to(root)), 'line':n})
    if set(contracts) != {r['id'] for r in rows}: raise ValueError('396 contracts must match the 396 catalog IDs')
    features = []
    for row in rows:
        prefix,number = row['id'].split('-'); partial = int(number) in PARTIAL.get(prefix,[])
        cells,source = contracts[row['id']]
        implementation = EXACT_SOURCES.get(row['id'], SOURCES.get(prefix,[])) if partial else []
        default_tests = sorted({str(p.relative_to(root)) for g in TEST_GLOBS.get(prefix,[]) for p in root.glob(g) if p.is_file()})
        tests = EXACT_TESTS.get(row['id'], default_tests) if partial else []
        if partial and (row['id'] in ADDITIVE_EDITOR_TESTS or row['id'] in ['EDT-013','EDT-015','EDT-019','EDT-020','DYN-002','DYN-005','DYN-006','DYN-007']):
            tests = list(dict.fromkeys(default_tests + tests))
        features.append({**row,'surface':cells[1],'owner':cells[2],'positive_acceptance':cells[3],
          'negative_acceptance':cells[4],'dependencies':cells[5],'contract_source':source,
          'source_status':'PARTIAL_SOURCE' if partial else 'UNVERIFIED',
          'implementation':implementation,'test_candidates':tests,'acceptance':'NOT_RECERTIFIED',
          'gap':'Unit and route regression coverage is recorded; exact-SHA Chromium CI and live release acceptance remain unverified.' if row['id'] == 'INT-011' else ('Module source exists; complete ID-specific contract, negative/lifecycle tests and live acceptance remain unverified.' if partial else 'No ID-specific complete implementation established in this review; keep the requirement and verify before implementation.'),
          'scope_note':'References identify reviewed module boundaries and candidate tests, not proof that every clause of this feature is implemented or tested.'})
    fingerprint=hashlib.sha256('\n'.join(sorted(r['id'] for r in rows)).encode()).hexdigest()
    source_hashes = {path:hashlib.sha256((root/path).read_bytes()).hexdigest() for path in sorted({path for row in features for path in row['implementation']})}
    return {'source_hashes':source_hashes,'schema_version':1,'kind':'source-traceability-not-acceptance','canonical_plan':'docs/SANCI9517-CREATOR-PLATFORM-PLAN.md',
      'catalog_ids_sha256':fingerprint,'feature_count':396,'features':features}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');args=parser.parse_args()
    rendered=json.dumps(build(),ensure_ascii=False,indent=2)+'\n'; target=ROOT/TRACE
    if args.check:
        if not target.is_file() or target.read_text(encoding='utf-8')!=rendered:raise SystemExit('FAIL: feature source crosswalk is stale; rebuild with scripts/build-feature-traceability.py')
        print('PASS: 396 source mappings match catalog, contracts and current file paths; acceptance NOT certified')
    else:
        target.write_text(rendered,encoding='utf-8');print('Wrote '+TRACE)
