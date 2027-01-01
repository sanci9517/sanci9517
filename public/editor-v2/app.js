import {mountAuthoredBreakpointDialog} from './ui/authored-breakpoints.js?authored-breakpoints=v2';
import {bindAuthoredViewport,authoredViewportAtWidth} from './core/authored-breakpoint-viewport.js';
import {authoredScheduleForeground as coreAuthoredScheduleForeground,authoredScheduleSurface as coreAuthoredScheduleSurface} from './core/schedule-presentation.js?v=20261229-w15-list-v1&schedule=day-layout-v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&twitch-adaptive=v7&authored-breakpoints=v1';
import {mountLottieVectors} from './core/lottie-vector-runtime.js?v=20261222-res013-font-registry-v2&yts=L&retry=edt042-v2&authored-breakpoints=v1';
import {mountRiveVectors} from './core/rive-runtime.js?v=20261226-rive-v1&yts=L&retry=edt042-v2&authored-breakpoints=v1';
import {siteMotionPolicy} from './core/site-motion-policy.js?v=20261222-res013-font-registry-v2&yts=L';
import {CONTAINER_RESPONSIVE_TYPES,containerResponsiveAttributes,normalizeContainerResponsive} from './core/container-responsive.js?v=20261222-res013-font-registry-v2&yts=L';
import {renderContainerResponsiveInspector,renderMultiContainerResponsiveInspector} from './ui/container-responsive.js?v=20261222-res013-font-registry-v2&yts=L&container-rule-status=v1';
import {serviceFormHasChildren,SERVICE_FORM_CHILD_MESSAGE} from './core/service-form-hierarchy.js?v=20261225-form-hierarchy-v1&yts=L';
import {filterPageCatalog} from './core/page-catalog-filter.js?v=20261222-res013-font-registry-v2';
import {sanciRouteForTemplate,sanciPageRoute,isSanciSiteShell,SANCI_SITE_SHELL_SLUG,SANCI_BRAND_ROUTES} from './core/sanci-brand-routes.js?v=20261205-route-shell-v1';
import {validatePublicSanciShell} from './core/sanci-site-shell.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1&accordion-children=v1';
import {MAX_INSPECTOR_FAVORITES,MAX_INSPECTOR_RECENTS,normalizeInspectorPropertyIds,isValidInspectorPropertyIds,toggleInspectorFavorite,recordInspectorRecent} from './core/inspector-property-preferences.js?v=20261230-inspector-shortcuts-v1';
import {renderInspectorShortcuts} from './ui/inspector-shortcuts.js?v=20261230-inspector-shortcuts-v1';
import {localDraftPreviewSrcdoc} from './core/local-draft-preview.js?v=20261230-local-draft-compare-v1';
import {VIEWPORT_WIDTHS,MIN_PREVIEW_WIDTH,MAX_PREVIEW_WIDTH,deviceForViewportWidth,normalizePreviewWidth,normalizeViewportWidths,PREVIEW_DEVICE_PRESETS,PREVIEW_HEIGHTS,previewDimensions,MAX_CUSTOM_DEVICE_PRESETS,isValidCustomDevicePresets,normalizeCustomDevicePresets,customDevicePresetId} from './core/viewport-width.js?v=20261230-editor-compare-dimensions-v1';
import {hasContentProfile} from './core/content-profiles.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {getNode,getChildren,NODE_TYPES,canContain,normalizeRichText} from './core/schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {layerDropIntent,resolveLayerDrop,resolveLayerMove} from './core/layer-drop.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&accordion-children=v1';
import {layerSelectionPlan,planBulkLayerChange} from './core/layer-selection.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&authored-breakpoints=v1';
import {createCanvasMarqueeController} from './ui/canvas-marquee.js?v=20261224-edt006-marquee-v1';
import {fitSelectionZoom} from './core/canvas-fit-selection.js?v=20261230-fit-selection-v1';
import {planPageTextReplace,TEXT_REPLACE_LIMITS} from './core/page-text-replace.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {renderMediaReferenceReplacement} from './ui/media-reference-replacement.js?v=20261224-d06-icon-media-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&tenant-head=v2&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {buildHierarchyDeletionPreview,formatHierarchyDeletionPreview} from './core/hierarchy-deletion-preview.js?v=20261220-edt011-deletion-fail-closed-v1';
import {collectNavigationRouteAnchorUsages,collectPageReferenceUsages,collectPageRouteAnchorUsages,collectPageSlugUsages,pageRouteCatalogFeedback,readStablePageRouteCatalog} from './core/page-reference-usages.js?v=20261231-stable-route-catalog-v4';
import {resolveMediaReferenceNavigation} from './core/media-reference-navigation.js?v=20261224-d06-icon-media-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {focusMediaReferenceInspectorField} from './ui/media-reference-navigation.js?v=20261222-res013-font-registry-v2&authored-breakpoints=v1';
import {instantiateEditorTemplate,instantiateSavedPageTemplate,instantiateConflictDraftCopy,listEditorTemplates,filterEditorTemplates,SAVED_TEMPLATE_CATEGORIES} from './core/editor-templates.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&neutral-brand=v1&authored-breakpoints=v1&slot-overrides=v27';
import {localDraftScope,sameLocalDraftScope,localDraftContentKey,listLocalDrafts,readLocalDraft,writeLocalDraft,removeLocalDraft,localDraftMatchesBase} from './core/local-draft-recovery.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {editorSnapshotVersion,verifySaveResponse,failedWriteKind,withPersistenceDeadline,persistenceError} from './core/persistence-recovery.js?v=20261203-editor-save-workspace-v1';
import {comparePageRevisionDocuments} from './core/revision-compare.js?v=20261226-page-revision-compare-v4';
import {readPageLifecycleToken,verifyPageLifecycleAck} from './core/page-lifecycle-token.js?v=20261222-res013-font-registry-v2';
import {createEditorState,activePage,selectedNodes,setSelection,markSaved,canAuthorBreakpoints} from './core/state.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {execute as coreExecute,executeCoalesced as coreExecuteCoalesced,executeBatch as coreExecuteBatch,containsLockedNode,previewBreakpointCommand,breakpointGeometryPreview} from './core/commands.js?v=20261224-d06-icon-media-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-manual-repair=v1&authored-breakpoints=v1&named-layout-presets=v1&slot-overrides=v27&accordion-children=v1';
import {applyNodeStyle as coreApplyNodeStyle,getNodeGeometry as coreGetNodeGeometry,resolveNodeStyle as coreResolveNodeStyle,textPresentationStyle} from './core/canvas-engine.js?v=20261223-d06-root-layout-parity-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-manual-repair=v1&authored-breakpoints=v1';
import {collectFontAssetIds,mediaFontFaceRule,normalizeMediaFontFace,fontAssetId,fontAssetToken,FONT_OPTIONS} from './core/font-registry.js?v=20261222-res013-font-registry-v4';
import {motionTriggerForStyle,isAllowlistedMotionStyle,isTextRevealName,isSvgVectorName} from './core/motion-style.js?v=20261205-motion-components-v1&yts=L';
import {planBatchMotion,planBatchKeyframes,CUSTOM_MOTION_STAGGER_STEPS} from './core/motion-batch.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {resolveMotionKeyframes as coreResolveMotionKeyframes,playMotionKeyframes,seekMotionKeyframeAnimation,resolvePageMotionChain as coreResolvePageMotionChain} from './core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {renderMotionKeyframesInspector,renderMotionScrubControl,syncMotionScrubControl} from './ui/motion-keyframes.js?v=20261229-motion-capability-properties-v1&schedule=day-layout-v1&yts=L&authored-breakpoints=v1';
import {svgDrawPlan,playSvgLineDraw} from './core/svg-line-draw.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {textRevealPlan,playTextReveal} from './core/text-reveal.js?v=20261222-res013-font-registry-v2&yts=L&d06-manual-repair=v1&authored-breakpoints=v1';
import {createSharedMotionTimeline} from './ui/shared-motion-timeline.js?v=20261209-editor-qa-round2-v1&yts=L&authored-breakpoints=v1';
import {computeCanvasMinHeight} from './core/canvas-extent.js';
import {measureCanvasWorkspace} from './core/canvas-workspace.js';
import {measureStructureOverflow,measureCanvasBoundaryOverflow,describeStackingContext,findStructureGapBands,compareRenderedNodeGeometry,PUBLIC_PARITY_STYLE_KEYS,PUBLIC_PARITY_AUTHORED_STYLE_KEYS,hasAuthoredParityStyle as coreHasAuthoredParityStyle,parityComputedValue,validParityContentWidth} from './core/structure-diagnostics.js?v=20261227-editor-d06-canvas-boundary-v1&d06-manual-repair=v1&inherited-heading=v2&authored-breakpoints=v1';
import {hasResponsiveOverride as coreHasResponsiveOverride,resolveResponsiveValue as coreResolveResponsiveValue} from './core/responsive.js?v=20261203-editor-components-responsive-v2';
import {getNodeVisibilityState as coreGetNodeVisibilityState,isVisibleOnDevice as coreIsVisibleOnDevice} from './core/visibility.js?authored-breakpoints=v1';
import {diagnostics} from './diagnostics.js?v=20261119-edt042-safe-export-v3';
import {plainTextToRichText,renderRichTextEditor,richTextEditorToDocument,restoreSelectionOffsets,getSelectionOffsets,transformRichTextBlockTypes} from './core/richtext-engine.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {matchesLayerSearch} from './core/layer-search.js?v=20261220-layer-content-search-v1';
import {layerIsolationScope} from './core/layer-isolation.js?v=20261220-edt011-layer-isolation-v1';
import {currentBudapestDate,renderScheduleWeek} from './core/schedule-week.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';
import {projectScheduleItems,scheduleSourceKey,renderScheduleList} from './core/domain-source.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';
import {renderSchedulePreview} from './core/schedule-preview.js?v=20261215-creator-schedule-source-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&yts=L';
import {normalizeScheduleConfig,SCHEDULE_MODES,SCHEDULE_ORDERS,SCHEDULE_STATUSES,SCHEDULE_STATUS_LABELS,SCHEDULE_WEEK_VIEWS,SCHEDULE_WEEK_DAY_LAYOUTS,SCHEDULE_NEXT_LAYOUTS,SCHEDULE_EMPTY_TEXT_MAX,SCHEDULE_LIMIT_MAX} from './core/schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
import {listPropertyGroups,listProperties,getProperty,isAllowlistedDesignControlStyle} from './core/property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-manual-repair=v1&authored-breakpoints=v1';
import {renderPropertyInput} from './ui/property-controls.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1&box-shortcut-focus=v1&native-bad-input=v1';
import {portablePropertyGroupSnapshot,isValidNamedPropertyGroupPresets,normalizeNamedPropertyGroupPresets,createNamedPropertyGroupPreset,renameNamedPropertyGroupPreset,duplicateNamedPropertyGroupPreset,removeNamedPropertyGroupPreset,exportNamedPropertyGroupPresetLibrary,importNamedPropertyGroupPresetLibrary,planNamedPropertyGroupPresetImport,replaceNamedPropertyGroupPreset,NAMED_PROPERTY_GROUP_PRESET_TRANSFER_MAX_BYTES} from './core/named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1';
import {isPortableAppearanceProperty,portableStyleSnapshot,isValidNamedStylePresets,normalizeNamedStylePresets,editNamedStylePresets,planNamedStylePreset,planNamedStylePresetAllScopes,exportNamedStylePresetLibrary,importNamedStylePresetLibrary,planNamedStylePresetImport,NAMED_STYLE_PRESET_TRANSFER_MAX_BYTES} from './core/named-style-presets.js?v=20261230-named-style-presets-v1&transfer=v1&multi=v1&all-scopes=v1';
import {DEFAULT_AUTHORED_BREAKPOINTS} from './core/authored-breakpoint-registry.js';
import {createResponsiveAppearanceSnapshot,isValidNamedResponsiveStylePresets,normalizeNamedResponsiveStylePresets,editNamedResponsiveStylePresets,planNamedResponsiveStylePreset,exportNamedResponsiveStyleLibrary,importNamedResponsiveStyleLibrary,planNamedResponsiveStyleImport,NAMED_RESPONSIVE_STYLE_TRANSFER_MAX_BYTES} from './core/named-responsive-style-presets.js?v=20261230-responsive-style-presets-v1';
import {MAX_NAMED_PRESET_FAVORITES,MAX_NAMED_PRESET_RECENTS,isValidNamedPresetShortcutIds,normalizeNamedPresetShortcutIds,toggleNamedPresetFavorite,recordNamedPresetRecent,buildNamedPresetCatalog} from './core/named-preset-shortcuts.js?v=20261230-named-preset-catalog-v1&layout=v1';
import {NAMED_LAYOUT_KEYS,isNamedLayoutProperty,isValidNamedLayoutPresets,normalizeNamedLayoutPresets,editNamedLayoutPresets,planNamedLayoutPreset,namedLayoutValuePatch,exportNamedLayoutLibrary,importNamedLayoutLibrary,planNamedLayoutImport,NAMED_LAYOUT_TRANSFER_MAX_BYTES} from './core/named-layout-presets.js?v=20261230-named-layout-presets-v1';
import {renderNamedLayoutPresets} from './ui/named-layout-presets.js?v=20261230-named-layout-presets-v1&disclosure-ready=v1';
import {renderNamedAllScopeMultiApply} from './ui/named-all-scope-multi.js?v=20261230-named-all-scope-multi-v1&disclosure-ready=v1';
import {renderNamedPresetCatalog} from './ui/named-preset-catalog.js?v=20261230-named-preset-catalog-v1&layout=v1';
import {renderNamedResponsiveStylePresets} from './ui/named-responsive-style-presets.js?v=20261230-responsive-style-presets-v1&disclosure-ready=v1';
import {renderNamedStylePresets,renderNamedStyleMultiApply} from './ui/named-style-presets.js?v=20261230-named-style-presets-v1&transfer=v1&multi=v1&all-scopes=v1&disclosure-ready=v1';
import {renderNamedPropertyGroupPresets,renderNamedPropertyPresetMultiApply} from './ui/named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1&multi=v1';
import {inspectorGroupCopyOptions,captureInspectorPropertyGroup,planInspectorGroupPaste,renderInspectorGroupCopy,inspectorGroupPatchPreview} from './ui/inspector-property-group-copy.js?v=20261230-inspector-group-copy-v1&named-property-group-presets=v1&transfer=v1';
import {recentLayerSelection,renderRecentLayerSelection} from './ui/recent-layer-selection.js?v=20261230-recent-layer-selection-v1';
import {renderSelectionBreadcrumb,selectionBreadcrumbModel} from './ui/selection-breadcrumb.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {createDesignAuditPanel} from './ui/design-audit.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&slot-overrides=v27';
import {mountCommandPalette} from './ui/command-palette.js?v=20261205-public-parity-v1&fit-selection=v1';
import {getInspectorValueContract,normalizeInspectorValue} from './core/property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';
import {describeResponsiveOrigin} from './ui/responsive-origin.js?v=20261203-editor-components-responsive-v2&authored-scope-feedback=v1';
import {responsiveGroupResetActions,planResponsiveScopeActions} from './ui/responsive-group-reset.js?v=20261209-editor-breakpoint-batch-v1&authored-scope-feedback=v1&authored-bulk-scope=v1';
import {normalizePaletteFavoriteTypes,readPaletteFavoriteTypes,togglePaletteFavoriteType,writePaletteFavoriteTypes} from './ui/palette-preferences.js?v=20261121-edt044-account-preferences-v1';
import {MAX_EDITOR_TEMPLATE_FAVORITES,MAX_RECENT_EDITOR_TEMPLATES,normalizeTemplatePreferenceIds,rememberTemplatePreferenceId,templatePreferenceId,toggleTemplatePreferenceId} from './ui/template-preferences.js?v=20261208-edt041-template-preferences-v1';
import {getRichTextBlockSelection,getRichTextFormattingSelection,getRichTextBlockTransformSelection,getRichTextActiveBlockIndex,restoreRichTextBlockSelection,restoreRichTextFormattingSelection,updateRichTextInlineLink,updateRichTextInlineMark,updateRichTextInlineStyle,updateRichTextBlockAlignment} from './core/richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import {initialPageId,rememberPageId,requestedPageId} from './core/page-url.js';
import {getElementCapability} from './core/capability-matrix.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-manual-repair=v1&bp=v3';
import {listEditorBlocks,listEditorBlockCategories,captureEditorSelection} from './core/editor-blocks.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v3&accordion-children=v1';
import {compareLibraryInstance,compareLibraryInstanceAlternative,compareLibraryFamilyTextOverrideSwitch,compareLibraryInstanceBatch,getLibraryInstanceState,validateLibrarySnapshot,validateSavedTemplateTransfer,SAVED_TEMPLATE_TRANSFER_MAX_BYTES} from './core/component-instances.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&slot-overrides=v27&accordion-children=v1';
import {createComponentLibrary} from './ui/component-library.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1&component-shortcuts=v1&component-families=v17&family-picker=v6&family-slots=v1&slot-overrides=v27';
import {MAX_COMPONENT_FAVORITES,MAX_COMPONENT_RECENTS,isValidComponentShortcutRefs,normalizeComponentShortcutRefs,componentShortcutIds,toggleComponentFavorite,recordComponentRecent as addComponentRecentRef} from './core/component-library-shortcuts.js?v=20261230-component-shortcuts-v1';
import {renderFormAppearanceInspector} from './ui/form-appearance-inspector.js?v=20261222-res013-font-registry-v2&checked-choice=v1';
import {renderFormsInspector,FORM_PALETTE_TYPES,getFormPaletteActionState,getFormPaletteDefinitionActionState,invokeFormPaletteAction,disposeFormsInspector} from './ui/forms-inspector.js?v=20261222-res013-font-registry-v2';
import {firstUnsupportedPublicationNode,unsupportedPublicationMessage} from './core/publication-recovery.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1&slot-overrides=v27';
import {renderGeometryPresets} from './ui/geometry-presets.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-manual-repair=v1&authored-breakpoints=v1';
import {renderPageSeoInspector} from './ui/page-seo-inspector.js?v=20261215-editor-page-seo-v1&yts=L';
import {importRichTextClipboard,createRichTextPasteMode} from './core/richtext-import.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {getRichTextTableCellTarget,getRichTextTableInsertionTarget,restoreRichTextTableCellTarget,editRichTextTable,insertRichTextTable,richTextTableInsertState,mergeRichTextTableRange,richTextTableRangeState,richTextTableCopyState,richTextTableRangeActionState,editRichTextTableRange,copyRichTextTableRange,pasteRichTextTableRange,previewRichTextTableRange,richTextTableActionState,crossesRichTextTableBoundary,getRichTextTableCellSelection,restoreRichTextTableCellSelection,richTextTableCellFormat,navigateRichTextTableCell,richTextTableCellBookmarkCompatible,remapRichTextTableMoveBookmark} from './core/richtext-table-operations.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {pasteRichTextDocument} from './core/richtext-paste.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {richTextTableClipboardPayload,importRichTextTableClipboard} from './core/richtext-table-clipboard.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {createNodeClipboard,isNodeClipboardForPage} from './core/node-clipboard.js?v=20261217-clipboard-tenant-fence-v1&authored-breakpoints=v1';
import {captureStyleSnapshot,STYLE_SNAPSHOT_PROPERTIES} from './core/style-snapshot.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-manual-repair=v1&authored-breakpoints=v1';
import {LAYOUT_PRESETS,LAYOUT_TYPES,layoutMode as coreLayoutMode,isManagedLayout,isRenderManagedLayout,isLayoutPropertyRelevant as coreIsLayoutPropertyRelevant,explicitGridColumnCount,gridPlacementExceedsColumns} from './core/layout-presets.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-manual-repair=v1&authored-breakpoints=v1';
import {resolveElementInsertion} from './core/element-insertion.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&accordion-children=v1';
import {TYPOGRAPHY_PRESETS,typographyPresetPatch} from './core/typography-presets.js';
import {isStructuredType,createElementContent,normalizeElementContent,renderElementContent,activateStructuredContent} from './core/element-content.js?v=20261222-res013-font-registry-v2';
import {legacyImageSource,legacyResponsiveImageSources,responsiveImageCandidates,legacyPlayableSource,legacyPlaybackSettings,legacyImagePresentation,legacyImageCaption,applyReducedMotionVideoPlayback} from './core/legacy-media-source.js?v=20261222-res013-font-registry-v2&responsive-srcset=v2';
import {renderStructuredInspector} from './ui/structured-inspector.js?v=20261222-res013-font-registry-v2';
import {ICON_CHOICES,iconById} from './core/icon-options.js?v=20261222-editor-icon-catalog-v1';
import {DIVIDER_LINE_STYLES,DIVIDER_SHAPES,dividerShapeHtml,normalizeDividerStyle} from './core/decorative-elements.js?v=20261222-res013-font-registry-v2&yts=L';
import {defaultCardContent,cardImageSrc} from './core/card-content.js?v=20261222-res013-font-registry-v2';
import {defaultCountdownContent,renderCountdownContent,activateCountdowns} from './core/countdown-content.js?v=20261114-next-stream-clock-v1';
import {renderCountdownInspector} from './ui/countdown-inspector.js?v=20261202-editor-feature-batch-v1';
import {defaultSocialLinks,renderSocialLinksHtml} from './core/social-links.js';
import {renderSocialLinksInspector} from './ui/social-links-inspector.js?v=20261202-editor-feature-batch-v1';
import {defaultEmbedContent,renderEmbedHtml} from './core/creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7';
import {renderBasicContentInspector} from './ui/basic-content-inspector.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {renderLegacyMediaInspector} from './ui/legacy-media-inspector.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&responsive-assets=v1&media-captions=v2&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {renderCardInspector} from './ui/card-content-inspector.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {renderEmbedInspector} from './ui/creator-embed-inspector.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7';
import {defaultCodeSnippet,renderCodeSnippet,activateCodeBlocks} from './core/code-snippet.js';
import {renderCodeSnippetInspector} from './ui/code-snippet-inspector.js?v=20261026-profile-route-contract';
import {readRichTextSelectionFormatting,readRichTextLinkTarget,readRichTextLinkHref,clearRichTextInlineFormatting} from './core/richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import {renderAccessibilityFields} from './ui/accessibility-fields.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {createCompositionInputs} from './ui/composition-inputs.js?v=20261202-editor-feature-batch-v1';
import {opaqueContrast,effectiveAnchorId} from './core/accessibility.js?v=20261203-editor-functional-batch-v1';
import {listStateProperties,listNodeStates,applyStateStyles as coreApplyStateStyles} from './core/state-styles.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-manual-repair=v1&authored-breakpoints=v1';
import {defaultTokens,applyTokenVariables} from './core/design-tokens.js?v=20261222-res013-font-registry-v2&yts=L';
import {CONTENT_TYPES,CONTENT_FIELDS,STRUCTURAL_TYPES,validatePageForPublication,isAuthoredContent,authoredNodeHtml,contentAttributes,initContentInteractions,contentTag} from './core/authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {captureCanvasInteractionState,restoreCanvasInteractionState} from './core/canvas-interaction-state.js?v=20261222-res013-font-registry-v2';
import {renderElementContentControls,pageLinkPicker,mediaAssetPicker,setMediaAssetPickerSelection} from './ui/element-content-controls.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&link-help-http=v1&inspector-reject-rollback=v1';
import {renderPageInteractionControls} from './ui/page-interaction-controls.js?v=20261222-res013-font-registry-v2';
import {CANVAS_ALIGNMENT_DEFAULTS,findCanvasAlignment,hasValidCanvasParent,resolveCanvasDragPosition,resolveCanvasResizeSize,parseCanvasGridSpacing} from './core/canvas-alignment.js?v=20261222-res013-font-registry-v2';
import {createCanvasAlignmentAccountSync} from './core/canvas-alignment-account.js?v=20261222-res013-font-registry-v2';
import {applyCanvasResizePreview,canvasResizeAxis,canvasResizePatch,constrainCanvasResize,readCanvasResizeConstraints,readCanvasResizeSize,captureCanvasResizeStyles,restoreCanvasResizeStyles} from './core/canvas-resize-geometry.js?v=20261222-res013-font-registry-v2';

const reducedMotionQuery=typeof window.matchMedia==='function'?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
const prefersReducedMotion=()=>reducedMotionQuery?.matches===true||siteMotionPolicy(editorTokens)==='static';
let editorTokens=defaultTokens();
function propertyInput(property,label,current,onChange,options={}){
  return renderPropertyInput(property,label,current,onChange,{tokens:editorTokens,...options});
}
const creatorScope=location.pathname.match(/^(\/creator\/[a-z0-9-]+)\/editor$/)?.[1];
let creatorPageCapacityLimit=10;
const editorFormsFetch=(input,options)=>{
 if(!creatorScope)return fetch(input,options);
 const target=new URL(input,location.href);
 if(target.origin!==location.origin||target.pathname!=='/api/admin/forms')return Promise.reject(new Error('Ez a művelet a Creator munkatérben nem érhető el.'));
 return fetch(creatorScope+'/forms'+target.search,options);
};
const editorComponentFetch=(input,options)=>{
 if(!creatorScope)return fetch(input,options);
 const target=new URL(input,location.href);
 if(target.origin!==location.origin||target.pathname!=='/api/admin/editor-components')return Promise.reject(new Error('Ez a művelet a Creator munkatérben nem érhető el.'));
 return fetch(creatorScope+'/editor-components'+target.search,options);
};
function editorScheduleFetch(input,options){
 if(!creatorScope)return fetch(input,options);
 const query=new URL(input,location.href).search;
 return fetch(creatorScope+'/editor-schedule'+query,{...options,credentials:'same-origin'});
}
async function loadEditorTokens(){
 const endpoint=creatorScope?creatorScope+'/editor-presentation':'/api/public/presentation?preview=1';
 try{
  const response=await fetch(endpoint,{cache:'no-store',credentials:'same-origin'});
  const result=await response.json();
  if(!response.ok||!result?.data?.tokens)return;
  editorTokens=result.data.tokens;
  const target=canvas.querySelector('.page-canvas');
  if(target){applyTokenVariables(target,editorTokens);if(page())applyStateStyles(target,page(),state.viewport.device);if(prefersReducedMotion())stopMotionPreview(false);syncMotionPreviewControls();}
 }catch{}
}
let statePreview='none';
let activeMotionPreview=null,sharedMotionTimeline=null;
let pendingLayerRename=null;
let bulkRenameScope=null;
let layerReferenceScope=null;
let layerReferenceRequest=0;
let layerReferenceRows=[],layerReferencePage=0;
const LAYER_REFERENCE_PAGE_SIZE=40;
const MAX_ACCOUNT_LAYER_TREE_PAGES=24;
const MAX_ACCOUNT_COLLAPSED_LAYER_NODES=96;
let collapsedLayerNodesByPage=new Map();
// Tree isolation is deliberately volatile and page-local. It is not an account
// preference and never enters the Page Model or publication snapshot.
let layerIsolationByPage=new Map();
const touchedLayerTreePages=new Set();
function flushLayerRename(){return pendingLayerRename?.()!==false}
let inspectorCategory='all';let richTextSelectionCleanup=null;let richTextToolTab='character';

let editorBootReady=Promise.resolve(false);let state=null;let pages=[];let verifiedRouteOrigins=[];let verifiedRouteOriginsComplete=true;let archivedPages=[];let pageListLifecycleToken;let revisionHistory=[];let revisionCompareRequestSequence=0;let revisionCompareDocumentKey=null;let revisionComparePageId=null;let pageLoadRequestSequence=0;let zoom=1;let inspectorTab='design';let inspectorQuery='';let flushRichTextDraft=null;let inlineEditingId=null;let richTextBookmark=null;let copiedStyleSnapshot=null;let nodeClipboard=null;let canvasDrag=null;let canvasResize=null;let canvasTool='select';let canvasPan=null;let canvasPanClickTimer=null;let suppressCanvasPanClick=false;let rejectedCanvasDrag=null;let rejectedCanvasDragTimer=null;let pageStartTemplate='blank-page';let pageCreateBusy=false;let savedEditorTemplates=[];let savedEditorArchivedTemplates=[];let savedEditorTemplatesScope='';let savedEditorTemplatesOwnerId='';let savedEditorTemplatesLoadFailed=false;let savedEditorArchivedTemplatesLoaded=false;let savedEditorTemplateManagerOpen=false;let savedEditorTemplateArchiveOpen=false;let savedEditorTemplateMutationBusy=false;let savedEditorTemplateStatusMessage='';let mobileTouch={active:false,timer:null,downId:null,startX:0,startY:0,snapshot:[],snapshotPrimary:null,suppressClick:false,longPressTriggered:false};let hierarchyDrag={nodeId:null,overId:null};let layerPointerDrag={active:false,nodeId:null,pointerId:null,startX:0,startY:0,handle:null,overId:null,placement:null};let mobileHierarchyDrag={active:false,timer:null,nodeId:null,overId:null,placement:null,pointerId:null,startX:0,startY:0,suppressClick:false};let layerKeyboardRangeAnchorId=null;
let canvasAlignmentPreferences={...CANVAS_ALIGNMENT_DEFAULTS};
const canvasAlignmentAccount=createCanvasAlignmentAccountSync({api:(...args)=>api(...args),onChange:next=>{canvasAlignmentPreferences=next;syncCanvasAlignmentControls()},onStatus:message=>{const target=$('#canvasAlignmentStatus');if(target)target.textContent=message},onInvalidated:()=>handleEditorAccountChanged()});
let canvasAspectRatioLocked=false;
let revisionCompareHighlights=new Map();let revisionCompareHighlightKey=null;let revisionCompareHighlightPageId=null;
const PALETTE_RECENT_LIMIT=6;let paletteRecentTypes=[];
let inspectorFavoritePropertyIds=[],inspectorRecentPropertyIds=[],inspectorPropertyPreferencesReady=false,inspectorShortcutPanelOpen=false,inspectorShortcutSelection='',inspectorPreferenceStatus='',inspectorRecentTimer=null;
let paletteFavoritesUserId=null;let paletteFavoriteTypes=[];let templateFavoriteIds=[];let recentTemplateIds=[];let customDevicePresets=[];let customDevicePresetsReady=false;let templatePreferencesReady=false;let paletteFavoritesReady=false;let accountWorkspaceReady=false;let accountWorkspaceCachePresent=false;let accountWorkspaceTimer=null;let accountLayerTreeTimer=null;let accountPreferenceWrite=Promise.resolve();let pendingAccountViewport=null;let accountPreferenceRevisions={paletteFavoriteTypes:0,templateFavoriteIds:0,recentTemplateIds:0,workspace:0,layerTreeByPage:0,customDevicePresets:0,inspectorFavoritePropertyIds:0,inspectorRecentPropertyIds:0,namedPropertyGroupPresets:0,namedStylePresets:0,namedResponsiveStylePresets:0,namedPresetFavoriteIds:0,namedPresetRecentIds:0,namedLayoutPresets:0,componentFavoriteRefs:0,componentRecentRefs:0};let accountPreferenceConflicts=new Set();
const $=s=>document.querySelector(s);const canvas=$('#canvas');const inspector=$('#inspectorBody');
const sizes={...VIEWPORT_WIDTHS};
// View-only height and fold state lives with the loaded editor state, never in the Page Model or another account.
const canvasViewportSessions=new WeakMap();
const validHexColor=value=>typeof value==='string'&&/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value);
const ELEMENT_DESCRIPTIONS={Section:'Oldalszakasz vagy nagyobb tartalmi blokk.',Container:'Rendezett tartalmak befoglalója.',Stack:'Egymásba rendezett elemek csoportja.',Group:'Több elem közös csoportja.',Row:'Elemek egy sorban történő elrendezése.',Columns:'Több oszlopos elrendezés.',Flex:'Rugalmas Flexbox elrendezés.',Grid:'Rács alapú elrendezés.',Slot:'Fenntartott tartalomhely.',Spacer:'Üres tér létrehozása.',Divider:'Vizuális elválasztó vonal.',Heading:'Címsor H1–H6 szinttel.',Szöveg:'Egyszerű szöveges tartalom.',"Rich Text":'Formázott szöveg, lista, idézet és link.',Link:'Kattintható hivatkozás.',Gomb:'Kattintható műveleti gomb.',Breadcrumb:'Navigációs útvonal.',Kép:'Kép megjelenítése.',Galéria:'Több kép megjelenítése.',Videó:'Videótartalom.',Audio:'Hanglejátszás.',Ikon:'Grafikus ikon.',Carousel:'Lapozható tartalom.',Embed:'Beágyazott tartalom.',Iframe:'Külső oldal beágyazása.',Code:'Kód megjelenítése.',Card:'Önálló tartalmi kártya.',Lista:'Felsorolás vagy lista.',Táblázat:'Táblázatos adatmegjelenítés.',Tabs:'Fülek között váltható tartalom.',Accordion:'Nyitható-csukható blokkok.',Dropdown:'Lenyíló menü vagy választó.',Pagination:'Lapozás.',Search:'Keresési funkció.',Modal:'Felugró ablak.',Navbar:'Fő navigáció.',Menu:'Navigációs menü.',Sidebar:'Oldalsó sáv.',Footer:'Oldal alsó része.',Form:'Űrlap befoglaló.',Input:'Egysoros beviteli mező.',Textarea:'Többsoros beviteli mező.',Checkbox:'Jelölőnégyzet.',Radio:'Egyszeres választás.',Select:'Lenyíló választó.',Slider:'Csúszkás értékválasztó.',File:'Fájlfeltöltő mező.',Submit:'Űrlap beküldése.',"Social Links":'Közösségi hivatkozások.',Discord:'Discord tartalom vagy hivatkozás.',Twitch:'Twitch tartalom.',YouTube:'YouTube tartalom.',TikTok:'TikTok tartalom.',"Élő állapot":'Élő vagy offline állapot.',Countdown:'Visszaszámláló.',Adásrend:'Tervezett adások listája.',"Stream számláló":'Streamhez kapcsolódó számláló.',"Követők":'Követőszám.',"Feliratkozók":'Feliratkozószám.',VOD:'Korábbi stream vagy videó.',Támogatás:'Támogatási lehetőségek.',Közösség:'Közösségi tartalom.',"Játékkártya":'Játék kiemelt kártyája.',"Játéklista":'Játékok listája.',Komponens:'Újrafelhasználható komponens.',"Egyedi elem":'Egyedi testreszabható elem.',"Badge/Tag":'Címke vagy állapotjelző.',Quote:'Idézet.',Panel:'Tartalmi panel.',Overlay:'Más tartalom fölötti réteg.',Absolute:'Abszolút pozicionált elem.',Sticky:'Görgetés közben rögzített elem.',Tooltip:'Rövid magyarázó felirat.',Shorts:'Shorts tartalmi blokk.',Sponsor:'Szponzorációs tartalom.',"Business Contact":'Üzleti kapcsolatfelvétel.',"About Me":'Bemutatkozó tartalom.',"Youfreely gomb":'Testreszabható saját megjelenésű gomb.'};
const groups=[
 ['Layout',[['Section',NODE_TYPES.SECTION],['Container',NODE_TYPES.CONTAINER],['Stack',NODE_TYPES.STACK],['Group',NODE_TYPES.GROUP],['Row',NODE_TYPES.ROW],['Columns',NODE_TYPES.COLUMNS],['Flex',NODE_TYPES.FLEX],['Grid',NODE_TYPES.GRID],['Slot',NODE_TYPES.SLOT],['Spacer',NODE_TYPES.SPACER],['Divider',NODE_TYPES.DIVIDER],['Panel',NODE_TYPES.PANEL],['Overlay',NODE_TYPES.OVERLAY],['Absolute',NODE_TYPES.ABSOLUTE],['Sticky',NODE_TYPES.STICKY]]],
 ['Szöveg',[['Heading',NODE_TYPES.HEADING],['Szöveg',NODE_TYPES.TEXT],['Rich Text',NODE_TYPES.RICHTEXT],['Link',NODE_TYPES.LINK],['Gomb',NODE_TYPES.BUTTON],['Breadcrumb',NODE_TYPES.BREADCRUMB],['Badge/Tag',NODE_TYPES.BADGE],['Quote',NODE_TYPES.QUOTE],['Tooltip',NODE_TYPES.TOOLTIP]]],
 ['Média',[['Kép',NODE_TYPES.IMAGE],['Galéria',NODE_TYPES.GALLERY],['Videó',NODE_TYPES.VIDEO],['Audio',NODE_TYPES.AUDIO],['Lottie animáció',NODE_TYPES.LOTTIE],['Rive állapotgép',NODE_TYPES.RIVE],['Ikon',NODE_TYPES.ICON],['Carousel',NODE_TYPES.CAROUSEL],['Embed',NODE_TYPES.EMBED],['Iframe',NODE_TYPES.IFRAME],['Code',NODE_TYPES.CODE]]],
 ['Tartalom',[['Card',NODE_TYPES.CARD],['Lista',NODE_TYPES.LIST],['Táblázat',NODE_TYPES.TABLE],['Tabs',NODE_TYPES.TABS],['Accordion',NODE_TYPES.ACCORDION],['Dropdown',NODE_TYPES.DROPDOWN],['Pagination',NODE_TYPES.PAGINATION],['Search',NODE_TYPES.SEARCH],['Modal',NODE_TYPES.MODAL]]],
 ['Navigáció',[['Navbar',NODE_TYPES.NAVBAR],['Menu',NODE_TYPES.MENU],['Sidebar',NODE_TYPES.SIDEBAR],['Footer',NODE_TYPES.FOOTER]]],
 ['Űrlapok',[['Form',NODE_TYPES.FORM],['Input',NODE_TYPES.INPUT],['Textarea',NODE_TYPES.TEXTAREA],['Checkbox',NODE_TYPES.CHECKBOX],['Radio',NODE_TYPES.RADIO],['Select',NODE_TYPES.SELECT],['Slider',NODE_TYPES.SLIDER],['File',NODE_TYPES.FILE],['Submit',NODE_TYPES.SUBMIT]]],
 ['Social / Web',[['Social Links',NODE_TYPES.SOCIAL],['Discord',NODE_TYPES.DISCORD],['Twitch',NODE_TYPES.TWITCH],['YouTube',NODE_TYPES.YOUTUBE],['TikTok',NODE_TYPES.TIKTOK]]],
 ['Közvetítés és közösség',[['Élő állapot',NODE_TYPES.LIVE],['Countdown',NODE_TYPES.COUNTDOWN],['Adásrend',NODE_TYPES.SCHEDULE],['Stream számláló',NODE_TYPES.STREAM_COUNT],['Követők',NODE_TYPES.FOLLOWERS],['Feliratkozók',NODE_TYPES.SUBS],['VOD',NODE_TYPES.VOD],['Twitch klipek és adások',NODE_TYPES.TWITCH_FEED],['YouTube · automatikus videótár',NODE_TYPES.YOUTUBE_FEED],['Twitch chat',NODE_TYPES.TWITCH_CHAT],['Közösségi program állapota',NODE_TYPES.COMMUNITY_STATE],['Támogatás',NODE_TYPES.SUPPORT],['Közösség',NODE_TYPES.COMMUNITY],['Játékkártya',NODE_TYPES.GAME_CARD],['Játéklista',NODE_TYPES.GAME_LIST],['Shorts',NODE_TYPES.SHORTS],['Sponsor',NODE_TYPES.SPONSOR],['Business Contact',NODE_TYPES.BUSINESS],['About Me',NODE_TYPES.ABOUT],['Youfreely gomb',NODE_TYPES.SANCI_BUTTON],['Komponens',NODE_TYPES.COMPONENT],['Egyedi elem',NODE_TYPES.CUSTOM]]]
];
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const api=async(url,options={})=>{
 const {persistence=false,safeDiagnostic=false,...requestOptions}=options;
 const method=String(requestOptions.method||'GET').toUpperCase();
 if(creatorScope){
  if(url==='/api/auth/session'&&method==='GET')url=creatorScope+'/session';
  else if((url==='/api/admin/pages'||url==='/api/admin/pages?meta=1')&&method==='GET')url=creatorScope+'/pages';
  else if(url==='/api/admin/pages'&&method==='POST'){
   let body;try{body=JSON.parse(requestOptions.body||'{}')}catch{throw new Error('Érvénytelen oldalkezelési kérés.')}
   if(typeof body.sourcePageId==='string'){
    url=creatorScope+'/page-management';if(!body.expectedOwnerUserId)body.expectedOwnerUserId=paletteFavoritesUserId;
   }else url=creatorScope+'/editor-pages';
   requestOptions.body=JSON.stringify(body);
  }
  else if((url==='/api/admin/pages?archived=1&meta=1'&&method==='GET')||url==='/api/admin/pages'&&['PATCH','DELETE'].includes(method)||url.startsWith('/api/admin/pages?archived=1&meta=1&')&&method==='GET'){
   url=creatorScope+'/page-management'+(url.includes('?')?'?'+url.slice(url.indexOf('?')+1).replace('&meta=1',''):'');
   if(method!=='GET'){
    let body;try{body=JSON.parse(requestOptions.body||'{}')}catch{throw new Error('Érvénytelen oldalkezelési kérés.')}
    if(!body.expectedOwnerUserId)body.expectedOwnerUserId=paletteFavoritesUserId;
    requestOptions.body=JSON.stringify(body);
   }
  }
  else if(url.startsWith('/api/admin/pages?publishedRouteUsages=1&')&&method==='GET')url=creatorScope+'/page-management'+url.slice(url.indexOf('?'));
  else if(url==='/api/admin/navigation'||url.startsWith('/api/admin/navigation?'))url=creatorScope+'/navigation'+url.slice('/api/admin/navigation'.length);
  else if(url==='/api/admin/editor/preferences'||url.startsWith('/api/admin/editor/preferences?'))url=creatorScope+'/editor-preferences'+url.slice('/api/admin/editor/preferences'.length);
  else if(url==='/api/admin/editor-templates'||url.startsWith('/api/admin/editor-templates?'))url=creatorScope+'/editor-templates'+url.slice('/api/admin/editor-templates'.length);
  else if(url.startsWith('/api/admin/editor?pageId='))url=creatorScope+'/document'+url.slice(url.indexOf('?'));
  else throw new Error('Ez a művelet a Creator munkatérben még nem érhető el.');
 }
 try{
  // A stale Editor tab can retain an otherwise valid page snapshot after the
  // shared browser session switches accounts in another tab. The server still
  // enforces ownership, but every Editor write must also stop locally before
  // sending its POST/PUT/DELETE to the previous account's route.
  if(!['GET','HEAD','OPTIONS'].includes(method)&&state?.persistence?.accountChanged){
   const error=new Error('A fiók azonossága megváltozott. A módosítás nem indult el.');error.status=403;error.code='EDITOR_ACCOUNT_CHANGED';throw error;
  }
  if(!['GET','HEAD','OPTIONS'].includes(method)&&state){
   const editor=state,scope=loadedEditorScopes.get(editor);
   if(scope?.ownerUserId){
    const sessionUrl=creatorScope?creatorScope+'/session':'/api/auth/session';
    let response,result;
    try{
     response=await fetch(sessionUrl,{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
     result=await response.json();
    }catch(error){throw new Error('A fiók azonosságát nem sikerült frissen ellenőrizni. A módosítás nem indult el.')}
    const currentOwner=result?.data?.user?.id;
    if(!response.ok||result?.data?.authenticated!==true||currentOwner!==scope.ownerUserId){
     if(state===editor)handleEditorAccountChanged();
     const error=new Error('A bejelentkezett fiók megváltozott vagy már nem ellenőrizhető. A módosítás nem indult el.');error.status=response.status||403;error.code='EDITOR_ACCOUNT_CHANGED';throw error;
    }
    if(state!==editor||editor.persistence.accountChanged||loadedEditorScopes.get(editor)!==scope){
     const error=new Error('A szerkesztési munkamenet megváltozott. A módosítás nem indult el.');error.status=403;error.code='EDITOR_ACCOUNT_CHANGED';throw error;
    }
   }
  }
  const request=async signal=>{
   const response=await fetch(url,{credentials:'same-origin',headers:{'Content-Type':'application/json',...(requestOptions.headers||{})},...requestOptions,...(method==='GET'?{cache:'no-store'}:{}),...(signal?{signal}:{})});
   let data;
   try{data=await response.json()}catch(error){if(signal?.aborted)throw error;data={}}
   if(!response.ok){const error=new Error(data?.error?.message||data?.message||`API hiba (${response.status})`);error.status=response.status;error.code=data?.error?.code||data?.code||null;error.apiUrl=url;error.isApiError=true;diagnostics.add({source:'api',code:'SANCI-API-E001',message:safeDiagnostic?'Az Editor oldalbetöltési kérése nem sikerült.':error.message,context:url,...(safeDiagnostic?{}:{error})});throw error}
   return data;
  };
  if(!persistence)return await request();
  if(navigator.onLine===false)throw persistenceError('Nincs hálózati kapcsolat. A kérés még nem indult el.', 'OFFLINE_BEFORE_WRITE');
  return await withPersistenceDeadline(request);
 }catch(e){if(!e?.isApiError)diagnostics.add({source:'api',code:'SANCI-API-E002',message:safeDiagnostic?'Az Editor oldalbetöltési kérése nem sikerült.':e instanceof Error?e.message:String(e),context:url,...(safeDiagnostic?{}:{error:e})});throw e}
};
const page=()=>state&&activePage(state);
// Physical device remains the workspace preference and widget capability.
// A separately verified exact current saved/local document binds authored
// styling at its actual Canvas width; no URL or label grants a new scope.
const canvasAuthorBindings=new WeakMap();
function canvasAuthorScope(current=page(),physical=state?.viewport?.device||'desktop'){
 if(!current||!Object.hasOwn(current.settings??{},'authoredBreakpoints'))return {device:physical,registry:undefined};
 const document=state?.document;if(!document||document.pages?.[current.id]!==current)throw Error('Érvénytelen vászon töréspont-kötés.');
 let context=canvasAuthorBindings.get(current);if(!context||context.documentRevision!==document.revision||context.pageRevision!==current.revision){context=bindAuthoredViewport(document,{siteId:document.siteId,pageId:current.id,expectedDocumentRevision:document.revision,expectedPageRevision:current.revision});canvasAuthorBindings.set(current,context);}
 const view=authoredViewportAtWidth(context,sizes[physical]);if(!view)throw Error('Érvénytelen vászon szélesség.');return {device:view.authoredScope,registry:context.registry,context};
}
function resolveNodeStyle(node,physical){const scope=canvasAuthorScope(page(),physical);return coreResolveNodeStyle(node,scope.device,scope.registry);}
function getNodeGeometry(node,physical){const scope=canvasAuthorScope(page(),physical);return coreGetNodeGeometry(node,scope.device,scope.registry);}
function applyNodeStyle(element,node,physical,options={}){const scope=canvasAuthorScope(page(),physical);return coreApplyNodeStyle(element,node,scope.device,{...options,registry:scope.registry});}
function resolveResponsiveValue(map,key,physical){const scope=canvasAuthorScope(page(),physical);return scope.registry?scope.registry.resolveResponsiveValue(map,key,scope.device):coreResolveResponsiveValue(map,key,physical);}
function resolveMotionKeyframes(node,physical){const scope=canvasAuthorScope(page(),physical);return coreResolveMotionKeyframes(node,scope.device,scope.registry);}
function resolvePageMotionChain(current,physical){const scope=canvasAuthorScope(current,physical);return coreResolvePageMotionChain(current,scope.device,scope.registry);}
function getNodeVisibilityState(current,id,physical){const scope=canvasAuthorScope(current,physical);return coreGetNodeVisibilityState(current,id,scope.device,scope.registry);}
function isVisibleOnDevice(node,physical){const scope=canvasAuthorScope(page(),physical);return coreIsVisibleOnDevice(node,scope.device,scope.registry);}
function applyStateStyles(root,current,physical){const scope=canvasAuthorScope(current,physical);return coreApplyStateStyles(root,current,scope.device,scope.registry);}
function authoredScheduleForeground(current,node,physical){const scope=canvasAuthorScope(current,physical);return coreAuthoredScheduleForeground(current,node,scope.device,scope.registry);}
function authoredScheduleSurface(node,physical){const scope=canvasAuthorScope(page(),physical);return coreAuthoredScheduleSurface(node,scope.device,scope.registry);}
function hasAuthoredParityStyle(current,node,key,physical){const scope=canvasAuthorScope(current,physical);return coreHasAuthoredParityStyle(current,node,key,scope.device,scope.registry);}
function layoutMode(node,physical){const scope=canvasAuthorScope(page(),physical);return coreLayoutMode(node,scope.device,scope.registry);}
function isLayoutPropertyRelevant(property,node,parent,physical){const scope=canvasAuthorScope(page(),physical);return coreIsLayoutPropertyRelevant(property,node,parent,scope.device,scope.registry);}
function hasResponsiveOverride(map,key,physical){const scope=canvasAuthorScope(page(),physical);return scope.registry?Object.hasOwn(map?.[scope.device]??{},key):coreHasResponsiveOverride(map,key,physical);}
const authoredDeviceCommands=new Set(['responsive.set','states.set','element.visibility.set','motion.keyframes.set','page.motion-chain.set','layout.children.auto']);
function scopedAction(action){const device=action?.payload?.device;if(!authoredDeviceCommands.has(action?.type)||!['desktop','tablet','mobile'].includes(device)||!Object.hasOwn(page()?.settings??{},'authoredBreakpoints'))return action;const scope=canvasAuthorScope(page(),device);return {...action,payload:{...action.payload,device:scope.device}};}
function execute(target,action){return coreExecute(target,target===state?scopedAction(action):action);}
function executeCoalesced(target,action,group,options){return coreExecuteCoalesced(target,target===state?scopedAction(action):action,group,options);}
function executeBatch(target,actions,options){return coreExecuteBatch(target,target===state?actions.map(scopedAction):actions,options);}



const expectedPageLifecycle=item=>page()?.id===item?.id?state.persistence.expectedLifecycleToken:readPageLifecycleToken(item?.lifecycleToken);
const expectedListLifecycle=item=>readPageLifecycleToken(item?.listLifecycleToken);
const setStatus=t=>$('#saveStatus').textContent=state?.persistence?.authoredFrozen===true&&!String(t).includes('Csak olvasható')?'Csak olvasható · '+t:t;
let localCrash=null,localCrashDialogBusy=false;
const loadedEditorScopes=new WeakMap();
const localRecoveryMessage=(message)=>{const status=$('#localRecoveryStatus');if(status)status.textContent=message};
function localRecoveryStorage(){try{return window.localStorage}catch{return null}}
function localRecoveryFailure(code){return ({SIZE:'A helyi másolat túl nagy (220 KB). A szerkesztett változat a memóriában maradt.',CAPACITY:'A böngésző 8 helyi piszkozat-helye betelt. Törölj egy saját korábbi másolatot, vagy exportáld a piszkozatot.',INVALID:'A helyi dokumentum még nem érvényes; nem tároljuk el a hibás másolatot.',SCOPE:'A helyi másolat fiók- és oldalszkópja nem ellenőrizhető.',MISSING:'Ez a másolat már nem érhető el vagy lejárt.',MISMATCH:'A helyi másolat időközben változott.',STORAGE:'A böngésző helyi tárhelye nem érhető el vagy betelt. A szerkesztés a memóriában maradt.'})[code]||'A helyi másolat nem kezelhető.'}
function syncLocalRecoveryButton(){
 for(const id of ['localRecoveryButton','localRecoveryPageButton']){
  const button=$('#'+id);if(!button)continue;
  button.disabled=!localCrash?.scope;
  button.textContent=localCrash?.failure?'Helyi helyreállítás: hiba':localCrash?.enabled?'Helyi helyreállítás: bekapcsolva':localCrash?.count?'Helyi helyreállítás · van másolat':'Helyi helyreállítás';
  button.title=localCrash?.scope?(localCrash.failure?localRecoveryFailure(localCrash.failure):'Csak külön engedéllyel tárol helyi másolatot.'):'A funkcióhoz ellenőrzött fiók- és oldalszkóp kell.';
 }
}
function refreshLocalRecoveryCount(session=localCrash){
 if(!session?.scope||session!==localCrash)return;
 const result=listLocalDrafts(localRecoveryStorage(),session.scope);
 session.count=result.ok?result.records.length:0;
 syncLocalRecoveryButton();
}
function flushLocalCrashSnapshot(session=localCrash){
 if(!session?.enabled||session!==localCrash||session.editor!==state||session.suspended||session.verifyingOwner)return;
 clearTimeout(session.timer);session.timer=null;
 const editor=session.editor,storage=localRecoveryStorage();
 // Never remove a snapshot because local history merely looks clean. Only
 // explicit discard or an authenticated matching server ACK may remove it.
 if(!editor.persistence.dirty)return;
 const content=localDraftContentKey(editor.document),baseVersion=editor.persistence.lastSavedRevision,baseParentPageId=editor.persistence.expectedParentPageId,baseLifecycleToken=editor.persistence.expectedLifecycleToken;
 if(content===session.content&&baseVersion===session.baseVersion&&baseParentPageId===session.baseParentPageId&&baseLifecycleToken===session.baseLifecycleToken)return;
 const result=writeLocalDraft(storage,{scope:session.scope,writerId:session.writerId,previousKey:session.recordKey,baseVersion,baseParentPageId,baseLifecycleToken,document:editor.document});
 if(!result.ok){session.failure=result.code;localRecoveryMessage(localRecoveryFailure(result.code));syncLocalRecoveryButton();return}
 if(!session.recordKey)session.count=Math.min(8,session.count+1);
 session.recordKey=result.key;session.content=content;session.baseVersion=baseVersion;session.baseParentPageId=baseParentPageId;session.baseLifecycleToken=baseLifecycleToken;session.failure=null;
 syncLocalRecoveryButton();localRecoveryMessage('A helyi másolat frissült. Ez nem szervermentés és nem publikálás.');
}
function queueLocalCrashSnapshot(){
 const session=localCrash;if(!session?.enabled||session.editor!==state||session.suspended)return;
 clearTimeout(session.timer);session.timer=setTimeout(()=>flushLocalCrashSnapshot(session),250);
}
function suspendLocalCrashRecovery(){
 if(!localCrash)return;
 clearTimeout(localCrash.timer);localCrash.enabled=false;localCrash.suspended=true;localCrash.timer=null;localCrash.count=0;
 localCrash.scope=null;localCrash.sources=[];
 $('#localRecoveryRecords')?.replaceChildren();localRecoveryMessage('A fiók azonossága megváltozott vagy már nem ellenőrizhető. A korábbi fiók helyi másolatait nem mutatjuk meg.');
 syncLocalRecoveryButton();
}
function handleEditorAccountChanged(message='A bejelentkezett fiók megváltozott. A korábbi szerkesztett változat nem írható az új fiókból. Jelentkezz vissza az eredeti fiókba, vagy tölts be egy új oldalt.'){
 closeLocalDraftCompare();resetInspectorPropertyPreferences();resetRecentLayerSelection();
 creatorPageCapacityLimit=10;
 clearTimeout(accountWorkspaceTimer);accountWorkspaceTimer=null;clearTimeout(accountLayerTreeTimer);accountLayerTreeTimer=null;accountWorkspaceReady=false;paletteFavoritesUserId=null;collapsedLayerNodesByPage.clear();touchedLayerTreePages.clear();
 layerIsolationByPage.clear();
 // The custom layer clipboard is an in-memory copy of private page content.
 // Clearing it on identity loss prevents a later switch back from reviving
 // data copied under a previous account/session.
 nodeClipboard=null;copiedContainerResponsive=null;copiedStyleSnapshot=null;resetInspectorGroupClipboard();
 stopMotionPreview(false);
 canvasAlignmentAccount.invalidate();
 suspendLocalCrashRecovery();
 if(!state)return;
 state.persistence.accountChanged=true;
 syncNodeClipboardActions();
 mediaReferenceReplacement?.refresh();
 document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
 const app=document.querySelector('.editor-app'),panel=$('#revisionConflict'),heading=$('#revisionConflictTitle'),body=$('#revisionConflictMessage');
 for(const surface of [document.querySelector('.topbar'),document.querySelector('.workspace'),document.querySelector('.mobile-bottom-bar')])surface?.setAttribute('aria-hidden','true');
 if(panel){
  panel.hidden=false;panel.setAttribute('role','alertdialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','revisionConflictTitle');panel.setAttribute('aria-describedby','revisionConflictMessage');
  if(heading)heading.textContent='Fiók megváltozott';
  if(body)body.textContent=`${message} Az előző fiók munkaterülete el van rejtve. A folytatáshoz töltsd újra az oldalt.`;
  for(const id of ['retrySaveRecovery','saveConflictDraftCopy','exportConflictDraft']){const button=$('#'+id);if(button)button.hidden=true}
  const reload=$('#reloadConflictPage');if(reload){reload.hidden=false;reload.textContent='Saját munkaterület újratöltése'}
 }
 app?.classList.add('revision-conflict-open','account-context-changed');
 syncPublishControls();
 setStatus('Fiók megváltozott — töltsd újra a saját munkaterületedet.');
 $('#reloadConflictPage')?.focus({preventScroll:true});
}
function attachLocalCrashPage(snapshot,nextState){
 if(localCrash?.enabled){flushLocalCrashSnapshot(localCrash);clearTimeout(localCrash.timer)}
 const scope=localDraftScope(snapshot);
 if(scope)loadedEditorScopes.set(nextState,scope);
 // No ownerUserId on an older API/malformed response => never store data.
 localCrash=scope?{scope,editor:nextState,enabled:false,suspended:false,writerId:null,recordKey:null,content:null,sources:[],timer:null,count:0,failure:null}:null;
 refreshLocalRecoveryCount();syncLocalRecoveryButton();
}
function localCrashSaveAcknowledged(editor,submittedDocument,ackOwnerUserId){
 const session=localCrash;if(!session?.scope||session.editor!==editor)return;
 if(ackOwnerUserId!==session.scope.ownerUserId){session.failure='SCOPE';syncLocalRecoveryButton();return}
 const content=localDraftContentKey(submittedDocument),storage=localRecoveryStorage();
 // Acknowledgment only removes an immutable, matching record. Another tab's
 // newer edit uses another key and cannot be deleted by this acknowledgment.
 for(const key of [session.recordKey,...session.sources].filter(Boolean)){
  const result=removeLocalDraft(storage,session.scope,key,{expectedContent:content});
  if(result.ok||result.code==='MISSING'){
   if(key===session.recordKey){session.recordKey=null;session.content=null}
   session.sources=session.sources.filter(x=>x!==key);
  }
 }
 if(editor.persistence.dirty&&session.enabled)flushLocalCrashSnapshot(session);
 refreshLocalRecoveryCount(session);
}
async function verifyLocalCrashPage(session=localCrash){
 if(!session?.scope||session!==localCrash||session.editor!==state||state.persistence.saving)return null;
 try{
  const result=await api('/api/admin/editor?pageId='+encodeURIComponent(session.scope.pageId),{persistence:true,cache:'no-store'});
  if(session!==localCrash||session.editor!==state)return null;
  const snapshot=result?.data,scope=localDraftScope(snapshot);
  if(!sameLocalDraftScope(scope,session.scope)||!canonical(snapshot?.page?.document,scope?.pageId)){handleEditorAccountChanged();return null}
  const version=editorSnapshotVersion(snapshot);
  if(!Object.hasOwn(snapshot.page,'parentPageId'))throw Error('Missing parent CAS');
  return {version,baseParentPageId:snapshot.page.parentPageId??null,baseLifecycleToken:readPageLifecycleToken(snapshot.page.lifecycleToken)};
 }catch(error){
  if(error?.status===401||error?.status===403){handleEditorAccountChanged();return null}
  localRecoveryMessage('A jogosultság és a szerververzió most nem ellenőrizhető. A helyi másolat nem tölthető be; próbáld újra online.');
  return null;
 }
}
function localCrashBaseCurrent(server,session=localCrash){return Boolean(server&&session?.editor===state&&!persistenceBlocked()&&!state.persistence.saving&&server.version===state.persistence.lastSavedRevision&&server.baseParentPageId===state.persistence.expectedParentPageId&&server.baseLifecycleToken===state.persistence.expectedLifecycleToken)}
async function downloadLocalCrashRecord(record){
 const payload={format:'sanci9517-editor-conflict-draft',pageId:record.scope.pageId,baseVersion:record.baseVersion,baseLifecycleToken:record.baseLifecycleToken,exportedAt:new Date().toISOString(),document:record.document};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='youfreely-local-draft-'+String(record.scope.pageId).replace(/[^a-z0-9-]/gi,'-')+'.json';
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function localRecoveryDialogControls(disabled){
 for(const id of ['enableLocalRecovery','disableLocalRecovery']){const el=$('#'+id);if(el)el.disabled=disabled}
 $('#localRecoveryRecords')?.querySelectorAll('button').forEach(button=>button.disabled=disabled);
}
function renderLocalRecoveryRecords(server,session=localCrash){
 const records=$('#localRecoveryRecords'),enable=$('#enableLocalRecovery'),disable=$('#disableLocalRecovery');
 if(!records||!enable||!disable)return;
 records.replaceChildren();
 if(!server||!session?.scope||session!==localCrash){localRecoveryDialogControls(true);return}
 const result=listLocalDrafts(localRecoveryStorage(),session.scope);
 if(!result.ok){localRecoveryMessage(localRecoveryFailure(result.code));localRecoveryDialogControls(true);return}
 session.count=result.records.length;syncLocalRecoveryButton();
 const current=localCrashBaseCurrent(server,session);
 enable.disabled=!current||session.enabled;disable.disabled=!session.enabled&&!session.recordKey;
 if(!result.records.length){const p=document.createElement('p');p.textContent='Nincs helyi helyreállítási másolat ehhez az oldalhoz.';records.append(p)}
 for(const record of result.records){
  const row=document.createElement('div');row.className='local-recovery-record';
  const date=document.createElement('strong');date.textContent=new Date(record.updatedAt).toLocaleString('hu-HU')+' · alapverzió v'+record.baseVersion;row.append(date);
  const match=localDraftMatchesBase(record,server)&&current,info=document.createElement('p');
  info.textContent=match?'A szerververzió egyezik. Külön visszaállíthatod a helyi piszkozatba.':'A szerververzió, életciklus vagy szülőoldal eltér. A visszaállítás tiltott; töltsd le a helyi példányt, hogy ne írd felül az újabb munkát.';
  row.append(info);
  for(const [action,label] of [['restore','Helyi piszkozat visszaállítása'],['export','JSON letöltése'],['discard','Helyi másolat törlése']]){
   const button=document.createElement('button');button.type='button';button.className='subtle-btn';button.dataset.localRecoveryAction=action;button.textContent=label;
   button.disabled=action==='restore'&&!match;
   button.onclick=()=>handleLocalRecoveryRecord(action,record.key);row.append(button);
  }
  records.append(row);
 }
}
async function openLocalRecoveryDialog(){
 const dialog=$('#localRecoveryDialog');if(!dialog||!localCrash?.scope||localCrashDialogBusy)return;
 $('.more-actions')?.removeAttribute('open');if(!dialog.open)dialog.showModal();
 localRecoveryDialogControls(true);$('#localRecoveryRecords')?.replaceChildren();localRecoveryMessage('Fiók, oldal és szerververzió ellenőrzése…');
 const session=localCrash;localCrashDialogBusy=true;
 try{
  const server=await verifyLocalCrashPage(session);
  if(!dialog.open||session!==localCrash)return;
  if(server)localRecoveryMessage(session.failure?localRecoveryFailure(session.failure):session.enabled?'A helyi másolatok készítése ezen az oldalon aktív.':'A helyi másolat készítése nincs bekapcsolva.');
  renderLocalRecoveryRecords(server,session);
 }finally{localCrashDialogBusy=false}
}
async function toggleLocalRecovery(enabled){
 if(localCrashDialogBusy||!localCrash?.scope)return;
 const session=localCrash;localCrashDialogBusy=true;localRecoveryDialogControls(true);let server;
 try{
  server=await verifyLocalCrashPage(session);
  if(!server||session!==localCrash||!$('#localRecoveryDialog')?.open)return;
  if(enabled){
   if(!localCrashBaseCurrent(server,session)){localRecoveryMessage('A betöltött oldal nem egyezik a szerververzióval; előbb töltsd be a legfrissebb változatot.');return}
   if(!confirm('Engedélyezed a helyi másolatot ezen az oldalon? A dokumentum érzékeny adatokat tartalmazhat, a böngésző adataihoz hozzáférők olvashatják. Az automatikus másolatkészítés csak erre a nyitott lapra szól; a helyi példány 24 óráig megmaradhat.'))return;
   session.enabled=true;session.writerId=session.writerId||crypto.randomUUID();session.failure=null;flushLocalCrashSnapshot(session);
   localRecoveryMessage(session.failure?localRecoveryFailure(session.failure):'Bekapcsolva. A módosított, érvényes Page Model helyi másolata ezen a böngészőn marad.');
  }else{
   if(!confirm('Leállítod a helyi másolat készítését és törlöd ennek a lapnak a saját helyi másolatát? A szerkesztett oldal nem változik.'))return;
   session.enabled=false;clearTimeout(session.timer);session.timer=null;
   if(session.recordKey){const result=removeLocalDraft(localRecoveryStorage(),session.scope,session.recordKey);if(!result.ok&&result.code!=='MISSING'){localRecoveryMessage(localRecoveryFailure(result.code));return}session.recordKey=null;session.content=null}
   localRecoveryMessage('A helyi másolat készítése leállt. A szerkesztett oldal változatlan.');
  }
 }finally{localCrashDialogBusy=false;syncLocalRecoveryButton();if($('#localRecoveryDialog')?.open)renderLocalRecoveryRecords(server,session)}
}
async function handleLocalRecoveryRecord(action,key){
 const session=localCrash;if(localCrashDialogBusy||!session?.scope)return;
 localCrashDialogBusy=true;localRecoveryDialogControls(true);let server;
 try{
  server=await verifyLocalCrashPage(session);if(!server||session!==localCrash||!$('#localRecoveryDialog')?.open)return;
  const result=readLocalDraft(localRecoveryStorage(),session.scope,key);if(!result.ok){localRecoveryMessage(localRecoveryFailure(result.code));return}
  const record=result.record;
  if(action==='export'){await downloadLocalCrashRecord(record);localRecoveryMessage('A helyi JSON letöltése elindult. A fájl érzékeny tartalmú lehet.');return}
  if(action==='discard'){
   if(!confirm('Törlöd ezt a helyi helyreállítási másolatot? A jelenlegi szerkesztett oldal és a szerver nem változik.'))return;
   const removed=removeLocalDraft(localRecoveryStorage(),session.scope,key);
   if(!removed.ok){localRecoveryMessage(localRecoveryFailure(removed.code));return}
   if(session.recordKey===key){session.recordKey=null;session.content=null;session.enabled=false;clearTimeout(session.timer)}
   session.sources=session.sources.filter(x=>x!==key);
   localRecoveryMessage('A kiválasztott helyi másolat törölve.');return;
  }
  if(action!=='restore'||!localCrashBaseCurrent(server,session)||!localDraftMatchesBase(record,server)){localRecoveryMessage('A szerververzió megváltozott: csak exportálni vagy törölni lehet a helyi másolatot.');return}
  if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false){localRecoveryMessage('Fejezd be a jelenlegi mező szerkesztését.');return}
  if(!confirm('Visszaállítod a helyi piszkozatot a szerkesztőbe? A jelenlegi helyi változat egy Visszavonás lépéssel visszahozható. Nem ment és nem publikál semmit.'))return;
  $('#localRecoveryDialog').close();
  if(command('document.recover-local',{document:record.document})){session.sources=[...new Set([...session.sources,key])];queueLocalCrashSnapshot();setStatus('Helyi piszkozat visszaállítva — külön mentés szükséges.')}
 }catch{localRecoveryMessage('A helyi helyreállítás nem sikerült. A szerkesztett oldal megmaradt.')}
 finally{localCrashDialogBusy=false;refreshLocalRecoveryCount(session);if($('#localRecoveryDialog')?.open)renderLocalRecoveryRecords(server,session)}
}
function mountLocalCrashRecovery(){
 const menu=$('.more-actions-menu'),panel=$('#leftPanelPages');if(!menu)return;
 const makeButton=(id,host)=>{if(!host||$('#'+id))return;const button=document.createElement('button');button.id=id;button.type='button';button.className='subtle-btn';button.textContent='Helyi helyreállítás';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','localRecoveryDialog');button.onclick=()=>openLocalRecoveryDialog();host.append(button)};
 makeButton('localRecoveryButton',menu);makeButton('localRecoveryPageButton',panel);
 const dialog=document.createElement('dialog');dialog.id='localRecoveryDialog';dialog.className='workspace-appearance-dialog';dialog.setAttribute('aria-labelledby','localRecoveryTitle');dialog.setAttribute('aria-describedby','localRecoveryHelp');
 dialog.innerHTML='<header class="workspace-appearance-heading"><div><h2 id="localRecoveryTitle">Helyi piszkozat helyreállítása</h2></div><button id="closeLocalRecovery" type="button" class="workspace-appearance-close">Bezárás</button></header><p id="localRecoveryHelp" class="workspace-appearance-help">Csak külön engedéllyel, erre az oldalra és lapra. A böngésző a dokumentumot akár bizalmas adatokkal tárolja; közös gépen ne kapcsold be. A másolat 24 órán belül lejár, legfeljebb 220 KB, összesen 8 helyi példány fér el. Csak az érvényes Page Model kerül bele, nem a még befejezetlen beviteli mező. Ez nem helyettesíti a Mentést, és soha nem publikál.</p><p id="localRecoveryStatus" role="status" aria-live="polite"></p><div class="workspace-appearance-actions"><button id="enableLocalRecovery" type="button" class="primary-btn">Bekapcsolás erre az oldalra</button><button id="disableLocalRecovery" type="button" class="subtle-btn">Leállítás és saját másolat törlése</button></div><div id="localRecoveryRecords" aria-label="Elérhető helyi másolatok"></div>';
 document.body.append(dialog);$('#closeLocalRecovery').onclick=()=>dialog.close();$('#enableLocalRecovery').onclick=()=>toggleLocalRecovery(true);$('#disableLocalRecovery').onclick=()=>toggleLocalRecovery(false);syncLocalRecoveryButton();
}
async function verifyLocalCrashOwnerOnFocus(){
 const session=localCrash;if(!session?.scope||session.verifyingOwner||navigator.onLine===false)return;
 session.verifyingOwner=true;
 try{const result=await api('/api/auth/session',{cache:'no-store',persistence:true});if(session!==localCrash)return;if(result?.data?.authenticated!==true||result.data.user?.id!==session.scope.ownerUserId)handleEditorAccountChanged()}
 catch(error){if(session===localCrash&&(error?.status===401||error?.status===403))handleEditorAccountChanged()}
 finally{session.verifyingOwner=false;if(session===localCrash&&session.enabled)queueLocalCrashSnapshot()}
}

function pendingEditorInput(){
 if(!state)return false;
 if(pendingLayerRename?.dirty?.()||flushRichTextDraft?.dirty?.()||inspectorValidationError())return true;
 const input=document.activeElement;
 return Boolean(input&&inspector.contains(input)&&input.matches('input[data-focus-value],textarea[data-focus-value],select[data-focus-value]')&&typeof input.onchange==='function'&&!input.matches('.plain-text-editor')&&!input.disabled&&input.type!=='search'&&!input.closest('.inspector-search')&&String(input.type==='checkbox'?input.checked:input.value)!==input.dataset.focusValue);
}
function persistenceBlocked(){return Boolean(state?.persistence?.conflict||state?.persistence?.recovery)}
function persistenceStatus(){
 const p=state?.persistence;if(!p)return 'Nincs oldal';
 if(p.saving)return p.operation||'Mentés folyamatban…';
 if(p.authoredFrozen)return 'Csak olvasható – a töréspontos szerkesztés szünetel; a mentett és publikált nézet megmarad.';
 if(p.conflict)return 'Verzióütközés — helyi változat megőrizve';
 if(p.recovery)return p.recovery.kind==='offline'?'Offline — helyi változat megőrizve':'Mentés állapota bizonytalan — helyi változat megőrizve';
 return p.dirty||pendingEditorInput()?'Nem mentett módosítás':'Mentve';
}
function beginPersistence(editor,operation){
 pageLoadRequestSequence++;
 editor.persistence.saving=true;editor.persistence.operation=operation;
 setStatus(operation);syncPublishControls();
}
function finishPersistence(editor){
 editor.persistence.saving=false;editor.persistence.operation=null;
 if(state===editor)syncPublishControls();
}
function clearPersistenceRecovery(){
 if(!state)return;
 state.persistence.conflict=null;state.persistence.recovery=null;
 const panel=$('#revisionConflict');if(panel)panel.hidden=true;
 const app=document.querySelector('.editor-app');app?.classList.remove('revision-conflict-open','account-context-changed');
 for(const surface of [document.querySelector('.topbar'),document.querySelector('.workspace'),document.querySelector('.mobile-bottom-bar')])surface?.removeAttribute('aria-hidden');
 if(panel){panel.setAttribute('role','alert');panel.removeAttribute('aria-modal')}
 syncPublishControls();
}
function showPersistencePanel(title,message,{retryLabel=null}={}){
 const panel=$('#revisionConflict'),body=$('#revisionConflictMessage'),heading=$('#revisionConflictTitle'),retry=$('#retrySaveRecovery');
 if(!panel||!body){alert(message);return}
 if(heading)heading.textContent=title;body.textContent=message;
 if(retry){retry.hidden=!retryLabel;if(retryLabel)retry.textContent=retryLabel}
 panel.hidden=false;document.querySelector('.editor-app')?.classList.add('revision-conflict-open');syncPublishControls();
}
function showRevisionConflict(error,pageId){
 state.persistence.recovery=null;
 state.persistence.conflict={code:'REVISION_CONFLICT',pageId,message:error instanceof Error?error.message:String(error),localRevision:state.document.revision??0};
 showPersistencePanel('Mentési verzióütközés',`${state.persistence.conflict.message} A helyi módosításaid megmaradtak ebben a munkamenetben. Mentsd őket külön piszkozatként vagy töltsd le a JSON-t, mielőtt a frissebb szerververziót betöltöd.`);
 setStatus(persistenceStatus());
}
function showWriteRecovery(error,pageId,operation){
 if(error?.code==='EDITOR_ACCOUNT_CHANGED'){handleEditorAccountChanged(error.message);return}
 const kind=failedWriteKind(error);
 if(kind==='conflict'){showRevisionConflict(error,pageId);return}
 if(kind==='rejected'){setStatus('Mentési hiba — helyi változat megőrizve');alert(error.message);return}
 state.persistence.recovery={pageId,kind,operation,expectedVersion:state.persistence.lastSavedRevision,expectedParentPageId:state.persistence.expectedParentPageId,expectedLifecycleToken:state.persistence.expectedLifecycleToken};
 showPersistencePanel(kind==='offline'?'Nincs hálózati kapcsolat':'A mentés állapota bizonytalan',
   `${error.message} A helyi változat megmaradt. Nem küldünk újabb írási kérést automatikusan. Ellenőrizd a szerver verzióját, vagy exportáld a helyi változatot.`,
   {retryLabel:operation==='save'?'Ellenőrzés és mentés újrapróbálása':'Szerver állapotának ellenőrzése'});
 setStatus(persistenceStatus());
}
async function retrySaveRecovery(){
 const recoveringState=state,recovery=state?.persistence?.recovery;
 if(!recovery||state.persistence.saving)return;
 if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false){setStatus('Javítsd a jelzett mezőt az ellenőrzés előtt.');return}
 beginPersistence(recoveringState,'Szerver állapotának ellenőrzése…');
 try{
  const result=await api('/api/admin/editor?pageId='+encodeURIComponent(recovery.pageId),{persistence:true});
  if(state!==recoveringState)return;
  const snapshot=result?.data,version=editorSnapshotVersion(snapshot);
  const loadedScope=loadedEditorScopes.get(recoveringState);
  if(loadedScope&&!sameLocalDraftScope(localDraftScope(snapshot),loadedScope)){finishPersistence(recoveringState);handleEditorAccountChanged();return}
  if(!canonical(snapshot.page.document,recovery.pageId))throw new Error('A szerver dokumentuma nem ellenőrizhető.');
  finishPersistence(recoveringState);
  if(version!==recovery.expectedVersion||readPageLifecycleToken(snapshot.page.lifecycleToken)!==recovery.expectedLifecycleToken||
    (Object.hasOwn(snapshot.page,'parentPageId')&&(snapshot.page.parentPageId??null)!==recovery.expectedParentPageId)){
    showRevisionConflict(new Error('A szerver verziója, életciklusa vagy szülőoldala megváltozott; az előző kérés is sikerülhetett. A helyi változat nem került felülírásra.'),recovery.pageId);return;
  }
  // An unchanged base is safe to retry using the SAME CAS. Never retry
  // publication, unpublication, rollback, or metadata writes implicitly.
  if(recovery.operation!=='save'&&Object.hasOwn(snapshot.page,'isPublished')){
   const meta=pages.find(candidate=>candidate.id===recovery.pageId);
   if(meta){for(const key of ['isPublished','publishedRevisionId','publishedSlug','hasUnpublishedChanges','publishedParentPageId'])if(Object.hasOwn(snapshot.page,key))meta[key]=snapshot.page[key]}
   renderPageList();
  }
  clearPersistenceRecovery();
  if(recovery.operation==='save')await save(false);
  else setStatus('A verzió megegyezik. Ellenőrizd a mentett állapotot, majd külön válaszd a kívánt műveletet.');
 }catch(error){
  if(state!==recoveringState)return;
  finishPersistence(recoveringState);
  setStatus('A szerver állapota nem ellenőrizhető — a helyi változat megmaradt.');
  const message=$('#revisionConflictMessage');if(message)message.textContent=`${error.message} Próbáld újra az ellenőrzést vagy exportáld a helyi változatot.`;
 }finally{if(recoveringState.persistence.saving)finishPersistence(recoveringState)}
}
async function exportConflictDraft(){
 if(!state||!page())return;
 if(state.persistence.accountChanged){
  const editor=state,scope=loadedEditorScopes.get(editor);
  try{
   const result=await api('/api/admin/editor?pageId='+encodeURIComponent(scope?.pageId||page().id),{persistence:true,cache:'no-store'});
   if(state!==editor||!sameLocalDraftScope(localDraftScope(result?.data),scope)){setStatus('A helyi változat exportálásához jelentkezz vissza az eredeti fiókba.');return}
  }catch{setStatus('Az eredeti fiók azonossága nem ellenőrizhető; a helyi változat megmaradt.');return}
 }
 // Explicit local download. Separate crash recovery is opt-in only.
 if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false){setStatus('A jelzett mező még nem érvényes. Javítsd, hogy az export minden helyi módosítást tartalmazzon.');return}
 const meta=pages.find(x=>x.id===page().id);
 const payload={format:'sanci9517-editor-conflict-draft',exportedAt:new Date().toISOString(),pageId:page().id,title:meta?.title||page().name||page().slug,slug:page().slug,localRevision:state.document.revision??0,baseVersion:state.persistence.lastSavedRevision,document:state.document};
 try{const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const objectUrl=URL.createObjectURL(blob);const link=document.createElement('a');link.href=objectUrl;link.download=`youfreely-${String(page().slug||page().id).replace(/[^a-z0-9-]/gi,'-')}-draft-conflict-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);setStatus('Helyi változat exportálása elindult')}catch(error){setStatus('Az export nem indult el; a helyi változat megmaradt.');alert(error.message)}
}
async function saveConflictDraftCopy(){
 const editor=state,current=page(),scope=loadedEditorScopes.get(editor);
 if(!editor?.persistence?.conflict||editor.persistence.saving||editor.persistence.accountChanged||!current||!scope)return;
 if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false){setStatus('Javítsd a jelzett mezőt a másolat mentése előtt.');return}
 if(!confirm('A helyi változatból külön, nem publikált oldal készül ezen a webhelyen. Az eredeti oldal nem módosul. A kapcsolt komponensek a másolatban független elemek lesznek. Folytatod?'))return;
 const submitted=structuredClone(editor.document),content=localDraftContentKey(submitted);
 const prior=editor.persistence.conflict.copyAttempt;
 const attempt=prior?.content===content?prior:{content,id:crypto.randomUUID()};
 editor.persistence.conflict.copyAttempt=attempt;
 const suffix=attempt.id.slice(0,12),title=(String(current.name||'Oldal').slice(0,130)+' · ütközési másolat '+suffix).slice(0,160);
 const slug='helyreallitott-'+suffix;
 const stillCurrent=()=>state===editor&&page()?.id===scope.pageId&&!editor.persistence.accountChanged&&sameLocalDraftScope(loadedEditorScopes.get(editor),scope);
 beginPersistence(editor,'Helyi változat mentése külön piszkozatként…');
 try{
  const verified=await api('/api/admin/editor?pageId='+encodeURIComponent(scope.pageId),{persistence:true,cache:'no-store'});
  if(!stillCurrent()||!sameLocalDraftScope(localDraftScope(verified?.data),scope))throw Error('A fiók vagy a webhely azonossága nem ellenőrizhető.');
  const listing=await api('/api/admin/pages?meta=1',{cache:'no-store',persistence:true});
  if(!stillCurrent()||!Array.isArray(listing?.data))throw Error('Az oldallista nem ellenőrizhető.');
  const document=attempt.document??=instantiateConflictDraftCopy(submitted,{id:attempt.id,title,slug,siteId:scope.siteId});
  const existing=listing.data.find(item=>item.id===attempt.id);
  if(!existing){
   const result=await api('/api/admin/pages',{method:'POST',persistence:true,body:JSON.stringify({id:attempt.id,title,slug,description:document.pages[attempt.id].metadata.description||'',document,isPublished:false,expectedOwnerUserId:scope.ownerUserId,expectedListLifecycleToken:readPageLifecycleToken(listing.listLifecycleToken)})});
   if(!stillCurrent()||result?.data?.id!==attempt.id||result?.data?.version!==1||result?.data?.isPublished!==false)throw Error('A másolat mentése nem igazolt. Ellenőrizd az oldallistát.');
  }
  // Confirm the saved copy by an independent authenticated read, including
  // its exact Page Model. A lost ACK can be retried against the same copy ID.
  const check=await api('/api/admin/editor?pageId='+encodeURIComponent(attempt.id),{persistence:true,cache:'no-store'});
  if(!stillCurrent()||!sameLocalDraftScope(localDraftScope(check?.data),{...scope,pageId:attempt.id})||check?.data?.page?.isPublished!==false||localDraftContentKey(check?.data?.page?.document)!==localDraftContentKey(document))throw Error('A külön piszkozat visszaolvasása nem egyezik. Ellenőrizd az oldallistát; nem készítünk automatikusan új példányt.');
  editor.persistence.conflict.savedCopy={id:attempt.id,title,content};
  const unchanged=localDraftContentKey(editor.document)===content&&!pendingEditorInput();
  const message=$('#revisionConflictMessage');if(message)message.textContent=unchanged?'Mindkét változat megmaradt. A helyi munka külön piszkozatként mentve: '+title+'. Most betöltheted az eredeti oldal friss szerververzióját.':'A másolat mentve: '+title+'. Közben további helyi módosítások keletkeztek, ezeket külön őrizd meg.';
  try{await loadPages()}catch{}
  if(stillCurrent())setStatus('Külön piszkozat mentve — az eredeti oldal változatlan');
 }catch(error){if(state===editor){const message=$('#revisionConflictMessage');if(message)message.textContent='A másolat mentése nem igazolt: '+error.message+' A helyi változat megmaradt. Ellenőrizd az oldallistát, vagy töltsd le a JSON-t.';setStatus('A helyi változat megmaradt')}}
 finally{finishPersistence(editor)}
}
async function reloadLatestAfterConflict(){
 if(state?.persistence?.accountChanged){window.location.reload();return}
 const recovery=state?.persistence?.conflict||state?.persistence?.recovery;
 if(!recovery||state.persistence.saving)return;
 const savedCopy=state.persistence.conflict?.savedCopy;
 const preserved=savedCopy&&savedCopy.content===localDraftContentKey(state.document)&&!pendingEditorInput();
 if(!confirm(preserved?'A helyi változat külön piszkozatként megmaradt. Betöltöd az eredeti oldal friss szerververzióját?':'A helyi szerkesztés felülíródik a szerver legfrissebb változatával. Előbb exportáltad a helyi JSON-vázlatot vagy mentetted külön piszkozatként? Csak akkor folytasd, ha a helyi változatot megőrizted.'))return;
 try{if(await loadPage(recovery.pageId,{discardConfirmed:true})){clearPersistenceRecovery();setStatus('Legfrissebb szerververzió betöltve')}}catch(error){setStatus('Az újratöltés nem sikerült — a helyi változat megmaradt.');alert(error.message)}
}
const canonical=(doc,id)=>{const page=doc?.pages?.[id];return Boolean(doc?.type==='sanci-page-document'&&doc?.schemaVersion===1&&doc?.activePageId===id&&page&&typeof page==='object'&&!Array.isArray(page))};
function verifyCommandResult(type,payload){if(type!=='element.add')return;const current=page();const nodeId=state?.selection?.primaryId;const node=nodeId&&current?getNode(current,nodeId):null;const parentId=payload?.parentId||current?.rootId;const parent=parentId&&current?getNode(current,parentId):null;const exists=Boolean(node&&node.id!==current?.rootId&&node.type===payload?.type&&node.parentId===parent?.id&&parent?.children?.includes(node.id)&&(!Number.isInteger(payload?.index)||parent.children[payload.index]===node.id));const canvasNode=nodeId?canvas.querySelector('[data-node-id="'+CSS.escape(nodeId)+'"]'):null;diagnostics.verify(exists,{code:'SANCI-VERIFY-E001',message:'Az elem hozzáadása lefutott, de az új node nem jött létre a várt Page Model helyen.',context:'element.add → Page Model'});diagnostics.verify(Boolean(canvasNode),{code:'SANCI-VERIFY-E002',message:'Az elem létrejött a Page Modelben, de nem jelent meg a Canvason.',context:'element.add → Canvas'});}
function command(type,payload,{render:shouldRender=true,typingGroup=null}={}){try{
  if(state?.persistence?.accountChanged){setStatus('A fiók azonossága megváltozott — szerkesztési parancsok letiltva.');return false}
  // A DOM-backed editor is an unsaved draft until its content reaches the Page Model.
  // Commit it before another command changes selection, history, or responsive state.
  if(!flushLayerRename())return false;
  if(!['richtext.content.set','element.content.set'].includes(type)&&flushRichTextDraft?.()===false)return false;
  if(typingGroup)executeCoalesced(state,{type,payload},typingGroup);else execute(state,{type,payload});queueLocalCrashSnapshot();if(shouldRender)render();if(shouldRender)verifyCommandResult(type,payload);if(type==='element.add'&&payload?.type===NODE_TYPES.RICHTEXT)beginRichTextEditing(state.selection.primaryId);return true
}catch(e){diagnostics.add({source:'command',code:'SANCI-CMD-E001',message:e instanceof Error?e.message:String(e),context:type,error:e});if(state?.persistence)state.persistence.error=e instanceof Error?e.message:String(e);setStatus('Szerkesztési hiba');alert(state.persistence.error);return false}}
function selectedClipboardRoots(current,ids){
 const selected=new Set(ids||[]),roots=[];
 for(const id of selected){let parent=current?.nodes?.[id]?.parentId,hasSelectedAncestor=false;while(parent){if(selected.has(parent)){hasSelectedAncestor=true;break}parent=current.nodes[parent]?.parentId??null}if(!hasSelectedAncestor)roots.push(id)}
 return roots;
}
function clipboardPasteTarget({inside=false}={}){
 const current=page();if(!current||!isNodeClipboardForPage(nodeClipboard,current.id,state?.document?.siteId,canvasAuthorScope(current).context))return null;
 const types=nodeClipboard.rootIds.map(id=>nodeClipboard.nodes[id]?.type).filter(Boolean);
 const primary=state.selection.primaryId?getNode(current,state.selection.primaryId):null;
 const preferred=primary?.parentId?getNode(current,primary.parentId):null;
 const parent=inside?primary:preferred&&types.every(type=>canContain(preferred,type))?preferred:current.nodes[current.rootId];
 if(!parent||parent.locked||isNodeEffectivelyLocked(current,parent)||!types.every(type=>canContain(parent,type)))return null;
 const selectedRoots=selectedClipboardRoots(current,state.selection.ids).filter(id=>current.nodes[id]?.parentId===parent.id);
 const selectedIndexes=selectedRoots.map(id=>parent.children.indexOf(id)).filter(index=>index>=0);
 return {parent,index:inside?undefined:selectedIndexes.length?Math.max(...selectedIndexes)+1:undefined};
}
function syncNodeClipboardActions(){
 const current=page(),ids=state?.selection?.ids||[];
 const hasTenantScope=typeof state?.document?.siteId==='string'&&Boolean(state.document.siteId.trim());
 const validSelection=Boolean(current&&ids.length&&ids.every(id=>id!==current.rootId&&current.nodes[id]&&!isNodeEffectivelyLocked(current,current.nodes[id])&&!containsLockedNode(current,id)));
 const canCopy=Boolean(hasTenantScope&&validSelection);
 const canDuplicate=validSelection;
 const canPaste=Boolean(clipboardPasteTarget());
 for(const id of ['copyNodes','mobileCopyNodes']){const button=$('#'+id);if(button)button.disabled=!canCopy}
 const duplicate=$('#duplicateSelection');if(duplicate)duplicate.disabled=!canDuplicate;
 for(const id of ['pasteNodes','mobilePasteNodes']){const button=$('#'+id);if(button)button.disabled=!canPaste}
 const inside=$('#pasteInsideNodes');if(inside)inside.disabled=!clipboardPasteTarget({inside:true});
}
function copySelectedNodes(){
 if(!state||state.persistence.accountChanged||!flushLayerRename()||!commitActiveInspectorControl()||flushRichTextDraft?.()===false)return false;
 try{if(typeof state.document.siteId!=='string'||!state.document.siteId.trim())throw new Error('Az aktív webhely nem igazolt; a másolás a vágólapra le van tiltva.');nodeClipboard=createNodeClipboard(page(),state.selection.ids,{siteId:state.document.siteId,authoredContext:canvasAuthorScope(page()).context});setStatus(`${nodeClipboard.rootIds.length} elem másolva ezen a webhelyen`);syncNodeClipboardActions();return true}
 catch(error){setStatus(error instanceof Error?error.message:'A kijelölés nem másolható.');return false}
}
function duplicateSelectedNodes(){
 if(!state||state.persistence.accountChanged||!flushLayerRename()||!commitActiveInspectorControl()||flushRichTextDraft?.()===false)return false;
 if($('#duplicateSelection')?.disabled)return false;
 const duplicated=command('element.duplicate-selection',{nodeIds:state.selection.ids});
 if(duplicated)setStatus(`${state.selection.ids.length} elem duplikálva a piszkozatban`);
 return duplicated;
}
function pasteSelectedNodes(inside=false){
 if(!state||state.persistence.accountChanged||!flushLayerRename()||!commitActiveInspectorControl()||flushRichTextDraft?.()===false)return false;
 const target=clipboardPasteTarget({inside});if(!target){setStatus('Nincs érvényes beillesztési hely ezen a webhelyen.');return false}
 const pasted=command('element.paste',{clipboard:nodeClipboard,parentId:target.parent.id,index:target.index});
 if(pasted)setStatus(`${nodeClipboard.rootIds.length} elem beillesztve a piszkozatba`);
 return pasted;
}
function isCanvasDeleteShortcut(event){
 if(!['Delete','Backspace'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return false;
 const target=event.target instanceof Element?event.target:null;
 const active=document.activeElement instanceof Element?document.activeElement:null;
 const editing='input,textarea,select,[contenteditable="true"],[role="textbox"],.rich-text-editor,.plain-text-editor';
 if(target?.closest(editing)||active?.closest(editing))return false;
 if(active?.closest('a,button,summary,video,audio,[role="button"]')&&!active.closest('.layer-row,.canvas-keyboard-move,.canvas-resize-handle'))return false;
 return Boolean(state?.selection?.ids?.length&&(document.activeElement===document.body||active?.closest('#canvas,#layersTree')));
}
function confirmNodeDeletion(current,rootIds){
 const preview=buildHierarchyDeletionPreview(current,rootIds);if(!preview.complete){setStatus(preview.reason||'A réteghivatkozások teljes listája nem ellenőrizhető; a törlés megszakadt.');return null}
 const count=preview.nodeIds.length;if(!count)return false;
 const target=rootIds.length===1?'kijelölt elemet':'kijelölt elemeket';
 return window.confirm(`Biztosan törlöd a ${target} és a teljes al-fájukat?\n\n${formatHierarchyDeletionPreview(preview)}`);
}
function deleteSelectedNodes(){
 if(!state||state.persistence.accountChanged||!flushLayerRename()||!commitActiveInspectorControl()||flushRichTextDraft?.()===false)return false;
 const current=page(),ids=state.selection.ids||[],roots=selectedClipboardRoots(current,ids);
 if(!current||!ids.length||roots.length===0||ids.some(id=>{
   const node=current.nodes[id];return !node||id===current.rootId||isNodeEffectivelyLocked(current,node)||containsLockedNode(current,id)
 })){
   setStatus('A gyökér-, zárolt vagy nem törölhető kijelölés változatlan maradt.');return false;
 }
 const confirmation=confirmNodeDeletion(current,roots);
 if(confirmation===null)return false;
 if(!confirmation){setStatus('A törlés megszakítva.');return false}
 const focusId=current.nodes[roots[0]]?.parentId||current.rootId;
 try{
   executeBatch(state,roots.map(nodeId=>({type:'element.delete',payload:{nodeId}})),{label:'Kijelölt elemek törlése',atomic:true});
   setSelection(state,[focusId],focusId);
   render();
   const focusRow=$(`#layersTree .layer-row[data-node-id="${CSS.escape(focusId)}"]`);
   focusRow?.focus({preventScroll:true});focusRow?.scrollIntoView({block:'nearest'});
   setStatus(`${roots.length} kijelölt elem törölve a piszkozatból`);
   return true;
 }catch(error){
   diagnostics.add({source:'keyboard-delete',code:'SANCI-CMD-E001',message:error instanceof Error?error.message:String(error),context:'selection.delete',error});
   setStatus('A kijelölés nem törölhető.');return false;
 }
}
function isCanvasClipboardShortcut(event){
 const target=event.target instanceof Element?event.target:null;
 const active=document.activeElement instanceof Element?document.activeElement:null;
 const editing='input,textarea,select,[contenteditable="true"],[role="textbox"],.rich-text-editor,.plain-text-editor';
 if(target?.closest(editing)||active?.closest(editing))return false;
 return Boolean(document.activeElement===document.body&&state?.selection?.ids?.length)||Boolean(document.activeElement?.closest?.('#canvas,#layersTree'));
}
function typeForElement(name){const map={'Badge/Tag':'badge','Quote':'quote','Panel':'panel','Overlay':'overlay','Absolute':'absolute','Sticky':'sticky','Tooltip':'tooltip','Shorts':'shorts','Sponsor':'sponsor','Business Contact':'business','About Me':'about','Sanci Button':'sanci-button'};if(map[name])return map[name];for(const items of groups)for(const [label,type] of items)if(label===name&&type)return type;return null}
function addAuthoredElement(type,name,insertion){const authored=CONTENT_TYPES.includes(type)&&!['code','divider','spacer','heading','text','richtext'].includes(type);return command('element.add',{type,name,...insertion,authored,props:[NODE_TYPES.RICHTEXT,NODE_TYPES.FORM].includes(type)?{}:{text:name}})}
function normalizePaletteSearch(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()}
function paletteSearchMatchesAliases(query,aliases){
 const terms=normalizePaletteSearch(query).split(/\s+/u).filter(Boolean);
 const haystack=normalizePaletteSearch(aliases.join(' '));
 return !terms.length||terms.every(term=>haystack.includes(term));
}
const ELEMENT_PALETTE_SEARCH_ALIASES=Object.freeze({[NODE_TYPES.CAROUSEL]:Object.freeze(['képlapozó'])});
// Search the existing catalogue labels, canonical type keys and help text. No second catalogue.
function matchesPaletteSearch(name,type,query){
 const haystack=normalizePaletteSearch([name,type,ELEMENT_DESCRIPTIONS[name]||'',...(ELEMENT_PALETTE_SEARCH_ALIASES[type]||[])].join(' '));
 return query.split(/\s+/u).every(term=>haystack.includes(term));
}
function paletteEntries(){return groups.flatMap(([group,items])=>items.map(([name,type])=>({group,name,type:type||typeForElement(name)})).filter(entry=>entry.type))}
function paletteCategory(){return $('#elementCategory')?.value||'all'}
function isPalettePlanned(type){return !getElementCapability(type).canvas&&!FORM_PALETTE_TYPES.includes(type)}
function paletteFiltersActive(query){return Boolean(query)||paletteCategory()!=='all'||Boolean($('#elementHidePlanned')?.checked)}
function renderRecentPalette(query=normalizePaletteSearch($('#elementSearch')?.value)){
 const panel=$('#elementRecent');if(!panel)return;
 const activeType=document.activeElement?.dataset?.recentType,entries=new Map(paletteEntries().map(entry=>[entry.type,entry]));
 const recent=paletteRecentTypes.map(type=>entries.get(type)).filter(entry=>entry&&getElementCapability(entry.type).canvas);
 panel.hidden=paletteFiltersActive(query)||!recent.length;panel.replaceChildren();if(panel.hidden)return;
 const heading=document.createElement('div');heading.className='element-recent-heading';const label=document.createElement('strong');label.textContent='Legutóbb hozzáadott';const clear=document.createElement('button');clear.type='button';clear.textContent='Törlés';clear.setAttribute('aria-label','A legutóbbi elemek listájának törlése');clear.onclick=()=>{paletteRecentTypes=[];renderRecentPalette();$('#elementSearch')?.focus({preventScroll:true})};heading.append(label,clear);panel.append(heading);
 const list=document.createElement('div');list.className='element-recent-list';for(const entry of recent){const button=createPaletteElementButton(entry.name,entry.type,{shortcut:true});button.className='element-recent-shortcut';button.dataset.recentType=entry.type;list.append(button)}panel.append(list);
 if(activeType)Array.from(list.children).find(button=>button.dataset.recentType===activeType)?.focus({preventScroll:true});
}
function recordRecentPaletteType(type){paletteRecentTypes=[type,...paletteRecentTypes.filter(previous=>previous!==type)].slice(0,PALETTE_RECENT_LIMIT);renderRecentPalette();syncContextualPalette()}


// Canonical Form drafts are separate from Page Model history. Retain them only
// in the current authenticated editing context, never in the published nodes.
let editorFeatureScope=null,pendingFormPalette=null;
let persistentComponentLibrary=null,persistentComponentLibraryExpanded=false;
let componentFavoriteRefs=[],componentRecentRefs=[],componentShortcutsReady=false,componentFavoriteBusy=false,componentShortcutStatus='',componentShortcutGeneration=0;
function resetComponentShortcuts(){componentShortcutGeneration++;componentFavoriteRefs=[];componentRecentRefs=[];componentShortcutsReady=false;componentFavoriteBusy=false;componentShortcutStatus='';persistentComponentLibrary?.refreshShortcuts()}
function componentShortcutScopeCurrent(scope){
 return Boolean(scope?.ownerId&&scope.siteId&&paletteFavoritesUserId===scope.ownerId&&state?.document?.siteId===scope.siteId&&!state.persistence.accountChanged&&componentShortcutsReady);
}
function componentShortcutState(scope){
 const ready=componentShortcutScopeCurrent(scope);
 return {ready,favorites:ready?componentShortcutIds(componentFavoriteRefs,scope.siteId):[],recents:ready?componentShortcutIds(componentRecentRefs,scope.siteId):[],busy:componentFavoriteBusy,favoriteDisabled:!ready||accountPreferenceConflicts.has('componentFavoriteRefs'),recentDisabled:!ready||accountPreferenceConflicts.has('componentRecentRefs'),status:ready?componentShortcutStatus:''};
}
function writeComponentShortcut(scope,field,id){
 if(!componentShortcutScopeCurrent(scope)||accountPreferenceConflicts.has(field)||!['componentFavoriteRefs','componentRecentRefs'].includes(field))return Promise.resolve(false);
 const favorite=field==='componentFavoriteRefs',limit=favorite?MAX_COMPONENT_FAVORITES:MAX_COMPONENT_RECENTS,ref={siteId:scope.siteId,componentId:id};
 if(favorite){if(componentFavoriteBusy)return Promise.resolve(false);componentFavoriteBusy=true;componentShortcutStatus='Saját komponenskedvencek mentése…';persistentComponentLibrary?.refreshShortcuts()}
 const owner=scope.ownerId,generation=componentShortcutGeneration;
 accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(generation!==componentShortcutGeneration||!componentShortcutScopeCurrent(scope)||accountPreferenceConflicts.has(field))return false;
  const previous=favorite?componentFavoriteRefs:componentRecentRefs;
  const next=favorite?toggleComponentFavorite(previous,ref):addComponentRecentRef(previous,ref);
  if(JSON.stringify(previous)===JSON.stringify(next))return true;
  if(!isValidComponentShortcutRefs(next,limit))throw Error('A komponenslista túl hosszú vagy érvénytelen.');
  const revision=accountPreferenceRevisions[field];
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId:owner,[field]:next,baseRevisions:{[field]:revision}})});
  if(generation!==componentShortcutGeneration||paletteFavoritesUserId!==owner||!componentShortcutsReady||state?.persistence?.accountChanged)return false;
  if(saved?.data?.ownerUserId!==owner||!Number.isSafeInteger(saved?.data?.revisions?.[field])||saved.data.revisions[field]<=revision||!isValidComponentShortcutRefs(saved?.data?.[field],limit)||JSON.stringify(saved.data[field])!==JSON.stringify(next))throw Error('A saját komponenslista fiókmentése nem igazolható.');
  accountPreferenceRevisions[field]=saved.data.revisions[field];if(favorite)componentFavoriteRefs=normalizeComponentShortcutRefs(saved.data[field],limit);else componentRecentRefs=normalizeComponentShortcutRefs(saved.data[field],limit);
  componentShortcutStatus='Fiókhoz mentve, az oldal változatlan.';return true;
 }).catch(error=>{
  if(generation!==componentShortcutGeneration||paletteFavoritesUserId!==owner)return false;
  if(error?.code==='PREFERENCES_OWNER_CHANGED'||error?.code==='EDITOR_ACCOUNT_CHANGED'||error?.status===401||error?.status===403){handleEditorAccountChanged();return false}
  if(error?.code==='PREFERENCES_CONFLICT'){accountPreferenceConflicts.add(field);componentShortcutStatus='Másik munkamenet módosította a komponenslistát. Töltsd újra az Editort.'}else componentShortcutStatus=error?.message||'A saját komponenslista mentése sikertelen.';
  return false
 }).finally(()=>{if(generation===componentShortcutGeneration&&paletteFavoritesUserId===owner){if(favorite)componentFavoriteBusy=false;persistentComponentLibrary?.refreshShortcuts()}});
 return accountPreferenceWrite;
}
function toggleLibraryFavorite(scope,id){return writeComponentShortcut(scope,'componentFavoriteRefs',id)}
function recordLibraryUse(scope,id){void writeComponentShortcut(scope,'componentRecentRefs',id)}

function featureScope(){
 const site=String(state?.document?.siteId||location.origin),owner=paletteFavoritesUserId;
 if(!editorFeatureScope||editorFeatureScope.site!==site||(editorFeatureScope.owner&&owner!==editorFeatureScope.owner)){
  editorFeatureScope={site,owner,drafts:new Map(),previews:new Map(),snapshot:null,inFlight:0};pendingFormPalette=null;
 }else if(owner)editorFeatureScope.owner=owner;
 return editorFeatureScope;
}
function boundForm(node){return node?.type==='form'&&isAuthoredContent(node)&&node.props?.formBindingVersion===1&&/^[0-9a-f-]{36}$/i.test(node.props?.formId||'')?node.props.formId:null}
function currentFormSelection(){
 const current=page(),node=current&&state.selection.ids.length===1?getNode(current,state.selection.primaryId):null;
 return boundForm(node)&&!isNodeEffectivelyLocked(current,node)?node:null;
}
function refreshFormCanvasPreviews(){
 const current=page();if(!current)return;
 const scope=featureScope(),ids=[...new Set(Object.values(current.nodes).map(boundForm).filter(Boolean))].slice(0,12);
 for(const id of ids){
  if(scope.inFlight>=2)break;
  if(scope.previews.has(id))continue;
  const entry={status:'A hozzárendelt űrlap előnézetének betöltése…'};scope.previews.set(id,entry);scope.inFlight++;
  editorFormsFetch('/api/admin/forms?formId='+encodeURIComponent(id),{credentials:'same-origin',cache:'no-store'}).then(async response=>{
   const payload=await response.json();if(!response.ok||payload?.ok!==true||!Array.isArray(payload.data?.definition?.fields))throw new Error('form-preview-unavailable');
   if(scope.previews.get(id)!==entry)return;
   scope.previews.set(id,{definition:payload.data.status==='archived'?null:payload.data.definition,formStatus:payload.data.status,currentVersion:payload.data.currentVersion,publishedVersion:payload.data.publishedVersion,fileUploadsEnabled:payload.data.fileUploadsEnabled===true,status:payload.data.status==='archived'?'Archivált űrlap · nem publikálható.':payload.data.currentVersion===payload.data.publishedVersion?'Mentett űrlap · csak vizuális előnézet.':'Mentett űrlappiszkozat · külön publikálandó.'});
  }).catch(()=>{if(scope.previews.get(id)===entry)scope.previews.set(id,{status:'A hozzárendelt űrlap előnézete nem érhető el. Ellenőrizd a Tartalom panelen.'})}).finally(()=>{
   scope.inFlight--;if(featureScope()!==scope||!page())return;
   if(!inlineEditingId&&!canvasDrag&&!canvasResize&&Object.values(page().nodes).some(node=>boundForm(node)===id))renderCanvas();
   syncContextualPalette();refreshFormCanvasPreviews();
  });
 }
}
function formPaletteState(type){
 const node=currentFormSelection();
 if(!node)return {enabled:false,reason:'Jelölj ki egy hozzárendelt, nem zárolt űrlapblokkot.'};
 const panel=inspector.querySelector('.forms-inspector');
 if(panel)return getFormPaletteActionState(panel,type);
 const entry=featureScope().previews.get(boundForm(node));
 if(entry?.formStatus==='archived')return {enabled:false,reason:'Az archivált űrlap nem módosítható.'};
 if(type==='file'&&entry?.fileUploadsEnabled!==true)return {enabled:false,reason:'A fájlmező-kiszolgálás elérhetőségét a Tartalom panel ellenőrzi.'};
 if(entry?.definition)return getFormPaletteDefinitionActionState(entry.definition,type,{fileUploadsEnabled:entry.fileUploadsEnabled});
 return {enabled:true,reason:'A Tartalom panel megnyitása és az űrlap betöltése.'};
}
function syncContextualPalette(){
 const scope=featureScope();
 if(pendingFormPalette){const node=currentFormSelection();if(!node||node.id!==pendingFormPalette.nodeId||boundForm(node)!==pendingFormPalette.formId||page()?.id!==pendingFormPalette.pageId||Date.now()>pendingFormPalette.expires)pendingFormPalette=null}
 for(const button of document.querySelectorAll('[data-contextual-form-type]')){
  const availability=formPaletteState(button.dataset.contextualFormType);
  button.disabled=!availability.enabled;button.title=availability.reason;const badge=button.querySelector('.element-capability');if(badge)badge.textContent=availability.enabled?'Űrlapmező':'Feltétel szükséges';
 }
 const current=page(),node=current&&state.selection.ids.length===1?getNode(current,state.selection.primaryId):null;
 for(const button of document.querySelectorAll('[data-palette-add-type]')){
  const insertion=current&&resolveElementInsertion(current,state.selection.primaryId,button.dataset.paletteAddType);
  button.disabled=!insertion;button.title=!current?'Előbb nyiss meg egy szerkeszthető oldalt.':!insertion?'Nincs szerkeszthető befogadó elem. Oldd fel a zárolást.':`Beszúrás: ${getNode(current,insertion.parentId)?.name||'tároló'} · ${insertion.index+1}. hely`;
 }
 for(const button of document.querySelectorAll('[data-capture-editor-block]'))button.disabled=!blockCaptureSelection().allowed;
 for(const button of document.querySelectorAll('[data-insert-custom-block]')){button.disabled=!current||!scope.snapshot||!state.document.siteId;button.title=scope.snapshot?'Saját blokk: '+scope.snapshot.name:'Előbb ments egy kijelölt réteget a munkamenet blokk-könyvtárába.';const badge=button.querySelector('.element-capability');if(badge)badge.textContent=button.disabled?'Saját blokk szükséges':'Beszúrható'}
 persistentComponentLibrary?.refreshContext();
}
function tryPendingFormPalette(){
 const pending=pendingFormPalette;if(!pending)return;
 const node=currentFormSelection(),panel=inspector.querySelector('.forms-inspector');
 if(!node||node.id!==pending.nodeId||boundForm(node)!==pending.formId||featureScope()!==pending.scope||page()?.id!==pending.pageId||Date.now()>pending.expires){pendingFormPalette=null;return}
 if(!panel)return;
 const availability=getFormPaletteActionState(panel,pending.type);if(availability.loading)return;
 pendingFormPalette=null;
 if(availability.enabled&&invokeFormPaletteAction(panel,pending.type))announcePalette('Űrlappiszkozat frissítve; külön űrlapmentés szükséges.');
 else announcePalette(availability.reason);
 syncContextualPalette();
}
function announcePalette(message){const status=$('#elementPaletteStatus');if(status)status.textContent=message}
function insertFormPalette(type){
 const node=currentFormSelection();if(!node){announcePalette('Jelölj ki egy hozzárendelt űrlapot.');return false}
 const panel=inspector.querySelector('.forms-inspector');
 if(panel){const result=invokeFormPaletteAction(panel,type);announcePalette(result?'Űrlappiszkozat frissítve; külön űrlapmentés szükséges.':getFormPaletteActionState(panel,type).reason);return result}
 pendingFormPalette={nodeId:node.id,formId:boundForm(node),pageId:page().id,scope:featureScope(),type,expires:Date.now()+10000};
 if(!activateInspectorTab('content')){pendingFormPalette=null;return false}
 window.sanciEditor?.openPanel?.('right');tryPendingFormPalette();return true;
}
function insertEditorBlock(templateId){
 const insertion=page()&&resolveElementInsertion(page(),state.selection.primaryId,'component');
 if(!insertion){announcePalette('Nem található szerkeszthető befogadó elem.');return false}
 const ok=command('block.insert',{templateId,...insertion});if(ok)announcePalette('Szerkeszthető szekció hozzáadva a piszkozathoz.');return ok;
}
function blockCaptureSelection(){
 const current=page(),ids=[...(state?.selection?.ids||[])],nodes=ids.map(id=>current&&getNode(current,id));
 const allowed=Boolean(current&&state?.document?.siteId&&nodes.length&&nodes.every(node=>node&&node.id!==current.rootId&&!isNodeEffectivelyLocked(current,node)&&!node.component));
 return {ids,nodes,allowed,name:nodes.length===1?(nodes[0]?.name||nodes[0]?.type||''):nodes.length+' kijelölt elem'};
}
function captureSelectedBlock(){
 if(!prepareSelectionChange())return false;
 const selection=blockCaptureSelection();if(!selection.allowed){announcePalette('Jelölj ki nem zárolt, független elemeket.');return false}
 try{const scope=featureScope();scope.snapshot=captureEditorSelection(state.document,selection.ids,{siteId:state.document.siteId});announcePalette('Saját blokk elmentve ebben a munkamenetben: '+scope.snapshot.name);syncContextualPalette();return true}
 catch(error){announcePalette(error instanceof Error?error.message:String(error));return false}
}
function insertCapturedBlock(){
 const scope=featureScope(),insertion=scope.snapshot&&page()&&resolveElementInsertion(page(),state.selection.primaryId,'custom');
 if(!insertion){announcePalette('Előbb ments egy kijelölt elemet saját blokként.');return false}
 const ok=command('block.insert-custom',{snapshot:scope.snapshot,siteId:state.document.siteId,...insertion});if(ok)announcePalette('Saját blokk független másolata hozzáadva.');return ok;
}
// Persistent library masters have a separate, authenticated save lifecycle. Inserting,
// refreshing or detaching an instance remains a normal undoable Page Model command.
function componentLibraryContext(){
 const current=page(),siteId=state?.document?.siteId||null,ownerId=paletteFavoritesUserId;
 const node=current&&state.selection.ids.length===1?getNode(current,state.selection.primaryId):null;
 const instance=node&&node.id!==current.rootId?getLibraryInstanceState(state.document,node.id):null;
 const captureSelection=blockCaptureSelection();
 const canCapture=Boolean(current&&siteId&&ownerId&&captureSelection.allowed&&!instance?.linked);
 const canInsert=Boolean(current&&siteId&&ownerId&&resolveElementInsertion(current,state.selection.primaryId,'custom'));
 return {siteId,ownerId,pageId:current?.id||null,pageRevision:current?.revision??0,documentRevision:state?.document?.revision??0,authoredRegistry:current?canvasAuthorScope(current).registry?.registry:undefined,batchNodeIds:current&&state.selection.ids.length>1?[...state.selection.ids]:[],selection:node?{id:node.id,name:node.name||node.type,locked:isNodeEffectivelyLocked(current,node),instance}:null,
  canCapture,captureName:captureSelection.name,captureNodeIds:captureSelection.ids,captureReason:instance?.linked?'Előbb válaszd le a kapcsolt példányt; a leválasztás visszavonható.':'Jelölj ki nem zárolt, független elemeket vagy szekciókat.',
  canInsert,insertReason:'Nincs szerkeszthető befogadó elem vagy bejelentkezett fiók.'};
}
function captureLibrarySelection(name){
 if(!prepareSelectionChange())throw new Error('Előbb fejezd be a folyamatban lévő szerkesztést.');
 const context=componentLibraryContext();
 if(!context.canCapture)throw new Error(context.captureReason);
 const snapshot=captureEditorSelection(state.document,context.captureNodeIds,{siteId:context.siteId,name});
 return validateLibrarySnapshot(snapshot,context.siteId,canvasAuthorScope(page()).registry);
}
function insertLibraryComponent(entry,{linked=false}={}){
 if(!prepareSelectionChange())return false;
 const context=componentLibraryContext(),insertion=page()&&resolveElementInsertion(page(),state.selection.primaryId,'custom');
 if(!context.canInsert||!insertion)return false;
 const ok=command('block.insert-library',{entry,mode:linked?'linked':'copy',...insertion});
 if(ok){recordLibraryUse(context,entry.id);announcePalette(linked?'Kapcsolt, verzióhoz rögzített példány beillesztve a piszkozatba.':'Független komponensmásolat beillesztve a piszkozatba.');}
 return ok;
}
function refreshLibraryComponent(entry,expectedSource,baseEntry){
 if(!prepareSelectionChange())return false;
 const context=componentLibraryContext(),instance=context.selection?.instance;
 if(!instance?.linked||!(instance.canRefresh||instance.canMerge)||entry?.id!==instance.libraryId||entry.revision<=instance.revision)return false;
 const ok=command('block.refresh-library',{nodeId:context.selection.id,entry,confirm:true,expectedSource,baseEntry});
 if(ok){recordLibraryUse(context,entry.id);announcePalette('A kijelölt példány frissítve; az oldalmódosítás még piszkozat.');}
 return ok;
}
function refreshLibraryComponentBatch(entry,nodeIds,expected){
 if(!prepareSelectionChange())return false;
 const context=componentLibraryContext();
 if(!Array.isArray(nodeIds)||nodeIds.length<2||context.batchNodeIds.length!==nodeIds.length||!nodeIds.every((id,index)=>context.batchNodeIds[index]===id))return false;
 const ok=command('block.refresh-library-batch',{nodeIds,entry,confirm:true,expected});
 if(ok){recordLibraryUse(context,entry.id);announcePalette(nodeIds.length+' kijelölt példány frissítve egyetlen visszavonható piszkozatműveletként.');}
 return ok;
}
function switchLibraryComponent(entry,expectedSource){
 if(!prepareSelectionChange())return false;
 const context=componentLibraryContext();
 if(!context.selection?.instance?.linked||context.selection.instance.canRefresh!==true)return false;
 const ok=command('block.switch-library',{nodeId:context.selection.id,entry,confirm:true,expectedSource});
 if(ok){recordLibraryUse(context,entry.id);announcePalette('A kijelölt példány alternatívára váltott; az oldalmódosítás még piszkozat.');}
 return ok;
}
function switchLibraryComponentPreserveText(entry,expectedSource,baseEntry,pairs){
 if(!prepareSelectionChange())return false;
 const context=componentLibraryContext(),instance=context.selection?.instance;
 if(!instance?.linked||!instance.locallyModified||!instance.canMerge)return false;
 const ok=command('block.switch-library-preserve-text',{nodeId:context.selection.id,entry,confirm:true,expectedSource,baseEntry,pairs});
 if(ok){recordLibraryUse(context,entry.id);announcePalette('A kijelölt példány alternatívára váltott; az egyedi szöveghelyek megmaradtak. Külön mentés szükséges.');}
 return ok;
}
function detachLibraryComponent(){
 if(!prepareSelectionChange())return false;
 const context=componentLibraryContext();if(!context.selection?.instance?.linked)return false;
 const ok=command('block.detach-library',{nodeId:context.selection.id});
 if(ok)announcePalette('A példány leválasztva; a tartalom változatlan.');
 return ok;
}
async function navigateLibraryUsage(target){
 const matchesScope=()=>Boolean(state&&page()&&target&&typeof target==='object'&&target.siteId===state.document.siteId&&target.ownerId===paletteFavoritesUserId&&target.ownerId);
 if(!matchesScope()||typeof target.pageId!=='string'||typeof target.nodeId!=='string'||typeof target.componentId!=='string'||!Number.isInteger(target.draftVersion)||!Number.isInteger(target.revision)||state.persistence.saving||persistenceBlocked())return false;
 if(page().id!==target.pageId){
  // The normal page loader checks unsaved-draft confirmation, exact account/site and stale responses.
  if(!pages.some(item=>item.id===target.pageId)||!(await loadPage(target.pageId)))return false;
 }
 if(!matchesScope()||page().id!==target.pageId||state.persistence.saving||persistenceBlocked()||state.persistence.lastSavedRevision!==target.draftVersion)return false;
 const instance=getLibraryInstanceState(state.document,target.nodeId);
 if(!getNode(page(),target.nodeId)||!instance?.linked||instance.libraryId!==target.componentId||instance.revision!==target.revision)return false;
 return selectNodeInteraction(target.nodeId,null,{focusLayerRow:true})===true;
}
function renderPersistentComponentLibrary(root,query){
 const relevant=paletteSearchMatchesAliases(query,['saját komponenskönyvtár','saját blokk','újrahasználható komponens','component library','custom','könyvtár','library']);
 if(!relevant){persistentComponentLibrary?.hide();return;}
 if(!persistentComponentLibrary)persistentComponentLibrary=createComponentLibrary({getContext:componentLibraryContext,getShortcuts:componentShortcutState,onFavorite:toggleLibraryFavorite,fetcher:editorComponentFetch,onNavigateUsage:navigateLibraryUsage,onCapture:captureLibrarySelection,onInsert:insertLibraryComponent,onCompare:(entry,baseEntry,resolutions)=>compareLibraryInstance(state.document,state.selection.primaryId,entry,baseEntry,resolutions),onUpdate:refreshLibraryComponent,onCompareBatch:(entry,nodeIds)=>compareLibraryInstanceBatch(state.document,nodeIds,entry),onRefreshBatch:refreshLibraryComponentBatch,onCompareAlternative:entry=>compareLibraryInstanceAlternative(state.document,state.selection.primaryId,entry),onSwitch:switchLibraryComponent,onCompareFamilyOverride:(entry,baseEntry,pairs)=>compareLibraryFamilyTextOverrideSwitch(state.document,state.selection.primaryId,entry,baseEntry,pairs),onSwitchFamilyOverride:switchLibraryComponentPreserveText,onDetach:detachLibraryComponent});
 const expanded=persistentComponentLibraryExpanded||Boolean(query),section=document.createElement('section');
 section.className='element-group persistent-component-library'+(expanded?'':' collapsed');section.id='editorPersistentComponentLibrary';
 const title=document.createElement('button');title.type='button';title.className='element-group-title';title.textContent='Saját komponenskönyvtár';title.setAttribute('aria-expanded',String(expanded));title.setAttribute('aria-controls','componentLibrary');
 title.onclick=()=>{persistentComponentLibraryExpanded=!section.classList.toggle('collapsed');title.setAttribute('aria-expanded',String(persistentComponentLibraryExpanded));if(persistentComponentLibraryExpanded)persistentComponentLibrary.show();else persistentComponentLibrary.hide();};
 const body=document.createElement('div');body.className='component-library-body';body.append(persistentComponentLibrary.element);section.append(title,body);root.append(section);
 if(expanded)persistentComponentLibrary.show();else persistentComponentLibrary.hide();
}
let editorBlockCategory='all',editorBlockLibraryExpanded=false;
function renderBlockLibrary(root,query){
 const allMatches=listEditorBlocks().filter(block=>query.split(/\s+/u).every(term=>normalizePaletteSearch([block.id,block.label,block.categoryLabel,block.description,'kész szekció komponens blokk'].join(' ')).includes(term)));
 const entries=allMatches.filter(block=>editorBlockCategory==='all'||block.category===editorBlockCategory);
 const customMatches=paletteSearchMatchesAliases(query,['saját blokk','saját komponens','custom','komponens','component','könyvtár','library']);
 const showCustom=customMatches&&editorBlockCategory==='all';
 if(!allMatches.length&&!customMatches)return;
 const expanded=Boolean(query)||editorBlockLibraryExpanded||editorBlockCategory!=='all';
 const section=document.createElement('section');section.className='element-group block-library'+(expanded?'':' collapsed');section.id='editorBlockLibrary';
 const title=document.createElement('button');title.type='button';title.className='element-group-title';title.textContent='Kész szekciók és saját blokkok';title.setAttribute('aria-expanded',String(expanded));title.setAttribute('aria-controls','editorBlockLibraryBody');
 const body=document.createElement('div');body.id='editorBlockLibraryBody';body.className='block-library-body';
 const filter=document.createElement('label');filter.className='block-library-category';filter.textContent='Szekciók kategóriája';
 const category=document.createElement('select');category.id='editorBlockCategory';
 for(const item of [{id:'all',label:'Minden szekció'},...listEditorBlockCategories()]){const opt=document.createElement('option');opt.value=item.id;opt.textContent=item.label;category.append(opt)}
 category.value=editorBlockCategory;category.onchange=()=>{editorBlockCategory=category.value;editorBlockLibraryExpanded=true;renderPalette($('#elementSearch')?.value||'');$('#editorBlockCategory')?.focus({preventScroll:true})};
 filter.append(category);body.append(filter);
 const count=document.createElement('p');count.className='element-palette-status';if(!entries.length)count.setAttribute('role','status');count.textContent=entries.length?`${entries.length} szekció`:'Ebben a kategóriában nincs találat.';body.append(count);
 for(const block of entries){
  const button=document.createElement('button');button.type='button';button.className='block-template';button.dataset.editorBlockTemplate=block.id;button.dataset.blockCategory=block.category;button.title=block.description;
  const label=document.createElement('strong');label.textContent=block.label;
  const desc=document.createElement('small');desc.textContent=block.description;
  const preview=document.createElement('span');preview.className='block-template-preview';preview.textContent=block.preview.join(' · ');
  button.append(label,preview,desc);button.onclick=()=>insertEditorBlock(block.id);body.append(button);
 }
 if(showCustom){
  const capture=document.createElement('button');capture.type='button';capture.className='block-template';capture.dataset.captureEditorBlock='1';capture.textContent='Kijelölés mentése saját blokként';capture.onclick=captureSelectedBlock;
  const insert=document.createElement('button');insert.type='button';insert.className='block-template';insert.dataset.insertCustomBlock='1';insert.textContent='Saját blokk beillesztése';insert.onclick=insertCapturedBlock;
  const note=document.createElement('small');note.textContent='Egy vagy több kijelölt elem menthető. Több külön elem közös, normál folyású tárolóba kerül; az eredeti oldal nem változik. A saját blokk csak ebben a munkamenetben marad meg.';
  body.append(capture,insert,note);
 }
 title.onclick=()=>{editorBlockLibraryExpanded=!section.classList.toggle('collapsed');title.setAttribute('aria-expanded',String(editorBlockLibraryExpanded))};
 section.append(title,body);root.append(section);
}
window.addEventListener('pagehide',()=>flushLocalCrashSnapshot());
window.addEventListener('focus',()=>void verifyLocalCrashOwnerOnFocus());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushLocalCrashSnapshot();else void verifyLocalCrashOwnerOnFocus()});
window.addEventListener('storage',event=>{if(event.key===null||event.key?.startsWith('sanci9517:editor-local-draft:v1:'))refreshLocalRecoveryCount()});
window.addEventListener('beforeunload',event=>{
 flushLocalCrashSnapshot();
 if(editorFeatureScope?.drafts.size||state?.persistence?.dirty||state?.persistence?.saving||persistenceBlocked()||pendingEditorInput()){event.preventDefault();event.returnValue=''}
});
function insertPaletteEntry(name,type){
 const status=$('#elementPaletteStatus'),announce=message=>{if(status)status.textContent=message};
 const current=page();if(!current){announce('Előbb nyiss meg egy szerkeszthető oldalt.');return false}
 if(FORM_PALETTE_TYPES.includes(type))return insertFormPalette(type);
 if(type==='custom')return insertCapturedBlock();
 if(type==='component'){
  let library=$('#editorBlockLibrary');if(!library||editorBlockCategory!=='all'){editorBlockCategory='all';$('#elementCategory').value='library';$('#elementSearch').value='';renderPalette('');library=$('#editorBlockLibrary')}
  if(library){library.classList.remove('collapsed');library.querySelector('.element-group-title')?.setAttribute('aria-expanded','true');library.querySelector('button')?.focus();library.scrollIntoView({block:'nearest'});announce('Válassz egy kész, szerkeszthető szekciót.');return true}
 }
 if(!getElementCapability(type).canvas){announce('Ez az elem még nem támogatott.');return false}
 const insertion=resolveElementInsertion(current,state.selection.primaryId,type);
 if(!insertion){announce('Nem található szerkeszthető befogadó elem. Oldd fel a zárolást, majd próbáld újra.');return false}
 const added=addAuthoredElement(type,name,insertion);if(added){recordRecentPaletteType(type);announce(`${name}: hozzáadva a piszkozathoz.`)}
 else announce(`${name}: a hozzáadás nem sikerült.`);return added;
}
function updatePaletteFavorite(type,name,filter){
 const userId=paletteFavoritesUserId;
 const result=togglePaletteFavoriteType(paletteFavoritesUserId,type,paletteFavoriteTypes);
 paletteFavoriteTypes=result.types;
 const status=$('#elementPaletteStatus');
 if(status)status.textContent=result.saved?'Kedvencek mentése a fiókodhoz…':'Kedvenc módosítva; fiókszinkronizálás folyamatban…';
 renderPalette(filter);
 const focusTarget=$(`#elementList .element-favorite-toggle[data-element-type="${type}"]`);
 focusTarget?.focus();
 const types=[...paletteFavoriteTypes];
 if(accountPreferenceConflicts.has('paletteFavoriteTypes')){
  announceAccountPreferenceConflict('Egy másik munkamenet módosította a fiókkedvenceket. A mostani lista ezen az eszközön megmaradt; frissítsd az oldalt a fiók legújabb állapotához.');
  return Promise.resolve();
 }
 accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(accountPreferenceConflicts.has('paletteFavoriteTypes'))return;
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId:userId,paletteFavoriteTypes:types,baseRevisions:{paletteFavoriteTypes:accountPreferenceRevisions.paletteFavoriteTypes}})});
  if(Number.isSafeInteger(saved?.data?.revisions?.paletteFavoriteTypes))accountPreferenceRevisions.paletteFavoriteTypes=saved.data.revisions.paletteFavoriteTypes;
  if(paletteFavoritesUserId===userId&&paletteFavoriteTypes.join('\0')===types.join('\0')){
   writePaletteFavoriteTypes(userId,types);
   if(status)status.textContent=saved?.data?.paletteFavoriteTypes?'Kedvencek elmentve a fiókodhoz; más eszközön is visszatöltődnek.':'A kedvencek frissültek.';
  }
 }).catch(error=>{
  if(error?.code==='PREFERENCES_OWNER_CHANGED'){
   accountPreferenceConflicts.add('paletteFavoriteTypes');
   if(paletteFavoritesUserId===userId)announceAccountPreferenceConflict('A bejelentkezett fiók megváltozott. A helyi kedvencek megmaradtak, de nem kerültek át másik fiókba; töltsd újra a szerkesztőt.');
   return;
  }
  if(error?.code==='PREFERENCES_CONFLICT'){
   accountPreferenceConflicts.add('paletteFavoriteTypes');
   if(paletteFavoritesUserId===userId)announceAccountPreferenceConflict('Egy másik munkamenet módosította a fiókkedvenceket. A mostani lista ezen az eszközön megmaradt; frissítsd az oldalt a fiók legújabb állapotához.');
   return;
  }
  if(paletteFavoritesUserId===userId&&status)status.textContent=result.saved?'A kedvencek most csak ebben a böngészőben mentődtek; a fiókszinkron később újrapróbálható.':'A kedvencek csak ebben a munkamenetben érhetők el; a mentés nem sikerült.';
 });
 return accountPreferenceWrite;
}
function createPaletteFavoriteToggle(type,name,filter){
 const button=document.createElement('button');button.type='button';button.className='element-favorite-toggle';button.dataset.elementType=type;
 const selected=paletteFavoriteTypes.includes(type);button.setAttribute('aria-pressed',String(selected));button.setAttribute('aria-label',`${selected?'Eltávolítás a kedvencekből':'Hozzáadás a kedvencekhez'}: ${name}`);button.title=selected?'Eltávolítás a kedvencekből':'Hozzáadás a kedvencekhez';button.textContent=selected?'★':'☆';
 const capability=getElementCapability(type);button.disabled=!paletteFavoritesReady||!paletteFavoritesUserId||!capability.canvas;if(!capability.canvas)button.title='A még nem elérhető elem nem vehető fel a kedvencek közé.';button.onclick=()=>updatePaletteFavorite(type,name,filter);
 return button;
}
function createPaletteElementButton(name,type,{shortcut=false,filter=''}={}){
 const button=document.createElement('button');button.type='button';button.className=shortcut?'element-favorite-shortcut':'element';
 if(shortcut){button.textContent=name;button.setAttribute('aria-label',type==='component'?'Kész szekció kiválasztása':`Vászonra helyezés: ${name}`)}
 else{const icon=document.createElement('i');icon.textContent='◇';const label=document.createElement('span');label.textContent=name;button.append(icon,label)}
 const capability=getElementCapability(type);const badge=document.createElement('small');badge.className='element-capability';badge.textContent=capability.status==='PARTIAL'?'Részleges':capability.status==='PLANNED'?'Tervezett':'Nem elérhető';button.append(badge);if(type==='component')button.setAttribute('aria-label','Kész szekció kiválasztása');
 button.disabled=!capability.canvas;if(button.disabled)button.title='Később: ez az elem még nem használható.';else button.onclick=()=>insertPaletteEntry(name,type);
 if(FORM_PALETTE_TYPES.includes(type)){button.dataset.contextualFormType=type;badge.textContent=formPaletteState(type).enabled?'Űrlapmező':'Űrlap szükséges';button.onclick=()=>insertPaletteEntry(name,type);button.disabled=!formPaletteState(type).enabled}
 if(type==='custom'){button.dataset.insertCustomBlock='1';badge.textContent='Saját blokk szükséges';button.onclick=()=>insertPaletteEntry(name,type)}
 if(capability.canvas&&!FORM_PALETTE_TYPES.includes(type)&&!['custom','component'].includes(type))button.dataset.paletteAddType=type;

 return button;
}
function accountWorkspaceSnapshot(){
 const snapshot=window.sanciEditor?.workspacePreferenceSnapshot?.();
 if(!snapshot?.appearance||!snapshot?.dock||!snapshot?.viewport)return null;
 return {version:1,appearance:snapshot.appearance,dock:snapshot.dock,viewport:{device:state?.viewport?.device||snapshot.viewport.device,zoom:Number.isFinite(zoom)?zoom:snapshot.viewport.zoom,widths:{...sizes}}};
}
function announceAccountPreferenceConflict(message){
 for(const selector of ['#elementPaletteStatus','#workspaceAppearanceStatus','#workspaceDockStatus']){
  const status=$(selector);if(status)status.textContent=message;
 }
}
function applyAccountViewport(viewport){
 if(!viewport||typeof viewport!=='object')return false;
 const next={device:['desktop','tablet','mobile'].includes(viewport.device)?viewport.device:'desktop',zoom:Number.isFinite(Number(viewport.zoom))?Math.max(.35,Math.min(1.5,Number(viewport.zoom))):1,widths:normalizeViewportWidths(viewport.widths)};
 pendingAccountViewport=next;
 if(!state)return true;
 const previous={device:state.viewport.device,zoom,widths:{...sizes}};state.viewport.device=next.device;zoom=next.zoom;Object.assign(sizes,next.widths);
 if(render()===false){state.viewport.device=previous.device;zoom=previous.zoom;Object.assign(sizes,previous.widths);return false}
 pendingAccountViewport=null;window.sanciEditor?.setViewportPreference?.(next,{notify:false});return true;
}
function applyAccountWorkspace(workspace){
 if(!workspace||typeof workspace!=='object')return false;
 const applied=window.sanciEditor?.applyAccountWorkspacePreferences?.(workspace)===true;
 const nextInspectorTab=workspace?.dock?.inspectorTab;
 if(applied&&['design','content','advanced'].includes(nextInspectorTab))inspectorTab=nextInspectorTab;
 return applied&&applyAccountViewport(workspace.viewport);
}
function queueAccountWorkspaceWrite(){
 if(!accountWorkspaceReady||!paletteFavoritesUserId||accountPreferenceConflicts.has('workspace'))return;
 clearTimeout(accountWorkspaceTimer);
 accountWorkspaceTimer=setTimeout(()=>{
  const workspace=accountWorkspaceSnapshot(),ownerUserId=paletteFavoritesUserId;if(!workspace||!ownerUserId)return;
  accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
   if(accountPreferenceConflicts.has('workspace'))return;
   const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId,workspace,baseRevisions:{workspace:accountPreferenceRevisions.workspace}})});
   if(Number.isSafeInteger(saved?.data?.revisions?.workspace))accountPreferenceRevisions.workspace=saved.data.revisions.workspace;
   const status=$('#elementPaletteStatus');if(status)status.textContent='A munkaterület beállításai a fiókodhoz szinkronizálva.';
  }).catch(error=>{
   if(error?.code==='PREFERENCES_OWNER_CHANGED'){
    accountPreferenceConflicts.add('workspace');
    announceAccountPreferenceConflict('A bejelentkezett fiók megváltozott. A munkaterület helyi nézete megmaradt, de nem került át másik fiókba; töltsd újra a szerkesztőt.');
    return;
   }
   if(error?.code==='PREFERENCES_CONFLICT'){
    accountPreferenceConflicts.add('workspace');
    announceAccountPreferenceConflict('Egy másik munkamenet közben módosította a munkaterületet. A helyi nézet ezen az eszközön megmaradt; frissítsd az oldalt a fiók legújabb állapotához.');
    return;
   }
   const status=$('#elementPaletteStatus');if(status)status.textContent='A munkaterület helyben elmentve; a fiókszinkron most nem érhető el.';
  });
 },250);
}
function normalizeAccountLayerTree(value){
 const next=new Map();if(!value||typeof value!=='object'||Array.isArray(value))return next;let total=0;
 for(const [pageId,rawIds] of Object.entries(value)){
  if(next.size>=24||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(pageId)||!Array.isArray(rawIds))continue;
  const ids=new Set();for(const id of rawIds){if(typeof id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(id)||ids.has(id))continue;if(total>=96)break;ids.add(id);total++}
  next.set(pageId,ids);
 }
 return next;
}
function accountLayerTreeSnapshot(preferredPageId=null){
 const output={};let total=0;const entries=[...collapsedLayerNodesByPage];if(preferredPageId&&collapsedLayerNodesByPage.has(preferredPageId))entries.sort(([left],[right])=>left===preferredPageId?-1:right===preferredPageId?1:0);
 for(const [pageId,ids] of entries){if(Object.keys(output).length>=MAX_ACCOUNT_LAYER_TREE_PAGES||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(pageId))continue;const remaining=MAX_ACCOUNT_COLLAPSED_LAYER_NODES-total;const safe=[...ids].filter(id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(id)).slice(0,remaining);output[pageId]=safe;total+=safe.length}
 return output;
}
function queueAccountLayerTreeWrite(preferredPageId=null){
 if(!accountWorkspaceReady||!paletteFavoritesUserId||accountPreferenceConflicts.has('layerTreeByPage'))return;
 clearTimeout(accountLayerTreeTimer);
 accountLayerTreeTimer=setTimeout(()=>{
  const layerTreeByPage=accountLayerTreeSnapshot(preferredPageId),ownerUserId=paletteFavoritesUserId;if(!ownerUserId)return;
  accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
   if(accountPreferenceConflicts.has('layerTreeByPage')||paletteFavoritesUserId!==ownerUserId)return;
   // Read the revision when the serialized request starts, not at debounce time.
   const body=JSON.stringify({ownerUserId,layerTreeByPage,baseRevisions:{layerTreeByPage:accountPreferenceRevisions.layerTreeByPage}});
   if(new TextEncoder().encode(body).byteLength>7600){const status=$('#elementPaletteStatus');if(status)status.textContent='A rétegfa túl nagy a fiókszinkronhoz; a beállítás ezen az eszközön marad.';return}
   const saved=await api('/api/admin/editor/preferences',{method:'PUT',body});
   if(paletteFavoritesUserId!==ownerUserId)return;
   if(Number.isSafeInteger(saved?.data?.revisions?.layerTreeByPage))accountPreferenceRevisions.layerTreeByPage=saved.data.revisions.layerTreeByPage;
   const status=$('#elementPaletteStatus');if(status)status.textContent='A rétegfa kibontott állapota a fiókodhoz szinkronizálva.';
  }).catch(error=>{
   if(error?.code==='PREFERENCES_OWNER_CHANGED'){
    accountPreferenceConflicts.add('layerTreeByPage');
    handleEditorAccountChanged('A bejelentkezett fiók megváltozott. A korábbi fiók rétegfa-nézetét töröltük erről a munkamenetről; töltsd újra az Editort az új fiókhoz.');
    paletteFavoritesUserId=null;accountWorkspaceReady=false;
    const status=$('#elementPaletteStatus');if(status)status.textContent='A fiók megváltozott; a régi rétegfa-nézet törölve. Töltsd újra az Editort.';
    return;
   }
   if(error?.code==='PREFERENCES_CONFLICT'){
    accountPreferenceConflicts.add('layerTreeByPage');
    announceAccountPreferenceConflict('Egy másik munkamenet módosította a rétegfa beállításait. A helyi nézet megmaradt; frissítsd az oldalt a fiók legújabb állapotához.');return;
   }
   const status=$('#elementPaletteStatus');if(status)status.textContent='A rétegfa helyben megmaradt; a fiókszinkron most nem érhető el.';
  });
 },250);
}
function renderPalette(filter=''){
 const root=$('#elementList');if(!root){diagnostics.add({source:'ui',code:'SANCI-UI-E002',message:'Az Elemek lista konténere nem található.'});return}
 root.replaceChildren();const q=normalizePaletteSearch(filter),category=paletteCategory(),hidePlanned=Boolean($('#elementHidePlanned')?.checked),searching=Boolean(q),filtering=paletteFiltersActive(q);let groupIndex=0,descriptionIndex=0,matchCount=0;renderRecentPalette(q);
 const entries=paletteEntries(),entryByType=new Map(entries.map(entry=>[entry.type,entry]));
 if(!filtering&&paletteFavoriteTypes.length){
  const favorites=paletteFavoriteTypes.map(type=>entryByType.get(type)).filter(entry=>entry&&getElementCapability(entry.type).canvas);
  if(favorites.length){
   const section=document.createElement('section');section.className='element-group element-favorites';section.setAttribute('aria-label','Személyes kedvencek');
   const heading=document.createElement('div');heading.className='element-favorites-heading';const label=document.createElement('strong');label.textContent='Kedvencek';const count=document.createElement('span');count.textContent=String(favorites.length);heading.append(label,count);section.append(heading);
   for(const entry of favorites){const row=document.createElement('div');row.className='element-favorite-row';row.append(createPaletteElementButton(entry.name,entry.type,{shortcut:true,filter}),createPaletteFavoriteToggle(entry.type,entry.name,filter));section.append(row)}
   root.append(section);
  }
 }
 if(category==='all'||category==='library'){renderPersistentComponentLibrary(root,q);renderBlockLibrary(root,q)}else persistentComponentLibrary?.hide();
 if(category!=='library')for(const[group,items]of groups){
  if(category!=='all'&&category!==group)continue;
  const matches=items.filter(([name,type])=>{const resolvedType=type||typeForElement(name);return Boolean(resolvedType)&&(!hidePlanned||!isPalettePlanned(resolvedType))&&matchesPaletteSearch(name,resolvedType,q)});if(!matches.length)continue;matchCount+=matches.length;
  const expanded=searching||category!=='all';const section=document.createElement('section');section.className='element-group'+(expanded?'':' collapsed');const title=document.createElement('button');title.type='button';title.className='element-group-title';const groupLabel=document.createElement('span');groupLabel.textContent=group;const groupCount=document.createElement('b');groupCount.textContent=String(matches.length);title.append(groupLabel,groupCount);title.setAttribute('aria-expanded',String(expanded));
  const body=document.createElement('div');body.id='element-group-'+groupIndex++;title.setAttribute('aria-controls',body.id);
  for(const[name,type]of matches){
   const resolvedType=type||typeForElement(name),row=document.createElement('div');row.className='element-row';const element=createPaletteElementButton(name,resolvedType,{filter});const capability=getElementCapability(resolvedType);const favorite=createPaletteFavoriteToggle(resolvedType,name,filter);const info=document.createElement('button');info.type='button';info.className='element-info';info.textContent='i';info.title='Mi ez? '+name;info.setAttribute('aria-label','Mi ez? '+name);info.setAttribute('aria-expanded','false');
   const help=document.createElement('div');help.className='element-description';help.id='element-description-'+descriptionIndex++;help.textContent=(ELEMENT_DESCRIPTIONS[name]||name+' elem hozzáadására szolgál.')+' Inspector: '+capability.inspector+', publikus kimenet: '+capability.public+'.';help.hidden=true;info.setAttribute('aria-controls',help.id);
   const setHelpVisible=visible=>{help.hidden=!visible;info.setAttribute('aria-expanded',String(visible))};
   info.addEventListener('pointerenter',()=>setHelpVisible(true));
   info.addEventListener('pointerleave',()=>setHelpVisible(false));
   info.addEventListener('focus',()=>setHelpVisible(true));
   info.addEventListener('blur',()=>setHelpVisible(false));
   info.addEventListener('click',event=>{event.stopPropagation();if(event.detail===0||window.matchMedia?.('(hover: none)').matches)setHelpVisible(help.hidden);else setHelpVisible(true)});
   row.append(element,favorite,info,help);body.append(row);
  }
  title.onclick=()=>{const collapsed=section.classList.toggle('collapsed');title.setAttribute('aria-expanded',String(!collapsed))};section.append(title,body);root.append(section);
 }
 syncContextualPalette();
 const summary=$('#elementFilterSummary');if(summary)summary.textContent=filtering?(category==='library'?'Komponens- és szekciókönyvtár':`${matchCount} elem a katalógusban`):'';
 if(!root.children.length&&filtering){const empty=document.createElement('p');empty.className='element-search-empty';empty.setAttribute('role','status');empty.textContent=searching?'Nincs találat a megadott keresésre.':'Nincs elem az aktuális szűrőknek megfelelően.';root.append(empty)}else if(!root.children.length)diagnostics.add({source:'ui',code:'SANCI-UI-E003',message:'Az Elemek lista üres: egyetlen érvényes elem típus sem került a palettába.'});
}
function syncCanvasAlignmentView(target){
 target.classList.toggle('canvas-grid-visible',canvasAlignmentPreferences.gridVisible);
 target.style.setProperty('--canvas-grid-spacing',`${canvasAlignmentPreferences.gridSpacing}px`);
}
function syncCanvasAlignmentControls(){
 for(const [id,key] of [['canvasGridToggle','gridVisible'],['canvasSnapToggle','snapEnabled'],['canvasGuidesToggle','guidesVisible']]){
  const button=$('#'+id);if(!button)continue;
  button.setAttribute('aria-pressed',String(canvasAlignmentPreferences[key]));
  button.classList.toggle('active',canvasAlignmentPreferences[key]);
  button.disabled=canvasAlignmentAccount.disabled;
 }
 const alignmentReset=$('#resetCanvasAlignment');if(alignmentReset)alignmentReset.disabled=canvasAlignmentAccount.disabled;
 const gridSpacing=$('#canvasGridSpacingLabel');if(gridSpacing)gridSpacing.textContent=String(canvasAlignmentPreferences.gridSpacing);
 const spacingInput=$('#canvasGridSpacingInput'),spacingApply=$('#applyCanvasGridSpacing');
 if(spacingInput){spacingInput.value=String(canvasAlignmentPreferences.gridSpacing);spacingInput.disabled=canvasAlignmentAccount.disabled;spacingInput.removeAttribute('aria-invalid')}
 if(spacingApply)spacingApply.disabled=canvasAlignmentAccount.disabled;
 const spacingError=$('#canvasGridSpacingError');if(spacingError){spacingError.hidden=true;spacingError.textContent=''}

 const aspect=$('#canvasAspectLockToggle');if(aspect){aspect.setAttribute('aria-pressed',String(canvasAspectRatioLocked));aspect.classList.toggle('active',canvasAspectRatioLocked)}
 const canvasPage=canvas.querySelector('.page-canvas');if(canvasPage)syncCanvasAlignmentView(canvasPage);
}
function positionCanvasToolbarPopover(menu,popoverSelector){
 const popover=menu?.querySelector(popoverSelector),summary=menu?.querySelector('summary');
 if(!menu?.open||!popover||!summary)return;
 const anchor=summary.getBoundingClientRect(),toolbar=menu.closest('.canvas-toolbar')?.getBoundingClientRect();
 if(!toolbar)return;
 const compact=matchMedia('(max-width: 1024px)').matches;
 const availableWidth=Math.max(1,innerWidth-16),width=compact?Math.min(toolbar.width,availableWidth):Math.min(460,availableWidth);
 Object.assign(popover.style,{position:'fixed',left:'8px',top:'0px',right:'auto',bottom:'auto',width:`${width}px`,maxHeight:'none',overflowY:'visible'});
 const desiredHeight=popover.scrollHeight,headerBottom=$('.topbar')?.getBoundingClientRect().bottom??0;
 const actionBar=$('.mobile-bottom-bar'),actionBarTop=compact&&actionBar&&getComputedStyle(actionBar).display!=='none'?actionBar.getBoundingClientRect().top:innerHeight;
 const belowSpace=Math.max(0,actionBarTop-anchor.bottom-12),aboveSpace=Math.max(0,anchor.top-headerBottom-12);
 const placement=desiredHeight<=belowSpace?'below':desiredHeight<=aboveSpace?'above':belowSpace>=aboveSpace?'below':'above';
 const room=placement==='below'?belowSpace:aboveSpace,maxHeight=Math.max(44,Math.min(desiredHeight,room));
 const top=placement==='below'?Math.min(anchor.bottom+6,actionBarTop-maxHeight-8):Math.max(headerBottom+6,anchor.top-maxHeight-6);
 const left=Math.max(8,Math.min(anchor.right-width,innerWidth-width-8));
 popover.style.left=`${left}px`;popover.style.top=`${top}px`;popover.style.maxHeight=`${maxHeight}px`;popover.style.overflowY=desiredHeight>maxHeight?'auto':'visible';
}
function positionCanvasAlignmentPopover(){positionCanvasToolbarPopover($('.canvas-alignment-menu'),'.canvas-alignment-popover')}
function resetCanvasAlignmentPopoverPosition(){const popover=$('.canvas-alignment-menu .canvas-alignment-popover');if(popover)popover.removeAttribute('style')}
function setCanvasAlignmentPreferenceOwner(userId){
 const ticket=canvasAlignmentAccount.setOwner(userId);
 if(state)renderCanvas();
 return ticket;
}
function updateCanvasAlignmentPreferences(patch,{reset=false}={}){
 return canvasAlignmentAccount.update(patch,{reset});
}
async function loadPaletteFavorites(){
 const status=$('#elementPaletteStatus');
 try{
  const result=await api('/api/auth/session'),user=result?.data?.user;
  if(localCrash?.scope&&(result?.data?.authenticated!==true||user?.id!==localCrash.scope.ownerUserId)){handleEditorAccountChanged();const error=new Error('A fiók közben megváltozott.');error.code='PREFERENCES_OWNER_CHANGED';throw error;}
  if(result?.data?.authenticated===true){
   if(typeof user?.id!=='string')throw new Error('A bejelentkezett fiók azonosítója érvénytelen.');
   if(paletteFavoritesUserId!==user.id){resetInspectorPropertyPreferences();templateFavoriteIds=[];recentTemplateIds=[];customDevicePresets=[];customDevicePresetsReady=false;templatePreferencesReady=false;accountPreferenceConflicts=new Set();accountPreferenceRevisions={paletteFavoriteTypes:0,templateFavoriteIds:0,recentTemplateIds:0,workspace:0,layerTreeByPage:0,customDevicePresets:0,inspectorFavoritePropertyIds:0,inspectorRecentPropertyIds:0,namedPropertyGroupPresets:0,namedStylePresets:0,namedResponsiveStylePresets:0,namedPresetFavoriteIds:0,namedPresetRecentIds:0,namedLayoutPresets:0,componentFavoriteRefs:0,componentRecentRefs:0}}
   if(window.sanciEditor?.setWorkspacePreferenceOwner?.(user.id)===false)throw new Error('A fiókhoz tartozó munkaterület-tárhely nem állítható be.');
   const alignmentTicket=setCanvasAlignmentPreferenceOwner(user.id);
   const ownedDock=window.sanciEditor?.workspacePreferenceSnapshot?.()?.dock;
   if(['design','content','advanced'].includes(ownedDock?.inspectorTab)){inspectorTab=ownedDock.inspectorTab;if(state)renderInspector()}
   accountWorkspaceCachePresent=window.sanciEditor?.hasWorkspacePreferenceCache?.()===true;
   paletteFavoritesUserId=user.id;
   paletteFavoriteTypes=readPaletteFavoriteTypes(user.id);
   try{
    const preferences=await api('/api/admin/editor/preferences');
    if(paletteFavoritesUserId!==user.id)return;
    if(typeof preferences?.data?.ownerUserId==='string'&&preferences.data.ownerUserId!==user.id){handleEditorAccountChanged();const error=new Error('A fiók közben megváltozott.');error.code='PREFERENCES_OWNER_CHANGED';throw error;}
    canvasAlignmentAccount.hydrate(alignmentTicket,preferences?.data);
    const revisions=preferences?.data?.revisions;
    accountPreferenceRevisions={
     paletteFavoriteTypes:Number.isSafeInteger(revisions?.paletteFavoriteTypes)&&revisions.paletteFavoriteTypes>=0?revisions.paletteFavoriteTypes:0,
     templateFavoriteIds:Number.isSafeInteger(revisions?.templateFavoriteIds)&&revisions.templateFavoriteIds>=0?revisions.templateFavoriteIds:0,
     recentTemplateIds:Number.isSafeInteger(revisions?.recentTemplateIds)&&revisions.recentTemplateIds>=0?revisions.recentTemplateIds:0,
     workspace:Number.isSafeInteger(revisions?.workspace)&&revisions.workspace>=0?revisions.workspace:0,
     layerTreeByPage:Number.isSafeInteger(revisions?.layerTreeByPage)&&revisions.layerTreeByPage>=0?revisions.layerTreeByPage:0,
     customDevicePresets:Number.isSafeInteger(revisions?.customDevicePresets)&&revisions.customDevicePresets>=0?revisions.customDevicePresets:0,
     inspectorFavoritePropertyIds:Number.isSafeInteger(revisions?.inspectorFavoritePropertyIds)&&revisions.inspectorFavoritePropertyIds>=0?revisions.inspectorFavoritePropertyIds:0,
     inspectorRecentPropertyIds:Number.isSafeInteger(revisions?.inspectorRecentPropertyIds)&&revisions.inspectorRecentPropertyIds>=0?revisions.inspectorRecentPropertyIds:0,
     namedPropertyGroupPresets:Number.isSafeInteger(revisions?.namedPropertyGroupPresets)&&revisions.namedPropertyGroupPresets>=0?revisions.namedPropertyGroupPresets:0,
     namedStylePresets:Number.isSafeInteger(revisions?.namedStylePresets)&&revisions.namedStylePresets>=0?revisions.namedStylePresets:0,
     namedResponsiveStylePresets:Number.isSafeInteger(revisions?.namedResponsiveStylePresets)&&revisions.namedResponsiveStylePresets>=0?revisions.namedResponsiveStylePresets:0,
     namedPresetFavoriteIds:Number.isSafeInteger(revisions?.namedPresetFavoriteIds)&&revisions.namedPresetFavoriteIds>=0?revisions.namedPresetFavoriteIds:0,
     namedPresetRecentIds:Number.isSafeInteger(revisions?.namedPresetRecentIds)&&revisions.namedPresetRecentIds>=0?revisions.namedPresetRecentIds:0,
     namedLayoutPresets:Number.isSafeInteger(revisions?.namedLayoutPresets)&&revisions.namedLayoutPresets>=0?revisions.namedLayoutPresets:0,
     componentFavoriteRefs:Number.isSafeInteger(revisions?.componentFavoriteRefs)&&revisions.componentFavoriteRefs>=0?revisions.componentFavoriteRefs:0,
     componentRecentRefs:Number.isSafeInteger(revisions?.componentRecentRefs)&&revisions.componentRecentRefs>=0?revisions.componentRecentRefs:0
    };
    inspectorPropertyPreferencesReady=preferences?.data?.ownerUserId===user.id&&isValidInspectorPropertyIds(preferences?.data?.inspectorFavoritePropertyIds,MAX_INSPECTOR_FAVORITES,knownInspectorProperty)&&isValidInspectorPropertyIds(preferences?.data?.inspectorRecentPropertyIds,MAX_INSPECTOR_RECENTS,knownInspectorProperty);
    inspectorFavoritePropertyIds=normalizeInspectorPropertyIds(preferences?.data?.inspectorFavoritePropertyIds,MAX_INSPECTOR_FAVORITES,knownInspectorProperty);inspectorRecentPropertyIds=normalizeInspectorPropertyIds(preferences?.data?.inspectorRecentPropertyIds,MAX_INSPECTOR_RECENTS,knownInspectorProperty);mountInspectorPropertyShortcuts();
    namedPropertyPresetsReady=preferences?.data?.ownerUserId===user.id&&isValidNamedPropertyGroupPresets(preferences?.data?.namedPropertyGroupPresets,propertyPresetContract);
    namedPropertyPresets=normalizeNamedPropertyGroupPresets(preferences?.data?.namedPropertyGroupPresets,propertyPresetContract);refreshNamedPropertyPresetPanel();
    namedStylePresetsReady=preferences?.data?.ownerUserId===user.id&&isValidNamedStylePresets(preferences?.data?.namedStylePresets,propertyPresetContract);
    namedStylePresets=normalizeNamedStylePresets(preferences?.data?.namedStylePresets,propertyPresetContract);refreshNamedStylePresetPanel();
    namedResponsiveStylePresetsReady=preferences?.data?.ownerUserId===user.id&&isValidNamedResponsiveStylePresets(preferences?.data?.namedResponsiveStylePresets,propertyPresetContract);
    namedResponsiveStylePresets=normalizeNamedResponsiveStylePresets(preferences?.data?.namedResponsiveStylePresets,propertyPresetContract);refreshNamedResponsiveStylePresetPanel();refreshNamedAllScopeMultiPanels();
    namedPresetShortcutsReady=preferences?.data?.ownerUserId===user.id&&isValidNamedPresetShortcutIds(preferences?.data?.namedPresetFavoriteIds,MAX_NAMED_PRESET_FAVORITES)&&isValidNamedPresetShortcutIds(preferences?.data?.namedPresetRecentIds,MAX_NAMED_PRESET_RECENTS);
    namedPresetFavoriteIds=normalizeNamedPresetShortcutIds(preferences?.data?.namedPresetFavoriteIds,MAX_NAMED_PRESET_FAVORITES);namedPresetRecentIds=normalizeNamedPresetShortcutIds(preferences?.data?.namedPresetRecentIds,MAX_NAMED_PRESET_RECENTS);
    namedLayoutPresetsReady=preferences?.data?.ownerUserId===user.id&&isValidNamedLayoutPresets(preferences?.data?.namedLayoutPresets,propertyPresetContract);
    namedLayoutPresets=normalizeNamedLayoutPresets(preferences?.data?.namedLayoutPresets,propertyPresetContract);refreshNamedLayoutPresetPanel();refreshNamedAllScopeMultiPanels();refreshNamedPresetCatalog();
    componentShortcutsReady=preferences?.data?.ownerUserId===user.id&&isValidComponentShortcutRefs(preferences?.data?.componentFavoriteRefs,MAX_COMPONENT_FAVORITES)&&isValidComponentShortcutRefs(preferences?.data?.componentRecentRefs,MAX_COMPONENT_RECENTS);
    componentFavoriteRefs=normalizeComponentShortcutRefs(preferences?.data?.componentFavoriteRefs,MAX_COMPONENT_FAVORITES);componentRecentRefs=normalizeComponentShortcutRefs(preferences?.data?.componentRecentRefs,MAX_COMPONENT_RECENTS);persistentComponentLibrary?.refreshShortcuts();

    customDevicePresets=normalizeCustomDevicePresets(preferences?.data?.customDevicePresets);
    customDevicePresetsReady=Array.isArray(preferences?.data?.customDevicePresets)&&isValidCustomDevicePresets(preferences.data.customDevicePresets);
    renderCanvasDevicePresetOptions();
    templateFavoriteIds=normalizeTemplatePreferenceIds(preferences?.data?.templateFavoriteIds,MAX_EDITOR_TEMPLATE_FAVORITES);
    recentTemplateIds=normalizeTemplatePreferenceIds(preferences?.data?.recentTemplateIds,MAX_RECENT_EDITOR_TEMPLATES);
    templatePreferencesReady=Array.isArray(preferences?.data?.templateFavoriteIds)&&Array.isArray(preferences?.data?.recentTemplateIds);
    if(Array.isArray(preferences?.data?.paletteFavoriteTypes)){
     paletteFavoriteTypes=normalizePaletteFavoriteTypes(preferences.data.paletteFavoriteTypes);
     writePaletteFavoriteTypes(user.id,paletteFavoriteTypes);
     if(status)status.textContent='Személyes kedvencek fiókodhoz mentve, ezen az eszközön is visszatöltve.';
    }else if(status)status.textContent='A fiókbeállítás válasza nem érvényes; csak a helyi gyorsítótár látható.';
    const hasWorkspace=Boolean(preferences?.data?.workspace);
    if(hasWorkspace){
     if(!applyAccountWorkspace(preferences.data.workspace)&&status)status.textContent='A fiók munkaterület-beállítása nem érvényes; a jelenlegi helyi nézet maradt aktív.';
    }
    const locallyTouched=[...touchedLayerTreePages].map(pageId=>[pageId,collapsedLayerNodesByPage.get(pageId)||new Set()]);
    collapsedLayerNodesByPage=normalizeAccountLayerTree(preferences?.data?.layerTreeByPage);
    for(const [pageId,ids] of locallyTouched)collapsedLayerNodesByPage.set(pageId,new Set(ids));
    accountWorkspaceReady=true;
    if(!hasWorkspace&&accountWorkspaceCachePresent)queueAccountWorkspaceWrite();
    if(locallyTouched.length)queueAccountLayerTreeWrite();
    if(state)renderLayers();
   }catch(error){if(paletteFavoritesUserId!==user.id)return;resetInspectorPropertyPreferences();if(error?.status===401||error?.status===403||error?.code==='PREFERENCES_OWNER_CHANGED'){canvasAlignmentAccount.invalidate();handleEditorAccountChanged();paletteFavoritesUserId=null;paletteFavoriteTypes=[];accountWorkspaceReady=false;collapsedLayerNodesByPage.clear();}else canvasAlignmentAccount.unavailable(alignmentTicket);templateFavoriteIds=[];recentTemplateIds=[];customDevicePresets=[];customDevicePresetsReady=false;templatePreferencesReady=false;renderCanvasDevicePresetOptions();if(status)status.textContent='A fiókbeállítás nem érhető el; a módosítások nem szinkronizálhatók.'}
  }else if(result?.data?.authenticated===false){
   resetInspectorPropertyPreferences();paletteFavoritesUserId=null;templateFavoriteIds=[];recentTemplateIds=[];customDevicePresets=[];customDevicePresetsReady=false;templatePreferencesReady=false;accountPreferenceConflicts=new Set();renderCanvasDevicePresetOptions();
   if(window.sanciEditor?.setWorkspacePreferenceOwner?.(null)===false)throw new Error('A helyi munkaterület-tárhely nem állítható be.');
   setCanvasAlignmentPreferenceOwner(null);
   const localDock=window.sanciEditor?.workspacePreferenceSnapshot?.()?.dock;
   if(['design','content','advanced'].includes(localDock?.inspectorTab)){inspectorTab=localDock.inspectorTab;if(state)renderInspector()}
   if(status)status.textContent='A kedvencek használatához jelentkezz be.'
  }else if(status)status.textContent='A munkaterület és a kedvencek betöltése most nem érhető el.'
 }catch{resetInspectorPropertyPreferences();paletteFavoritesUserId=null;paletteFavoriteTypes=[];templateFavoriteIds=[];recentTemplateIds=[];customDevicePresets=[];customDevicePresetsReady=false;templatePreferencesReady=false;renderCanvasDevicePresetOptions();canvasAlignmentAccount.invalidate();if(status)status.textContent='A kedvencek betöltése most nem érhető el.'}
 paletteFavoritesReady=true;renderPalette($('#elementSearch')?.value||'');renderPageStartCards();
}
function syncHierarchyActions(){
 const current=page(),ids=state?.selection?.ids||[],nodes=current?ids.map(id=>getNode(current,id)).filter(Boolean):[];
 const sameParent=nodes.length>=2&&nodes.every(node=>node.parentId===nodes[0].parentId);
 const siblings=sameParent&&Array.isArray(current?.nodes?.[nodes[0].parentId]?.children)?current.nodes[nodes[0].parentId].children:[];
 const selectedSiblingIndexes=nodes.map(node=>siblings.indexOf(node.id)).sort((a,b)=>a-b);
 const groupContiguous=sameParent&&nodes.length===ids.length&&selectedSiblingIndexes[0]>=0&&selectedSiblingIndexes.every((index,position)=>index===selectedSiblingIndexes[0]+position);
 const groupLocked=nodes.some(node=>node.locked||isLockedParent(current,node)),groupDisabled=!groupContiguous||groupLocked||nodes.some(node=>node.id===current?.rootId);
 const wrapParent=sameParent?getNode(current,nodes[0]?.parentId):null,wrapDisabled=groupDisabled||!canContain(wrapParent,NODE_TYPES.CONTAINER);
 const groupButton=$('#groupSelection');if(groupButton)groupButton.disabled=groupDisabled;
 const wrapButton=$('#wrapSelection');if(wrapButton)wrapButton.disabled=wrapDisabled;
 const bulkRename=$('#bulkRenameSelection');if(bulkRename)bulkRename.disabled=nodes.length<2||nodes.length>500||nodes.length!==ids.length||nodes.some(node=>node.id===current?.rootId||node.locked||isLockedParent(current,node));
 const primary=current&&state?.selection?.primaryId?getNode(current,state.selection.primaryId):null;
 const ungroupDisabled=!(primary?.type===NODE_TYPES.GROUP&&!primary.locked&&!isLockedParent(current,primary)&&!getChildren(current,primary.id).some(child=>child.locked));
 const ungroupButton=$('#ungroupSelection');if(ungroupButton)ungroupButton.disabled=ungroupDisabled;
 const mobileWrap=$('#mobileWrap');if(mobileWrap)mobileWrap.disabled=wrapDisabled;
 const mobileGroup=$('#mobileGroup');if(mobileGroup)mobileGroup.disabled=groupDisabled;
 const mobileUngroup=$('#mobileUngroup');if(mobileUngroup)mobileUngroup.disabled=ungroupDisabled;
 for(const [id,kind] of [['moveLayerUp','up'],['moveLayerDown','down'],['indentLayer','indent'],['outdentLayer','outdent']]){const button=$('#'+id);if(button)button.disabled=ids.length!==1||!primary||!getLayerMoveAction(current,primary.id,kind)}
}
function updateBulkRenamePreview(){
 const dialog=$('#bulkRenameDialog'),list=$('#bulkRenamePreview'),status=$('#bulkRenameStatus'),apply=$('#applyBulkRename'),error=$('#bulkRenameError');if(!dialog||!list||!status||!apply||!bulkRenameScope)return;
 list.replaceChildren();error.hidden=true;error.textContent='';apply.disabled=true;
 const current=page(),search=$('#bulkRenameSearch').value,replace=$('#bulkRenameReplace').value,ids=bulkRenameScope.ids;
 if(!current||current.id!==bulkRenameScope.pageId){status.textContent='Az aktív oldal megváltozott. Zárd be és nyisd meg újra az előnézetet.';error.hidden=false;error.textContent=status.textContent;return}
 if(!search.trim()){status.textContent='Adj meg keresett szöveget az előnézethez.';return}
 if(search.length>160||replace.length>160){status.textContent='A keresés és a csere legfeljebb 160 karakter lehet.';return}
 const nodes=ids.map(id=>getNode(current,id));if(nodes.length<2||nodes.some(node=>!node||node.id===current.rootId||node.locked||isLockedParent(current,node))){status.textContent='A kijelölés közben megváltozott vagy zárolt réteget tartalmaz. Semmi nem módosítható.';error.hidden=false;error.textContent=status.textContent;return}
 const changes=nodes.map(node=>({node,name:String(node.name||node.type).split(search).join(replace).trim()})),invalid=changes.find(item=>!item.name||item.name.length>160);
 if(invalid){status.textContent='A csere üres vagy 160 karakternél hosszabb nevet eredményez. Semmi nem módosítható.';error.hidden=false;error.textContent=status.textContent;return}
 const changed=changes.filter(item=>item.name!==item.node.name);
 for(const item of changed){const line=document.createElement('li'),before=document.createElement('span'),after=document.createElement('strong');before.textContent=item.node.name||item.node.type;after.textContent=item.name;line.append(before,document.createTextNode(' → '),after);list.append(line)}
 status.textContent=changed.length?`${changed.length} rétegnév változik; ${changes.length-changed.length} változatlan marad.`:'A keresett szöveg egyik kijelölt névben sem található.';
 apply.disabled=!changed.length;
}
function mountBulkRename(){
 const dialog=$('#bulkRenameDialog'),trigger=$('#bulkRenameSelection'),form=$('#bulkRenameForm');if(!dialog||!trigger||!form)return;
 const close=()=>{bulkRenameScope=null;dialog.close();trigger.focus()};
 const open=()=>{if(trigger.disabled||!flushLayerRename())return;const current=page(),ids=[...(state?.selection?.ids||[])];if(!current||ids.length<2)return;bulkRenameScope={pageId:current.id,ids};$('#bulkRenameSearch').value='';$('#bulkRenameReplace').value='';$('#bulkRenamePreview').replaceChildren();$('#bulkRenameError').hidden=true;updateBulkRenamePreview();dialog.showModal();$('#bulkRenameSearch').focus()};
 trigger.onclick=open;$('#closeBulkRename').onclick=close;$('#cancelBulkRename').onclick=close;
 $('#bulkRenameSearch').addEventListener('input',updateBulkRenamePreview);$('#bulkRenameReplace').addEventListener('input',updateBulkRenamePreview);
 form.addEventListener('submit',event=>{event.preventDefault();event.stopPropagation();if(!bulkRenameScope)return;updateBulkRenamePreview();if($('#applyBulkRename').disabled)return;const scope=bulkRenameScope;if(page()?.id!==scope.pageId){updateBulkRenamePreview();return}const search=$('#bulkRenameSearch').value,replace=$('#bulkRenameReplace').value;if(command('hierarchy.rename',{nodeIds:scope.ids,search,replace})){bulkRenameScope=null;dialog.close();render();setStatus('A kijelölt rétegek átnevezve a piszkozatban — Mentés szükséges.');syncPublishControls();$('#bulkRenameSelection').focus()}});
 dialog.addEventListener('close',()=>{bulkRenameScope=null});
}
function makeLayerReferenceRow(reference){
 const sourceName=reference.sourceName+(reference.kind==='page-link'||reference.kind==='site-navigation'?` · ${reference.sourcePageName}`:'');
 const detail=reference.kind==='page-action'?'Oldalinterakció: '+reference.action+' · '+reference.event:reference.kind==='page-link'?`Oldalhivatkozás: ${reference.displayHref||'#'+reference.anchorId} · ${reference.location}`:reference.kind==='site-navigation'?`Menühivatkozás: ${reference.displayHref} · ${reference.location}`:'Azonos oldali hivatkozás: #'+reference.anchorId+' · '+reference.location;
 return {kind:reference.kind,sourceName,detail,sourceId:reference.kind==='site-navigation'?null:reference.sourceId,sourcePageId:reference.sourcePageId,anchorId:reference.kind==='page-link'?reference.anchorId:null,search:normalizePaletteSearch(sourceName+' '+detail)};
}
function appendLayerReferenceRow(list,reference){
 const item=document.createElement('li'),copy=document.createElement('div'),source=document.createElement('strong'),detail=document.createElement('span');item.dataset.referenceKind=reference.kind;source.textContent=reference.sourceName;detail.textContent=reference.detail;copy.append(source,detail);item.append(copy);
 if(reference.sourceId){const open=document.createElement('button');open.type='button';open.className='subtle-btn';open.dataset.referenceSourceId=reference.sourceId;if(reference.sourcePageId)open.dataset.referenceSourcePageId=reference.sourcePageId;if(reference.anchorId)open.dataset.referenceAnchorId=reference.anchorId;open.textContent='Hivatkozó réteg megnyitása';open.setAttribute('aria-label','Hivatkozó réteg megnyitása: '+reference.sourceName);item.append(open)}list.append(item);
}
function filterLayerReferenceRows({resetPage=false}={}){
 const list=$('#layerReferenceList'),filters=$('#layerReferenceFilters'),search=$('#layerReferenceSearch'),kind=$('#layerReferenceKind'),count=$('#layerReferenceFilterCount'),clear=$('#clearLayerReferenceFilters'),pager=$('#layerReferencePager'),previous=$('#layerReferencePrevious'),next=$('#layerReferenceNext'),info=$('#layerReferencePageInfo');if(!layerReferenceScope||!list||!filters||filters.hidden||!search||!kind||!count||!clear||!pager||!previous||!next||!info)return;
 const terms=normalizePaletteSearch(search.value).split(/\s+/u).filter(Boolean),found=layerReferenceRows.filter(row=>(kind.value==='all'||kind.value===row.kind)&&terms.every(term=>row.search.includes(term))),pages=Math.max(1,Math.ceil(found.length/LAYER_REFERENCE_PAGE_SIZE));if(resetPage)layerReferencePage=0;layerReferencePage=Math.min(Math.max(0,layerReferencePage),pages-1);for(const row of list.querySelectorAll('li[data-reference-kind]'))row.remove();for(const row of found.slice(layerReferencePage*LAYER_REFERENCE_PAGE_SIZE,(layerReferencePage+1)*LAYER_REFERENCE_PAGE_SIZE))appendLayerReferenceRow(list,row);
 clear.disabled=!search.value&&kind.value==='all';count.textContent=found.length+' / '+layerReferenceRows.length+' hivatkozás'+(found.length===0&&layerReferenceRows.length?' · Nincs találat a szűrőkkel.':'');pager.hidden=pages<=1;previous.disabled=layerReferencePage===0;next.disabled=layerReferencePage===pages-1;info.textContent=(layerReferencePage+1)+' / '+pages+'. oldal';
}
function hideLayerReferenceFilters({reset=false}={}){layerReferenceRows=[];layerReferencePage=0;const filters=$('#layerReferenceFilters'),pager=$('#layerReferencePager');if(filters)filters.hidden=true;if(pager)pager.hidden=true;const count=$('#layerReferenceFilterCount'),info=$('#layerReferencePageInfo');if(count)count.textContent='';if(info)info.textContent='';if(reset){const search=$('#layerReferenceSearch'),kind=$('#layerReferenceKind');if(search)search.value='';if(kind)kind.value='all';}}
async function renderLayerReferenceUsages(){
 const list=$('#layerReferenceList'),status=$('#layerReferenceStatus');if(!list||!status||!layerReferenceScope)return;
 const scope=layerReferenceScope,request=++layerReferenceRequest;hideLayerReferenceFilters();list.replaceChildren();list.setAttribute('aria-busy','true');const current=page();
 if(!current||current.id!==scope.pageId){list.removeAttribute('aria-busy');status.setAttribute('role','alert');status.textContent='Az aktív oldal megváltozott; a korábbi hivatkozáslista nem használható.';return}
 status.setAttribute('role','status');status.textContent='A tenant friss oldalmodelljeinek hivatkozásai töltődnek.';
 let catalog;try{catalog=await loadCompleteLayerReferenceCatalog()}catch(error){if(layerReferenceScope===scope&&layerReferenceRequest===request){list.removeAttribute('aria-busy');status.setAttribute('role','alert');status.textContent='A tenant teljes, friss oldal- és navigációs hivatkozáslistája nem tölthető be; részleges eredmény nem jeleníthető meg.'+(pageRouteCatalogFeedback(error)?' '+pageRouteCatalogFeedback(error):'')}return}
 if(layerReferenceScope!==scope||layerReferenceRequest!==request||page()?.id!==scope.pageId)return;
 const freshCurrent=page();
 const result=collectPageReferenceUsages(freshCurrent,scope.targetId,catalog.pages,[location.origin,...verifiedRouteOrigins]);
 const targetAnchorId=effectiveAnchorId(freshCurrent.nodes?.[scope.targetId]);
 const creatorRoutes=new Map();if(creatorScope){const owner=creatorScope.slice('/creator/'.length);for(const item of catalog.pages){if(typeof item.slug!=='string'||!item.slug)continue;const path='/'+owner+(item.slug==='kezdolap'?'':'/'+encodeURIComponent(item.slug));creatorRoutes.set(path,item.slug)}}
 if(targetAnchorId)for(const source of catalog.navigation){const navigation=collectNavigationRouteAnchorUsages(source.tree,freshCurrent.slug,targetAnchorId,source.placement,[location.origin,...verifiedRouteOrigins],source.version,creatorRoutes);if(!navigation.complete){list.removeAttribute('aria-busy');status.setAttribute('role','alert');status.textContent=navigation.reason||'A teljes navigációs hivatkozáslista nem ellenőrizhető; részleges eredmény nem jeleníthető meg.';return}result.references.push(...navigation.references)}
 list.removeAttribute('aria-busy');
 if(!result.complete){status.setAttribute('role','alert');status.textContent=result.reason||'A hivatkozáslista nem teljes; nem jeleníthető meg részleges eredmény.';return}
 const crossPage=result.references.filter(reference=>reference.kind==='page-link').length;
 const navigationCount=result.references.filter(reference=>reference.kind==='site-navigation').length;
 status.setAttribute('role','status');const inventoryWarning=verifiedRouteOriginsComplete?'':' Az ellenőrzött domainek listája nem érhető el; a másik hoston levő abszolút útvonalak kimaradhatnak.';const anchorWarning=targetAnchorId?'':' A kijelölt rétegnek nincs publikus horgonyazonosítója, ezért egy URL #fragmentje nem kapcsolható hozzá.';status.textContent=(result.references.length?result.targetName+': '+result.references.length+' hivatkozás'+(crossPage?` az oldalak között is (${crossPage} oldalútvonal).`:' az aktív oldalon.')+(navigationCount?` A fejléc/lábléc navigációban ${navigationCount} további útvonal van.`:'') :result.targetName+': nincs támogatott Page Action vagy horgonyhivatkozás az elérhető piszkozatoldalakon vagy a fejléc/lábléc menüben.')+anchorWarning+inventoryWarning;
 if(!targetAnchorId){
  const item=document.createElement('li'),copy=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('span');
  title.textContent='A réteghez előbb horgonyazonosító kell';detail.textContent='A Haladó fül „Oldalbeli hivatkozási azonosító” mezőjében adj meg egy egyedi ID-t, majd mentsd el külön az oldal piszkozatát. A fejléc/lábléc URL #fragmentuma pontosan ezzel az ID-val egyezzen.';copy.append(title,detail);item.append(copy);list.append(item);
 }
 layerReferenceRows=result.references.map(makeLayerReferenceRow);layerReferencePage=0;
 if(layerReferenceRows.length){const filters=$('#layerReferenceFilters');if(filters){filters.hidden=false;filterLayerReferenceRows({resetPage:true})}}
}
function layerReferencePageCatalog(){
 const current=page();
 return pages.map(item=>{const document=item.id===current?.id?state?.document:item.content,model=document?.pages?.[item.id];return{id:item.id,slug:model?.slug??item.slug,title:model?.name??item.title,page:model}});
}
async function loadCompleteLayerReferenceCatalog(){
 const [pages,header,footer]=await Promise.all([loadCompletePageRouteCatalog(),api('/api/admin/navigation',{persistence:true}),api('/api/admin/navigation?placement=footer',{persistence:true})]);
 const headerDraft=header?.data?.draft,headerPublished=header?.data?.published,footerDraft=footer?.data?.draft,footerPublished=footer?.data?.published;
 if(!headerDraft||!headerPublished||!footerDraft||!footerPublished)throw new Error('A fejléc- vagy lábléc-navigáció piszkozat és közzétett változata nem ellenőrizhető.');
 return {pages,navigation:[{placement:'navigation',version:'draft',tree:headerDraft},{placement:'navigation',version:'published',tree:headerPublished},{placement:'footer',version:'draft',tree:footerDraft},{placement:'footer',version:'published',tree:footerPublished}]};
}
async function loadCompletePageRouteCatalog(){
 return readStablePageRouteCatalog({getContext:()=>({editor:state,pageId:page()?.id,document:state?.document,scope:state?loadedEditorScopes.get(state):null,savedRevision:state?.persistence?.lastSavedRevision}),refreshCatalog:loadPages,getCatalog:()=>pages,fetchDocument:async id=>{const snapshot=(await api('/api/admin/editor?pageId='+encodeURIComponent(id),{persistence:true})).data;return {document:snapshot?.page?.document,version:editorSnapshotVersion(snapshot)}}});
}
function mountLayerReferenceUsages(){
 const dialog=$('#layerReferenceDialog'),trigger=$('#showLayerReferences'),list=$('#layerReferenceList');if(!dialog||!trigger||!list||trigger.dataset.referenceUsageReady)return;
 trigger.dataset.referenceUsageReady='true';let focusSourceId=null;
 trigger.addEventListener('click',()=>{
  if(trigger.disabled||!flushLayerRename())return;
  const current=page(),targetId=state?.selection?.primaryId;
  if(!current||!targetId||!getNode(current,targetId))return;
  layerReferenceScope={pageId:current.id,targetId};hideLayerReferenceFilters({reset:true});dialog.showModal();renderLayerReferenceUsages();$('#closeLayerReferenceDialog')?.focus();
 });
 $('#closeLayerReferenceDialog')?.addEventListener('click',()=>dialog.close());
 $('#layerReferenceSearch')?.addEventListener('input',event=>{if(!event.isComposing)filterLayerReferenceRows({resetPage:true})});$('#layerReferenceSearch')?.addEventListener('compositionend',()=>filterLayerReferenceRows({resetPage:true}));$('#layerReferenceKind')?.addEventListener('change',()=>filterLayerReferenceRows({resetPage:true}));$('#clearLayerReferenceFilters')?.addEventListener('click',()=>{const search=$('#layerReferenceSearch'),kind=$('#layerReferenceKind');if(search)search.value='';if(kind)kind.value='all';filterLayerReferenceRows({resetPage:true});search?.focus({preventScroll:true})});for(const [id,delta] of [['layerReferencePrevious',-1],['layerReferenceNext',1]])$('#'+id)?.addEventListener('click',()=>{layerReferencePage+=delta;filterLayerReferenceRows();const target=$('#'+id);if(target?.disabled){const opposite=$('#'+(delta<0?'layerReferenceNext':'layerReferencePrevious'));(opposite&&!opposite.disabled?opposite:$('#layerReferenceSearch'))?.focus({preventScroll:true})}list.scrollTop=0;});
 dialog.addEventListener('close',()=>{
  layerReferenceRequest++;list.removeAttribute('aria-busy');list.replaceChildren();hideLayerReferenceFilters({reset:true});const status=$('#layerReferenceStatus');if(status)status.textContent='';
  layerReferenceScope=null;
  if(focusSourceId){const id=focusSourceId;focusSourceId=null;requestAnimationFrame(()=>focusVisibleLayer($('#layersTree'),page(),id))}
  else trigger.focus();
 });
 list.addEventListener('click',async event=>{
  const button=event.target.closest?.('[data-reference-source-id]');if(!button||!layerReferenceScope)return;
  const current=page(),sourceId=button.dataset.referenceSourceId,scope=layerReferenceScope;
  if(!current||current.id!==scope.pageId){await renderLayerReferenceUsages();return}
  const sourcePageId=button.dataset.referenceSourcePageId||current.id;
  if(sourcePageId!==current.id){
   if(state?.persistence?.dirty||pendingEditorInput()||state?.persistence?.saving){$('#layerReferenceStatus').textContent='Másik oldal megnyitásához előbb mentsd az aktuális piszkozatot.';return}
   let catalog;try{catalog=await loadCompletePageRouteCatalog()}catch(error){$('#layerReferenceStatus').textContent='A friss tenant-oldalkatalógus nem tölthető be; a hivatkozás megnyitása megszakadt.'+(pageRouteCatalogFeedback(error)?' '+pageRouteCatalogFeedback(error):'');return}
   if(layerReferenceScope!==scope||page()?.id!==scope.pageId)return;
   const targetMeta=catalog.find(item=>item.id===scope.pageId),sourceMeta=catalog.find(item=>item.id===sourcePageId),targetPage=targetMeta?.page,sourcePage=sourceMeta?.page,anchorId=button.dataset.referenceAnchorId;
   if(!targetMeta||!sourceMeta||!targetPage||!sourcePage||effectiveAnchorId(targetPage.nodes?.[scope.targetId])!==anchorId){await renderLayerReferenceUsages();$('#layerReferenceStatus').textContent='A cél- vagy hivatkozó oldal már nem érhető el. Frissítsd a listát.';return}
   const refreshed=collectPageRouteAnchorUsages(sourcePage,targetPage.slug,anchorId,undefined,[location.origin,...verifiedRouteOrigins]);
   const anchor=refreshed.references.find(reference=>reference.sourceId===sourceId);
   if(!refreshed.complete||!anchor){
    await renderLayerReferenceUsages();if(refreshed.complete)$('#layerReferenceStatus').textContent='A hivatkozás közben megváltozott. Ellenőrizd a friss listát.';return;
   }
   if(!await loadPage(sourcePageId))return;
   let latestCatalog;try{latestCatalog=await loadCompletePageRouteCatalog()}catch{dialog.close();setStatus('A friss céloldal nem ellenőrizhető. A hivatkozás megnyitása megszakadt; adatot nem módosítottunk.');return}
   const latestTarget=latestCatalog.find(item=>item.id===scope.pageId);
   const latest=latestTarget?collectPageRouteAnchorUsages(page(),latestTarget.slug,anchor.targetAnchorId,undefined,[location.origin,...verifiedRouteOrigins]):{complete:false,references:[]};
   if(!latest.complete||!latest.references.some(reference=>reference.sourceId===sourceId&&reference.href===anchor.href)){dialog.close();setStatus('A hivatkozás közben megváltozott. A hivatkozó oldalt újraellenőrizted; semmit nem módosítottunk.');return}
   if(!getNode(page(),sourceId)||!prepareSelectionChange())return;
   if(!selectNodeInteraction(sourceId,{ctrlKey:false,metaKey:false,shiftKey:false,pointerType:'mouse'},{focusLayerRow:true})){setStatus('A hivatkozó réteg nem jelölhető ki. Ellenőrizd az oldal állapotát.');return}
   focusSourceId=sourceId;dialog.close();return;
  }
  let catalog;try{catalog=await loadCompletePageRouteCatalog()}catch(error){$('#layerReferenceStatus').textContent='A friss tenant-oldalkatalógus nem tölthető be; a hivatkozás kijelölése megszakadt.'+(pageRouteCatalogFeedback(error)?' '+pageRouteCatalogFeedback(error):'');return}
  if(layerReferenceScope!==scope||page()?.id!==scope.pageId)return;
  const latest=collectPageReferenceUsages(page(),scope.targetId,catalog,[location.origin,...verifiedRouteOrigins]);
  if(!latest.complete||!latest.references.some(reference=>reference.sourceId===sourceId&&(!reference.sourcePageId||reference.sourcePageId===current.id))){await renderLayerReferenceUsages();if(latest.complete)$('#layerReferenceStatus').textContent='A hivatkozás közben megváltozott. Ellenőrizd a friss listát.';return}
  if(!getNode(current,sourceId)||!prepareSelectionChange())return;
  focusSourceId=sourceId;setSelection(state,[sourceId],sourceId);dialog.close();render();
 });
}
function syncMobileMultiSelectUI(){const bar=$('#mobileMultiSelectBar');if(!bar)return;bar.hidden=!mobileTouch.active;const count=$('#mobileSelectionCount');if(count)count.textContent=`${state?.selection?.ids?.length||0} elem kijelölve`;syncHierarchyActions()}
// Guard the live draft before changing the model selection, selection range,
// inline edit target or gesture state. A blocked render alone is too late.
function mountDesignAudit(){
 const dialog=$('#designAuditDialog'),trigger=$('#openDesignAudit'),mount=$('#designAuditMount'),close=$('#closeDesignAudit');
 if(!dialog||!trigger||!mount||!close)return;
 let jumped=false;
 const panel=createDesignAuditPanel({getPage:page,getPageCatalog:loadCompletePageRouteCatalog,getViewportWidths:()=>({...sizes}),getFormReadiness:id=>featureScope().previews.get(id),onCompare:()=>{dialog.close();openPublicParity()},onJump:(id,issue)=>{
  const current=page();if(!current||!getNode(current,id)||!prepareSelectionChange())return false;
  const preferred=issue.devices?.[0];
  if(preferred&&!issue.devices.includes(state.viewport.device)&&!setDevice(preferred,{fit:true}))return false;
  setSelection(state,[id],id);inlineEditingId=null;
  if(issue.field==='formId'){inspectorTab='content';window.sanciEditor?.setInspectorTab?.(inspectorTab,{notify:false})}
  if(render()===false)return false;
  jumped=true;dialog.close();window.sanciEditor?.openPanel?.('right');
  const target=$('#canvas')?.querySelector('[data-node-id="'+CSS.escape(id)+'"]');
  target?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  $('#canvas')?.focus({preventScroll:true});return true;
 }});
 mount.append(panel.element);
 trigger.addEventListener('click',()=>{if(dialog.open||!prepareSelectionChange())return;jumped=false;trigger.closest('details')?.removeAttribute('open');panel.refresh();dialog.showModal();close.focus()});
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
 dialog.addEventListener('close',()=>{if(!jumped)trigger.closest('details')?.querySelector('summary')?.focus({preventScroll:true})});
}
function prepareSelectionChange(){
  if(!state||!flushLayerRename()||flushRichTextDraft?.()===false)return false;
  if(!commitActiveInspectorControl()||inspectorValidationError({visibleOnly:true,selectionOnly:true})){
    setStatus('Javítsd a jelzett mezőt a kijelölés megváltoztatása előtt.');
    return false;
  }
  return true;
}
function enterMobileMultiSelect(id){if(!prepareSelectionChange())return false;layerKeyboardRangeAnchorId=null;const current=page();const target=current?getNode(current,id):null;if(!target||target.id===current?.rootId)return;mobileTouch.active=true;mobileTouch.snapshot=[...(state.selection.ids||[])];mobileTouch.snapshotPrimary=state.selection.primaryId;setSelection(state,[id],id);render();return true}
function toggleMobileSelection(id){if(!mobileTouch.active||!prepareSelectionChange())return false;layerKeyboardRangeAnchorId=null;const current=page();const target=current?getNode(current,id):null;if(!target||target.id===current?.rootId)return;const ids=state.selection.ids.includes(id)?state.selection.ids.filter(x=>x!==id):[...state.selection.ids,id];setSelection(state,ids,id);render()}
function finishMobileMultiSelect(){if(!prepareSelectionChange())return false;layerKeyboardRangeAnchorId=null;mobileTouch.active=false;mobileTouch.snapshot=[];mobileTouch.snapshotPrimary=null;mobileTouch.suppressClick=true;render();setTimeout(()=>{mobileTouch.suppressClick=false},300)}
function cancelMobileMultiSelect(){if(!prepareSelectionChange())return false;layerKeyboardRangeAnchorId=null;const snapshot=[...mobileTouch.snapshot];const primary=mobileTouch.snapshotPrimary;mobileTouch.active=false;mobileTouch.snapshot=[];mobileTouch.snapshotPrimary=null;clearTimeout(mobileTouch.timer);mobileTouch.timer=null;setSelection(state,snapshot,primary);mobileTouch.suppressClick=true;render();setTimeout(()=>{mobileTouch.suppressClick=false},300)}
function handleMobilePointerDown(id,event){if(event.pointerType!=='touch')return;clearTimeout(mobileTouch.timer);mobileTouch.downId=id;mobileTouch.startX=event.clientX;mobileTouch.startY=event.clientY;mobileTouch.longPressTriggered=false;mobileTouch.timer=setTimeout(()=>{mobileTouch.timer=null;mobileTouch.longPressTriggered=enterMobileMultiSelect(id)===true;mobileTouch.suppressClick=mobileTouch.longPressTriggered},450)}
function handleMobilePointerMove(event){if(event.pointerType!=='touch'||!mobileTouch.timer)return;const dx=Math.abs(event.clientX-mobileTouch.startX);const dy=Math.abs(event.clientY-mobileTouch.startY);if(dx>10||dy>10){clearTimeout(mobileTouch.timer);mobileTouch.timer=null}}
function handleMobilePointerUp(id,event){if(event.pointerType!=='touch')return;clearTimeout(mobileTouch.timer);mobileTouch.timer=null;if(mobileTouch.active&&mobileTouch.downId===id){event.preventDefault();if(!mobileTouch.longPressTriggered)toggleMobileSelection(id);mobileTouch.longPressTriggered=false;mobileTouch.suppressClick=true;setTimeout(()=>{mobileTouch.suppressClick=false},300)}}
function handleMobilePointerCancel(){clearTimeout(mobileTouch.timer);mobileTouch.timer=null}
function resetMobileMultiSelectForPageChange(){clearTimeout(mobileTouch.timer);mobileTouch.active=false;mobileTouch.timer=null;mobileTouch.downId=null;mobileTouch.snapshot=[];mobileTouch.snapshotPrimary=null;mobileTouch.suppressClick=false;mobileTouch.longPressTriggered=false}
function renderLayerSelection(id,focusLayerRow=false){if(render()===false)return false;if(focusLayerRow)focusVisibleLayer($('#layersTree'),page(),id);return true}
function selectNodeInteraction(id,event,options={}){if(mobileTouch.suppressClick&&event?.pointerType!=='touch'){mobileTouch.suppressClick=false;return false}if(!prepareSelectionChange())return false;const current=page();const target=current?getNode(current,id):null;if(!current||!target)return;const rootId=current.rootId;if(id===rootId){layerKeyboardRangeAnchorId=null;setSelection(state,[id]);return renderLayerSelection(id,options.focusLayerRow);}const modifier=Boolean(event?.ctrlKey||event?.metaKey);const shift=Boolean(event?.shiftKey);if(shift){const primaryId=options.anchorId||layerKeyboardRangeAnchorId||state.selection.primaryId;const anchor=primaryId?getNode(current,primaryId):null;if(anchor&&anchor.id!==rootId&&anchor.parentId===target.parentId){const siblings=getChildren(current,target.parentId).map(node=>node.id);const from=siblings.indexOf(anchor.id);const to=siblings.indexOf(target.id);if(from>=0&&to>=0){const start=Math.min(from,to);const end=Math.max(from,to);layerKeyboardRangeAnchorId=anchor.id;setSelection(state,siblings.slice(start,end+1),target.id);return renderLayerSelection(id,options.focusLayerRow);}}layerKeyboardRangeAnchorId=primaryId||null;setSelection(state,[id]);return renderLayerSelection(id,options.focusLayerRow);}if(modifier){const ids=state.selection.ids.includes(id)?state.selection.ids.filter(x=>x!==id):[...state.selection.ids,id];layerKeyboardRangeAnchorId=options.keyboardAnchorId||id;setSelection(state,ids,id);return renderLayerSelection(id,options.focusLayerRow);}layerKeyboardRangeAnchorId=id;setSelection(state,[id]);return renderLayerSelection(id,options.focusLayerRow)}
function canvasAlignmentCandidates(nodeId,excludeIds=[]){
 const current=page(),node=current?getNode(current,nodeId):null;
 if(!current||!node||!hasValidCanvasParent(current,node))return [];
 const excluded=new Set([nodeId,...excludeIds]);
 const siblings=getChildren(current,node.parentId),candidates=[];
 for(const sibling of siblings){
  if(excluded.has(sibling.id)||!getNodeVisibilityState(current,sibling.id,state.viewport.device).effectiveVisible)continue;
  const element=canvas.querySelector(`.node[data-node-id="${CSS.escape(sibling.id)}"]`);
  if(!element||element.dataset.visibility==='hidden'||getComputedStyle(element).display==='none'||getComputedStyle(element).visibility==='hidden')continue;
  const rect=element.getBoundingClientRect();
  candidates.push({nodeId:sibling.id,rect:{left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom}});
 }
 return candidates;
}
function clearCanvasAlignmentGuides(target=canvas.querySelector('.page-canvas')){target?.querySelector('.canvas-alignment-guides')?.remove()}
function renderCanvasAlignmentGuides(guides,target=canvas.querySelector('.page-canvas')){
 clearCanvasAlignmentGuides(target);
 if(!target||!canvasAlignmentPreferences.guidesVisible||(!guides?.x&&!guides?.y))return;
 const namespace='http://www.w3.org/2000/svg',svg=document.createElementNS(namespace,'svg');
 svg.classList.add('canvas-alignment-guides');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 svg.setAttribute('width',String(target.offsetWidth));svg.setAttribute('height',String(target.offsetHeight));
 const rect=target.getBoundingClientRect(),scale=zoom||1;
 const addLine=(axis,coordinate)=>{if(!Number.isFinite(coordinate))return;const line=document.createElementNS(namespace,'line');line.setAttribute('class',`canvas-alignment-guide canvas-alignment-guide-${axis}`);if(axis==='x'){const x=(coordinate-rect.left)/scale;line.setAttribute('x1',String(x));line.setAttribute('x2',String(x));line.setAttribute('y1','0');line.setAttribute('y2',String(target.offsetHeight))}else{const y=(coordinate-rect.top)/scale;line.setAttribute('y1',String(y));line.setAttribute('y2',String(y));line.setAttribute('x1','0');line.setAttribute('x2',String(target.offsetWidth))}svg.append(line)};
 addLine('x',guides.x?.coordinate);addLine('y',guides.y?.coordinate);target.append(svg);
}
function cancelCanvasGeometryInteraction(){
 let cancelled=false;
 if(canvasDrag){const drag=canvasDrag;canvasDrag=null;for(const item of drag.items||[drag]){item.element.style.position=item.original.position;item.element.style.left=item.original.left;item.element.style.top=item.original.top;item.element.style.cursor=item.original.cursor}cancelled=true}
 if(canvasResize){const resize=canvasResize;canvasResize=null;restoreCanvasResizeStyles(resize.element,resize.original);cancelled=true}
 clearCanvasAlignmentGuides();
 return cancelled;
}
function beginCanvasDrag(id,event,element,{moveHandle=false}={}){
  const current=page();
  const node=current?getNode(current,id):null;
  if(!current||!node||id===current.rootId||!hasValidCanvasParent(current,node)||isNodeEffectivelyLocked(current,node)||event.button!==0||!$('#selectTool')?.classList.contains('active'))return;
  if(event.target.closest('input,textarea,select,button,[contenteditable="true"],[role="textbox"]')&&!(moveHandle&&['mouse','pen','touch'].includes(event.pointerType)&&event.target.closest('.canvas-keyboard-move'))){event.stopPropagation();return}
  if(event.ctrlKey||event.metaKey||event.shiftKey)return;
  if(!prepareSelectionChange()||!element.isConnected){event.preventDefault();event.stopPropagation();return}
  const priorIds=(state.selection.ids||[]).filter(selectedId=>current.nodes[selectedId]);
  const preserveGroup=priorIds.length>1&&priorIds.includes(id);
  const selectedIds=preserveGroup?priorIds:[id];
  const rejectGroupGesture=()=>{
    clearRejectedCanvasDrag();rejectedCanvasDrag={pointerId:event.pointerId,released:false};
    // Keep ownership of the rejected gesture until its pointer actually ends.
    // A down-time zero-delay timer expires while the mouse is still moving,
    // letting the later click land on blank Canvas and clear the whole group.
    try{element.setPointerCapture(event.pointerId)}catch{}
    event.preventDefault();event.stopPropagation();
  };
  if(preserveGroup&&selectedIds.some(selectedId=>selectedId===current.rootId||isNodeEffectivelyLocked(current,getNode(current,selectedId)))){
    setStatus('A többes kijelölés gyökér- vagy zárolt réteget tartalmaz; a húzás nem módosított semmit.');rejectGroupGesture();return;
  }
  const rootIds=selectedClipboardRoots(current,selectedIds);
  const items=[];
  for(const selectedId of rootIds){
    const selectedNode=getNode(current,selectedId),selectedElement=canvas.querySelector(`.node[data-node-id="${CSS.escape(selectedId)}"]`);
    if(!selectedNode||selectedId===current.rootId||!hasValidCanvasParent(current,selectedNode)||isNodeEffectivelyLocked(current,selectedNode)||!selectedElement?.isConnected){
      if(preserveGroup){setStatus('A többes kijelölés egyik rétege nem mozgatható ezen a vásznon; a húzás megszakadt.');rejectGroupGesture();return}
      continue;
    }
    const computed=getComputedStyle(selectedElement),left=Number.parseFloat(computed.left),top=Number.parseFloat(computed.top);
    items.push({nodeId:selectedId,element:selectedElement,startLeft:Number.isFinite(left)?left:0,startTop:Number.isFinite(top)?top:0,x:Number.isFinite(left)?left:0,y:Number.isFinite(top)?top:0,original:{position:selectedElement.style.position,left:selectedElement.style.left,top:selectedElement.style.top,cursor:selectedElement.style.cursor}});
  }
  if(!items.length)return;
  setSelection(state,selectedIds,id);
  syncSelectionBreadcrumb();
  for(const item of items){item.element.classList.add('selected');item.element.style.cursor='grab'}
  const activeItem=items.find(item=>item.nodeId===id)||items[0];
  canvasDrag={nodeId:id,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,startLeft:activeItem.startLeft,startTop:activeItem.startTop,x:activeItem.startLeft,y:activeItem.startTop,moved:false,element,items,device:state.viewport.device,original:activeItem.original};
  try{element.setPointerCapture(event.pointerId)}catch{}
  element.style.cursor='grabbing';
  event.preventDefault();
  event.stopPropagation();
}
function moveCanvasDrag(id,event){
  const drag=canvasDrag;
  if(!drag||drag.nodeId!==id||drag.pointerId!==event.pointerId)return;
  const dx=(event.clientX-drag.startX)/(zoom||1);
  const dy=(event.clientY-drag.startY)/(zoom||1);
  if(Math.abs(dx)>3||Math.abs(dy)>3)drag.moved=true;
  if(!drag.moved)return;
  const rawX=drag.startLeft+dx,rawY=drag.startTop+dy;
  const activeItem=drag.items?.find(item=>item.nodeId===id)||drag;
  activeItem.element.style.position='relative';
  activeItem.element.style.left=`${rawX}px`;
  activeItem.element.style.top=`${rawY}px`;
  updateCanvasExtent();
  const rawRect=activeItem.element.getBoundingClientRect();
  const excludeIds=(drag.items||[]).map(item=>item.nodeId);
  const resolved=resolveCanvasDragPosition({x:rawX,y:rawY,targetRect:{left:rawRect.left,top:rawRect.top,right:rawRect.right,bottom:rawRect.bottom},candidates:canvasAlignmentCandidates(id,excludeIds),zoom,preferences:canvasAlignmentPreferences});
  drag.x=resolved.x;drag.y=resolved.y;
  const deltaX=drag.x-activeItem.startLeft,deltaY=drag.y-activeItem.startTop;
  for(const item of drag.items||[drag]){
    item.x=item.startLeft+deltaX;item.y=item.startTop+deltaY;
    item.element.style.position='relative';item.element.style.left=`${item.x}px`;item.element.style.top=`${item.y}px`;item.element.style.cursor='grabbing';
  }
  updateCanvasExtent();
  const finalRect=activeItem.element.getBoundingClientRect();
  const finalGuides=findCanvasAlignment({left:finalRect.left,top:finalRect.top,right:finalRect.right,bottom:finalRect.bottom},canvasAlignmentCandidates(id),{zoom});
  renderCanvasAlignmentGuides(finalGuides);
  event.preventDefault();
  event.stopPropagation();
}
function finishCanvasDrag(id,event,cancelled=false){
  const drag=canvasDrag;
  if(!drag||drag.nodeId!==id||drag.pointerId!==event.pointerId)return;
  canvasDrag=null;
  try{drag.element.releasePointerCapture(event.pointerId)}catch{}
  if(cancelled){for(const item of drag.items||[drag]){item.element.style.position=item.original.position;item.element.style.left=item.original.left;item.element.style.top=item.original.top;item.element.style.cursor=item.original.cursor}}
  if(!cancelled&&drag.moved){
    try{
      const actions=(drag.items||[drag]).filter(item=>Math.abs(item.x-item.startLeft)>.01||Math.abs(item.y-item.startTop)>.01).map(item=>({type:'responsive.set',payload:{nodeId:item.nodeId,device:drag.device,patch:{x:`${item.x}px`,y:`${item.y}px`}}}));
      if(actions.length>1)executeBatch(state,actions,{label:'Kijelölt rétegek mozgatása',atomic:true});
      else if(actions.length===1)execute(state,actions[0]);
      if(actions.length){queueLocalCrashSnapshot();setStatus(`${actions.length} kijelölt réteg mozgatva a piszkozatban — mentés szükséges.`)}
    }catch(error){for(const item of drag.items||[drag]){item.element.style.position=item.original.position;item.element.style.left=item.original.left;item.element.style.top=item.original.top;item.element.style.cursor=item.original.cursor}clearCanvasAlignmentGuides();showError(error);render();return}
  }
  clearCanvasAlignmentGuides();
  render();
}
function beginCanvasResize(id,event,element){
  const current=page(),node=current?getNode(current,id):null;
  if(!current||!node||id===current.rootId||!hasValidCanvasParent(current,node)||isNodeEffectivelyLocked(current,node)||event.button!==0)return;
  if(!prepareSelectionChange()||!element.isConnected){event.preventDefault();event.stopPropagation();return}
  const size=readCanvasResizeSize(element);
  canvasResize={nodeId:id,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,startWidth:size.width,startHeight:size.height,
    width:size.width,height:size.height,ratio:size.height>0?size.width/size.height:null,constraints:readCanvasResizeConstraints(element),
    element,device:state.viewport.device,moved:false,handle:event.currentTarget,original:captureCanvasResizeStyles(element)};
  try{event.currentTarget.setPointerCapture(event.pointerId)}catch{}
  event.preventDefault();event.stopPropagation();
}
function moveCanvasResize(id,event){
  const r=canvasResize;if(!r||r.nodeId!==id||r.pointerId!==event.pointerId)return;
  const dx=(event.clientX-r.startX)/(zoom||1),dy=(event.clientY-r.startY)/(zoom||1);
  if(Math.abs(dx)>2||Math.abs(dy)>2)r.moved=true;if(!r.moved)return;
  const width=r.startWidth+dx,height=r.startHeight+dy,axis=canvasResizeAxis({startWidth:r.startWidth,startHeight:r.startHeight,width,height});
  // Shift temporarily inverts the explicit ratio mode for pointer gestures.
  const ratio=Boolean(event.shiftKey)!==canvasAspectRatioLocked?r.ratio:null;
  const proposal=constrainCanvasResize({width,height,constraints:r.constraints,ratio,axis});
  const measured=applyCanvasResizePreview(r.element,proposal);updateCanvasExtent();
  const rawRect=r.element.getBoundingClientRect();
  const resolved=resolveCanvasResizeSize({...measured,targetRect:{left:rawRect.left,top:rawRect.top,right:rawRect.right,bottom:rawRect.bottom},
    candidates:canvasAlignmentCandidates(id),zoom,preferences:canvasAlignmentPreferences,constraints:r.constraints,ratio,axis});
  const actual=applyCanvasResizePreview(r.element,resolved);r.width=actual.width;r.height=actual.height;updateCanvasExtent();
  const finalRect=r.element.getBoundingClientRect();
  const finalGuides=findCanvasAlignment({left:finalRect.left,top:finalRect.top,right:finalRect.right,bottom:finalRect.bottom},canvasAlignmentCandidates(id),{zoom});
  const visibleGuides={x:resolved.guides.x&&Math.abs(actual.width-resolved.width)<.05?finalGuides.x:null,y:resolved.guides.y&&Math.abs(actual.height-resolved.height)<.05?finalGuides.y:null};
  renderCanvasAlignmentGuides(visibleGuides);event.preventDefault();event.stopPropagation();
}
function finishCanvasResize(id,event,cancelled=false){
  const r=canvasResize;if(!r||r.nodeId!==id||r.pointerId!==event.pointerId)return;canvasResize=null;
  try{r.handle.releasePointerCapture(event.pointerId)}catch{}
  const changed=Math.abs(r.width-r.startWidth)>.01||Math.abs(r.height-r.startHeight)>.01;
  const restoreFocus=document.activeElement===r.handle;
  if(cancelled||!changed)restoreCanvasResizeStyles(r.element,r.original)
  if(!cancelled&&r.moved&&changed){
    try{command('responsive.set',{nodeId:id,device:r.device,patch:canvasResizePatch(r.element,r)},{render:false})}catch(error){showError(error);return}
  }
  clearCanvasAlignmentGuides();render();
  if(restoreFocus)canvas.querySelector(`.canvas-resize-handle[data-node-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
}
function moveCanvasNodeByKeyboard(id,event){
  const direction={ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1}}[event.key];
  if(!direction||event.altKey||event.ctrlKey||event.metaKey)return;
  const current=page(),node=current?.nodes?.[id],element=canvas.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);
  if(!node||!element||id===current.rootId||isNodeEffectivelyLocked(current,node))return;
  event.preventDefault();event.stopPropagation();
  const selectedIds=(state.selection.ids||[]).includes(id)?state.selection.ids:[id],group=selectedIds.length>1,rootIds=group?selectedClipboardRoots(current,selectedIds):[id],step=event.shiftKey?10:1,device=state.viewport.device;
  const items=[];
  for(const selectedId of rootIds){
    const selectedNode=current.nodes[selectedId],selectedElement=canvas.querySelector(`.node[data-node-id="${CSS.escape(selectedId)}"]`);
    if(!selectedNode||selectedId===current.rootId||!selectedElement?.isConnected||!hasValidCanvasParent(current,selectedNode)||isNodeEffectivelyLocked(current,selectedNode)){
      if(group){setStatus('A többes kijelölés egyik rétege nem mozgatható ezen a vásznon; a billentyűzetes mozgatás megszakadt.');return}
      return;
    }
    const computed=getComputedStyle(selectedElement),left=Number.parseFloat(computed.left),top=Number.parseFloat(computed.top);
    items.push({nodeId:selectedId,left:Number.isFinite(left)?left:0,top:Number.isFinite(top)?top:0});
  }
  if(!items.length)return;
  const actions=items.map(item=>({type:'responsive.set',payload:{nodeId:item.nodeId,device,patch:{x:`${item.left+direction.x*step}px`,y:`${item.top+direction.y*step}px`}}}));
  try{
    if(actions.length>1)executeBatch(state,actions,{label:'Kijelölt rétegek mozgatása',atomic:true});
    else if(!command('responsive.set',actions[0].payload,{render:false,typingGroup:`canvas-keyboard-move:${id}:${device}`}))return;
    if(actions.length>1)queueLocalCrashSnapshot();
  }catch(error){showError(error);return}
  render();
  canvas.querySelector(`.canvas-keyboard-move[data-node-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
  setStatus(items.length>1?`Nem mentett módosítás · ${items.length} kijelölt réteg mozgatva.`:`Nem mentett módosítás · ${node.name||node.type} helye: ${items[0].left+direction.x*step}px, ${items[0].top+direction.y*step}px`);
}
function resizeCanvasNodeByKeyboard(id,event){
  const direction={ArrowLeft:{width:-1,height:0},ArrowRight:{width:1,height:0},ArrowUp:{width:0,height:-1},ArrowDown:{width:0,height:1}}[event.key];
  if(!direction||event.altKey||event.ctrlKey||event.metaKey)return;
  const current=page(),node=current?.nodes?.[id],element=canvas.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);
  if(!node||!element||id===current.rootId||!hasValidCanvasParent(current,node)||isNodeEffectivelyLocked(current,node))return;
  event.preventDefault();event.stopPropagation();
  const size=readCanvasResizeSize(element),step=event.shiftKey?10:1,device=state.viewport.device;
  const ratio=canvasAspectRatioLocked&&size.height>0?size.width/size.height:null,axis=direction.width?'width':'height';
  const proposal=constrainCanvasResize({width:size.width+direction.width*step,height:size.height+direction.height*step,
    constraints:readCanvasResizeConstraints(element),ratio,axis});
  const original=captureCanvasResizeStyles(element);
  const actual=applyCanvasResizePreview(element,proposal),patch=canvasResizePatch(element,actual);
  restoreCanvasResizeStyles(element,original);
  if(Math.abs(actual.width-size.width)<=.01&&Math.abs(actual.height-size.height)<=.01)return;
  // Keyboard uses exact 1/10px increments rather than grid snapping; both paths
  // share the authored bounds and the same aspect-ratio policy.
  const saved=command('responsive.set',{nodeId:id,device,patch},{render:false,typingGroup:`canvas-keyboard-resize:${id}:${device}`});
  if(!saved)return;
  render();canvas.querySelector(`.canvas-resize-handle[data-node-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
  setStatus(`Nem mentett módosítás · ${node.name||node.type} méret: ${actual.width} × ${actual.height} px`);
}
function syncTextSurfaces(nodeId,value,source=null){
  const node=page()?.nodes?.[nodeId];if(!node)return;
  const canvasSurface=canvas.querySelector(`.node[data-node-id="${CSS.escape(nodeId)}"] > .node-content`);
  const inspectorSurface=inspector.querySelector(`[data-text-node-id="${CSS.escape(nodeId)}"]`);
  for(const surface of [canvasSurface,inspectorSurface]){
    if(!surface||surface===source)continue;
    if(node.type===NODE_TYPES.RICHTEXT)renderRichTextEditor(surface,value);
    else if(surface instanceof HTMLTextAreaElement)surface.value=value;
    else surface.textContent=value;
  }
  canvasSurface?.parentElement.classList.toggle('richtext-empty',node.type===NODE_TYPES.RICHTEXT&&!canvasSurface.textContent.trim());
  updateCanvasExtent();
}
function commitTextSurface(nodeId,surface,typingGroup){
  const node=page()?.nodes?.[nodeId];if(!node)return false;
  try{
    const value=node.type===NODE_TYPES.RICHTEXT?richTextEditorToDocument(surface):surface instanceof HTMLTextAreaElement?surface.value:surface.innerText;
    const textProperty=getProperty('content.text');
    const saved=command(node.type===NODE_TYPES.RICHTEXT?'richtext.content.set':textProperty.command,
      node.type===NODE_TYPES.RICHTEXT?{nodeId,document:value}:{nodeId,content:value},{render:false,typingGroup});
    if(saved){
      syncTextSurfaces(nodeId,value,surface);
      // A Content fül külön szerkesztett szövege is ugyanazt a szerveroldali
      // kötelezőtartalom-útmutatást frissíti; nincs Inspector újrarender/IME-fókuszvesztés.
      if(node.type!==NODE_TYPES.RICHTEXT)inspector.querySelector('.element-content-controls')?.dispatchEvent(
        new CustomEvent('editor:external-content-updated',{detail:{nodeId,key:'text',value}})
      );
      setStatus(persistenceStatus());syncPublishControls();
    }
    return saved;
  }catch(error){setStatus('A szöveg még nem menthető: '+(error instanceof Error?error.message:String(error)));return false}
}
function applyTextSurfaceStyle(surface,node){
  const canvasNode=canvas.querySelector(`.node[data-node-id="${CSS.escape(node.id)}"]`);
  const computed=canvasNode?getComputedStyle(canvasNode):null;
  for(const key of ['color','fontFamily','fontSize','fontWeight','fontStyle','fontVariantNumeric','fontKerning','fontOpticalSizing','fontVariantCaps','fontVariantLigatures','direction','textAlignLast','lineHeight','letterSpacing','textAlign','textTransform','textDecoration','textDecorationStyle','textDecorationColor','textWrap','overflowWrap','wordBreak','hyphens','wordSpacing','textIndent','textShadow']){
    if(computed?.[key])surface.style[key]=computed[key];
  }
  const background=resolveNodeStyle(node,state.viewport.device).backgroundColor;
  surface.style.backgroundColor=background&&background!=='transparent'?background:'#ffffff';
}
function renderPlainTextEditor(node){
  const property=getProperty('content.text');
  const section=document.createElement('section');section.className='field plain-text-content';
  section.dataset.propertyId=property.id;section.dataset.propertyCommand=property.command;section.dataset.propertyKey=property.key;
  const label=document.createElement('label');label.textContent='Szöveg';label.htmlFor='plain-text-content';
  const editor=document.createElement('textarea');editor.id='plain-text-content';editor.className='plain-text-editor';editor.dataset.textNodeId=node.id;editor.setAttribute('aria-label','Szöveg tartalma');editor.value=node.props?.text??node.props?.content??node.name??'';editor.disabled=isNodeEffectivelyLocked(page(),node);applyTextSurfaceStyle(editor,node);
  const typingGroup=crypto.randomUUID();let composing=false,dirty=false,compositionRevision=0;
  const flush=()=>{if(composing)return false;if(!dirty)return true;const saved=commitTextSurface(node.id,editor,typingGroup);if(saved)dirty=false;return saved};
  flush.dirty=()=>dirty||composing;
  editor.onfocus=()=>{flushRichTextDraft=flush};editor.oninput=event=>{
    dirty=true;flushRichTextDraft=flush;
    if(event.isComposing){composing=true;return}
    // A confirmed non-composing input can be the final replacement after
    // compositionend, or the only final signal on some mobile keyboards.
    composing=false;flush();
  };
  editor.addEventListener('compositionstart',()=>{compositionRevision++;composing=true});
  editor.addEventListener('compositionend',()=>{
    dirty=true;const revision=compositionRevision;
    // A mobile IME may deliver the final input *after* compositionend.
    // Do not mirror or commit an intermediate character before that event.
    requestAnimationFrame(()=>{
      if(revision!==compositionRevision)return;
      composing=false;
      if(editor.isConnected)flush();
    });
  });
  editor.onblur=flush;
  const help=document.createElement('small');help.className='text-sync-hint';help.textContent='Élő kapcsolat a vászonnal. Gépeléskor a piszkozat frissül; a látogatók csak a külön Publikálás után látják.';
  section.append(label,editor,help);return section;
}
function beginRichTextEditing(id){
  const node=page()&&getNode(page(),id);
  if(!prepareSelectionChange()||!['richtext','heading','text','button','link'].includes(node?.type)||isNodeEffectivelyLocked(page(),node))return false;
  setSelection(state,[id],id);
  if(window.innerWidth<=850){
    inlineEditingId=null;
    inspectorTab='content';window.sanciEditor?.setInspectorTab?.(inspectorTab,{notify:false});
    document.querySelectorAll('.inspector-tabs button').forEach((button,index)=>button.classList.toggle('active',index===1));
    if(render()===false)return false;
    window.sanciEditor?.openPanel?.('right');
    requestAnimationFrame(()=>inspector.querySelector('.richtext-editor-surface,.plain-text-editor')?.focus());
    return true;
  }
  inlineEditingId=id;
  inspectorTab='design';window.sanciEditor?.setInspectorTab?.(inspectorTab,{notify:false});
  document.querySelectorAll('.inspector-tabs button').forEach((button,index)=>button.classList.toggle('active',index===0));
  render();
  requestAnimationFrame(()=>{const editor=canvas.querySelector('.node[data-node-id="'+CSS.escape(id)+'"] .richtext-inline-surface,.node[data-node-id="'+CSS.escape(id)+'"] .plain-text-inline-surface');if(!editor)return;editor.focus();const block=editor.querySelector('[data-rich-block]');if(block&&!editor.textContent.trim()){const range=document.createRange();range.selectNodeContents(block);range.collapse(false);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range)}});
}
function captureRichTextBookmark(id,surface){
  const offsets=getSelectionOffsets(surface);if(!offsets)return false;
  richTextBookmark={nodeId:id,range:getRichTextBlockSelection(surface),formatRange:getRichTextFormattingSelection(surface),
    blockIndex:getRichTextActiveBlockIndex(surface),transformSelection:getRichTextBlockTransformSelection(surface),selectionOffsets:{...offsets},tableTarget:getRichTextTableCellTarget(surface),tableCellSelection:getRichTextTableCellSelection(surface),tableInsertBlockIndex:getRichTextTableInsertionTarget(surface),tableModel:getNode(page(),id)?.props?.richText,
    source:surface.classList.contains('richtext-inline-surface')?'canvas':'inspector'};
  return true;
}
function openRichTextFormatting(id,{focusLink=false}={}){
  if(!flushLayerRename()||flushRichTextDraft?.()===false)return;
  const canvasEditor=canvas.querySelector(`.node[data-node-id="${CSS.escape(id)}"] .richtext-inline-surface`);
  if(canvasEditor)captureRichTextBookmark(id,canvasEditor);
  inlineEditingId=window.innerWidth>850?id:null;flushRichTextDraft=null;
  setSelection(state,[id],id);
  inspectorTab='content';window.sanciEditor?.setInspectorTab?.(inspectorTab,{notify:false});
  document.querySelectorAll('.inspector-tabs button').forEach((button,index)=>button.classList.toggle('active',index===1));
  render();window.sanciEditor?.openPanel?.('right');
  // A toolbar action can be followed immediately by the next keystroke. When
  // it started on the Canvas, restore that selection synchronously after the
  // render instead of waiting for the Inspector's next animation frame. Link
  // mode intentionally focuses its URL input below.
  if(!focusLink&&richTextBookmark?.nodeId===id&&richTextBookmark.source==='canvas'&&richTextBookmark.selectionOffsets){
    const restoredCanvas=canvas.querySelector(`.node[data-node-id="${CSS.escape(id)}"] .richtext-inline-surface`);
    if(restoredCanvas){
      restoredCanvas.focus({preventScroll:true});
      if(!restoreRichTextTableCellSelection(restoredCanvas,richTextBookmark.tableCellSelection))restoreSelectionOffsets(restoredCanvas,richTextBookmark.selectionOffsets);
      if(richTextBookmark.selectionOffsets.collapsed&&richTextBookmark.tableTarget&&JSON.stringify(getRichTextTableCellTarget(restoredCanvas))!==JSON.stringify(richTextBookmark.tableTarget))restoreRichTextTableCellTarget(restoredCanvas,richTextBookmark.tableTarget);
    }
  }
  requestAnimationFrame(()=>{
    const editor=inspector.querySelector('.richtext-editor-surface');if(!editor)return;
    if(focusLink)editor.closest('.richtext-editor')?.querySelector('.richtext-link-controls input')?.focus({preventScroll:true});
  });
}
const structureValue=value=>{if(typeof value!=='string'&&typeof value!=='number')return '–';const text=String(value).replace(/[\u0000-\u001f\u007f]/g,' ').trim();return text?text.slice(0,22):'0'};
function renderNode(currentPage,id,managed=false,comparison=null,localView=null){const local=Boolean(localView),renderDoc=localView?.document??document,physicalDevice=localView?.device??state.viewport.device;const node=getNode(currentPage,id);if(!node)return null;managed=managed||isRenderManagedLayout(node,currentPage)||isAuthoredContent(node);const el=renderDoc.createElement('div');el.className=`node ${!local&&state.selection.ids.includes(id)?'selected':''}`;el.classList.toggle('managed-layout',managed);el.dataset.nodeId=id;el.dataset.device=physicalDevice;el.dataset.motionAuthoring='1';for(const [key,value] of Object.entries(containerResponsiveAttributes(node)))el.setAttribute(key,value);if(node.type==='heading'){el.dataset.publicHeading=isAuthoredContent(node)?contentTag(node):'h'+(Number.isInteger(node.props?.level)&&node.props.level>=1&&node.props.level<=6?node.props.level:2);if(!isAuthoredContent(node))el.dataset.publicLegacyHeading='1'}if(node.type==='text'&&!managed)el.dataset.publicLegacyText='1';if(node.type==='section'&&!managed)el.dataset.publicFallbackSection='1';const visibility=getNodeVisibilityState(currentPage,id,physicalDevice);if(node.type!=='root'&&!visibility.effectiveVisible){el.classList.add(visibility.ownVisible?'visibility-hidden-parent':'visibility-hidden-own');el.dataset.visibility='hidden';}if(isAuthoredContent(node)){el.classList.add('creator-node');el.dataset.contentType=node.type;if(node.type==='button'&&node.props?.disabled===true)el.dataset.previewNativeDisabled='1';if(['accordion','dropdown'].includes(node.type)){const props=node.props||{};el.dataset.detailsBehavior=`${props.singleOpen===true?'exclusive':'multiple'}:${props.openFirst===true?'open':'closed'}`}}if(node.metadata?.stateVersion===1){el.classList.add('creator-state-enabled');if(!local&&state.selection.primaryId===id&&statePreview!=='none'&&listNodeStates(node).includes(statePreview))el.dataset.editorState=statePreview;el.tabIndex=0}for(const [key,value] of Object.entries(contentAttributes(node)))if(!['href','target','rel','type','disabled'].includes(key))el.setAttribute(key,value);const resolvedStyle=applyNodeStyle(el,node,physicalDevice,{viewportWidth:sizes[physicalDevice],viewportHeight:canvasViewportView(physicalDevice).height,rootMinHeight:currentPage.metadata?.sanciEditorialVersion===1?320:400});const css=el.style,display=css.display==='grid'?'grid':css.display==='flex'||css.display==='inline-flex'?'flex':'block',position=['static','relative','absolute','fixed','sticky'].includes(css.position)?css.position:'static';if(node.type==='root')el.dataset.xrayRoot='true';const margins=[css.marginTop,css.marginRight,css.marginBottom,css.marginLeft].map(structureValue).join('/'),paddings=[css.paddingTop,css.paddingRight,css.paddingBottom,css.paddingLeft].map(structureValue).join('/'),gap=structureValue(css.gap||css.rowGap||css.columnGap);el.dataset.xrayLayout=display;el.dataset.xrayPosition=position;el.dataset.xrayState=!visibility.effectiveVisible?'hidden':isNodeEffectivelyLocked(currentPage,node)?'locked':'normal';el.dataset.xrayBaseLabel=`${String(node.type||'elem').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,24)} · ${display}/${position} · M ${margins} · P ${paddings} · G ${gap}${el.dataset.xrayState==='hidden'?' · Rejtett':el.dataset.xrayState==='locked'?' · Zárolt':''}`.slice(0,150);el.dataset.xrayLabel=el.dataset.xrayBaseLabel;if(resolveMotionKeyframes(node,physicalDevice).timeline)el.dataset.motionKeyframes='1';const motionTrigger=motionTriggerForStyle(resolvedStyle);if(motionTrigger)el.dataset.motionTrigger=motionTrigger;
 const validHex=value=>typeof value==='string'&&/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value)?value:'';
 for(const [value,klass,variable] of [
  [node.states?.hover?.backgroundColor,'visual-hover-bg','--sanci-hover-bg'],
  [node.states?.hover?.color,'visual-hover-text','--sanci-hover-color'],
  [node.states?.focus?.outlineColor,'visual-focus-outline','--sanci-focus-outline']
 ]){const color=validHex(value);if(color){el.classList.add(klass);el.style.setProperty(variable,color)}}
 const head=renderDoc.createElement('div');head.className='node-head';const headName=renderDoc.createElement('span');headName.textContent=node.name||node.type;const headType=renderDoc.createElement('small');headType.textContent=node.type;head.append(headName,headType);if(node.type!=='root'&&!visibility.effectiveVisible){const note=renderDoc.createElement('span');note.className='node-visibility-indicator';note.textContent=visibility.ownVisible?'Szülő miatt rejtve':'Rejtve';note.title='Ez az elem ebben a nézetben nem jelenik meg a publikus oldalon.';head.append(note)}if(!local&&state.selection.primaryId===id&&id!==currentPage.rootId&&!isNodeEffectivelyLocked(currentPage,node)){const move=renderDoc.createElement('button');move.type='button';move.className='canvas-keyboard-move';move.dataset.nodeId=id;move.textContent='Mozgatás';move.setAttribute('aria-label',`${node.name||node.type} elem mozgatása`);move.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown');move.setAttribute('aria-description','Egérrel vagy érintéssel húzd a Mozgatás fogantyút. A nyilak 1 képponttal, a Shift és nyíl 10 képponttal mozgat. Ctrl+Z visszavon, Ctrl+Shift+Z újra végrehajt.');move.title='Húzd az elemet · nyilak: 1 képpont · Shift + nyíl: 10 képpont · Ctrl+Z: visszavonás';move.onpointerdown=event=>{event.stopPropagation();beginCanvasDrag(id,event,el,{moveHandle:true})};move.onclick=event=>event.stopPropagation();move.onkeydown=event=>moveCanvasNodeByKeyboard(id,event);head.append(move)}if(!local)el.append(head);
  if(node.type===NODE_TYPES.CODE&&node.metadata?.codeSnippetVersion===1){
    const host=renderDoc.createElement('div');host.className='node-content code-preview';
    host.innerHTML=renderCodeSnippet(node.props?.codeSnippet??defaultCodeSnippet());
    host.inert=true; // Preview cannot manipulate clipboard or steal Editor focus.
    el.append(host);
  }else if(node.type===NODE_TYPES.EMBED&&node.metadata?.embedContentVersion===1){
    const host=renderDoc.createElement('div');host.className='node-content embed-preview';
    host.innerHTML=renderEmbedHtml(node.props?.embedContent??defaultEmbedContent());
    host.inert=true; // No third-party requests or keyboard traps inside Editor canvas.
    el.append(host);
  }else if(node.type===NODE_TYPES.SOCIAL&&node.metadata?.socialLinksVersion===1){
    const host=renderDoc.createElement('div');host.className='node-content social-preview';
    host.innerHTML=renderSocialLinksHtml(node.props?.socialLinks??defaultSocialLinks());
    host.inert=true; // Links on the Editor canvas never navigate away or steal focus.
    el.append(host);
  }else if(node.type===NODE_TYPES.COUNTDOWN&&node.metadata?.countdownVersion===1){
    const host=renderDoc.createElement('div');host.className='node-content countdown-preview';
    host.innerHTML=renderCountdownContent(node.props?.countdown??defaultCountdownContent());
    el.append(host);
  }else if(node.type===NODE_TYPES.CARD&&node.metadata?.cardContentVersion===1){
    const model={...defaultCardContent(),...(node.props?.cardContent||{})};
    const body=renderDoc.createElement('div');body.className='node-content card-preview';
    body.style.cssText='box-sizing:border-box;max-width:100%;min-width:0;padding:16px;border-radius:12px;border:1px solid #64748b;background:rgba(127,127,127,.09)';
    if(model.variant==='outline')body.style.background='transparent';
    if(model.variant==='glass')body.style.background='rgba(255,255,255,.15)';
    const url=cardImageSrc(model,{editor:true});
    if(url){
      const image=renderDoc.createElement('img');image.src=url;image.alt=String(model.imageAlt||'');
      image.style.cssText='display:block;width:100%;max-height:250px;object-fit:cover;margin-bottom:12px;border-radius:8px';
      body.append(image);
    }
    const title=renderDoc.createElement('strong');title.className='card-preview-title';title.textContent=String(model.title||'Kártya címe');body.append(title);
    if(model.description){const description=renderDoc.createElement('p');description.textContent=String(model.description);description.style.whiteSpace='pre-wrap';body.append(description)}
    if(model.actionLabel){const button=renderDoc.createElement('span');button.textContent=String(model.actionLabel);button.className='card-preview-action';button.style.cssText='display:inline-flex;margin-top:8px;padding:8px 12px;border-radius:6px;background:#e2e8f0;color:#111827';body.append(button)}
    el.append(body);
  }else if(node.type===NODE_TYPES.DIVIDER&&isAuthoredContent(node)){
    const line=renderDoc.createElement('div');line.className='node-content divider-preview';line.style.cssText='pointer-events:none;width:100%;';
    line.innerHTML=authoredNodeHtml(node,{device:physicalDevice,editor:true});el.append(line);
  }else if(node.type===NODE_TYPES.DIVIDER&&node.metadata?.decorativeVersion===1){
    const config=normalizeDividerStyle(node.props?.decoration);
    const line=renderDoc.createElement('div');line.className='node-content divider-preview';
    line.style.cssText='box-sizing:border-box;width:100%;min-height:0;border:0;';
    const shape=dividerShapeHtml(config);if(shape)line.innerHTML=shape;else line.style.borderTop=`${config.thickness}px ${config.lineStyle} ${config.color}`;
    line.style.pointerEvents='none';el.append(line);
  }else if(node.type===NODE_TYPES.SPACER&&node.metadata?.spacerVersion===1){
    const label=renderDoc.createElement('small');label.className='node-content spacer-preview';
    label.textContent='Üres tér · a Méret panelen vagy itt módosítható';
    label.style.cssText='pointer-events:none;position:absolute;left:8px;top:6px;opacity:.5;font-size:11px;';
    el.append(label);
  }else if(node.type===NODE_TYPES.RICHTEXT){
    const c=renderDoc.createElement('div');c.className='node-content richtext-content';
    renderRichTextEditor(c,node.props?.richText);
    const empty=!c.textContent.trim();
    el.classList.toggle('richtext-empty',empty);
    if(!local&&inlineEditingId===id&&!isNodeEffectivelyLocked(currentPage,node)){
      c.classList.add('richtext-inline-surface');c.contentEditable='true';c.spellcheck=true;
      c.setAttribute('role','textbox');c.setAttribute('aria-label','Rich Text közvetlen szerkesztése');c.setAttribute('aria-multiline','true');
      let dirty=false,composing=false,compositionRevision=0;
      const pasteMode=createRichTextPasteMode();
      const typingGroup=crypto.randomUUID();
      const save=(group=typingGroup)=>{
        if(composing){setStatus('Fejezd be az aktuális szövegbevitelt.');return false}
        if(!dirty)return true;
        const saved=commitTextSurface(id,c,group);if(saved)dirty=false;return saved;
      };
      save.dirty=()=>dirty||composing;
      flushRichTextDraft=save;
      c.onfocus=()=>{flushRichTextDraft=save};
      c.addEventListener('beforeinput',event=>{if(event.cancelable&&/^(?:delete|insert)/.test(event.inputType)&&crossesRichTextTableBoundary(c)){event.preventDefault();setStatus('Több táblázatcellát érintő szerkesztéshez használd a táblázatműveleteket.')}});
      c.oninput=event=>{dirty=true;flushRichTextDraft=save;richTextBookmark=null;if(event.isComposing)composing=true;if(!composing)save(event.inputType==='insertFromPaste'?null:typingGroup);el.classList.toggle('richtext-empty',!c.textContent.trim())};
      c.addEventListener('compositionstart',()=>{compositionRevision++;composing=true});
      c.addEventListener('compositionend',()=>{
        dirty=true;const revision=compositionRevision;
        // Some mobile IMEs dispatch their final input AFTER compositionend.
        // Keep the composition guard until the next paint so that neither
        // intermediate text nor a stale earlier composition is committed.
        requestAnimationFrame(()=>{
          if(revision!==compositionRevision)return;
          composing=false;
          if(c.isConnected&&inlineEditingId===id)save();
        });
      });
      c.onkeydown=event=>{
        if(pasteMode.handleKeydown(event))return;
        if(event.key==='Tab'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.isComposing&&!composing&&navigateRichTextTableCell(c,event.shiftKey?-1:1)){event.preventDefault();event.stopPropagation();captureRichTextBookmark(id,c);return;}
        if(!(event.ctrlKey||event.metaKey)||event.altKey)return;
        const key=event.key.toLowerCase();
        if(key==='k'){
          event.preventDefault();openRichTextFormatting(id,{focusLink:true});return;
        }
        const mark={b:'bold',i:'italic',u:'underline'}[key];
        if(!mark)return;
        event.preventDefault();
        if(composing){setStatus('Fejezd be a szövegbevitelt a formázás előtt.');return}
        // Canvas and Inspector use the same structured Rich Text commands;
        // never rely on execCommand or a second, browser-only formatting state.
        const range=getRichTextFormattingSelection(c),offsets=getSelectionOffsets(c);
        if(!range||!offsets||offsets.collapsed){
          setStatus('Előbb jelölj ki egy szövegrészt a formázáshoz.');return;
        }
        try{
          const next=updateRichTextInlineMark(richTextEditorToDocument(c),range,mark);
          if(!command('richtext.content.set',{nodeId:id,document:next},{render:false}))return;
          dirty=false;richTextBookmark=null;
          renderRichTextEditor(c,next);
          syncTextSurfaces(id,next,c);
          c.focus({preventScroll:true});
          if(!restoreSelectionOffsets(c,offsets))restoreRichTextFormattingSelection(c,range);
          setStatus(persistenceStatus());syncPublishControls();
        }catch(error){setStatus(error instanceof Error?error.message:String(error))}
      };
      c.onpaste=event=>{event.preventDefault();const plainText=pasteMode.consume();if(composing||isNodeEffectivelyLocked(page(),getNode(page(),id)||node)){setStatus('Fejezd be a szövegbevitelt, vagy oldd fel a zárolást.');return}try{const imported=normalizeRichText(importRichTextClipboard({html:event.clipboardData?.getData('text/html')||'',text:event.clipboardData?.getData('text/plain')||'',plainText}));if(!pasteRichTextDocument(c,imported))throw new Error('A beillesztés helyét nem sikerült meghatározni.');c.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertFromPaste'}));if(plainText)setStatus('Formázás nélküli szöveg beillesztve.')}catch(error){setStatus(error.message)}};
      c.onblur=()=>{pasteMode.clearShortcut();if(inlineEditingId===id)save()};
      c.onpointerdown=e=>e.stopPropagation();c.onclick=e=>e.stopPropagation();
      c.ondblclick=e=>e.stopPropagation();
    }
    el.append(c);
    if(!local&&inlineEditingId!==id&&!isNodeEffectivelyLocked(currentPage,node)){
      const edit=renderDoc.createElement('button');edit.type='button';edit.className='canvas-edit-richtext';
      edit.textContent=empty?'Írj ide… · Tartalom szerkesztése':'Tartalom szerkesztése';
      edit.setAttribute('aria-label','Tartalom szerkesztése');
      edit.onpointerdown=e=>e.stopPropagation();edit.onclick=e=>{e.stopPropagation();beginRichTextEditing(id)};
      el.append(edit);
    }else if(!local&&!isNodeEffectivelyLocked(currentPage,node)){
      const format=renderDoc.createElement('button');format.type='button';format.className='canvas-edit-richtext canvas-format-richtext';
      format.textContent='Formázás és linkek';
      format.onpointerdown=e=>{e.preventDefault();e.stopPropagation()};format.onclick=e=>{e.stopPropagation();openRichTextFormatting(id)};
      el.append(format);
    }
    el.ondblclick=e=>{e.stopPropagation();beginRichTextEditing(id)};
  }else if([NODE_TYPES.BADGE,NODE_TYPES.QUOTE,NODE_TYPES.ICON].includes(node.type)&&!isAuthoredContent(node)){
   const c=renderDoc.createElement('div');c.className='node-content basic-element-preview';
   if(node.type===NODE_TYPES.ICON){const icon=iconById(node.props?.icon),assetId=node.props?.iconAssetId;c.classList.add('visual-icon');c.setAttribute('role','img');c.setAttribute('aria-label',node.props?.label||icon.label);if(typeof assetId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId)){const image=renderDoc.createElement('img');image.className='visual-custom-icon';image.src=(creatorScope?creatorScope+'/media':'/api/admin/media')+'?id='+encodeURIComponent(assetId);image.alt='';image.setAttribute('aria-hidden','true');image.decoding='async';c.append(image)}else c.textContent=icon.glyph;}
   else if(node.type===NODE_TYPES.BADGE){c.textContent=node.props?.text||'Címke';c.classList.add('visual-badge');}
   else{const q=renderDoc.createElement('blockquote');q.className='visual-quote';const p=renderDoc.createElement('p');p.textContent=node.props?.text||'';q.append(p);if(node.props?.attribution){const cite=renderDoc.createElement('cite');cite.textContent=node.props.attribution;q.append(cite)}c.append(q)}
   el.append(c);
 }else if(node.type===NODE_TYPES.SCHEDULE){if(authoredScheduleForeground(currentPage,node,physicalDevice))el.dataset.scheduleAuthoredForeground='1';if(authoredScheduleSurface(node,physicalDevice))el.dataset.scheduleAuthoredSurface='1';if(['upcoming','all'].includes(normalizeScheduleConfig(node.props?.schedule).mode)||comparison&&normalizeScheduleConfig(node.props?.schedule).mode==='next')el.dataset.publicScheduleList='1';const c=renderDoc.createElement('div');c.className='node-content schedule-preview-host';if(local){c.classList.add('local-preview-paused');c.textContent='Élő adásrend · helyi vizuális előnézetben szünetel'}else if(comparison){if(visibility.effectiveVisible)renderVisitorSchedule(c,el,node,comparison.get(id))}else renderSchedulePreview(c,node.props?.schedule,{scopeKey:JSON.stringify([state?.document?.siteId||location.origin,currentPage.id,node.id]),allowSource:visibility.effectiveVisible,fetchImpl:editorScheduleFetch,creatorScope});el.append(c)}else if([NODE_TYPES.IMAGE,NODE_TYPES.VIDEO,NODE_TYPES.AUDIO].includes(node.type)&&!isAuthoredContent(node)){
    const src=node.type===NODE_TYPES.IMAGE?legacyImageSource(node.props,{editor:true}):legacyPlayableSource(node.props,{editor:true});const c=renderDoc.createElement('div');c.className='node-content media-preview';
    if(src){
      let media=renderDoc.createElement(node.type===NODE_TYPES.IMAGE?'img':node.type===NODE_TYPES.VIDEO?'video':'audio');
      media.src=src;media.style.maxWidth='100%';media.style.width='100%';
      if(node.type===NODE_TYPES.IMAGE){
        const cfg=legacyImagePresentation(node.props,{device:physicalDevice});
        const image=media,variants=legacyResponsiveImageSources(node.props,{editor:true}),candidates=responsiveImageCandidates(node.props,{editor:true});
        if(candidates.length){image.srcset=candidates.map(candidate=>`${candidate.src} ${candidate.width}w`).join(', ');image.sizes=['100vw','(max-width: 640px) 100vw, 50vw','(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw'].includes(node.props?.sizes)?node.props.sizes:'100vw'}
        if(variants.length){const picture=renderDoc.createElement('picture');for(const variant of variants){const source=renderDoc.createElement('source');source.media=variant.media;source.srcset=variant.src;source.dataset.responsiveDevice=variant.device;picture.append(source)}picture.append(image);media=picture;media.style.maxWidth='100%';media.style.width='100%'}
        image.alt=cfg.alt;image.style.objectFit=cfg.fit;image.style.objectPosition=cfg.objectPosition;
        image.style.aspectRatio=cfg.ratio;image.loading=cfg.loading;
        if(cfg.decorative)image.setAttribute('role','presentation');
        const caption=legacyImageCaption(node.props);
        if(caption){
          const figure=renderDoc.createElement('figure');figure.className='legacy-image-figure';
          const text=renderDoc.createElement('figcaption');text.textContent=caption;
          figure.append(media,text);c.append(figure);
        }else c.append(media);
      }
      else{
        const cfg=legacyPlaybackSettings(node.props,{video:node.type===NODE_TYPES.VIDEO,editor:true,reducedMotion:prefersReducedMotion()});
        media.controls=cfg.controls;media.loop=cfg.loop;media.muted=cfg.muted;
        if(node.type===NODE_TYPES.VIDEO&&node.props?.autoplay===true&&node.props?.muted===true){media.dataset.reducedMotionAutoplay='true';media.dataset.reducedMotionControls=node.props.controls!==false?'true':'false'}
        media.autoplay=false;media.preload=node.type===NODE_TYPES.VIDEO?'metadata':'none';
        if(node.type===NODE_TYPES.VIDEO){
          media.playsInline=true;if(cfg.poster)media.poster=cfg.poster;
        }
        if(node.type===NODE_TYPES.VIDEO||node.type===NODE_TYPES.AUDIO){
          const captionsId=node.props?.captionsAssetId,captionsLanguage=node.props?.captionsLanguage;
          if(typeof captionsId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(captionsId)&&typeof captionsLanguage==='string'&&/^(?=.{2,35}$)[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(captionsLanguage)){
            const track=renderDoc.createElement('track');track.kind='captions';track.src=legacyPlayableSource({assetId:captionsId},{editor:true});track.srclang=captionsLanguage;track.label=`${node.type===NODE_TYPES.AUDIO?'Átirat':'Felirat'} (${captionsLanguage})`;track.default=true;media.append(track);
          }
        }
        media.addEventListener('pointerdown',event=>event.stopPropagation());
      }
      if(node.type!==NODE_TYPES.IMAGE)c.append(media);
    }else{const placeholder=renderDoc.createElement('small');placeholder.textContent='Adj meg egy média URL-t a Tartalom panelen.';c.append(placeholder);}
    el.append(c);
   }else if(isStructuredType(node.type)&&!isAuthoredContent(node)){
    const c=renderDoc.createElement('div');c.className='node-content structured-preview';
    c.innerHTML=renderElementContent(node.type,node.props?.contentModel??createElementContent(node.type),node.id,{ariaLabel:node.props?.ariaLabel,singleOpen:node.props?.singleOpen,openFirst:node.props?.openFirst});
    for(const eventName of ['pointerdown','click','dblclick'])c.addEventListener(eventName,event=>{if(event.target.closest('button,summary,dialog'))event.stopPropagation()});
    el.append(c);if(!local)activateStructuredContent(c);
  }else if([NODE_TYPES.HEADING,NODE_TYPES.TEXT,NODE_TYPES.BUTTON,NODE_TYPES.LINK].includes(node.type)){
    const c=renderDoc.createElement('div');c.className='node-content plain-text-content-surface';c.textContent=node.props?.text??node.props?.content??node.name;
    if(!local&&inlineEditingId===id&&!isNodeEffectivelyLocked(currentPage,node)){
      c.classList.add('plain-text-inline-surface');c.contentEditable='plaintext-only';c.setAttribute('role','textbox');c.setAttribute('aria-label','Szöveg közvetlen szerkesztése');
      const typingGroup=crypto.randomUUID();let composing=false,dirty=false,compositionRevision=0;
      const flush=()=>{if(composing)return false;if(!dirty)return true;const saved=commitTextSurface(id,c,typingGroup);if(saved)dirty=false;return saved};
      flush.dirty=()=>dirty||composing;
      c.onfocus=()=>{flushRichTextDraft=flush};c.oninput=event=>{
        dirty=true;flushRichTextDraft=flush;
        if(event.isComposing){composing=true;return}
        composing=false;flush();
      };c.onblur=flush;
      c.addEventListener('compositionstart',()=>{compositionRevision++;composing=true});
      c.addEventListener('compositionend',()=>{
        dirty=true;const revision=compositionRevision;
        requestAnimationFrame(()=>{
          if(revision!==compositionRevision)return;
          composing=false;
          if(c.isConnected&&inlineEditingId===id)flush();
        });
      });
      for(const type of ['pointerdown','click','dblclick'])c.addEventListener(type,event=>event.stopPropagation());
    }else if(!local&&!isNodeEffectivelyLocked(currentPage,node)){
      const edit=renderDoc.createElement('button');edit.type='button';edit.className='canvas-edit-text';edit.textContent='Szöveg szerkesztése';edit.setAttribute('aria-label','Szöveg szerkesztése');edit.onpointerdown=event=>event.stopPropagation();edit.onclick=event=>{event.stopPropagation();beginRichTextEditing(id)};el.append(edit);
    }
    if(!c.hasAttribute('contenteditable'))for(const [property,value] of Object.entries(textPresentationStyle(node,resolvedStyle)))c.style.setProperty(property.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase()),value);
    el.ondblclick=event=>{event.stopPropagation();beginRichTextEditing(id)};el.append(c);
  }
  if(isAuthoredContent(node)&&!['code','embed','social','countdown','card','divider','spacer','richtext','heading','text','button','link'].includes(node.type)){
    // Structural authored containers (stack, grid, section, …) render their
    // children directly below. Their authored markup is empty in Canvas, so
    // adding a blank host would become an extra Flex/Grid item and create a
    // phantom gap that does not exist on the published page.
    const visitorForm=Boolean(comparison&&node.type==='form');
    const visitorSearch=Boolean(comparison&&node.type==='search');
    const formPreview=!visitorForm&&boundForm(node)?featureScope().previews.get(boundForm(node)):null;
    const markup=visitorForm||visitorSearch?authoredNodeHtml(node,{device:physicalDevice,editor:false,preview:true,pageId:currentPage.id,reducedMotion:prefersReducedMotion()}):authoredNodeHtml(node,{device:physicalDevice,editor:true,reducedMotion:prefersReducedMotion(),formPreviewDefinition:formPreview?.definition,formPreviewStatus:formPreview?.status,formCheckedPreview:!local&&!comparison&&state.selection.primaryId===id&&statePreview==='checked'&&listNodeStates(node).includes('checked')});
    if(markup){
      const host=renderDoc.createElement('div');host.className='node-content creator-content-host';host.innerHTML=markup;if(visitorSearch){host.inert=true;const search=host.querySelector('.creator-page-search');if(search)search.dataset.searchEditor='1';}if(visitorForm){for(const mount of host.querySelectorAll('[data-public-form-id][data-public-page-id]')){const note=renderDoc.createElement('p');note.setAttribute('role','note');note.textContent='Az űrlap beküldése előnézetben ki van kapcsolva.';mount.replaceChildren(note)}}if(!local)initContentInteractions(host);
      host.addEventListener('click',event=>{if(event.target.closest('a'))event.preventDefault()});
      host.addEventListener('pointerdown',event=>{if(event.target.closest('button,summary,video,audio'))event.stopPropagation()});el.append(host);
    }
  }
  // Authored Accordion and Dropdown children belong to the first disclosure panel. Tooltip children remain outside the tooltip role so interactive descendants are accessible.
  const childTarget=['accordion','dropdown'].includes(node.type)&&isAuthoredContent(node)?el.querySelector(':scope > .creator-content-host > .creator-accordion > details > div')||el:el;
  for(const child of getChildren(currentPage,id)){const x=renderNode(currentPage,child.id,managed,comparison,localView);if(x)childTarget.append(x)}if(local)return el;if(!local&&state.selection.primaryId===id&&id!==currentPage.rootId&&!isNodeEffectivelyLocked(currentPage,node)){const handle=renderDoc.createElement('button');handle.type='button';handle.className='canvas-resize-handle';handle.dataset.nodeId=id;const inverseZoom=1/(zoom||1);for(const property of ['width','height','minWidth','minHeight'])handle.style[property]=`${26*inverseZoom}px`;handle.style.right=`${-13*inverseZoom}px`;handle.style.bottom=`${-13*inverseZoom}px`;handle.setAttribute('aria-label',`${node.name||node.type} elem átméretezése`);handle.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown');handle.setAttribute('aria-description','Balra és jobbra a szélesség, fel és le a magasság módosul; Shift+nyíl 10 képpont. Alapértelmezett minimum 24 képpont; az Inspector mérethatárai elsőbbséget élveznek. Az oldalarány az Igazítás menüben zárolható; húzáskor a Shift megfordítja a zárolást. Ctrl+Z visszavon, Ctrl+Shift+Z újra végrehajt.');handle.title='Nyilak: 1 px · Shift+nyíl: 10 px · oldalarány: Igazítás menü';handle.onkeydown=e=>resizeCanvasNodeByKeyboard(id,e);handle.onpointerdown=e=>beginCanvasResize(id,e,el);handle.onpointermove=e=>moveCanvasResize(id,e);handle.onpointerup=e=>finishCanvasResize(id,e);handle.onpointercancel=e=>finishCanvasResize(id,e,true);handle.onlostpointercapture=e=>finishCanvasResize(id,e,true);el.append(handle)}el.onpointerdown=e=>{if(inlineEditingId===id)return;if(e.pointerType==='touch'){e.stopPropagation();handleMobilePointerDown(id,e);return}beginCanvasDrag(id,e,el)};el.onpointermove=e=>{if(canvasResize?.nodeId===id){moveCanvasResize(id,e);return}if(e.pointerType==='touch'&&!(canvasDrag?.nodeId===id&&canvasDrag.pointerId===e.pointerId))handleMobilePointerMove(e);else moveCanvasDrag(id,e)};el.onpointerup=e=>{if(canvasResize?.nodeId===id){finishCanvasResize(id,e);return}if(e.pointerType==='touch'&&!(canvasDrag?.nodeId===id&&canvasDrag.pointerId===e.pointerId)){e.stopPropagation();handleMobilePointerUp(id,e);return}finishCanvasDrag(id,e)};el.onpointercancel=e=>{if(canvasResize?.nodeId===id){finishCanvasResize(id,e,true);return}if(e.pointerType==='touch'&&!(canvasDrag?.nodeId===id&&canvasDrag.pointerId===e.pointerId))handleMobilePointerCancel(e);else finishCanvasDrag(id,e,true)};el.onlostpointercapture=e=>{if(canvasDrag?.nodeId===id&&canvasDrag.pointerId===e.pointerId)finishCanvasDrag(id,e,true)};el.onclick=e=>{e.stopPropagation();if(isAuthoredContent(node)&&e.target.closest('.creator-content-host')&&e.target.closest('button,summary,video,audio'))return;if(inlineEditingId===id)return;if(mobileTouch.active&&mobileTouch.suppressClick){mobileTouch.suppressClick=false;return}selectNodeInteraction(id,e)};return el}

function removeStructureGapOverlay(target){target?.querySelector(':scope > .structure-gap-overlay')?.remove()}
function renderStructureGapOverlay(target,nodes){
  removeStructureGapOverlay(target);
  const pageRect=target.getBoundingClientRect(),scale=zoom;
  if(!Number.isFinite(scale)||scale<=0||pageRect.width<=0||pageRect.height<=0)return 0;
  const overlay=document.createElement('div');overlay.className='structure-gap-overlay';overlay.setAttribute('aria-hidden','true');
  const cssGap=value=>/^\d+(?:\.\d+)?px$/.test(value)?Number.parseFloat(value):0;
  let count=0;
  for(const node of nodes){
    delete node.dataset.xrayGapCount;
    if(count>=100)continue;
    const style=getComputedStyle(node);
    if(!['flex','inline-flex','grid','inline-grid'].includes(style.display)||style.transform!=='none'||style.rotate!=='none'||style.scale!=='none')continue;
    const columnGap=cssGap(style.columnGap),rowGap=cssGap(style.rowGap);
    if(!columnGap&&!rowGap)continue;
    const children=[...node.children].filter(child=>{
      if(!child.classList.contains('node')||child.dataset.xrayState==='hidden')return false;
      const childStyle=getComputedStyle(child);
      return !['absolute','fixed'].includes(childStyle.position)&&childStyle.display!=='none'&&childStyle.visibility!=='hidden'&&childStyle.transform==='none'&&childStyle.rotate==='none'&&childStyle.scale==='none';
    });
    const bands=findStructureGapBands(children.map(child=>child.getBoundingClientRect()),{columnGap,rowGap,scale,limit:100-count});
    let nodeCount=0;
    for(const band of bands){
      const left=Math.max(pageRect.left,band.left),top=Math.max(pageRect.top,band.top);
      const right=Math.min(pageRect.right,band.left+band.width),bottom=Math.min(pageRect.bottom,band.top+band.height);
      if(right<=left||bottom<=top)continue;
      const mark=document.createElement('span');mark.className='structure-gap-band';mark.dataset.axis=band.axis;
      Object.assign(mark.style,{left:(left-pageRect.left)/scale+'px',top:(top-pageRect.top)/scale+'px',width:(right-left)/scale+'px',height:(bottom-top)/scale+'px'});
      overlay.append(mark);nodeCount++;count++;
    }
    if(nodeCount)node.dataset.xrayGapCount=String(nodeCount);
  }
  if(count)target.append(overlay);
  return count;
}

let structureDiagnosticsFrame=0,pendingStructureDiagnosticsTarget=null;
function clearStructureDiagnostics(target=canvas.querySelector('.page-canvas')){
 removeStructureGapOverlay(target);
 for(const node of target?.querySelectorAll('.node')||[]){
  delete node.dataset.xrayGapCount;delete node.dataset.xrayOverflow;delete node.dataset.xrayBoundaryOverflow;
  delete node.dataset.xrayStackingContext;delete node.dataset.xrayStackingReason;
  node.dataset.xrayLabel=node.dataset.xrayBaseLabel||'';
 }
 const status=$('#structureModeStatus');
 if(status&&canvas.dataset.structureMode!=='xray'){const message='A szerkezetnézet kikapcsolva.';if(status.textContent!==message)status.textContent=message}
}
function scheduleStructureDiagnostics(target=canvas.querySelector('.page-canvas')){
 pendingStructureDiagnosticsTarget=target;if(structureDiagnosticsFrame)return;
 structureDiagnosticsFrame=requestAnimationFrame(()=>{
  structureDiagnosticsFrame=0;const current=pendingStructureDiagnosticsTarget;pendingStructureDiagnosticsTarget=null;
  if(!current?.isConnected||!canvas.contains(current))return;
  if(canvas.dataset.structureMode!=='xray'){clearStructureDiagnostics(current);return}
  removeStructureGapOverlay(current);canvas.dataset.structureMeasuring='true';
  let overflowing=0,boundaryOverflowing=0,stackingContexts=0,gapCount=0;
  try{
   const nodes=[...current.querySelectorAll('.node')];
   for(const node of nodes){
    const parentDisplay=node.parentElement?getComputedStyle(node.parentElement).display:'block';
    const stacking=describeStackingContext(getComputedStyle(node),{isRoot:node.dataset.xrayRoot==='true',isFlexOrGridItem:['grid','flex','inline-grid','inline-flex'].includes(parentDisplay)});
    if(stacking.creates){node.dataset.xrayStackingContext='true';node.dataset.xrayStackingReason=stacking.summary;stackingContexts++}
    else{delete node.dataset.xrayStackingContext;delete node.dataset.xrayStackingReason}
    const baseLabel=node.dataset.xrayBaseLabel||'',stackingLabel=stacking.creates?`${baseLabel} · SC: ${stacking.summary}`:baseLabel;
    const axes=measureStructureOverflow(node),boundaryAxes=node.dataset.xrayRoot==='true'?[]:measureCanvasBoundaryOverflow(node,current);
    if(axes.length){node.dataset.xrayOverflow=axes.join('');overflowing++}else delete node.dataset.xrayOverflow;
    if(boundaryAxes.length){node.dataset.xrayBoundaryOverflow=boundaryAxes.join('');boundaryOverflowing++}else delete node.dataset.xrayBoundaryOverflow;
    const labels=[stackingLabel];if(axes.length)labels.push(`Túlcsordulás ${axes.map(axis=>axis.toUpperCase()).join('+')}`);
    if(boundaryAxes.length)labels.push(`Vászonhatáron túl ${boundaryAxes.map(axis=>axis.toUpperCase()).join('+')}`);
    node.dataset.xrayLabel=labels.join(' · ');
   }
   gapCount=renderStructureGapOverlay(current,nodes);
  }finally{delete canvas.dataset.structureMeasuring}
  const status=$('#structureModeStatus');
  if(status){
   const details=[`${stackingContexts} stacking context`,`${gapCount} mért elemköz`];
   if(overflowing)details.push(`${overflowing} réteg túlcsordul a saját tartalmán belül`);
   if(boundaryOverflowing)details.push(`${boundaryOverflowing} réteg a vászonhatáron túl`);
   else if(!overflowing)details.push('nincs észlelt túlcsordulás');
   const message=`Szerkezetnézet: ${details.join('; ')}. A jelölés az X és Y tengelyt mutatja. A mód csak erre a munkamenetre szól.`;
   if(status.textContent!==message)status.textContent=message;
  }
 });
}

function canvasViewportSession(editor){
 if(!editor||editor.persistence?.accountChanged)return null;
 let session=canvasViewportSessions.get(editor);
 if(!session){session=Object.fromEntries(Object.keys(PREVIEW_HEIGHTS).map(device=>[device,{height:PREVIEW_HEIGHTS[device],fold:false,custom:false}]));canvasViewportSessions.set(editor,session)}
 return session;
}
function canvasViewportView(device=state?.viewport?.device||'desktop'){
 return canvasViewportSession(state)?.[device]??{height:PREVIEW_HEIGHTS[device]??844,fold:false,custom:false};
}
function syncCanvasFoldGuide(target,view){
 let guide=target.querySelector(':scope > .canvas-viewport-fold');
 if(!view.fold){guide?.remove();return}
 if(!guide){guide=document.createElement('div');guide.className='canvas-viewport-fold';guide.setAttribute('aria-hidden','true');const label=document.createElement('span');guide.append(label);target.append(guide)}
 guide.style.top=view.height+'px';guide.dataset.viewportHeight=String(view.height);
 guide.firstElementChild.textContent='Első képernyő vége · '+view.height+' px';
}

function updateCanvasExtent(target=canvas.querySelector('.page-canvas'),viewOverride=null){if(!target)return;let pageRect=target.getBoundingClientRect();const bottoms=[...target.querySelectorAll('.node')].map(node=>node.getBoundingClientRect().bottom-pageRect.top);const view=viewOverride??canvasViewportView(target.dataset.device);target.style.minHeight=`${computeCanvasMinHeight(bottoms,zoom,view.custom||view.fold?Math.max(844,view.height):844,80)}px`;syncCanvasFoldGuide(target,view);pageRect=target.getBoundingClientRect();const nodes=[...target.querySelectorAll('.node')];const extents=measureCanvasWorkspace(nodes.map(node=>{const rect=node.getBoundingClientRect();return {left:rect.left-pageRect.left,right:rect.right-pageRect.left,top:rect.top-pageRect.top,bottom:rect.bottom-pageRect.top}}),target.offsetWidth,target.offsetHeight,zoom);target.style.left=`${extents.left}px`;target.style.top=`${extents.top}px`;pageRect=target.getBoundingClientRect();for(const node of nodes){const rect=node.getBoundingClientRect();node.classList.toggle('outside-artboard',rect.left<pageRect.left-1||rect.right>pageRect.right+1||rect.top<pageRect.top-1||rect.bottom>pageRect.bottom+1)}const frame=target.parentElement;if(frame?.classList.contains('page-canvas-frame')){frame.style.width=`${(target.offsetWidth+extents.left+extents.right)*zoom}px`;frame.style.height=`${(target.offsetHeight+extents.top+extents.bottom)*zoom}px`}if(canvas.dataset.structureMode==='xray')scheduleStructureDiagnostics(target)}
function createCanvasViewportResizeHandle(axis,value){const width=axis==='width',handle=document.createElement('button');handle.type='button';handle.className=width?'canvas-viewport-resize':'canvas-viewport-height-resize';handle.setAttribute('role','slider');handle.setAttribute('aria-label',width?'Vászon szélességének húzással állítása':'Vászon magasságának húzással állítása');handle.setAttribute('aria-orientation',width?'horizontal':'vertical');handle.setAttribute('aria-valuemin',String(MIN_PREVIEW_WIDTH));handle.setAttribute('aria-valuemax',String(MAX_PREVIEW_WIDTH));handle.setAttribute('aria-valuenow',String(value));handle.setAttribute('aria-valuetext',`${value} képpont`);handle.title=width?'Húzd a vászon szélességének állításához. Balra/jobbra nyíl: 10 px, Shift+nyíl: 100 px.':'Húzd a vászon magasságának állításához. Fel/le nyíl: 10 px, Shift+nyíl: 100 px.';handle.textContent=width?'⋮':'⋯';return handle}
function positionCanvasViewportResizeHandles(frame,pc,widthHandle,heightHandle){if(!frame||!pc)return;const frameRect=frame.getBoundingClientRect(),pageRect=pc.getBoundingClientRect();if(widthHandle){widthHandle.style.left=`${pageRect.right-frameRect.left}px`;widthHandle.style.top=`${pageRect.top-frameRect.top+pageRect.height/2}px`}if(heightHandle){heightHandle.style.left=`${pageRect.left-frameRect.left+pageRect.width/2}px`;heightHandle.style.top=`${pageRect.bottom-frameRect.top}px`}}
function syncSelectionBreadcrumb(){
 renderSelectionBreadcrumb($('#selectionBreadcrumb'),page(),state?.selection,{onSelect:id=>{
  if(!prepareSelectionChange())return false;
  return command('selection.set',{ids:[id],primaryId:id});
 }});
}
const editorFontDescriptors=new Map();
let editorFontDescriptorScope='',renderEditorFontFaces=()=>{};
function syncEditorFontFaces(documentModel){
 let sheet=document.getElementById('editor-media-font-faces');if(!sheet){sheet=document.createElement('style');sheet.id='editor-media-font-faces';document.head.append(sheet)}
 const creatorScope=location.pathname.match(/^(\/creator\/[a-z0-9-]+)\/editor$/)?.[1];
 const api=creatorScope?creatorScope+'/media':'/api/admin/media';
 const scope=api+'|'+(state?.document?.siteId||'')+'|'+(loadedEditorScopes.get(state)?.ownerUserId||'');
 if(scope!==editorFontDescriptorScope){editorFontDescriptors.clear();editorFontDescriptorScope=scope}
 const ids=[...collectFontAssetIds(documentModel)];
 // Do not install a speculative face for an unknown/denied descriptor. The
 // shared family stack keeps the text visible while the authorized face loads.
 renderEditorFontFaces=()=>{const css=ids.map(id=>{const entry=editorFontDescriptors.get(id);return entry?.face?mediaFontFaceRule(id,api+'?id='+id,entry.face):''}).join('');if(sheet.textContent!==css)sheet.textContent=css};
 renderEditorFontFaces();
 for(const id of ids){
  if(editorFontDescriptors.has(id))continue;
  const pending={};editorFontDescriptors.set(id,pending);
  fetch(api+'?fontDescriptor=1&id='+encodeURIComponent(id),{credentials:'same-origin',headers:{Accept:'application/json'}})
   .then(response=>response.ok?response.json():null).then(payload=>{
    if(editorFontDescriptors.get(id)!==pending)return;
    const face=payload?.data;
    if(face?.id===id&&face.fontWeight&&['normal','italic'].includes(face.fontStyle))pending.face=normalizeMediaFontFace(face);
    renderEditorFontFaces();
   }).catch(()=>{if(editorFontDescriptors.get(id)===pending)renderEditorFontFaces()});
 }
}
// Ordinary authored pages use the same content-box fallback as their bound
// public renderer. Keep the viewport/artboard full-size for editor controls;
// only its content inset and the node's stylesheet fallback change. Existing
// published snapshots and explicit responsive styles remain untouched.
function configureOrdinaryPublicGeometry(pc,current,width,availableWidth=width){
 const root=current?.nodes?.[current.rootId],siteId=state?.document?.siteId;
 if(!root||(root.metadata?.editorRootVersion!==1&&root.metadata?.rootStyleVersion!==1))return;
 if(!creatorScope&&(sanciPageRoute(current,siteId)||isSanciSiteShell(current,siteId)||current.metadata?.sanciEditorialVersion===1))return;
 pc.dataset.publicGeometry='ordinary';
 pc.dataset.publicSiteId=siteId||'';
 if(width<=700)pc.dataset.publicNarrow='1';
 if(!creatorScope){
  const limit=siteId==='site-default'?1320:1100;
  const contentWidth=siteId!=='site-default'?Math.min(limit,availableWidth):width>1360?Math.min(limit,availableWidth):Math.min(limit,availableWidth-(width<=700?24:36));
  pc.style.paddingInline=`${Math.max(0,(availableWidth-contentWidth)/2)}px`;
 }
 const clamp=(min,value,max)=>Math.min(max,Math.max(min,value));
 pc.style.setProperty('--public-legacy-h1-size',`${width<=620?clamp(48,width*.16,76):clamp(52,width*.08,104)}px`);
 pc.style.setProperty('--public-legacy-h2-size',`${clamp(28,width*.04,44)}px`);
}
let cleanupLottieCanvas=()=>{},cleanupRiveCanvas=()=>{};
function renderCanvas(){cleanupLottieCanvas();cleanupRiveCanvas();stopMotionPreview(false);syncSelectionBreadcrumb();cancelCanvasGeometryInteraction();const current=page();syncEditorFontFaces(current);const previous=canvas.querySelector('.page-canvas');const preserved=previous?.dataset.pageId===current?.id?captureCanvasInteractionState(previous):null;canvas.querySelectorAll('.page-canvas-frame').forEach(x=>x.remove());const device=state?.viewport?.device||'desktop';const deviceLabel={desktop:'Asztali',tablet:'Tablet',mobile:'Telefon'}[device]||'Asztali';const width=sizes[device];const frame=document.createElement('div');frame.className='page-canvas-frame';const pc=document.createElement('div');pc.className='page-canvas';pc.dataset.device=device;pc.dataset.pageId=current?.id||'';pc.style.width=`${width}px`;pc.style.setProperty('--creator-preview-vw',width/100+'px');configureOrdinaryPublicGeometry(pc,current,width);applyTokenVariables(pc,editorTokens);pc.style.transform=`scale(${zoom})`;syncCanvasAlignmentView(pc);if(current){pc.append(renderNode(current,current.rootId));applyStateStyles(pc,current,device);activateCodeBlocks(pc)}const view=canvasViewportView(device),resizeHandle=createCanvasViewportResizeHandle('width',width),heightResizeHandle=createCanvasViewportResizeHandle('height',view.height);frame.append(pc,resizeHandle,heightResizeHandle);canvas.append(frame);const rendererError=()=>diagnostics.add({source:'runtime',code:'SANCI-EDITOR-RENDER-E001',message:'A vektoranimáció betöltése nem sikerült.',context:'vector renderer'});cleanupLottieCanvas=mountLottieVectors(pc,{editor:true,onError:rendererError});cleanupRiveCanvas=mountRiveVectors(pc,{editor:true,onError:rendererError});updateCanvasExtent(pc);positionCanvasViewportResizeHandles(frame,pc,resizeHandle,heightResizeHandle);restoreCanvasInteractionState(pc,preserved);$('#canvasEmpty').hidden=Boolean(current);const mode=$('#canvasMode'),scope=canvasAuthorScope(current,device),scopeLabel=authoredScopeLabel(scope);mode.textContent=scopeLabel?`${width}px · Stílus: ${scopeLabel}`:`${deviceLabel} · ${width}px`;mode.title=scopeLabel?`${deviceLabel} képernyőminta · ${width} × ${view.height} px · Szerkesztett töréspont: ${scopeLabel}`:`Egyedi képernyőméret · ${width} × ${view.height} px`;if(scopeLabel){mode.dataset.authoredScope=scope.device;mode.setAttribute('aria-label',mode.title)}else{delete mode.dataset.authoredScope;mode.removeAttribute('aria-label')}syncCanvasViewportFields(width);const resetWidth=$('#resetCanvasWidth');if(resetWidth)resetWidth.disabled=width===VIEWPORT_WIDTHS[device]&&!view.custom&&!view.fold;$('#zoom').textContent=`${Math.round(zoom*100)}%`;syncDeviceButtons(device);syncMotionPreviewControls()}
function fitCanvasToViewport(){const device=state?.viewport?.device||'desktop';zoom=Math.max(.35,Math.min(1.2,(canvas.clientWidth-48)/sizes[device]));render();window.sanciEditor?.setViewportPreference?.({device,zoom});canvas.scrollTo({left:0,top:0,behavior:'instant'})}
function selectedCanvasRootElements(){const current=page();if(!current||state?.persistence?.accountChanged)return[];return selectedClipboardRoots(current,state?.selection?.ids||[]).filter(id=>id!==current.rootId&&current.nodes[id]).map(id=>canvas.querySelector('.page-canvas [data-node-id="'+CSS.escape(id)+'"]')).filter(element=>element instanceof HTMLElement&&element.getClientRects().length>0)}
function syncCanvasZoomActions(){const enabled=selectedCanvasRootElements().length>0;for(const id of ['fitSelection','fitSelectionMenu']){const control=$('#'+id);if(control)control.disabled=!enabled}}
function fitCanvasToSelection(){const elements=selectedCanvasRootElements();if(!elements.length)return false;const rects=elements.map(element=>element.getBoundingClientRect()).filter(rect=>[rect.left,rect.top,rect.right,rect.bottom].every(Number.isFinite)&&rect.width>0&&rect.height>0);if(!rects.length)return false;const bounds={left:Math.min(...rects.map(rect=>rect.left)),top:Math.min(...rects.map(rect=>rect.top)),right:Math.max(...rects.map(rect=>rect.right)),bottom:Math.max(...rects.map(rect=>rect.bottom))};const next=fitSelectionZoom({currentZoom:zoom,selectionWidth:bounds.right-bounds.left,selectionHeight:bounds.bottom-bounds.top,viewportWidth:canvas.clientWidth,viewportHeight:canvas.clientHeight});if(next===null)return false;zoom=next;render();const device=state?.viewport?.device||'desktop';window.sanciEditor?.setViewportPreference?.({device,zoom});requestAnimationFrame(()=>{const updated=selectedCanvasRootElements().map(element=>element.getBoundingClientRect()).filter(rect=>rect.width>0&&rect.height>0),viewport=canvas.getBoundingClientRect();if(!updated.length)return;const centerX=(Math.min(...updated.map(rect=>rect.left))+Math.max(...updated.map(rect=>rect.right)))/2,centerY=(Math.min(...updated.map(rect=>rect.top))+Math.max(...updated.map(rect=>rect.bottom)))/2;canvas.scrollTo({left:Math.max(0,canvas.scrollLeft+centerX-viewport.left-canvas.clientWidth/2),top:Math.max(0,canvas.scrollTop+centerY-viewport.top-canvas.clientHeight/2),behavior:'instant'})});return true}
function changeCanvasZoom(next){const frame=canvas.querySelector('.page-canvas-frame');const centerX=canvas.scrollLeft+canvas.clientWidth/2,centerY=canvas.scrollTop+canvas.clientHeight/2;const pointX=frame?(centerX-frame.offsetLeft)/zoom:0,pointY=frame?(centerY-frame.offsetTop)/zoom:0;zoom=next;render();window.sanciEditor?.setViewportPreference?.({device:state?.viewport?.device||'desktop',zoom});requestAnimationFrame(()=>{const updated=canvas.querySelector('.page-canvas-frame');if(!updated)return;canvas.scrollTo({left:Math.max(0,updated.offsetLeft+pointX*zoom-canvas.clientWidth/2),top:Math.max(0,updated.offsetTop+pointY*zoom-canvas.clientHeight/2),behavior:'instant'})})}
function syncDeviceButtons(device){document.querySelectorAll('.canvas-devices button[data-device],.top-center button[data-device]').forEach(b=>{const selected=b.dataset.device===device;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected))})}
function syncCanvasToolButtons(tool){canvasTool=tool;canvas.classList.toggle('pan-tool-active',tool==='pan');canvas.style.cursor=tool==='pan'?'grab':'default';if(tool==='pan'){canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown');canvas.setAttribute('aria-description','Pan módban a vászon fókuszálása után a nyilakkal mozgathatod a nézetet 48, Shift+nyíllal 160 képpontos lépésekben.');}else{canvas.removeAttribute('aria-keyshortcuts');canvas.removeAttribute('aria-description')}for(const [id,value] of [['selectTool','select'],['panTool','pan']]){const button=$('#'+id);const selected=value===tool;button?.classList.toggle('active',selected);button?.setAttribute('aria-pressed',String(selected))}}
function canvasPanInteractiveTarget(target){return target instanceof Element&&Boolean(target.closest('button,input,select,textarea,summary,a,video,audio,[contenteditable]:not([contenteditable="false"])'))}
function beginCanvasPan(event){if(canvasTool!=='pan'||event.button!==0||event.isPrimary===false||canvasPan||canvasPanInteractiveTarget(event.target))return;canvasPan={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,startLeft:canvas.scrollLeft,startTop:canvas.scrollTop};try{canvas.setPointerCapture(event.pointerId)}catch{canvasPan=null;return}suppressCanvasPanClick=true;if(canvasPanClickTimer){clearTimeout(canvasPanClickTimer);canvasPanClickTimer=null}canvas.classList.add('is-panning');canvas.style.cursor='grabbing';event.preventDefault();event.stopPropagation()}
function moveCanvasPan(event){const pan=canvasPan;if(!pan||pan.pointerId!==event.pointerId)return;const dx=event.clientX-pan.startX,dy=event.clientY-pan.startY;canvas.scrollLeft=pan.startLeft-dx;canvas.scrollTop=pan.startTop-dy;event.preventDefault()}
function finishCanvasPan(event,{cancelled=false}={}){const pan=canvasPan;if(!pan||pan.pointerId!==event.pointerId)return;canvasPan=null;canvas.classList.remove('is-panning');canvas.style.cursor=canvasTool==='pan'?'grab':'default';if(cancelled){suppressCanvasPanClick=false;if(canvasPanClickTimer){clearTimeout(canvasPanClickTimer);canvasPanClickTimer=null}return}if(canvasPanClickTimer)clearTimeout(canvasPanClickTimer);canvasPanClickTimer=setTimeout(()=>{suppressCanvasPanClick=false;canvasPanClickTimer=null},0)}
canvas.addEventListener('pointerdown',beginCanvasPan,{capture:true});canvas.addEventListener('pointermove',moveCanvasPan);canvas.addEventListener('pointerup',event=>finishCanvasPan(event));canvas.addEventListener('pointercancel',event=>finishCanvasPan(event,{cancelled:true}));canvas.addEventListener('lostpointercapture',event=>finishCanvasPan(event,{cancelled:true}));
function clearRejectedCanvasDrag(){rejectedCanvasDrag=null;if(rejectedCanvasDragTimer!==null){clearTimeout(rejectedCanvasDragTimer);rejectedCanvasDragTimer=null}}
// A new pointerdown is a new intent, even if the browser did not emit a
// click for the previous rejection. Do not steal real keyboard clicks or
// a later deliberate blank-Canvas selection clear.
document.addEventListener('pointerdown',event=>{if(rejectedCanvasDrag?.pointerId===event.pointerId)clearRejectedCanvasDrag()},true);
document.addEventListener('pointerup',event=>{if(rejectedCanvasDrag?.pointerId!==event.pointerId)return;rejectedCanvasDrag.released=true;rejectedCanvasDragTimer=setTimeout(clearRejectedCanvasDrag,500)},true);
document.addEventListener('pointercancel',event=>{if(rejectedCanvasDrag?.pointerId===event.pointerId)clearRejectedCanvasDrag()},true);
window.addEventListener('blur',clearRejectedCanvasDrag);
canvas.addEventListener('click',event=>{const rejected=rejectedCanvasDrag;if(!rejected?.released||event.detail===0||Number.isInteger(event.pointerId)&&event.pointerId>=0&&event.pointerId!==rejected.pointerId)return;clearRejectedCanvasDrag();event.preventDefault();event.stopImmediatePropagation()},true);
canvas.addEventListener('click',event=>{if(suppressCanvasPanClick||(canvasTool==='pan'&&!canvasPanInteractiveTarget(event.target))){suppressCanvasPanClick=false;if(canvasPanClickTimer){clearTimeout(canvasPanClickTimer);canvasPanClickTimer=null}event.preventDefault();event.stopImmediatePropagation()}},true);
canvas.addEventListener('keydown',event=>{if(canvasTool!=='pan'||event.target!==canvas||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();const step=event.shiftKey?160:48,dx=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,dy=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;canvas.scrollTo({left:canvas.scrollLeft+dx,top:canvas.scrollTop+dy,behavior:'instant'})});
function field(label,value,onChange,readOnly=false,multiline=false,composition=null,property=null){
 const wrap=document.createElement('label');wrap.className='field';
 const title=document.createElement('span');title.textContent=label;
 const input=document.createElement(multiline?'textarea':'input');input.value=value??'';input.readOnly=readOnly;if(composition)input.setAttribute('aria-label',label);wrap.append(title,input);
 if(property){
  const contract=getInspectorValueContract(property);
  input.setAttribute('aria-required',String(contract.required===true));
  input.setAttribute('aria-invalid','false');
 }
 if(!readOnly){
  if(composition)wrap.append(composition.attach(input,onChange));
  else{input.onchange=()=>onChange(input.value);if(!multiline)input.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();input.blur()}};}
 }
 return wrap;
}
function commitInspectorText(type,payload,options){
 const saved=command(type,payload,options);
 if(saved&&options?.render===false){renderCanvas();renderLayers();setStatus(persistenceStatus());syncPublishControls();}
 return saved;
}
function normalizeDimension(value,{allowAuto=false}={}){const raw=String(value??'').trim().toLowerCase();if(allowAuto&&raw==='auto')return 'auto';if(!raw)return undefined;if(/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%|vw|vh|rem|em)$/.test(raw))return raw;if(/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw))return `${raw}px`;return raw}
function resolvedGeometry(node,device){return getNodeGeometry(node,device)}
function responsiveDisplay(node,property,device,fallback){const result=resolveResponsiveValue(node?.responsive,property,device);return result.value??fallback}
function setGeometry(node,device,property,value){const normalized=normalizeDimension(value,{allowAuto:property==='width'||property==='height'});if(normalized===undefined)return;command('responsive.set',{nodeId:node.id,device,patch:{[property]:normalized}})}
function markResponsiveActionRoute(control,keys){
  const list=[...new Set((Array.isArray(keys)?keys:[keys]).filter(Boolean))];
  control.dataset.propertyCommand='responsive.set';
  if(list.length===1)control.dataset.propertyKey=list[0];
  else control.dataset.propertyKeys=JSON.stringify(list);
  return control;
}
function authoredScopeLabel(scope){return scope.registry?.registry.scopes.find(row=>row.id===scope.device)?.label??null}
function inspectorResponsiveViewLabel(scope){return authoredScopeLabel(scope)||({desktop:'Asztali',tablet:'Tablet',mobile:'Mobil'}[scope.device]||null)}
// Plan against the actual scope. Existing canonical command routing still
// receives the physical canvas selector and resolves that same live scope.
function inspectorGroupResetActions(node,properties,physical,scope){return responsiveGroupResetActions(node,properties,scope.device,{registry:scope.registry}).map(action=>({...action,payload:{...action.payload,device:physical}}))}
function renderGeometryInspector(node){
  const device=state.viewport.device, geometry=resolvedGeometry(node,device),scope=canvasAuthorScope(page(),device),viewLabel=inspectorResponsiveViewLabel(scope);
  const values={x:geometry.x,y:geometry.y,width:geometry.width,height:geometry.height,
    position:responsiveDisplay(node,'position',device,node.style?.position||'relative')};
  const section=document.createElement('section');section.className='inspector-group';
  section.dataset.inspectorCategory='layout';
  const title=document.createElement('div');title.className='inspector-group-title';
  title.innerHTML='<strong>Geometria</strong><small></small>';title.querySelector('small').textContent=viewLabel||device;
  section.append(title);
  for(const [id,key] of [['position.x','x'],['position.y','y'],['size.width','width'],['size.height','height'],['position.position','position']]){
    const prop=getProperty(id);
    const apply=value=>command('responsive.set',{nodeId:node.id,device,patch:{[key]:value}});
    const control=propertyInput({...prop,disabled:isNodeEffectivelyLocked(page(),node)},prop.label,values[key],apply);
    const origin=describeResponsiveOrigin(node.responsive,key,scope.device,{
      registry:scope.registry,hasBaseStyle:node.style?.[key]!==undefined&&node.style?.[key]!==null
    });
    const status=document.createElement('small');
    status.className='responsive-origin';
    status.dataset.kind=origin.kind;
    if(origin.source)status.dataset.source=origin.source;
    status.textContent=origin.label;
    status.setAttribute('aria-label',prop.label+': '+origin.label);
    control.append(status);
    section.append(control);
    if(id==='size.width'||id==='size.height')section.append(renderGeometryPresets(id,values[key],apply));
    if(hasResponsiveOverride(node.responsive,key,device)){
      const reset=document.createElement('button');reset.type='button';reset.className='property-reset';
      markResponsiveActionRoute(reset,key);
      reset.textContent='Visszaállítás az örökölt értékre';
      if(scope.registry)reset.title=viewLabel+' töréspont saját értékének törlése; az örökölt érték áll vissza';
      reset.disabled=isNodeEffectivelyLocked(page(),node);
      reset.onclick=()=>{if(!isNodeEffectivelyLocked(page(),node))command('responsive.set',{nodeId:node.id,device,patch:{[key]:undefined}})};
      section.append(reset);
    }
  }
  // Geometry lives in its own Inspector section, outside the property
  // registry groups. Reuse the same canonical atomic reset planner.
  const geometryProperties=['position.x','position.y','size.width','size.height','position.position']
    .map(getProperty).filter(Boolean);
  const geometryResets=inspectorGroupResetActions(node,geometryProperties,device,scope);
  if(geometryResets.length){
    const resetAll=document.createElement('button');
    resetAll.type='button';
    resetAll.className='group-responsive-reset';
    resetAll.textContent='Geometria saját értékeinek visszaállítása ('+geometryResets.length+')'+(viewLabel?' · '+viewLabel:'');
    markResponsiveActionRoute(resetAll,geometryResets.map(action=>Object.keys(action.payload.patch)[0]));
    resetAll.title=viewLabel?'Csak a(z) '+viewLabel+' nézet X/Y pozíciója, szélessége, magassága és pozicionálási módja tér vissza az örökölt értékhez. Egyetlen visszavonható lépés.':'Csak az aktuális nézet X/Y pozíciója, szélessége, magassága és pozicionálási módja tér vissza az örökölt értékhez. Egyetlen Undo lépés.';
    resetAll.setAttribute('aria-label',resetAll.textContent);
    resetAll.disabled=isNodeEffectivelyLocked(page(),node);
    resetAll.onclick=()=>{
      if(isNodeEffectivelyLocked(page(),node)||!commitActiveInspectorControl()||flushRichTextDraft?.()===false)return;
      try{
        executeBatch(state,geometryResets,{label:'Geometria reszponzív visszaállítása',atomic:true});
        render();
      }catch(error){showError(error)}
    };
    section.append(resetAll);
  }
  return section;
}
function renderScheduleInspector(node,composition){
  const config=normalizeScheduleConfig(node.props?.schedule||{});
  const section=document.createElement('section');
  section.className='inspector-group schedule-inspector';
  const title=document.createElement('div');
  title.className='inspector-group-title';
  title.innerHTML='<strong>Adásrend</strong><small>Nyilvános forrás · Europe/Budapest</small>';
  section.append(title);

  const route=(control,key)=>{
    control.dataset.inspectorCommand='schedule.config.set';
    control.dataset.inspectorKey=key;
    return control;
  };
  const selectField=(label,key,value,options)=>{
    const wrap=route(document.createElement('label'),key);wrap.className='field';
    const text=document.createElement('span');text.textContent=label;
    const select=document.createElement('select');
    for(const optionValue of options){const option=document.createElement('option');option.value=optionValue;option.textContent=({mode:{upcoming:'Következő adások',all:'Összes adás',next:'Egy következő adás',week:'Heti adásrend'},order:{asc:'Időrendben',desc:'Fordított időrendben'},weekView:{week:'Naptár',list:'Lista'},weekDayLayout:{auto:'Alapértelmezett',day:'Kattintható napok, egy nap részletei',grid:'Minden nap egyszerre'},nextCardLayout:{classic:'Klasszikus kártya',horizontal:'Kompakt vízszintes · álló borító'}}[key]||{})[optionValue]||optionValue;option.selected=optionValue===value;select.append(option)}
    select.onchange=()=>{
      const patch=key==='mode'&&select.value==='week'
        ?{mode:'week',limit:50,showStatus:true,showEndTime:true,showNotes:true}
        :{[key]:select.value};
      command('schedule.config.set',{nodeId:node.id,patch});
    };
    wrap.append(text,select);return wrap;
  };

  const mode=selectField('Mód','mode',config.mode,SCHEDULE_MODES);
  const order=selectField('Sorrend','order',config.order,SCHEDULE_ORDERS);
  section.append(mode,order);
  if(config.mode==='week')section.append(
    selectField('Kezdeti nézet','weekView',config.weekView,SCHEDULE_WEEK_VIEWS),
    selectField('Napok megjelenítése a naptárban','weekDayLayout',config.weekDayLayout??'auto',SCHEDULE_WEEK_DAY_LAYOUTS)
  );

  if(config.mode==='next')section.append(selectField('Következő adás kártyaelrendezése','nextCardLayout',config.nextCardLayout??'classic',SCHEDULE_NEXT_LAYOUTS));

  const limitField=route(field('Elemszám',String(config.limit),v=>{
    const limit=Math.max(1,Math.min(50,Number.parseInt(v,10)||1));
    command('schedule.config.set',{nodeId:node.id,patch:{limit}});
  }),'limit');
  const limitInput=limitField.querySelector('input');
  limitInput.type='number';limitInput.inputMode='numeric';limitInput.min='1';limitInput.max=String(SCHEDULE_LIMIT_MAX);limitInput.step='1';limitInput.required=true;
  section.append(limitField);

  const statusWrap=route(document.createElement('div'),'statuses');statusWrap.className='field';
  const statusLabel=document.createElement('span');statusLabel.id=`schedule-statuses-${node.id}`;statusLabel.textContent='Státuszok';
  const statusHint=document.createElement('p');statusHint.id=`schedule-statuses-hint-${node.id}`;statusHint.className='property-help';statusHint.textContent='Válassz ki legalább egy státuszt.';
  const statusGrid=document.createElement('div');statusGrid.className='schedule-check-grid';statusGrid.setAttribute('role','group');statusGrid.setAttribute('aria-labelledby',statusLabel.id);statusGrid.setAttribute('aria-describedby',statusHint.id);
  for(const status of SCHEDULE_STATUSES){
    const label=document.createElement('label');label.className='inspector-toggle';
    const input=document.createElement('input');input.type='checkbox';input.checked=config.statuses.includes(status);
    input.onchange=()=>{
      const next=statusGrid.querySelectorAll('input:checked');
      const values=[...next].map(x=>x.dataset.status);
      if(!values.length){input.checked=true;return}
      command('schedule.config.set',{nodeId:node.id,patch:{statuses:values}});
    };
    input.dataset.status=status;
    const span=document.createElement('span');span.textContent=SCHEDULE_STATUS_LABELS[status];
    label.append(input,span);statusGrid.append(label);
  }
  statusWrap.append(statusLabel,statusHint,statusGrid);section.append(statusWrap);
  section.append(route(field('Platformok (vesszővel elválasztva; üres = összes)',config.platforms.join(', '),(value,options)=>{
    const platforms=value.split(',').map(part=>part.trim()).filter(Boolean);
    if(platforms.length>20||platforms.some(part=>part.length>40))throw new Error('Legfeljebb 20 platform, névenként 40 karakter adható meg.');
    const current=page()?.nodes?.[node.id]?.props?.schedule||{};
    const normalized=normalizeScheduleConfig({...current,platforms});
    return commitInspectorText('schedule.config.set',{nodeId:node.id,patch:{platforms:normalized.platforms}},options);
  },isNodeEffectivelyLocked(page(),node),true,composition),'platforms'));

  const toggles=[
    ['showTitle','Cím megjelenítése'],['showPlatform','Platform megjelenítése'],
    ['showTime','Kezdés megjelenítése'],['showEndTime','Befejezés megjelenítése'],
    ['showStatus','Státusz megjelenítése'],['showNotes','Megjegyzés megjelenítése'],
    ['showArtwork','Borítóképek megjelenítése'],
    ['showLink','Link megjelenítése'],
    ...(config.mode==='week'?[['allowWeekViewToggle','Látogatói váltás naptár és lista között'],['compactEmptyDays','Üres napok egyszerűsített megjelenítése']]:[['hideHeading','Beépített Adásrend cím elrejtése']]),
    ['showCalendarExport','Jövőbeli adások naptárfájljának (.ics) letöltése']
  ];
  for(const [key,labelText] of toggles){
    const row=route(document.createElement('label'),key);row.className='inspector-toggle';
    const input=document.createElement('input');input.type='checkbox';input.checked=Boolean(config[key]);
    input.onchange=()=>command('schedule.config.set',{nodeId:node.id,patch:{[key]:input.checked}});
    const span=document.createElement('span');span.textContent=labelText;row.append(input,span);section.append(row);
  }
  section.append(route(field('Üres állapot szövege',config.emptyText,(value,options)=>{
    // Validate before command() so an incomplete draft stays in this field,
    // without diagnostics alerts or an update to the canonical Schedule model.
    if(!value.trim())throw new Error('Adj meg szöveget az üres adásrendhez.');
    if(value.trim().length>SCHEDULE_EMPTY_TEXT_MAX)throw new Error(`Legfeljebb ${SCHEDULE_EMPTY_TEXT_MAX} karakter adható meg.`);
    const current=page()?.nodes?.[node.id]?.props?.schedule||{};
    const normalized=normalizeScheduleConfig({...current,emptyText:value});
    return commitInspectorText('schedule.config.set',{nodeId:node.id,patch:{emptyText:normalized.emptyText}},options);
  },isNodeEffectivelyLocked(page(),node),true,composition),'emptyText'));
  const link=document.createElement('a');link.href='/admin/schedule';link.target='_blank';link.rel='noopener noreferrer';
  link.textContent='Adások, időpontok és médiatári képek kezelése ↗';
  link.className='property-help';
  link.style.cssText='display:inline-flex;align-items:center;min-height:44px;margin-top:10px;text-decoration:underline';
  section.append(link);
  return section;
}

// Canvas animation is explicit, ephemeral and independent of persistence.
// CSS holds authored motion at rest during layout/editing. Web Animations only
// operates on the single selected CSS animation, never descendants or media.
function motionPreviewTarget(){
  const current=page(),id=state?.selection?.primaryId;
  if(!current||state.selection.ids.length!==1||id===current.rootId)return null;
  const node=getNode(current,id);if(!node||!getNodeVisibilityState(current,id,state.viewport.device).effectiveVisible)return null;
  const style=resolveNodeStyle(node,state.viewport.device),name=style.animationName,timeline=resolveMotionKeyframes(node,state.viewport.device).timeline;
  if(!timeline&&(name==='none'||!name||!isAllowlistedMotionStyle('animationName',name)))return null;
  const element=canvas.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);
  if(!element)return null;
  if(!timeline&&isSvgVectorName(name)){const draw=svgDrawPlan(node,style,null),surface=element.querySelector('svg.creator-outline-icon');return draw&&surface?{id,element,name,timeline,draw,surface}:null;}
  if(!timeline&&isTextRevealName(name)){
    const reveal=textRevealPlan(node,style,null),surface=element.querySelector(':scope > .plain-text-content-surface');
    return reveal&&surface&&!surface.isContentEditable?{id,element,name,timeline,reveal,surface}:null;
  }
  return {id,element,name,timeline};
}
function syncMotionPreviewControls(message){
  const controls=inspector.querySelector('[data-motion-preview-controls]');
  if(!controls)return;
  const available=motionPreviewTarget(),allowed=Boolean(available&&!prefersReducedMotion());
  const running=activeMotionPreview?.element===available?.element&&Boolean(activeMotionPreview);
  const play=controls.querySelector('[data-motion-preview-action="play"]'),pause=controls.querySelector('[data-motion-preview-action="pause"]'),stop=controls.querySelector('[data-motion-preview-action="stop"]');
  play.disabled=!allowed;play.textContent=running?'Újraindítás':'Lejátszás';
  pause.disabled=!allowed||!running;pause.textContent=running&&activeMotionPreview.animation.playState==='paused'?'Folytatás':'Szünet';
  stop.disabled=!running;
  syncMotionScrubControl(controls,available?.timeline,running?activeMotionPreview.animation:null,allowed);
  const status=controls.querySelector('[data-motion-preview-status]');
  status.textContent=message||(prefersReducedMotion()?'A csökkentett mozgás beállítása miatt az előnézet áll.':!available?'Válassz egy látható, animált elemet.':running?(activeMotionPreview.animation.playState==='paused'?'Szüneteltetve.':'Animáció lejátszása.'): 'Álló vászon · csak külön indításra mozog.');
}
function stopMotionPreview(refresh=true,stopShared=true){
  if(stopShared)sharedMotionTimeline?.stop();
  const preview=activeMotionPreview;activeMotionPreview=null;
  if(preview){if(preview.progressFrame!=null)cancelAnimationFrame(preview.progressFrame);delete preview.element.dataset.motionPreview;try{preview.animation.cancel()}catch{}}
  if(refresh)syncMotionPreviewControls();
}
function scheduleMotionPreviewProgress(preview){
  if(!preview?.timeline||preview.progressFrame!=null||activeMotionPreview!==preview)return;
  const update=()=>{
    preview.progressFrame=null;
    if(activeMotionPreview!==preview)return;
    const controls=inspector.querySelector('[data-motion-preview-controls]');
    if(controls?.dataset.motionPreviewControls===preview.id)syncMotionScrubControl(controls,preview.timeline,preview.animation,!prefersReducedMotion());
    // Do not poll a paused timeline. Resume explicitly schedules a new frame.
    if(preview.animation.playState==='running'||preview.animation.pending)preview.progressFrame=requestAnimationFrame(update);
  };
  update();
}
function playMotionPreview(progress=null){
  const target=motionPreviewTarget();
  if(!target||prefersReducedMotion())return;
  const seek=Number.isInteger(progress)&&progress>=0&&progress<=100?progress:null;
  if(seek!==null&&!target.timeline)return;
  stopMotionPreview(false);
  // Flush the idle style before replay so a restarted animation gets a new
  // timeline even when play is clicked during the previous run.
  let animation;
  if(target.timeline)animation=playMotionKeyframes(target.element,target.timeline,state.viewport.device);
  else if(target.draw)animation=playSvgLineDraw(target.surface,target.draw,{canRun:()=>target.element.isConnected&&!prefersReducedMotion()});
  else if(target.reveal)animation=playTextReveal(target.surface,target.reveal,{canRun:()=>target.element.isConnected&&!prefersReducedMotion()});
  else{
    getComputedStyle(target.element).animationName;
    target.element.dataset.motionPreview='playing';
    getComputedStyle(target.element).animationName;
    animation=target.element.getAnimations?.().find(item=>item.animationName===target.name&&item.effect?.target===target.element);
  }
  if(!animation){delete target.element.dataset.motionPreview;syncMotionPreviewControls('A böngésző nem tudja lejátszani ezt az előnézetet. A statikus tartalom megmarad.');return}
  if(seek!==null&&!seekMotionKeyframeAnimation(animation,target.timeline,seek)){try{animation.cancel()}catch{}syncMotionPreviewControls('Az idővonal pozíciója nem állítható be. A statikus tartalom megmarad.');return}
  const playing={...target,animation,progressFrame:null};activeMotionPreview=playing;
  animation.finished.then(()=>{if(activeMotionPreview!==playing)return;stopMotionPreview(false);syncMotionPreviewControls('Az előnézet befejeződött.');},()=>{if(activeMotionPreview===playing)stopMotionPreview()});
  syncMotionPreviewControls();scheduleMotionPreviewProgress(playing);
}
function scrubMotionPreview(percent){
  const target=motionPreviewTarget();
  if(!target?.timeline||prefersReducedMotion()||!Number.isInteger(percent)||percent<0||percent>100)return;
  const preview=activeMotionPreview;
  // A slider can start an idle preview directly, without playing a frame first.
  // Dragging or keyboard-seeking a running preview pauses the same animation.
  if(!preview||preview.element!==target.element||!preview.timeline){playMotionPreview(percent);return}
  if(!seekMotionKeyframeAnimation(preview.animation,preview.timeline,percent)){
    stopMotionPreview(false);syncMotionPreviewControls('Az idővonal pozíciója nem állítható be. A statikus tartalom megmarad.');return;
  }
  syncMotionPreviewControls();scheduleMotionPreviewProgress(preview);
}
function renderMotionPreviewControls(node){
  const controls=document.createElement('div');controls.className='motion-preview-controls';controls.dataset.motionPreviewControls=node.id;
  const caption=document.createElement('strong');caption.textContent='Animáció előnézete';
  const actions=document.createElement('div');actions.className='motion-preview-actions';
  const button=(kind,label,click)=>{const item=document.createElement('button');item.type='button';item.dataset.motionPreviewAction=kind;item.textContent=label;item.onclick=click;return item};
  const play=button('play','Lejátszás',()=>playMotionPreview());
  const pause=button('pause','Szünet',()=>{const preview=activeMotionPreview;if(!preview||prefersReducedMotion())return;if(preview.animation.playState==='paused')preview.animation.play();else preview.animation.pause();syncMotionPreviewControls();scheduleMotionPreviewProgress(preview)});
  const stop=button('stop','Leállítás',()=>stopMotionPreview());
  actions.append(play,pause,stop);
  const scrub=renderMotionScrubControl(scrubMotionPreview);
  const status=document.createElement('p');status.dataset.motionPreviewStatus='1';status.setAttribute('role','status');status.className='content-field-help';
  controls.append(caption,actions,scrub,status);queueMicrotask(()=>{if(controls.isConnected)syncMotionPreviewControls()});
  return controls;
}
function renderBulkMotionControls(nodes){
  const section=document.createElement('section');section.className='inspector-group bulk-motion-controls';
  const title=document.createElement('div');title.className='inspector-group-title';title.innerHTML='<strong>Csoportos animáció</strong>';section.append(title);
  const hint=document.createElement('p');hint.className='content-field-help';hint.textContent='Az aktuális nézetben egyetlen visszavonható művelet. A lépcsőzetes belépés azonos tárolóban követi a rétegsorrendet; a betöltési késleltetés nem hat a görgetéshez kötött triggerre.';section.append(hint);
  const fields={};
  const add=(key,label,options,defaultValue)=>{
    const row=document.createElement('label');row.className='field';row.textContent=label;
    const select=document.createElement('select');select.dataset.bulkMotionField=key;select.setAttribute('aria-label',label);
    for(const [value,text] of options){const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option)}
    select.value=defaultValue;row.append(select);section.append(row);fields[key]=select;return select;
  };
  for(const id of ['motion.entry','motion.duration','motion.easing','motion.trigger']){
    const property=getProperty(id),choices=property.options.filter(value=>nodes.every(node=>listProperties({nodeType:node.type}).find(item=>item.id===id)?.options?.includes(value)));add(property.key,property.label,choices.map(value=>[value,property.optionLabels?.[value]||value]),property.defaultValue||choices[0]);
  }
  add('delayMode','Késleltetés elosztása',[['keep','Meglévő késleltetés megtartása'],['zero','Mind egyszerre'],['forward','Lépcsőzetes · rétegsorrend'],['reverse','Lépcsőzetes · fordított sorrend']],'keep');
  const status=document.createElement('p');status.className='content-field-help';status.setAttribute('role','status');status.dataset.bulkMotionStatus='1';
  const apply=document.createElement('button');apply.type='button';apply.dataset.bulkMotionApply='1';apply.textContent='Animáció alkalmazása a kijelölésre';
  const plan=()=>planBatchMotion(page(),state.selection,state.viewport.device,Object.fromEntries(Object.entries(fields).map(([key,select])=>[key,select.value])));
  const refresh=()=>{const result=plan();apply.disabled=!result.actions.length;status.textContent=result.reason||result.actions.length+' elem módosítható egyszerre.'};
  for(const input of Object.values(fields))input.onchange=refresh;
  apply.onclick=()=>{if(!prepareSelectionChange())return;const result=plan();if(!result.actions.length){refresh();return}try{executeBatch(state,result.actions,{label:'Kijelölt elemek animációja',atomic:true});queueLocalCrashSnapshot();render();setStatus(result.actions.length+' elem animációja módosítva — mentés szükséges.')}catch(error){showError(error)}};
  section.append(status,apply);refresh();
  const custom=document.createElement('div');custom.className='motion-keyframes-inspector';custom.dataset.bulkKeyframes='1';
  const customTitle=document.createElement('h3');customTitle.textContent='Egyéni idővonal a kijelölésre';
  const primary=getNode(page(),state.selection.primaryId),sourceNote=document.createElement('p');sourceNote.className='content-field-help';sourceNote.textContent='Forrás: '+(primary?.name||'–')+'. A másolás a már alkalmazott idővonalat használja. A lépcsőzetes indítás 0 ms-ról kezdődik, az együtt indítás megtartja a forrás késleltetését. Csak az aktív nézet saját értékei változnak; a szűkebb nézetek öröklése követi ezeket, saját felülírásaik és a mentett/publikált oldal nem módosulnak. A kikapcsolás csak az egyéni idővonalat érinti, az előbeállított animáció megmarad.';
  custom.append(customTitle,sourceNote);
  const control=(key,label,options,initial)=>{const wrapper=document.createElement('label');wrapper.className='field';wrapper.textContent=label;const input=document.createElement('select');input.dataset.bulkKeyframesField=key;input.setAttribute('aria-label',label);for(const [value,text] of options){const option=document.createElement('option');option.value=String(value);option.textContent=text;input.append(option)}input.value=String(initial);wrapper.append(input);custom.append(wrapper);return input;};
  const actionMode=control('mode','Idővonal művelet',[['copy','Elsődleges elem idővonalának másolása'],['off','Egyéni idővonal kikapcsolása'],['inherit','Idővonal öröklésének visszaállítása']],'copy');
  const order=control('order','Idővonal sorrend',[['together','Együtt indul'],['forward','Lépcsőzetes · rétegsorrend'],['reverse','Lépcsőzetes · fordított sorrend']],'together');
  const step=control('step','Idővonal késleltetési lépés',CUSTOM_MOTION_STAGGER_STEPS.map(value=>[value,value+' ms']),100);
  const report=document.createElement('p');report.setAttribute('role','status');report.className='content-field-help';report.dataset.bulkKeyframesStatus='1';
  const applyCustom=document.createElement('button');applyCustom.type='button';applyCustom.dataset.bulkKeyframesApply='1';applyCustom.textContent='Egyéni idővonal alkalmazása a kijelölésre';
  const customPlan=()=>planBatchKeyframes(page(),state.selection,state.viewport.device,{mode:actionMode.value,order:order.value,step:Number(step.value)});
  const sync=()=>{order.disabled=actionMode.value!=='copy';step.disabled=order.disabled||order.value==='together';const result=customPlan();applyCustom.disabled=!result.actions.length;report.textContent=result.reason||result.actions.length+' elem idővonala módosítható egy visszavonható művelettel.';};
  for(const input of [actionMode,order,step])input.onchange=sync;
  applyCustom.onclick=()=>{if(!prepareSelectionChange())return;const result=customPlan();if(!result.actions.length){sync();return}try{executeBatch(state,result.actions,{label:'Kijelölt elemek egyéni idővonala',atomic:true});queueLocalCrashSnapshot();render();setStatus(result.actions.length+' elem idővonala módosítva — mentés szükséges.')}catch(error){showError(error)}};
  custom.append(report,applyCustom);section.append(custom);sync();return section;
}

function renderRegistryInspector(node,mode='primary'){
  const device=state.viewport.device,root=document.createDocumentFragment(),scope=canvasAuthorScope(page(),device),viewLabel=inspectorResponsiveViewLabel(scope);
  const rendered=canvas.querySelector(`.node[data-node-id="${CSS.escape(node.id)}"]`);
  if(mode==='primary'&&rendered?.classList.contains('outside-artboard')){
    const warning=document.createElement('section');warning.className='inspector-group layout-warning';
    warning.setAttribute('role','status');
    const text=document.createElement('p');text.className='content-field-help';
    text.textContent='Az elem részben a fehér vásznon kívül van. A munkaterület ezt szándékosan megengedi, de a publikált oldalon túlcsordulást vagy levágást okozhat.';
    const reset=document.createElement('button');reset.type='button';reset.className='property-reset';reset.textContent='Eltolás visszaállítása ebben a nézetben';
    markResponsiveActionRoute(reset,['x','y']);
    reset.title='Az aktuális nézet X és Y eltolását 0-ra állítja; más nézetek beállításai megmaradnak.';
    reset.disabled=isNodeEffectivelyLocked(page(),node);reset.onclick=()=>command('responsive.set',{nodeId:node.id,device,patch:{x:'0px',y:'0px'}});
    warning.append(text,reset);root.append(warning);
  }
  const primaryGroups=new Set(['layout','size','spacing','flex','grid','position','typography','background','border','radius','shadow','opacity','transform','filter','animation']);
  const duplicates=new Set(['content.text','content.href','advanced.nodeName',
    'position.x','position.y','size.width','size.height','position.position']);
  for(const group of listPropertyGroups()){
    if((mode==='primary')!==primaryGroups.has(group.id))continue;
    const parent=page()?.nodes?.[node.parentId];
    const properties=listProperties({group:group.id,nodeType:node.type})
      .filter(property=>!duplicates.has(property.id)&&isLayoutPropertyRelevant(property,node,parent,device));
    if(!properties.length)continue;
    const section=document.createElement('section');section.className='inspector-group';
    section.dataset.inspectorCategory=group.id==='typography'?'text':['background','border','radius','shadow','opacity'].includes(group.id)?'surface':'layout';
    const title=document.createElement('div');title.className='inspector-group-title';
    title.innerHTML='<strong></strong><small></small>';
    title.querySelector('strong').textContent=group.id==='flex'&&layoutMode(node,device)!=='flex'?(layoutMode(parent,device)==='grid'?'Gyermek igazítása':'Flex-gyermek'):group.id==='grid'&&layoutMode(node,device)!=='grid'?'Grid-gyermek':group.label;
    title.querySelector('small').textContent=String(properties.length);
    section.append(title);
    for(const property of properties){
      const key=property.key||property.id.split('.')[1];
      const resolved=property.responsive?resolveResponsiveValue(node.responsive,key,device):null;
      const effectiveStyle=property.responsive?resolveNodeStyle(node,device):null;
      const current=resolved?.value??effectiveStyle?.[key]??property.defaultValue??(['flex','grid','layout'].includes(property.group)&&rendered?getComputedStyle(rendered)[key]:'')??'';
      const label=property.label;
      const apply=(value,{separateHistory=false}={})=>{
        const typingGroup=separateHistory?null:`inspector:${node.id}:${scope.device}:${key}`;
        if(property.responsive)return command(property.command,{nodeId:node.id,device,patch:{[key]:value}},{typingGroup});
        return command(property.command,{nodeId:node.id,patch:{[key]:value}},{typingGroup});
      };
      const overflowHelp={'typography.whiteSpace':'A sortörést az aktív egysoros levágás vagy a sorkorlát felülírja. A normál tördeléshez állítsd vissza a levágást és a sorkorlátot.','typography.textOverflow':'A Clip és az Ellipsis egysoros megjelenítést kényszerít (nowrap), ha nincs többsoros sorkorlát. A tárolt teljes szöveg nem változik.','typography.lineClamp':'Az 1 sor egysoros levágást, a 2 vagy több sor normál tördelésű többsoros korlátot jelent; a sorkorlát elsőbbséget élvez.'};
      const control=propertyInput({...property,help:overflowHelp[property.id]||property.help,disabled:isNodeEffectivelyLocked(page(),node)},label,current,apply);
      if(property.responsive){
        const origin=describeResponsiveOrigin(node.responsive,key,scope.device,{
          registry:scope.registry,hasBaseStyle:node.style?.[key]!==undefined&&node.style?.[key]!==null
        });
        const status=document.createElement('small');
        status.className='responsive-origin';
        status.dataset.kind=origin.kind;
        if(origin.source)status.dataset.source=origin.source;
        status.textContent=origin.label;
        status.setAttribute('aria-label',property.label+': '+origin.label);
        control.append(status);
      }
      section.append(control);
      if(property.responsive&&hasResponsiveOverride(node.responsive,key,device)){
        const reset=document.createElement('button');reset.type='button';reset.className='property-reset';
        markResponsiveActionRoute(reset,key);
        reset.textContent='Öröklés visszaállítása';
        reset.title=scope.registry?viewLabel+' töréspont saját értékének törlése; az örökölt érték áll vissza':device+' nézet saját értékének törlése, a szélesebb nézet értékének öröklése';
        reset.disabled=isNodeEffectivelyLocked(page(),node);reset.onclick=()=>{if(!isNodeEffectivelyLocked(page(),node))command('responsive.set',{nodeId:node.id,device,patch:{[key]:undefined}})};
        section.append(reset);
      }
    }
    const groupResets=inspectorGroupResetActions(node,properties,device,scope);
    if(groupResets.length){
      const resetAll=document.createElement('button');
      resetAll.type='button';
      resetAll.className='group-responsive-reset';
      resetAll.textContent='Saját értékek visszaállítása ('+groupResets.length+')'+(viewLabel?' · '+viewLabel:'');
      markResponsiveActionRoute(resetAll,groupResets.map(action=>Object.keys(action.payload.patch)[0]));
      resetAll.title='Csak a(z) '+(viewLabel||device)+' nézet aktuális csoportjának saját értékeit törli. Az örökölt és másik nézet értékei változatlanok. A művelet egy lépésben visszavonható.';
      resetAll.setAttribute('aria-label',group.label+': '+resetAll.textContent);
      resetAll.disabled=isNodeEffectivelyLocked(page(),node);
      resetAll.onclick=()=>{
        if(isNodeEffectivelyLocked(page(),node)||flushRichTextDraft?.()===false)return;
        try{
          executeBatch(state,groupResets,{label:'Reszponzív '+group.label+' visszaállítása',atomic:true});
          render();
        }catch(error){showError(error)}
      };
      section.append(resetAll);
    }
    if(group.id==='animation'&&node.type!=='root'){
      const motionState=state,motionPage=page(),motionSite=state.document?.siteId,motionDevice=state.viewport.device,motionScope=canvasAuthorScope(motionPage,motionDevice);
      const sameMotionScope=()=>state===motionState&&page()===motionPage&&state.viewport.device===motionDevice&&canvasAuthorScope(motionPage,motionDevice).device===motionScope.device&&canvasAuthorScope(motionPage,motionDevice).registry===motionScope.registry;
      section.append(renderMotionPreviewControls(node),renderMotionKeyframesInspector(node,motionScope.device,{
        registry:motionScope.registry,
        locked:isNodeEffectivelyLocked(motionPage,node),namedPresetsApi:api,namedPresetsOwner:loadedEditorScopes.get(motionState)?.ownerUserId||paletteFavoritesUserId,onNamedOwnerChanged:()=>handleEditorAccountChanged(),isCurrent:()=>sameMotionScope()&&state.document?.siteId===motionSite&&state.selection.ids.length===1&&state.selection.primaryId===node.id&&motionPage?.nodes?.[node.id]===node&&!state.persistence?.accountChanged&&!isNodeEffectivelyLocked(motionPage,node),
        onSet:value=>{
          // A disconnected or stale Inspector must never write an overlapping
          // logical node ID into a newly active site, page or breakpoint.
          if(!sameMotionScope()||state.document?.siteId!==motionSite||
             state.selection.ids.length!==1||state.selection.primaryId!==node.id||motionPage?.nodes?.[node.id]!==node||isNodeEffectivelyLocked(motionPage,node))
            throw new Error('Az idővonal kijelölése vagy nézete megváltozott; válaszd ki újra az elemet.');
          if(!command('motion.keyframes.set',{nodeId:node.id,device:motionDevice,value}))throw new Error('Az idővonal nem alkalmazható.');
        }
      }));
    }
    root.append(section);
  }
  return root;
}
function renderStatesInspector(node){
  const section=document.createElement('section');section.className='inspector-group';const title=document.createElement('div');title.className='inspector-group-title';title.innerHTML='<strong>Interaktív állapotok</strong>';section.append(title);
  if(node.type==='root'&&node.metadata?.editorRootVersion!==1){const note=document.createElement('p');note.className='content-field-help';note.textContent='Az oldalgyökér állapotaihoz előbb engedélyezd a vászon megjelenését a Stílus fül Elrendezési csoportjában.';section.append(note);return section}
  const label=document.createElement('label');label.className='field';label.textContent='Állapot előnézete';const choose=document.createElement('select');choose.setAttribute('aria-label','Állapot előnézete');
  const supportedStates=listNodeStates(node);if(statePreview!=='none'&&!supportedStates.includes(statePreview))statePreview='none';
  for(const [value,text] of [['none','Alaphelyzet'],['hover','Rámutatás'],['focus-visible','Billentyűzetes fókusz'],['active','Lenyomás'],['expanded','Kinyitva'],['collapsed','Összecsukva'],['loading',node.type==='form'?'Űrlap betöltése':'Adat betöltése'],['submitting','Beküldés folyamatban'],['success','Sikeres beküldés'],['error','Űrlaphiba'],['selected','Aktív fül'],['disabled','Letiltva'],['checked','Bejelölt választás'],['unknown','Még nincs ellenőrizve'],['live','Élő adás'],['not_listed','Nincs nyilvános élő adás'],['fresh','Friss összesítés'],['stale','Korábbi adat'],['unavailable','Nem elérhető'],['media-error',['gallery','carousel'].includes(node.type)?'Képbetöltési hiba (képenként)':'Média betöltési hiba'],['ready',node.type==='schedule'?'Adások elérhetők':'Videók elérhetők'],['empty',node.type==='schedule'?'Nincs ilyen adás':'Nincs ilyen videó']].filter(([value])=>value==='none'||supportedStates.includes(value))){const option=document.createElement('option');option.value=value;option.textContent=text;choose.append(option)}
  choose.value=statePreview;choose.onchange=()=>{statePreview=choose.value;renderCanvas();renderInspector()};label.append(choose);section.append(label);
  const note=document.createElement('p');note.className='content-field-help';note.textContent='Az előnézeti állapot nem kerül mentésre. A beállított színek és hatások az aktuális eszköznézethez tartoznak. A rámutatás egérrel, a fókusz billentyűzettel működik. A lenyomás, kinyitás, aktív fül és letiltott gomb állapota csak az erre alkalmas interaktív elemeknél érhető el. Az aktív fül stílusa csak a valóban kiválasztott fülre kerül. Az előnézet vizuális: nem indít űrlapbeküldést vagy hálózati kérést. Az űrlap betöltési és beküldési állapotai valós eseményhez kötődnek. A bejelölt választás csak a kiválasztott jelölőnégyzet, választógomb és hozzájárulás címkéjét formázza; a vásznon a hozzájárulás kizárólag inaktív vizuális minta. Az élő adat állapotait a nyilvános, ellenőrzött Twitch-adat határozza meg; az előnézet csak a kinézetet mutatja. A médiahibát a kép, videó vagy hang tényleges betöltési hibája váltja ki, nem egy üres mező vagy megszakított lejátszás. Érintőképernyőn is használható. Csökkentett mozgásnál az állapotbeli eltolás, forgatás és nagyítás nem lép életbe.';section.append(note);
  if(statePreview==='none')return section;
  for(const property of listStateProperties(node)){const value=resolveResponsiveValue(node.states?.[statePreview],property.key,state.viewport.device).value;
    const control=propertyInput(property,property.label,value??'',value=>command('states.set',{nodeId:node.id,state:statePreview,device:state.viewport.device,patch:{[property.key]:value}}),{command:'states.set'});control.dataset.stateProperty=property.key;
    if(isNodeEffectivelyLocked(page(),node))for(const input of control.querySelectorAll('input,select,button'))input.disabled=true;
    section.append(control);
    if(hasResponsiveOverride(node.states?.[statePreview],property.key,state.viewport.device)){const reset=document.createElement('button');reset.type='button';reset.className='property-reset';reset.dataset.propertyCommand='states.set';reset.dataset.propertyKey=property.key;reset.textContent='Állapotérték öröklésének visszaállítása';reset.disabled=isNodeEffectivelyLocked(page(),node);reset.onclick=()=>command('states.set',{nodeId:node.id,state:statePreview,device:state.viewport.device,patch:{[property.key]:undefined}});section.append(reset)}
  }
  return section;
}
function renderAccessibilityInspector(node){
  const section=document.createElement('section');section.className='inspector-group';
  const title=document.createElement('div');title.className='inspector-group-title';title.innerHTML='<strong>Akadálymentesség és láthatóság</strong>';section.append(title);
  section.append(renderAccessibilityFields(node,(patch,{render:fullRender=true,typingGroup}={})=>{
    const saved=command('accessibility.set',{nodeId:node.id,patch},{render:fullRender,typingGroup});
    if(saved&&!fullRender){renderCanvas();setStatus(persistenceStatus());syncPublishControls();}
    return saved;
  },{nodes:()=>page()?.nodes||{},pending:flush=>{flushRichTextDraft=flush}}));
  for(const device of ['desktop','tablet','mobile']){
    const label=document.createElement('label');label.className='inspector-toggle';label.dataset.inspectorCommand='element.visibility.set';label.dataset.inspectorKey='visibility.'+device;const input=document.createElement('input');input.type='checkbox';input.checked=isVisibleOnDevice(node,device);input.disabled=isNodeEffectivelyLocked(page(),node)||node.type==='root';input.onchange=()=>{if(command('element.visibility.set',{nodeId:node.id,device,visible:input.checked})===false)input.checked=isVisibleOnDevice(node,device);};label.append(input,document.createTextNode('Látható: '+device));section.append(label);
  }
  if(node.type!=='root'){
    const visibility=getNodeVisibilityState(page(),node.id,state.viewport.device);
    if(!visibility.effectiveVisible){
      const note=document.createElement('p');note.className='visibility-inspector-note';note.setAttribute('role','status');
      const parent=visibility.hiddenByAncestorId?page()?.nodes?.[visibility.hiddenByAncestorId]:null;
      note.textContent=parent
        ?'Ebben a(z) '+state.viewport.device+' nézetben a(z) „'+(parent.name||parent.type)+'” szülőelem rejtett. A saját láthatósági kapcsoló bekapcsolva maradhat; a megjelenéshez a szülőt is engedélyezd.'
        :'Ez az elem a(z) '+state.viewport.device+' nézet publikus oldalán rejtett. A vásznon továbbra is kijelölhető és szerkeszthető.';
      section.append(note);
    }
  }
  if(['heading','text','richtext','button','link','quote','badge'].includes(node.type)){
    const target=canvas.querySelector(`.node[data-node-id="${CSS.escape(node.id)}"]`);let background='rgb(255, 255, 255)',unknown=false,foundBackground=false;
    for(let el=target;el&&el!==canvas;el=el.parentElement){const style=getComputedStyle(el);if((!foundBackground&&style.backgroundImage!=='none')||style.filter!=='none'||Number(style.opacity)<1)unknown=true;if(!foundBackground&&style.backgroundColor!=='rgba(0, 0, 0, 0)'&&style.backgroundColor!=='transparent'){background=style.backgroundColor;foundBackground=true}}
    const css=target?getComputedStyle(target):null,ratio=css&&!unknown?opaqueContrast(css.color,background):null,threshold=css&&(parseFloat(css.fontSize)>=24||(parseFloat(css.fontSize)>=18.66&&Number(css.fontWeight)>=700))?3:4.5;
    const note=document.createElement('p');note.className='content-field-help contrast-feedback';note.textContent=ratio===null?'Áttetsző, képes vagy átmenetes háttérnél a kontrasztot kézzel is ellenőrizd.':`Alapstílus kontrasztja: ${ratio.toFixed(2)}:1 · ${ratio>=threshold?'megfelelő':'alacsony'} (cél: ${threshold}:1). A külön formázott szavakat és az interaktív állapotokat külön is ellenőrizd.`;if(ratio!==null&&ratio<threshold)note.classList.add('layout-warning');section.append(note);
  }
  return section;
}
function renderLayoutInspector(node){
  const section=document.createElement('section');section.className='inspector-group layout-recipes';section.dataset.inspectorCategory='layout';
  const title=document.createElement('div');title.className='inspector-group-title';
  const name=document.createElement('strong');name.textContent=LAYOUT_TYPES.includes(node.type)?'Elrendezési minták':'Szülő és elhelyezés';title.append(name);section.append(title);
  const device=state.viewport.device,parent=page()?.nodes?.[node.parentId];
  const deviceNames={desktop:'Asztali',tablet:'Tablet',mobile:'Mobil'},deviceOrder=['desktop','tablet','mobile'];
  const modeName=mode=>({flex:'Flex',grid:'Grid',block:'Normál folyás'}[mode]);
  const context=document.createElement('p');context.className='layout-context';context.textContent=`Ez az elem: ${modeName(layoutMode(node,device))} · ${deviceNames[device]||device}.`;
  section.append(context);
  if(node.type==='root'&&node.metadata?.editorRootVersion!==1){const enable=document.createElement('button');enable.type='button';enable.className='layout-parent';enable.dataset.inspectorCommand='root.appearance.enable';enable.dataset.inspectorKey='metadata.editorRootVersion';enable.textContent='Oldalgyökér stílusainak használata az előnézetben';enable.onclick=()=>command('root.appearance.enable',{nodeId:node.id});section.append(enable)}
  if(parent){
    const parentButton=document.createElement('button');parentButton.type='button';parentButton.className='layout-parent';parentButton.textContent=`Szülő: ${parent.name||parent.type} · ${modeName(layoutMode(parent,device))}`;
    parentButton.title='A szülő tároló kijelölése. Az oszlopok, irány és a gyermekek közötti távolság ott állítható.';
    parentButton.onclick=()=>command('selection.set',{ids:[parent.id],primaryId:parent.id});section.append(parentButton);
  }
  const help=document.createElement('p');help.className='layout-help';help.textContent='A tároló rendezi el a gyermekeit. Flexnél az irány határozza meg az elosztás tengelyét; Gridnél az oszlopok és sorok adják a rácsot. A gyermek saját növekedése vagy rácshelye csak a megfelelő szülőben hat. A részletes mezők ezt a kapcsolatot követik.';section.append(help);
  if(LAYOUT_TYPES.includes(node.type)){
    const rendered=canvas.querySelector(`.node[data-node-id="${CSS.escape(node.id)}"]`);
    if(!rendered?.classList.contains('managed-layout')){
      const legacy=document.createElement('p');legacy.className='layout-help';legacy.textContent='Ez még a korábbi publikus megjelenést használja, annak automatikus kártyakeretével és mobilos tördelésével. Az alábbi minták valamelyikével bekapcsolható az új, vászonnal egyező elrendezés. Publikálás előtt ellenőrizd az előnézetet.';section.append(legacy);
    }
    const note=document.createElement('p');note.className='layout-help';note.textContent='Az ábra az aktuális nézetet mutatja. Egy minta mindhárom alapnézet elrendezését beállítja, egyetlen visszavonható lépésben. Tartalmat nem cserél és nem publikál. Az elemek saját mérete, pozíciója és rácshelye megmarad; szükség esetén lent automatikus elhelyezés kérhető.';section.append(note);
    const layoutSummary=layout=>layout.display==='grid'?(explicitGridColumnCount(layout.gridTemplateColumns)?explicitGridColumnCount(layout.gridTemplateColumns)+' oszlop':'Automatikus rács'):layout.flexDirection==='column'?(layout.alignItems==='center'?'Középre, egymás alatt':'Egymás alatt'):layout.flexWrap==='wrap'?'Tördelődő sor':layout.justifyContent==='space-between'?'Két szélre':'Egymás mellett';
    const grid=document.createElement('div');grid.className='layout-preset-grid';
    for(const preset of LAYOUT_PRESETS){
      const button=document.createElement('button');button.type='button';button.className='layout-preset';button.dataset.layoutPreset=preset.id;button.dataset.inspectorCommand='layout.preset.apply';button.dataset.inspectorKeys=JSON.stringify([...['display','flexDirection','flexWrap','justifyContent','alignItems','gridTemplateColumns','gridTemplateRows','gap','rowGap','columnGap'].map(key=>`style.${key}`),...['desktop','tablet','mobile'].flatMap(view=>['display','flexDirection','flexWrap','justifyContent','alignItems','gridTemplateColumns','gridTemplateRows','gap','rowGap','columnGap'].map(key=>`responsive.${view}.${key}`)),'metadata.layoutVersion','metadata.layoutPresetId']);button.dataset.inspectorPresetId=preset.id;button.disabled=isNodeEffectivelyLocked(page(),node);button.title=preset.help;button.setAttribute('aria-label',preset.label+' elrendezésminta');
      const activeIndex=Math.max(0,deviceOrder.indexOf(device)),activeLayout=preset.layouts[activeIndex];
      const preview=document.createElement('span');preview.className='layout-preset-preview';preview.dataset.layoutDevice=deviceOrder[activeIndex];preview.dataset.layoutIllustration=activeLayout.display==='grid'?'grid':activeLayout.flexDirection==='column'?(activeLayout.alignItems==='center'?'centered':'column'):activeLayout.flexWrap==='wrap'?'wrap':'row';preview.setAttribute('aria-hidden','true');Object.assign(preview.style,activeLayout);
      const columns=explicitGridColumnCount(activeLayout.gridTemplateColumns),previewCount=activeLayout.display==='grid'?Math.max(3,columns||3):activeLayout.flexWrap==='wrap'?4:3;
      for(let index=0;index<previewCount;index++)preview.append(document.createElement('span'));
      const label=document.createElement('strong');label.textContent=preset.label;
      const summary=document.createElement('span');summary.className='layout-preset-scope-summary';summary.id='layout-preset-scope-'+preset.id;
      for(const [index,view] of deviceOrder.entries()){const item=document.createElement('span');item.dataset.layoutDevice=view;item.classList.toggle('is-current',index===activeIndex);const scope=document.createElement('span');scope.textContent=deviceNames[view];const value=document.createElement('span');value.textContent=layoutSummary(preset.layouts[index]);item.append(scope,value);if(index===activeIndex)item.setAttribute('aria-current','true');summary.append(item);}
      button.setAttribute('aria-describedby',summary.id);const hint=document.createElement('small');hint.textContent=preset.help;button.append(preview,label,summary,hint);
      button.onclick=()=>{if(command('layout.preset.apply',{nodeId:node.id,presetId:preset.id}))setStatus('Reszponzív elrendezés beállítva. Mentés és Publikálás külön művelet.')};grid.append(button);
    }
    section.append(grid);
    const ownLayouts=mountNamedLayoutPresetLibrary(node,device);if(ownLayouts)section.append(ownLayouts);
  }
  const children=getChildren(page(),node.id);
  if(['grid','flex'].includes(layoutMode(node,device))&&children.length){
    const auto=document.createElement('button');auto.type='button';auto.className='layout-auto';auto.dataset.inspectorCommand='layout.children.auto';auto.dataset.inspectorKeys=JSON.stringify(['children.responsive.flexGrow','children.responsive.flexShrink','children.responsive.flexBasis','children.responsive.alignSelf','children.responsive.gridColumn','children.responsive.gridRow','children.responsive.order']);auto.textContent='Gyermekek automatikus elhelyezése';auto.disabled=isNodeEffectivelyLocked(page(),node)||children.some(child=>isNodeEffectivelyLocked(page(),child));
    auto.title=auto.disabled?'Zárolt gyermek miatt az egész művelet nem végezhető el.':'Csak az aktuális nézetben állítja automatikusra a közvetlen gyermekek Flex/Grid elhelyezését. A méret, pozíció, tartalom és más nézetek megmaradnak.';
    auto.onclick=()=>command('layout.children.auto',{nodeId:node.id,device});section.append(auto);
  }
  if(parent&&layoutMode(parent,device)==='grid'){
    const values=resolveNodeStyle(node,device);
    const columns=explicitGridColumnCount(resolveNodeStyle(parent,device).gridTemplateColumns);
    if(gridPlacementExceedsColumns(values.gridColumn,columns)){const warning=document.createElement('p');warning.className='layout-warning';warning.setAttribute('role','status');warning.textContent='A saját oszlophely új, nem tervezett oszlopot nyithat ebben a nézetben. Jelöld ki a szülőt, és válaszd a Gyermekek automatikus elhelyezése műveletet, vagy módosítsd az Oszlophely mezőt.';section.append(warning)}
  }
  return section;
}
function filterInspector(){
  const normalizedSearchText=value=>String(value??'').replace(/\s+/g,' ').trim().toLocaleLowerCase('hu');
  const visibleSearchText=item=>{
    const walker=document.createTreeWalker(item,NodeFilter.SHOW_TEXT);let node,text='';
    while((node=walker.nextNode())){
      let ancestor=node.parentElement,hidden=false;
      while(ancestor&&ancestor!==item){
        if(ancestor.hidden||ancestor.matches('details:not([open])')){hidden=true;break}
        ancestor=ancestor.parentElement;
      }
      if(!hidden)text+=' '+node.nodeValue;
    }
    return text;
  };
  const query=normalizedSearchText(inspectorQuery);
  const multiRows=[...inspector.querySelectorAll('.multi-inspector-field')];
  // Search shared rows as complete controls, not each nested native input.
  // Never hide a pending invalid/shared value: it must remain repairable.
  const fields=[...inspector.querySelectorAll('.field,.typed-inspector-field,.richtext-editor,.typography-role,.layout-preset')].filter(item=>!item.closest('.multi-inspector-field'));
  let matches=0;
  for(const item of new Set(fields)){
    const text=(item.dataset.propertyId||'')+' '+visibleSearchText(item)+' '+(item.title||'');
    const visible=!query||normalizedSearchText(text).includes(query);
    item.hidden=!visible;
    if(visible)matches++;
  }
  for(const group of inspector.querySelectorAll('.inspector-group')){
    const title=group.querySelector(':scope > .inspector-group-title')?.textContent||'';
    const groupFields=[...group.querySelectorAll('.field,.typed-inspector-field,.richtext-editor,.typography-role,.layout-preset')];
    const inheritedTitleMatches=Boolean(query)&&(()=>{
      let parent=group.parentElement?.closest('.inspector-group');
      while(parent){
        const parentTitle=parent.querySelector(':scope > .inspector-group-title')?.textContent||'';
        if(normalizedSearchText(parentTitle).includes(query))return true;
        parent=parent.parentElement?.closest('.inspector-group');
      }
      return false;
    })();
    const titleMatches=Boolean(query)&&normalizedSearchText(title).includes(query);
    const revealGroup=titleMatches||inheritedTitleMatches;
    // A group-title match must reveal its controls, not an empty accordion.
    if(revealGroup)for(const field of groupFields){
      if(field.hidden){field.hidden=false;matches++}
    }
    const visible=query?revealGroup||groupFields.some(item=>!item.hidden):inspectorCategory==='all'||!group.dataset.inspectorCategory||group.dataset.inspectorCategory===inspectorCategory;
    group.hidden=!visible;
  }
  for(const row of multiRows){
    const text=normalizedSearchText((row.dataset.propertyId||'')+' '+(row.getAttribute('aria-label')||'')+' '+row.textContent+' '+(row.title||''));
    const pending=[...row.querySelectorAll('.property-validation')].some(error=>error.dataset.validationKind!=='stored'&&error.textContent.trim());
    row.hidden=Boolean(query)&&!text.includes(query)&&!pending;
    if(!row.hidden)matches++;
  }
  document.dispatchEvent(new CustomEvent('editor-inspector-search-change',{detail:{active:Boolean(query)}}));
  const status=inspector.querySelector('.inspector-search-status');
  if(status)status.textContent=query?`${matches} találat`:'';
}
function knownInspectorProperty(id){return Boolean(getProperty(id))}
function resetInspectorPropertyPreferences(){resetComponentShortcuts();resetNamedAllScopeMulti();resetNamedPropertyPresets();resetNamedStylePresets();resetNamedResponsiveStylePresets();resetNamedPresetCatalog();resetNamedLayoutPresets();clearTimeout(inspectorRecentTimer);inspectorRecentTimer=null;inspectorFavoritePropertyIds=[];inspectorRecentPropertyIds=[];inspectorPropertyPreferencesReady=false;inspectorShortcutPanelOpen=false;inspectorShortcutSelection='';inspectorPreferenceStatus='';inspector?.querySelector('#inspectorPropertyShortcuts')?.remove()}
function inspectorShortcutId(field){
 if(!field)return null;const id=field.dataset.propertyId;if(knownInspectorProperty(id))return id;
 if(!field.matches('.multi-inspector-field')||!field.dataset.propertyKey)return null;
 const matches=listProperties().filter(property=>property.key===field.dataset.propertyKey&&property.command===field.dataset.propertyCommand);
 return matches.length===1?matches[0].id:null;
}
function inspectorShortcutFields(){const map=new Map();for(const field of inspector.querySelectorAll('.field[data-property-id],.multi-inspector-field[data-property-id]')){const id=inspectorShortcutId(field);if(id&&!map.has(id))map.set(id,field)}return map}
function inspectorShortcutDescription(id){const property=getProperty(id);const group=listPropertyGroups().find(row=>row.id===property?.group);return property?property.label+(group?' · '+group.label:''):id}
function setInspectorPreferenceStatus(message){inspectorPreferenceStatus=message;const receipt=$('#inspectorPropertyPreferenceStatus');if(receipt)receipt.textContent=message}
function saveInspectorPropertyPreference(field,ids){
 const ownerUserId=paletteFavoritesUserId;if(!ownerUserId||!inspectorPropertyPreferencesReady||accountPreferenceConflicts.has(field)||state?.persistence?.accountChanged)return Promise.resolve(false);
 const normalized=normalizeInspectorPropertyIds(ids,field==='inspectorFavoritePropertyIds'?MAX_INSPECTOR_FAVORITES:MAX_INSPECTOR_RECENTS,knownInspectorProperty);
 setInspectorPreferenceStatus('Személyes Inspector-beállítás mentése…');
 accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(paletteFavoritesUserId!==ownerUserId||!inspectorPropertyPreferencesReady||accountPreferenceConflicts.has(field)||state?.persistence?.accountChanged)return false;
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId,[field]:normalized,baseRevisions:{[field]:accountPreferenceRevisions[field]}})});
  if(paletteFavoritesUserId!==ownerUserId||!inspectorPropertyPreferencesReady)return false;
  const revision=saved?.data?.revisions?.[field];if(saved?.data?.ownerUserId!==ownerUserId||!Number.isSafeInteger(revision)||revision<=accountPreferenceRevisions[field])throw new Error('Az Inspector fiókbeállítás új verziója nem igazolható.');
  accountPreferenceRevisions[field]=revision;
  const current=field==='inspectorFavoritePropertyIds'?inspectorFavoritePropertyIds:inspectorRecentPropertyIds;
  if(current.join('\0')===normalized.join('\0'))setInspectorPreferenceStatus('Mentve a fiókodhoz. Az oldal piszkozata nem változott.');
  return true;
 }).catch(error=>{
  if(paletteFavoritesUserId!==ownerUserId)return false;
  if(error?.code==='PREFERENCES_CONFLICT'||error?.code==='PREFERENCES_OWNER_CHANGED'){accountPreferenceConflicts.add(field);setInspectorPreferenceStatus('Másik munkamenet módosította a beállítást. Ez a lista helyben maradt, a fiók legfrissebb állapotához töltsd újra az Editort.');mountInspectorPropertyShortcuts();}
  else setInspectorPreferenceStatus('A lista ebben a munkamenetben megmaradt, de a fiókszinkron most nem érhető el.');
  return false;
 });return accountPreferenceWrite;
}
function toggleInspectorPropertyShortcut(id){
 if(!inspectorPropertyPreferencesReady||!paletteFavoritesUserId||accountPreferenceConflicts.has('inspectorFavoritePropertyIds'))return;
 const outcome=toggleInspectorFavorite(inspectorFavoritePropertyIds,id,knownInspectorProperty);if(!outcome.changed){if(outcome.full)setInspectorPreferenceStatus('A kedvenc lista megtelt (32 tulajdonság). Távolíts el egyet.');return}
 inspectorFavoritePropertyIds=outcome.ids;inspectorShortcutSelection=id;mountInspectorPropertyShortcuts(true);void saveInspectorPropertyPreference('inspectorFavoritePropertyIds',inspectorFavoritePropertyIds);
}
function jumpToInspectorProperty(id){
 if(!inspectorShortcutFields().has(id)||!prepareSelectionChange())return false;
 const ownerState=state,ownerPage=page()?.id;
 inspectorQuery='';const input=inspector.querySelector('.inspector-search input');if(input)input.value='';inspectorCategory='all';
 for(const button of inspector.querySelectorAll('[data-inspector-category]'))if(button.tagName==='BUTTON')button.setAttribute('aria-pressed',String(button.dataset.inspectorCategory==='all'));
 filterInspector();requestAnimationFrame(()=>{
  if(state!==ownerState||page()?.id!==ownerPage)return;const field=inspectorShortcutFields().get(id);if(!field?.isConnected)return;
  for(let ancestor=field.parentElement;ancestor&&ancestor!==inspector;ancestor=ancestor.parentElement){if(ancestor.matches('details')&&!ancestor.open)ancestor.open=true;const title=ancestor.matches('.inspector-group')?ancestor.querySelector(':scope > .inspector-group-title'):null;if(title?.getAttribute('aria-expanded')==='false')title.click()}
  const native=[...field.querySelectorAll('input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled])')].find(el=>el.getClientRects().length);const target=native||field;if(!native){field.tabIndex=-1;field.setAttribute('aria-label',inspectorShortcutDescription(id))}field.scrollIntoView({block:'center',behavior:'auto'});target.focus({preventScroll:true});
 });return true;
}
function mountInspectorPropertyShortcuts(restorePinFocus=false){
 const old=$('#inspectorPropertyShortcuts');if(old){inspectorShortcutPanelOpen=old.open;old.remove()}
 if(!inspectorPropertyPreferencesReady||!paletteFavoritesUserId||state?.persistence?.accountChanged)return;
 const fields=[...inspectorShortcutFields().keys()];
 const panel=renderInspectorShortcuts({fields,favorites:inspectorFavoritePropertyIds,recents:inspectorRecentPropertyIds,open:inspectorShortcutPanelOpen,selected:inspectorShortcutSelection,describe:inspectorShortcutDescription,onOpen:value=>{if(panel.isConnected)inspectorShortcutPanelOpen=value},onSelect:id=>{inspectorShortcutSelection=id},onToggle:toggleInspectorPropertyShortcut,onJump:jumpToInspectorProperty,status:inspectorPreferenceStatus,canToggle:!accountPreferenceConflicts.has('inspectorFavoritePropertyIds')});
 inspector.insertBefore(panel,inspector.children[1]||null);if(restorePinFocus)panel.querySelector('#inspectorPinToggle')?.focus({preventScroll:true});
}
inspector.addEventListener('focusin',event=>{
 if(!inspectorPropertyPreferencesReady||!paletteFavoritesUserId||accountPreferenceConflicts.has('inspectorRecentPropertyIds')||!event.target?.matches?.('input:not([type=hidden]),select,textarea'))return;
 const field=event.target.closest('.field[data-property-id],.multi-inspector-field[data-property-id]'),id=inspectorShortcutId(field);if(!id)return;
 const next=recordInspectorRecent(inspectorRecentPropertyIds,id,knownInspectorProperty);if(next.join('\0')===inspectorRecentPropertyIds.join('\0'))return;
 inspectorRecentPropertyIds=next;inspectorShortcutSelection=id;mountInspectorPropertyShortcuts();clearTimeout(inspectorRecentTimer);const owner=paletteFavoritesUserId;
 inspectorRecentTimer=setTimeout(()=>{inspectorRecentTimer=null;if(paletteFavoritesUserId===owner)void saveInspectorPropertyPreference('inspectorRecentPropertyIds',inspectorRecentPropertyIds)},800);
});
function renderInspectorSearch(){
  const wrap=document.createElement('label');wrap.className='inspector-search';
  const title=document.createElement('span');title.textContent='Beállítás keresése';
  const input=document.createElement('input');input.type='search';input.value=inspectorQuery;input.placeholder='Pl. szín, térköz, betűméret';input.setAttribute('aria-label','Beállítás keresése');
  input.oninput=()=>{inspectorQuery=input.value;filterInspector()};
  input.onkeydown=event=>{
    if(event.key!=='Escape'||!input.value)return;
    event.preventDefault();event.stopPropagation();
    input.value='';inspectorQuery='';filterInspector();
    input.focus({preventScroll:true});
  };
  const status=document.createElement('small');status.className='inspector-search-status';status.setAttribute('aria-live','polite');
  wrap.append(title,input,status);inspector.append(wrap);
}
function renderInspectorCategories(){
  const nav=document.createElement('nav');nav.className='inspector-category-nav';nav.setAttribute('aria-label','Stílusbeállítások szűrése');
  for(const [id,label] of [['all','Összes'],['layout','Elrendezés'],['text','Szöveg'],['surface','Felület']]){
    const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.inspectorCategory=id;button.setAttribute('aria-pressed',String(inspectorCategory===id));
    button.onclick=()=>{inspectorCategory=id;nav.querySelectorAll('button').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));filterInspector()};nav.append(button);
  }
  return nav;
}
function renderTypographyPresets(node){
  const section=document.createElement('section');section.className='inspector-group typography-roles';section.dataset.inspectorCategory='text';
  const title=document.createElement('div');title.className='inspector-group-title';title.innerHTML='<strong>Szövegstílusok</strong><small>8 szerep</small>';section.append(title);
  const hint=document.createElement('p');hint.className='typography-role-hint';hint.textContent='Az egész elem alapstílusa az aktuális nézetben. A külön formázott szavak felülírhatják; ezek a Tartalom fülön visszaállíthatók.';section.append(hint);
  const grid=document.createElement('div');grid.className='typography-role-grid';
  for(const preset of TYPOGRAPHY_PRESETS){
    const button=document.createElement('button');button.type='button';button.className='typography-role';button.dataset.typographyPreset=preset.id;button.title=preset.help;button.setAttribute('aria-label',preset.label+' szövegstílus');
    const patch=typographyPresetPatch(preset.id,state.viewport.device);button.dataset.propertyCommand='responsive.set';button.dataset.propertyKeys=JSON.stringify(Object.keys(patch));
    const sample=document.createElement('span');sample.textContent=preset.sample;sample.className='typography-role-sample';sample.style.fontFamily=preset.patch.fontFamily||'system-ui';sample.style.fontWeight=preset.patch.fontWeight;sample.style.fontStyle=preset.patch.fontStyle||'normal';
    const label=document.createElement('strong');label.textContent=preset.label;button.append(sample,label);button.disabled=isNodeEffectivelyLocked(page(),node);button.onclick=()=>command('responsive.set',{nodeId:node.id,device:state.viewport.device,patch});grid.append(button);
  }
  section.append(grid);return section;
}
function editorSiteScope(){return String(state?.document?.siteId||location.origin)}
let copiedContainerResponsive=null;
function containerRuleClipboardScope(){return {site:editorSiteScope(),owner:loadedEditorScopes.get(state)?.ownerUserId||paletteFavoritesUserId}}
function canPasteContainerRule(){const scope=containerRuleClipboardScope();return Boolean(scope.owner&&copiedContainerResponsive?.owner===scope.owner&&copiedContainerResponsive?.site===scope.site&&!state?.persistence?.accountChanged)}
function copiedContainerPatch(){const {measure,threshold,mode}=copiedContainerResponsive.value;return {measure,threshold,mode}}

const propertyPresetContract={lookup:getProperty,normalize:(property,value)=>{const normalized=normalizeInspectorValue(property,value);if(!isAllowlistedDesignControlStyle(property.key,normalized))throw Error('Érvénytelen hordozható stílus.');return normalized}};
let namedPropertyPresets=[],namedPropertyPresetsReady=false,namedPropertyPresetBusy=false,namedPropertyPresetOpen=false,namedPropertyPresetId='',namedPropertyPresetName='',namedPropertyPresetStatus='',namedPropertyPresetTransferOpen=false,namedPropertyPresetMultiOpen=false,namedPropertyPresetImport=null;
function resetNamedPropertyPresets(){namedPropertyPresets=[];namedPropertyPresetsReady=false;namedPropertyPresetBusy=false;namedPropertyPresetOpen=false;namedPropertyPresetId='';namedPropertyPresetName='';namedPropertyPresetStatus='';namedPropertyPresetTransferOpen=false;namedPropertyPresetMultiOpen=false;namedPropertyPresetImport=null;$('#inspectorNamedPropertyPresets')?.remove();$('#inspectorNamedPropertyMultiApply')?.remove()}
function refreshNamedPropertyPresetPanel(focusId=null){
 if(!state||state.persistence?.accountChanged)return;
 const old=$('#inspectorNamedPropertyPresets'),node=state.selection.ids.length===1?page()?.nodes?.[state.selection.primaryId]:null;
 if(old?.isConnected&&node){captureInspectorGroupDisclosure();const next=mountNamedPropertyPresetLibrary(node,state.viewport.device);if(next)old.replaceWith(next);else old.remove();if(focusId)requestAnimationFrame(()=>document.getElementById(focusId)?.focus({preventScroll:true}));return}
 const host=$('#inspectorBody .multi-inspector'),previous=$('#inspectorNamedPropertyMultiApply'),ownerState=state,ownerPage=page()?.id,ownerIds=[...state.selection.ids],device=state.viewport.device,ownerSite=editorSiteScope();
 if(!host?.isConnected||ownerIds.length<2)return;captureInspectorGroupDisclosure();
 const ensure=()=>state===ownerState&&page()?.id===ownerPage&&editorSiteScope()===ownerSite&&state.viewport.device===device&&state.selection.ids.length===ownerIds.length&&ownerIds.every(id=>state.selection.ids.includes(id)&&page()?.nodes?.[id]);
 const nodes=ownerIds.map(id=>page()?.nodes?.[id]);if(nodes.some(n=>!n))return;
 const next=mountNamedPropertyPresetMultiApply(nodes,device,ensure);
 if(previous?.isConnected){if(next)previous.replaceWith(next);else previous.remove()}else if(next)host.append(next);
}
function saveNamedPropertyPresets(next,selected){
 const owner=paletteFavoritesUserId,field='namedPropertyGroupPresets';
 if(!owner||!namedPropertyPresetsReady||namedPropertyPresetBusy||accountPreferenceConflicts.has(field)||!isValidNamedPropertyGroupPresets(next,propertyPresetContract)||state?.persistence?.accountChanged)return false;
 namedPropertyPresetBusy=true;namedPropertyPresetStatus='Minta mentése a fiókodhoz…';refreshNamedPropertyPresetPanel();
 accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(paletteFavoritesUserId!==owner||!namedPropertyPresetsReady||accountPreferenceConflicts.has(field)||state?.persistence?.accountChanged)return;
  const revision=accountPreferenceRevisions[field];
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId:owner,[field]:next,baseRevisions:{[field]:revision}})});
  if(paletteFavoritesUserId!==owner||!namedPropertyPresetsReady)return;
  if(saved?.data?.ownerUserId!==owner||!Number.isSafeInteger(saved?.data?.revisions?.[field])||saved.data.revisions[field]<=revision||!isValidNamedPropertyGroupPresets(saved?.data?.[field],propertyPresetContract)||JSON.stringify(saved.data[field])!==JSON.stringify(next))throw Error('A fiókmentés nem igazolható.');
  accountPreferenceRevisions[field]=saved.data.revisions[field];namedPropertyPresets=normalizeNamedPropertyGroupPresets(saved.data[field],propertyPresetContract);namedPropertyPresetId=selected;namedPropertyPresetName='';namedPropertyPresetImport=null;namedPropertyPresetStatus='Mentve a fiókodhoz. Az oldal nem változott.';
 }).catch(error=>{if(paletteFavoritesUserId!==owner)return;if(error?.code==='PREFERENCES_OWNER_CHANGED'||error?.code==='EDITOR_ACCOUNT_CHANGED'||error?.status===401||error?.status===403){handleEditorAccountChanged();return}if(error?.code==='PREFERENCES_CONFLICT'){accountPreferenceConflicts.add(field);namedPropertyPresetStatus='Másik munkamenet módosította a könyvtárat. Töltsd újra az Editort.'}else namedPropertyPresetStatus='A személyes minta mentése sikertelen; a korábbi lista megmaradt.'}).finally(()=>{if(paletteFavoritesUserId===owner){namedPropertyPresetBusy=false;refreshNamedPropertyPresetPanel('propertyPresetLibrarySelect');refreshNamedPresetCatalog()}});
 return true;
}
async function currentPropertyPresetOwner(expected){
 let session;try{session=await api('/api/auth/session')}catch(error){if(error?.status===401||error?.status===403||error?.code==='PREFERENCES_OWNER_CHANGED'){handleEditorAccountChanged();return false}throw error}
 if(session?.data?.authenticated!==true||session.data.user?.id!==expected){handleEditorAccountChanged();return false}
 return paletteFavoritesUserId===expected&&!state?.persistence?.accountChanged;
}
async function exportPropertyPresetFile(owner){
 if(!owner||paletteFavoritesUserId!==owner||!namedPropertyPresetsReady||namedPropertyPresetBusy||accountPreferenceConflicts.has('namedPropertyGroupPresets')||!namedPropertyPresets.length)return;
 namedPropertyPresetBusy=true;refreshNamedPropertyPresetPanel();
 try{if(!await currentPropertyPresetOwner(owner))return;const serialized=exportNamedPropertyGroupPresetLibrary(namedPropertyPresets,propertyPresetContract),url=URL.createObjectURL(new Blob([serialized],{type:'application/json'}));const anchor=document.createElement('a');anchor.href=url;anchor.download='youfreely-tulajdonsagmintak.json';document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);namedPropertyPresetStatus='A személyes mintafájl elkészült.'}
 catch(error){if(paletteFavoritesUserId===owner)namedPropertyPresetStatus=error.message||'A minták exportja sikertelen.'}
 finally{if(paletteFavoritesUserId===owner){namedPropertyPresetBusy=false;refreshNamedPropertyPresetPanel('exportNamedPropertyPresets')}}
}
async function previewPropertyPresetFile(file,owner){
 const field='namedPropertyGroupPresets',revision=accountPreferenceRevisions[field];
 if(!owner||paletteFavoritesUserId!==owner||!namedPropertyPresetsReady||namedPropertyPresetBusy||accountPreferenceConflicts.has(field))return;
 namedPropertyPresetImport=null;namedPropertyPresetBusy=true;refreshNamedPropertyPresetPanel();
 try{if(!file||file.size>NAMED_PROPERTY_GROUP_PRESET_TRANSFER_MAX_BYTES)throw Error('A mintafájl túl hosszú vagy érvénytelen.');if(!await currentPropertyPresetOwner(owner))return;const text=await file.text();if(paletteFavoritesUserId!==owner||accountPreferenceRevisions[field]!==revision||state?.persistence?.accountChanged)return;
  const imported=importNamedPropertyGroupPresetLibrary(text,propertyPresetContract),next=planNamedPropertyGroupPresetImport(namedPropertyPresets,imported,()=> 'property-'+crypto.randomUUID(),propertyPresetContract);
  namedPropertyPresetImport={owner,revision,next,preview:imported.map(item=>({label:item.label,groupLabel:listPropertyGroups().find(group=>group.id===item.group)?.label||item.group,count:item.entries.length}))};namedPropertyPresetStatus=imported.length+' új minta ellenőrizve. Csak a Hozzáadás gombbal kerülnek a fiókkönyvtárba.';
 }catch(error){if(paletteFavoritesUserId===owner)namedPropertyPresetStatus=error.message||'Az importellenőrzés sikertelen.'}
 finally{if(paletteFavoritesUserId===owner){namedPropertyPresetBusy=false;refreshNamedPropertyPresetPanel()}}
}
function applyPropertyPresetImport(owner){
 const pending=namedPropertyPresetImport,field='namedPropertyGroupPresets';
 if(!pending||pending.owner!==owner||paletteFavoritesUserId!==owner||pending.revision!==accountPreferenceRevisions[field]||state?.persistence?.accountChanged)return;
 saveNamedPropertyPresets(pending.next,pending.next.at(-1)?.id||'');
}
function planNamedPropertyPresetTarget(preset,target,physical){
 if(!preset||!target||state?.persistence?.accountChanged||state?.persistence?.authoredFrozen||isNodeEffectivelyLocked(page(),target))return {valid:false,patch:{},skipped:[]};
 return planInspectorGroupPaste(preset,groupCopyProperties(target),{normalize:(property,value)=>normalizeGroupCopyValue(target,property,value),isRelevant:property=>isLayoutPropertyRelevant(property,target,target.parentId?getNode(page(),target.parentId):null,physical)});
}
function mountNamedPropertyPresetMultiApply(nodes,device,ensureContext){
 const owner=paletteFavoritesUserId,scope=canvasAuthorScope(page(),device),ownerPage=page()?.id,ownerState=state,ownerIds=nodes.map(node=>node.id),field='namedPropertyGroupPresets',ready=Boolean(owner&&namedPropertyPresetsReady&&!accountPreferenceConflicts.has(field));
 if(!ready||!namedPropertyPresets.length)return null;
 if(!namedPropertyPresets.some(item=>item.id===namedPropertyPresetId))namedPropertyPresetId=namedPropertyPresets[0]?.id||'';
 const selected=namedPropertyPresets.find(item=>item.id===namedPropertyPresetId);
 const current=()=>state===ownerState&&page()?.id===ownerPage&&state.viewport.device===device&&canvasAuthorScope(page(),device).device===scope.device&&paletteFavoritesUserId===owner&&namedPropertyPresetsReady&&!accountPreferenceConflicts.has(field)&&!state.persistence.accountChanged&&ensureContext();
 const plans=()=>ownerIds.map((id,index)=>{const node=page()?.nodes?.[id],plan=planNamedPropertyPresetTarget(selected,node,device);return {id,index,label:node?.name||node?.type||'Elem',valid:plan.valid,patch:plan.patch,skipped:plan.skipped.length,rows:node?groupCopyPreviewRows(node,device,plan.patch):[]}});
 const initial=plans();
 const panel=renderNamedPropertyPresetMultiApply({items:namedPropertyPresets,selected:namedPropertyPresetId,open:namedPropertyPresetMultiOpen,ready,busy:namedPropertyPresetBusy,targetLabel:inspectorResponsiveViewLabel(scope),targets:initial,onOpen:value=>{namedPropertyPresetMultiOpen=value},
 onSelect:id=>{if(!current()||!namedPropertyPresets.some(item=>item.id===id))return;namedPropertyPresetId=id;const previous=$('#inspectorNamedPropertyMultiApply');if(!previous?.isConnected)return;captureInspectorGroupDisclosure();const next=mountNamedPropertyPresetMultiApply(ownerIds.map(id=>page().nodes[id]),device,ensureContext);if(next)previous.replaceWith(next);requestAnimationFrame(()=>$('#propertyPresetMultiSelect')?.focus({preventScroll:true}))},
 onApply:()=>{if(!current()||namedPropertyPresetBusy||namedPropertyPresetId!==selected?.id||!prepareSelectionChange()||!current())return;const latest=namedPropertyPresets.find(item=>item.id===selected.id);if(!latest||JSON.stringify(latest)!==JSON.stringify(selected))return;const targets=plans();if(!targets.length||targets.some(t=>!t.valid))return;
  try{executeBatch(state,targets.map(target=>({type:'responsive.set',payload:{nodeId:target.id,device,patch:target.patch}})),{label:'Saját tulajdonságminta a kijelölésre',atomic:true});queueLocalCrashSnapshot();render();recordNamedPresetUse(selected.id);setStatus(targets.length+' elem saját mintája alkalmazva — egyetlen Visszavonás, mentés szükséges.');requestAnimationFrame(()=>$('#applyNamedPropertyPresetMultiple')?.focus({preventScroll:true}))}catch(error){showError(error)}
 }});
 panel.querySelector('#applyNamedPropertyPresetMultiple').dataset.inspectorCommand='responsive.set';return panel;
}
function mountNamedPropertyPresetLibrary(node,physical){
 const owner=paletteFavoritesUserId,ownerState=state,ownerPage=page()?.id,ownerNode=node.id,scope=canvasAuthorScope(page(),physical),field='namedPropertyGroupPresets',ready=Boolean(owner&&namedPropertyPresetsReady&&!accountPreferenceConflicts.has(field));
 if(!namedPropertyPresets.some(item=>item.id===namedPropertyPresetId))namedPropertyPresetId=namedPropertyPresets[0]?.id||'';
 const current=()=>state===ownerState&&page()?.id===ownerPage&&page()?.nodes?.[ownerNode]&&state.selection.ids.length===1&&state.selection.primaryId===ownerNode&&state.viewport.device===physical&&canvasAuthorScope(page(),physical).device===scope.device&&paletteFavoritesUserId===owner&&!state.persistence.accountChanged;
 const source=inspectorGroupSource(node,inspectorGroupChoice,physical),portable=portablePropertyGroupSnapshot(source,propertyPresetContract),selected=namedPropertyPresets.find(item=>item.id===namedPropertyPresetId);
 const pastePlan=target=>planNamedPropertyPresetTarget(selected,target,physical);
 const target=pastePlan(node),makeId=()=> 'property-'+crypto.randomUUID();
 const mutate=fn=>{if(!ready||namedPropertyPresetBusy||!current())return;try{const result=fn();saveNamedPropertyPresets(result.items,result.selected)}catch(error){namedPropertyPresetStatus=error.message;refreshNamedPropertyPresetPanel('propertyPresetLibraryName')}};
 const panel=renderNamedPropertyGroupPresets({items:namedPropertyPresets,selected:namedPropertyPresetId,open:namedPropertyPresetOpen,name:namedPropertyPresetName,groupLabel:listPropertyGroups().find(group=>group.id===inspectorGroupChoice)?.label||'',sourceCount:portable.entries.length,skipped:portable.skipped.length,sourceLabel:inspectorResponsiveViewLabel(scope),targetLabel:inspectorResponsiveViewLabel(scope),applyCount:Object.keys(target.patch).length,applySkipped:target.skipped.length,previewRows:groupCopyPreviewRows(node,physical,target.patch),busy:namedPropertyPresetBusy,ready,editable:!state.persistence.authoredFrozen&&!isNodeEffectivelyLocked(page(),node),status:namedPropertyPresetStatus,canReplace:Boolean(selected&&selected.group===source.group&&portable.entries.length),transferOpen:namedPropertyPresetTransferOpen,importPreview:namedPropertyPresetImport?.owner===owner&&namedPropertyPresetImport?.revision===accountPreferenceRevisions[field]?namedPropertyPresetImport.preview:[],onTransferOpen:value=>{namedPropertyPresetTransferOpen=value},onExport:()=>void exportPropertyPresetFile(owner),onImportFile:file=>void previewPropertyPresetFile(file,owner),onImportApply:()=>applyPropertyPresetImport(owner),onImportCancel:()=>{namedPropertyPresetImport=null;namedPropertyPresetStatus='Importelőnézet elvetve.';refreshNamedPropertyPresetPanel('importNamedPropertyPresetsFile')},onOpen:value=>{namedPropertyPresetOpen=value},onSelect:id=>{if(current()){namedPropertyPresetId=id;refreshNamedPropertyPresetPanel('propertyPresetLibrarySelect')}},onName:value=>{namedPropertyPresetName=value},
 onSave:()=>mutate(()=>{if(!prepareSelectionChange()||!current())throw Error('Javítsd a jelzett mezőt a minta mentése előtt.');const items=createNamedPropertyGroupPreset(namedPropertyPresets,inspectorGroupSource(page().nodes[ownerNode],inspectorGroupChoice,physical),namedPropertyPresetName,makeId,propertyPresetContract);return {items,selected:items.at(-1).id}}),
 onRename:()=>mutate(()=>({items:renameNamedPropertyGroupPreset(namedPropertyPresets,namedPropertyPresetId,namedPropertyPresetName,propertyPresetContract),selected:namedPropertyPresetId})),
 onDuplicate:()=>mutate(()=>{const items=duplicateNamedPropertyGroupPreset(namedPropertyPresets,namedPropertyPresetId,namedPropertyPresetName,makeId,propertyPresetContract);return {items,selected:items.at(-1).id}}),
 onReplace:()=>mutate(()=>{if(!prepareSelectionChange()||!current())throw Error('Javítsd a jelzett mezőt a minta frissítése előtt.');if(!confirm('Frissíted a kijelölt saját mintát az aktuális csoportértékekkel? A korábban alkalmazott elemek változatlanok.'))throw Error('A mintafrissítés megszakítva.');return {items:replaceNamedPropertyGroupPreset(namedPropertyPresets,namedPropertyPresetId,inspectorGroupSource(page().nodes[ownerNode],inspectorGroupChoice,physical),propertyPresetContract),selected:namedPropertyPresetId}}),
 onDelete:()=>{if(!current()||!confirm('Törlöd a kiválasztott saját tulajdonságmintát? Az oldal nem változik.'))return;mutate(()=>({items:removeNamedPropertyGroupPreset(namedPropertyPresets,namedPropertyPresetId,propertyPresetContract),selected:''}))},
 onApply:()=>{if(!ready||namedPropertyPresetBusy||!current()||!prepareSelectionChange()||!current()||state.persistence.authoredFrozen||isNodeEffectivelyLocked(page(),page().nodes[ownerNode]))return;const next=pastePlan(page().nodes[ownerNode]);if(next.valid&&command('responsive.set',{nodeId:ownerNode,device:physical,patch:next.patch})){recordNamedPresetUse(selected.id);setStatus('Saját tulajdonságminta alkalmazva — mentés szükséges.');requestAnimationFrame(()=>$('#applyNamedPropertyGroupPreset')?.focus({preventScroll:true}))}}
 });
 const apply=panel.querySelector('#applyNamedPropertyGroupPreset');apply.dataset.inspectorCommand='responsive.set';apply.dataset.inspectorKeys=JSON.stringify(Object.keys(target.patch).map(key=>'responsive.'+scope.device+'.'+key));
 return panel;
}
let namedStylePresets=[],namedStylePresetsReady=false,namedStylePresetBusy=false,namedStylePresetOpen=false,namedStylePresetId='',namedStylePresetName='',namedStylePresetStatus='',namedStylePresetTransferOpen=false,namedStylePresetImport=null,namedStylePresetMultiOpen=false,namedStylePresetAllScopesOpen=false;
function resetNamedStylePresets(){namedStylePresets=[];namedStylePresetsReady=false;namedStylePresetBusy=false;namedStylePresetOpen=false;namedStylePresetId='';namedStylePresetName='';namedStylePresetStatus='';namedStylePresetTransferOpen=false;namedStylePresetImport=null;namedStylePresetMultiOpen=false;namedStylePresetAllScopesOpen=false;$('#inspectorNamedStylePresets')?.remove();$('#inspectorNamedStyleMultiApply')?.remove()}
function refreshNamedStylePresetPanel(focusId=null){
 if(!state||state.persistence?.accountChanged)return;
 const old=$('#inspectorNamedStylePresets'),node=state.selection.ids.length===1?page()?.nodes?.[state.selection.primaryId]:null;
 if(old?.isConnected&&node){
  captureInspectorGroupDisclosure();const next=mountNamedStylePresetLibrary(node,state.viewport.device);if(next)old.replaceWith(next);else old.remove();
  if(focusId)requestAnimationFrame(()=>document.getElementById(focusId)?.focus({preventScroll:true}));return;
 }
 const host=$('#inspectorBody .multi-inspector'),previous=$('#inspectorNamedStyleMultiApply'),ownerState=state,ownerPage=page()?.id,ownerIds=[...state.selection.ids],device=state.viewport.device,ownerSite=editorSiteScope();
 if(!host?.isConnected||ownerIds.length<2)return;captureInspectorGroupDisclosure();
 const ensure=()=>state===ownerState&&page()?.id===ownerPage&&editorSiteScope()===ownerSite&&state.viewport.device===device&&state.selection.ids.length===ownerIds.length&&ownerIds.every(id=>state.selection.ids.includes(id)&&page()?.nodes?.[id]);
 const nodes=ownerIds.map(id=>page()?.nodes?.[id]);if(nodes.some(n=>!n))return;
 const next=mountNamedStylePresetMultiApply(nodes,device,ensure);
 if(previous?.isConnected){if(next)previous.replaceWith(next);else previous.remove()}else if(next)host.append(next);
}
function saveNamedStylePresets(next,selected){
 const owner=paletteFavoritesUserId,field='namedStylePresets';
 if(!owner||!namedStylePresetsReady||namedStylePresetBusy||accountPreferenceConflicts.has(field)||!isValidNamedStylePresets(next,propertyPresetContract)||state?.persistence?.accountChanged)return false;
 namedStylePresetBusy=true;namedStylePresetStatus='Megjelenésminta mentése a fiókodhoz…';refreshNamedStylePresetPanel();
 accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(paletteFavoritesUserId!==owner||!namedStylePresetsReady||accountPreferenceConflicts.has(field)||state?.persistence?.accountChanged)return;
  const revision=accountPreferenceRevisions[field];
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId:owner,[field]:next,baseRevisions:{[field]:revision}})});
  if(paletteFavoritesUserId!==owner||!namedStylePresetsReady)return;
  if(saved?.data?.ownerUserId!==owner||!Number.isSafeInteger(saved?.data?.revisions?.[field])||saved.data.revisions[field]<=revision||!isValidNamedStylePresets(saved?.data?.[field],propertyPresetContract)||JSON.stringify(saved.data[field])!==JSON.stringify(next))throw Error('A fiókmentés nem igazolható.');
  accountPreferenceRevisions[field]=saved.data.revisions[field];namedStylePresets=normalizeNamedStylePresets(saved.data[field],propertyPresetContract);namedStylePresetId=selected;namedStylePresetName='';namedStylePresetImport=null;namedStylePresetStatus='Mentve a fiókodhoz. Az oldal változatlan.';
 }).catch(error=>{if(paletteFavoritesUserId!==owner)return;if(error?.code==='PREFERENCES_OWNER_CHANGED'||error?.code==='EDITOR_ACCOUNT_CHANGED'||error?.status===401||error?.status===403){handleEditorAccountChanged();return}if(error?.code==='PREFERENCES_CONFLICT'){accountPreferenceConflicts.add(field);namedStylePresetStatus='Másik munkamenet módosította a megjelenéskönyvtárat. Töltsd újra az Editort.'}else namedStylePresetStatus='A személyes megjelenésminta mentése sikertelen; a korábbi lista megmaradt.'}).finally(()=>{if(paletteFavoritesUserId===owner){namedStylePresetBusy=false;refreshNamedStylePresetPanel('stylePresetLibrarySelect');refreshNamedPresetCatalog()}});
 return true;
}
function currentAppearanceSource(node,device){
 const parent=node.parentId?getNode(page(),node.parentId):null,entries=[],seen=new Set();let skipped=0;
 for(const property of groupCopyProperties(node)){
  if(!isPortableAppearanceProperty(property)||seen.has(property.key)||!isLayoutPropertyRelevant(property,node,parent,device))continue;
  const resolved=resolveResponsiveValue(node.responsive,property.key,device),raw=resolved.value!==undefined?resolved.value:node.style?.[property.key];
  if(raw===undefined||raw===null||raw==='')continue;
  try{const value=normalizeGroupCopyValue(node,property,raw);entries.push({id:property.id,key:property.key,value});seen.add(property.key)}catch{skipped++}
 }
 const portable=portableStyleSnapshot(entries,propertyPresetContract);return {entries:portable.entries,skipped:skipped+portable.skipped.length};
}
async function exportStylePresetFile(owner){
 const field='namedStylePresets';if(!owner||paletteFavoritesUserId!==owner||!namedStylePresetsReady||namedStylePresetBusy||accountPreferenceConflicts.has(field)||!namedStylePresets.length)return;
 namedStylePresetBusy=true;refreshNamedStylePresetPanel();
 try{if(!await currentPropertyPresetOwner(owner))return;const serialized=exportNamedStylePresetLibrary(namedStylePresets,propertyPresetContract),url=URL.createObjectURL(new Blob([serialized],{type:'application/json'}));const anchor=document.createElement('a');anchor.href=url;anchor.download='youfreely-megjelenesmintak.json';document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);namedStylePresetStatus='A személyes megjelenésmintafájl elkészült.'}
 catch(error){if(paletteFavoritesUserId===owner)namedStylePresetStatus=error.message||'A megjelenésminták exportja sikertelen.'}
 finally{if(paletteFavoritesUserId===owner){namedStylePresetBusy=false;refreshNamedStylePresetPanel('exportNamedStylePresets')}}
}
async function previewStylePresetFile(file,owner){
 const field='namedStylePresets',revision=accountPreferenceRevisions[field];
 if(!owner||paletteFavoritesUserId!==owner||!namedStylePresetsReady||namedStylePresetBusy||accountPreferenceConflicts.has(field))return;
 namedStylePresetImport=null;namedStylePresetBusy=true;refreshNamedStylePresetPanel();
 try{if(!file||file.size>NAMED_STYLE_PRESET_TRANSFER_MAX_BYTES)throw Error('A megjelenésmintafájl túl hosszú vagy érvénytelen.');if(!await currentPropertyPresetOwner(owner))return;const text=await file.text();if(paletteFavoritesUserId!==owner||accountPreferenceRevisions[field]!==revision||state?.persistence?.accountChanged)return;
  const imported=importNamedStylePresetLibrary(text,propertyPresetContract),next=planNamedStylePresetImport(namedStylePresets,imported,()=> 'style-'+crypto.randomUUID(),propertyPresetContract);
  namedStylePresetImport={owner,revision,next,preview:imported.map(item=>({label:item.label,count:item.entries.length}))};namedStylePresetStatus=imported.length+' új megjelenésminta ellenőrizve. Csak a Hozzáadás gombbal kerülnek a fiókkönyvtárba.';
 }catch(error){if(paletteFavoritesUserId===owner)namedStylePresetStatus=error.message||'Az importellenőrzés sikertelen.'}
 finally{if(paletteFavoritesUserId===owner){namedStylePresetBusy=false;refreshNamedStylePresetPanel()}}
}
function applyStylePresetImport(owner){
 const pending=namedStylePresetImport,field='namedStylePresets';
 if(!pending||pending.owner!==owner||paletteFavoritesUserId!==owner||pending.revision!==accountPreferenceRevisions[field]||state?.persistence?.accountChanged)return;
 saveNamedStylePresets(pending.next,pending.next.at(-1)?.id||'');
}
function planNamedStylePresetTarget(preset,target,device){
 if(!preset||!target||state.persistence.accountChanged||state.persistence.authoredFrozen||isNodeEffectivelyLocked(page(),target))return {patch:{},skipped:[],valid:false};
 const parent=target.parentId?getNode(page(),target.parentId):null;
 return planNamedStylePreset(preset,groupCopyProperties(target),{normalize:(property,value)=>normalizeGroupCopyValue(target,property,value),isRelevant:p=>isLayoutPropertyRelevant(p,target,parent,device)});
}
function mountNamedStylePresetMultiApply(nodes,device,ensureContext){
 const owner=paletteFavoritesUserId,scope=canvasAuthorScope(page(),device),ownerPage=page()?.id,ownerState=state,ownerSite=editorSiteScope(),ownerIds=nodes.map(node=>node.id),field='namedStylePresets',ready=Boolean(owner&&namedStylePresetsReady&&!accountPreferenceConflicts.has(field));
 if(!ready||!namedStylePresets.length)return null;
 if(!namedStylePresets.some(item=>item.id===namedStylePresetId))namedStylePresetId=namedStylePresets[0]?.id||'';
 const selected=namedStylePresets.find(item=>item.id===namedStylePresetId);
 const current=()=>state===ownerState&&page()?.id===ownerPage&&editorSiteScope()===ownerSite&&state.viewport.device===device&&canvasAuthorScope(page(),device).device===scope.device&&paletteFavoritesUserId===owner&&namedStylePresetsReady&&!accountPreferenceConflicts.has(field)&&!state.persistence.accountChanged&&ensureContext();
 const plans=()=>ownerIds.map((id,index)=>{const node=page()?.nodes?.[id],plan=planNamedStylePresetTarget(selected,node,device);return {id,index,label:node?.name||node?.type||'Elem',valid:plan.valid,patch:plan.patch,skipped:plan.skipped.length,rows:node?groupCopyPreviewRows(node,device,plan.patch):[]}});
 // Compute the selected targets before the native disclosure opens, so a
 // same-task reader never sees a transient 0/0 compatibility receipt.
 const initial=plans();
 const panel=renderNamedStyleMultiApply({items:namedStylePresets,selected:namedStylePresetId,open:namedStylePresetMultiOpen,ready,busy:namedStylePresetBusy,targetLabel:inspectorResponsiveViewLabel(scope),targets:initial,onOpen:value=>{namedStylePresetMultiOpen=value},
  onSelect:id=>{if(!current()||!namedStylePresets.some(item=>item.id===id))return;namedStylePresetId=id;refreshNamedStylePresetPanel();requestAnimationFrame(()=>$('#stylePresetMultiSelect')?.focus({preventScroll:true}))},
  onApply:()=>{if(!current()||namedStylePresetBusy||namedStylePresetId!==selected?.id||!prepareSelectionChange()||!current())return;const latest=namedStylePresets.find(item=>item.id===selected.id);if(!latest||JSON.stringify(latest)!==JSON.stringify(selected))return;const targets=plans();if(!targets.length||targets.some(t=>!t.valid))return;
   try{executeBatch(state,targets.map(target=>({type:'responsive.set',payload:{nodeId:target.id,device,patch:target.patch}})),{label:'Saját megjelenésminta a kijelölésre',atomic:true});queueLocalCrashSnapshot();render();recordNamedPresetUse(selected.id);setStatus(targets.length+' elem megjelenésmintája alkalmazva — egyetlen Visszavonás, mentés szükséges.');requestAnimationFrame(()=>$('#applyNamedStylePresetMultiple')?.focus({preventScroll:true}))}catch(error){showError(error)}
  }
 });
 panel.querySelector('#applyNamedStylePresetMultiple').dataset.inspectorCommand='responsive.set';return panel;
}

function planNamedStyleAllTargetScopes(preset,target,physical){
 if(!preset||!target||state.persistence.accountChanged||state.persistence.authoredFrozen||isNodeEffectivelyLocked(page(),target))return {valid:false,targets:[]};
 const authored=canvasAuthorScope(page(),physical),registry=authored.registry,scopes=registry?registry.registry.scopes:[{id:'desktop',label:'Asztali'},{id:'tablet',label:'Tablet'},{id:'mobile',label:'Telefon'}],parent=target.parentId?getNode(page(),target.parentId):null,properties=groupCopyProperties(target);
 const plan=planNamedStylePresetAllScopes(preset,properties,{scopeIds:scopes.map(s=>s.id),normalize:(property,value)=>normalizeGroupCopyValue(target,property,value),isRelevant:(property,id)=>coreIsLayoutPropertyRelevant(property,target,parent,id,registry)});
 return {valid:plan.valid,targets:plan.targets.map(t=>({...t,label:scopes.find(s=>s.id===t.device)?.label||t.device,rows:inspectorGroupPatchPreview(t.patch,properties,property=>{const resolved=registry?registry.resolveResponsiveValue(target.responsive,property.key,t.device):coreResolveResponsiveValue(target.responsive,property.key,t.device);return {value:resolved.value!==undefined?resolved.value:target.style?.[property.key],own:registry?Object.hasOwn(target.responsive?.[t.device]??{},property.key):coreHasResponsiveOverride(target.responsive,property.key,t.device)}})}))};
}
function mountNamedStylePresetLibrary(node,device){
 const owner=paletteFavoritesUserId,ownerState=state,ownerPage=page()?.id,ownerNode=node.id,ownerSite=editorSiteScope(),scope=canvasAuthorScope(page(),device),field='namedStylePresets',ready=Boolean(owner&&namedStylePresetsReady&&!accountPreferenceConflicts.has(field));
 if(!namedStylePresets.some(item=>item.id===namedStylePresetId))namedStylePresetId=namedStylePresets[0]?.id||'';
 const current=()=>state===ownerState&&page()?.id===ownerPage&&page()?.nodes?.[ownerNode]&&editorSiteScope()===ownerSite&&state.selection.ids.length===1&&state.selection.primaryId===ownerNode&&state.viewport.device===device&&canvasAuthorScope(page(),device).device===scope.device&&paletteFavoritesUserId===owner&&!state.persistence.accountChanged&&namedStylePresetsReady&&!accountPreferenceConflicts.has(field);
 const source=ready?currentAppearanceSource(node,device):{entries:[],skipped:0},selected=namedStylePresets.find(item=>item.id===namedStylePresetId);
 const pastePlan=target=>planNamedStylePresetTarget(selected,target,device);
 const target=ready?pastePlan(node):{patch:{},skipped:[],valid:false};
 // Prepare source and target plans before either native disclosure opens.
 // A toggle is view-only: freshly visible mobile controls stay mounted.
 const allScopePlan=ready?planNamedStyleAllTargetScopes(selected,node,device):{valid:false,targets:[]};
 const allScopeSignature=JSON.stringify(allScopePlan),registrySignature=JSON.stringify(scope.registry?.registry??null);
 const applyAllScopes=()=>{
  if(!ready||!selected||namedStylePresetBusy||!current()||!allScopePlan.valid||!prepareSelectionChange()||!current())return;
  const latest=namedStylePresets.find(item=>item.id===selected.id);if(!latest||namedStylePresetId!==selected.id||JSON.stringify(latest)!==JSON.stringify(selected)||JSON.stringify(canvasAuthorScope(page(),device).registry?.registry??null)!==registrySignature)return;
  const plan=planNamedStyleAllTargetScopes(latest,page().nodes[ownerNode],device);
  if(!plan.valid||JSON.stringify(plan)!==allScopeSignature){namedStylePresetStatus='A célértékek változtak. Ellenőrizd az új töréspont-előnézetet.';refreshNamedStylePresetPanel();return}
  if(!confirm('Alkalmazod a megjelenésmintát mind a '+plan.targets.length+' felsorolt töréspontra? A minta érintett mezői felülíródnak; a művelet egy lépésben visszavonható.'))return;
  if(!current()||JSON.stringify(canvasAuthorScope(page(),device).registry?.registry??null)!==registrySignature||JSON.stringify(planNamedStyleAllTargetScopes(latest,page().nodes[ownerNode],device))!==allScopeSignature)return;
  const destinations=scope.registry?.ids??['desktop','tablet','mobile'];if(plan.targets.length!==destinations.length||!destinations.every(id=>plan.targets.some(t=>t.device===id)))return;
  try{
   // Explicit registry scope IDs, not physical viewport settings; all commands
   // use the existing typed Page Model validation and atomic transaction.
   coreExecuteBatch(state,plan.targets.map(t=>({type:'responsive.set',payload:{nodeId:ownerNode,device:t.device,patch:t.patch}})),{label:'Megjelenésminta minden töréspontra',atomic:true});
   queueLocalCrashSnapshot();render();recordNamedPresetUse(selected.id);setStatus(plan.targets.length+' törésponton alkalmazva — egyetlen Visszavonás, mentés szükséges.');requestAnimationFrame(()=>$('#applyNamedStylePresetAllScopes')?.focus({preventScroll:true}));
  }catch(error){showError(error)}
 };

 const mutate=(action,needsSource=false)=>{
  if(!ready||namedStylePresetBusy||!current())return;
  try{
   if(needsSource&&(!prepareSelectionChange()||!current()))throw Error('Javítsd a jelzett mezőt a minta mentése előtt.');
   if(action==='replace'&&!confirm('Frissíted a kiválasztott megjelenésmintát? A már alkalmazott elemek változatlanok.'))return;
   if(action==='remove'&&!confirm('Törlöd a kiválasztott megjelenésmintát? Az oldal nem változik.'))return;
   const result=editNamedStylePresets(namedStylePresets,{action,id:namedStylePresetId,label:namedStylePresetName,entries:needsSource?currentAppearanceSource(page().nodes[ownerNode],device).entries:[],makeId:()=> 'style-'+crypto.randomUUID()},propertyPresetContract);
   saveNamedStylePresets(result.items,result.selected);
  }catch(error){namedStylePresetStatus=error.message;refreshNamedStylePresetPanel('stylePresetLibraryName')}
 };
 const panel=renderNamedStylePresets({items:namedStylePresets,selected:namedStylePresetId,open:namedStylePresetOpen,name:namedStylePresetName,scopeLabel:inspectorResponsiveViewLabel(scope),sourceCount:source.entries.length,sourceSkipped:source.skipped,applyCount:Object.keys(target.patch).length,applySkipped:target.skipped.length,previewRows:groupCopyPreviewRows(node,device,target.patch),ready,busy:namedStylePresetBusy,editable:!state.persistence.authoredFrozen&&!isNodeEffectivelyLocked(page(),node),status:namedStylePresetStatus,allScopesOpen:namedStylePresetAllScopesOpen,allScopesPlan:allScopePlan,onAllScopesOpen:value=>{namedStylePresetAllScopesOpen=value},onApplyAllScopes:applyAllScopes,transferOpen:namedStylePresetTransferOpen,importPreview:namedStylePresetImport?.owner===owner&&namedStylePresetImport?.revision===accountPreferenceRevisions[field]?namedStylePresetImport.preview:[],onTransferOpen:value=>{namedStylePresetTransferOpen=value},onExport:()=>void exportStylePresetFile(owner),onImportFile:file=>void previewStylePresetFile(file,owner),onImportApply:()=>applyStylePresetImport(owner),onImportCancel:()=>{namedStylePresetImport=null;namedStylePresetStatus='Importelőnézet elvetve.';refreshNamedStylePresetPanel('importNamedStylePresetsFile')},
  onOpen:value=>{namedStylePresetOpen=value},onSelect:id=>{if(current()){namedStylePresetId=id;refreshNamedStylePresetPanel('stylePresetLibrarySelect')}},onName:value=>{namedStylePresetName=value},
  onSave:()=>mutate('create',true),onRename:()=>mutate('rename'),onDuplicate:()=>mutate('duplicate'),onReplace:()=>mutate('replace',true),onDelete:()=>mutate('remove'),
  onApply:()=>{if(!ready||!selected||namedStylePresetBusy||!current()||!prepareSelectionChange()||!current())return;
   const latest=namedStylePresets.find(item=>item.id===selected.id);if(!latest||namedStylePresetId!==selected.id||JSON.stringify(latest)!==JSON.stringify(selected))return;
   const plan=pastePlan(page().nodes[ownerNode]);if(plan.valid&&command('responsive.set',{nodeId:ownerNode,device,patch:plan.patch})){recordNamedPresetUse(selected.id);setStatus('Saját megjelenésminta alkalmazva – egyetlen Visszavonás, mentés szükséges.');requestAnimationFrame(()=>$('#applyNamedStylePreset')?.focus({preventScroll:true}))}
  }
 });
 const apply=panel.querySelector('#applyNamedStylePreset');apply.dataset.inspectorCommand='responsive.set';apply.dataset.inspectorKeys=JSON.stringify(Object.keys(target.patch).map(key=>'responsive.'+scope.device+'.'+key));return panel;
}

let namedResponsiveStylePresets=[],namedResponsiveStylePresetsReady=false,namedResponsiveStylePresetBusy=false,namedResponsiveStylePresetOpen=false,namedResponsiveStylePresetId='',namedResponsiveStylePresetName='',namedResponsiveStylePresetStatus='',namedResponsiveStyleTransferOpen=false,namedResponsiveStylePresetImport=null;
function resetNamedResponsiveStylePresets(){namedResponsiveStylePresets=[];namedResponsiveStylePresetsReady=false;namedResponsiveStylePresetBusy=false;namedResponsiveStylePresetOpen=false;namedResponsiveStylePresetId='';namedResponsiveStylePresetName='';namedResponsiveStylePresetStatus='';namedResponsiveStyleTransferOpen=false;namedResponsiveStylePresetImport=null;$('#inspectorNamedResponsiveStylePresets')?.remove()}
function refreshNamedResponsiveStylePresetPanel(focusId=null){
 if(!state||state.persistence?.accountChanged)return;
 const old=$('#inspectorNamedResponsiveStylePresets'),node=state.selection.ids.length===1?page()?.nodes?.[state.selection.primaryId]:null;
 if(!old?.isConnected||!node)return;captureInspectorGroupDisclosure();
 const next=mountNamedResponsiveStylePresetLibrary(node,state.viewport.device);if(next)old.replaceWith(next);else old.remove();
 if(focusId)requestAnimationFrame(()=>document.getElementById(focusId)?.focus({preventScroll:true}));
}
function saveNamedResponsiveStylePresets(next,selected){
 const owner=paletteFavoritesUserId,field='namedResponsiveStylePresets';
 if(!owner||!namedResponsiveStylePresetsReady||namedResponsiveStylePresetBusy||accountPreferenceConflicts.has(field)||!isValidNamedResponsiveStylePresets(next,propertyPresetContract)||state?.persistence?.accountChanged)return false;
 namedResponsiveStylePresetBusy=true;namedResponsiveStylePresetStatus='Többnézetes megjelenésminta mentése a fiókodhoz…';refreshNamedResponsiveStylePresetPanel();
 accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(paletteFavoritesUserId!==owner||!namedResponsiveStylePresetsReady||accountPreferenceConflicts.has(field)||state?.persistence?.accountChanged)return;
  const revision=accountPreferenceRevisions[field];
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId:owner,[field]:next,baseRevisions:{[field]:revision}})});
  if(paletteFavoritesUserId!==owner||!namedResponsiveStylePresetsReady)return;
  if(saved?.data?.ownerUserId!==owner||!Number.isSafeInteger(saved?.data?.revisions?.[field])||saved.data.revisions[field]<=revision||!isValidNamedResponsiveStylePresets(saved?.data?.[field],propertyPresetContract)||JSON.stringify(saved.data[field])!==JSON.stringify(next))throw Error('A fiókmentés nem igazolható.');
  accountPreferenceRevisions[field]=saved.data.revisions[field];namedResponsiveStylePresets=normalizeNamedResponsiveStylePresets(saved.data[field],propertyPresetContract);namedResponsiveStylePresetId=selected;namedResponsiveStylePresetName='';namedResponsiveStylePresetImport=null;namedResponsiveStylePresetStatus='Mentve a fiókodhoz. Az oldal változatlan.';
 }).catch(error=>{if(paletteFavoritesUserId!==owner)return;if(error?.code==='PREFERENCES_OWNER_CHANGED'||error?.code==='EDITOR_ACCOUNT_CHANGED'||error?.status===401||error?.status===403){handleEditorAccountChanged();return}if(error?.code==='PREFERENCES_CONFLICT'){accountPreferenceConflicts.add(field);namedResponsiveStylePresetStatus='Másik munkamenet módosította a többnézetes könyvtárat. Töltsd újra az Editort.'}else namedResponsiveStylePresetStatus='A személyes minta mentése sikertelen; a korábbi lista megmaradt.'}).finally(()=>{if(paletteFavoritesUserId===owner){namedResponsiveStylePresetBusy=false;refreshNamedResponsiveStylePresetPanel('responsiveStylePresetLibrarySelect');refreshNamedAllScopeMultiPanels();refreshNamedPresetCatalog()}});
 return true;
}
async function exportResponsiveStylePresetFile(owner){
 const field='namedResponsiveStylePresets';if(!owner||paletteFavoritesUserId!==owner||!namedResponsiveStylePresetsReady||namedResponsiveStylePresetBusy||accountPreferenceConflicts.has(field)||!namedResponsiveStylePresets.length)return;
 namedResponsiveStylePresetBusy=true;refreshNamedResponsiveStylePresetPanel();
 try{if(!await currentPropertyPresetOwner(owner))return;const serialized=exportNamedResponsiveStyleLibrary(namedResponsiveStylePresets,propertyPresetContract),url=URL.createObjectURL(new Blob([serialized],{type:'application/json'}));const anchor=document.createElement('a');anchor.href=url;anchor.download='youfreely-tobbnezetes-mintak.json';document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);namedResponsiveStylePresetStatus='A személyes többnézetes mintafájl elkészült.'}
 catch(error){if(paletteFavoritesUserId===owner)namedResponsiveStylePresetStatus=error.message||'A minták exportja sikertelen.'}
 finally{if(paletteFavoritesUserId===owner){namedResponsiveStylePresetBusy=false;refreshNamedResponsiveStylePresetPanel('exportNamedResponsiveStylePresets')}}
}
async function previewResponsiveStylePresetFile(file,owner){
 const field='namedResponsiveStylePresets',revision=accountPreferenceRevisions[field];
 if(!owner||paletteFavoritesUserId!==owner||!namedResponsiveStylePresetsReady||namedResponsiveStylePresetBusy||accountPreferenceConflicts.has(field))return;
 namedResponsiveStylePresetImport=null;namedResponsiveStylePresetBusy=true;refreshNamedResponsiveStylePresetPanel();
 try{if(!file||file.size>NAMED_RESPONSIVE_STYLE_TRANSFER_MAX_BYTES)throw Error('A többnézetes mintafájl túl hosszú vagy érvénytelen.');if(!await currentPropertyPresetOwner(owner))return;const text=await file.text();if(paletteFavoritesUserId!==owner||accountPreferenceRevisions[field]!==revision||state?.persistence?.accountChanged)return;
  const imported=importNamedResponsiveStyleLibrary(text,propertyPresetContract),next=planNamedResponsiveStyleImport(namedResponsiveStylePresets,imported,()=> 'responsive-style-'+crypto.randomUUID(),propertyPresetContract);
  namedResponsiveStylePresetImport={owner,revision,next,preview:imported.map(item=>({label:item.label,scopes:item.scopes.length}))};namedResponsiveStylePresetStatus=imported.length+' új többnézetes minta ellenőrizve. Csak a Hozzáadás gombbal kerülnek a fiókkönyvtárba.';
 }catch(error){if(paletteFavoritesUserId===owner)namedResponsiveStylePresetStatus=error.message||'Az importellenőrzés sikertelen.'}
 finally{if(paletteFavoritesUserId===owner){namedResponsiveStylePresetBusy=false;refreshNamedResponsiveStylePresetPanel()}}
}
function applyResponsiveStylePresetImport(owner){
 const pending=namedResponsiveStylePresetImport,field='namedResponsiveStylePresets';
 if(!pending||pending.owner!==owner||paletteFavoritesUserId!==owner||pending.revision!==accountPreferenceRevisions[field]||state?.persistence?.accountChanged)return;
 saveNamedResponsiveStylePresets(pending.next,pending.next.at(-1)?.id||'');
}
function responsiveStyleTargetScopes(physical){
 const authored=canvasAuthorScope(page(),physical);return {registry:authored.registry,scopes:authored.registry?.registry?.scopes??DEFAULT_AUTHORED_BREAKPOINTS.scopes};
}
function captureResponsiveStyleScopes(node,physical){
 const {registry,scopes}=responsiveStyleTargetScopes(physical),parent=node.parentId?getNode(page(),node.parentId):null,properties=groupCopyProperties(node).filter(isPortableAppearanceProperty);let skipped=0;
 const source=scopes.map(scope=>{
  const entries=[],seen=new Set();
  for(const property of properties){
   if(seen.has(property.key)||!coreIsLayoutPropertyRelevant(property,node,parent,scope.id,registry))continue;
   const resolved=registry?registry.resolveResponsiveValue(node.responsive,property.key,scope.id):coreResolveResponsiveValue(node.responsive,property.key,scope.id),raw=resolved.value!==undefined?resolved.value:node.style?.[property.key];
   if(raw===undefined||raw===null||raw==='')continue;
   try{const value=normalizeGroupCopyValue(node,property,raw);entries.push({id:property.id,key:property.key,value});seen.add(property.key)}catch{skipped++}
  }
  const portable=portableStyleSnapshot(entries,propertyPresetContract);skipped+=portable.skipped.length;
  return {id:scope.id,label:scope.label,maxWidth:scope.maxWidth,entries:portable.entries};
 });
 return {source,skipped,valid:source.every(scope=>scope.entries.length>0)};
}
function planResponsiveStylePresetForTarget(preset,target,physical){
 if(!preset||!target)return {valid:false,compatible:false,targets:[]};
 if(state.persistence.accountChanged||state.persistence.authoredFrozen||isNodeEffectivelyLocked(page(),target))return {valid:false,compatible:false,blocked:true,targets:[]};
 const {registry,scopes}=responsiveStyleTargetScopes(physical),parent=target.parentId?getNode(page(),target.parentId):null,properties=groupCopyProperties(target);
 const plan=planNamedResponsiveStylePreset(preset,properties,{targetScopes:scopes,contract:propertyPresetContract,normalize:(property,value)=>normalizeGroupCopyValue(target,property,value),isRelevant:(property,id)=>coreIsLayoutPropertyRelevant(property,target,parent,id,registry)});
 return {valid:plan.valid,compatible:plan.compatible,targets:plan.targets.map(t=>{const scope=scopes.find(s=>s.id===t.device);return {...t,label:scope?.label||t.device,maxWidth:scope?.maxWidth??null,rows:inspectorGroupPatchPreview(t.patch,properties,property=>{const resolved=registry?registry.resolveResponsiveValue(target.responsive,property.key,t.device):coreResolveResponsiveValue(target.responsive,property.key,t.device);return {value:resolved.value!==undefined?resolved.value:target.style?.[property.key],own:registry?Object.hasOwn(target.responsive?.[t.device]??{},property.key):coreHasResponsiveOverride(target.responsive,property.key,t.device)}})}})};
}
function mountNamedResponsiveStylePresetLibrary(node,device){
 const owner=paletteFavoritesUserId,ownerState=state,ownerPage=page()?.id,ownerNode=node.id,ownerSite=editorSiteScope(),scope=canvasAuthorScope(page(),device),field='namedResponsiveStylePresets',ready=Boolean(owner&&namedResponsiveStylePresetsReady&&!accountPreferenceConflicts.has(field)),registrySignature=JSON.stringify(scope.registry?.registry??null);
 if(!namedResponsiveStylePresets.some(item=>item.id===namedResponsiveStylePresetId))namedResponsiveStylePresetId=namedResponsiveStylePresets[0]?.id||'';
 const current=()=>state===ownerState&&page()?.id===ownerPage&&page()?.nodes?.[ownerNode]&&editorSiteScope()===ownerSite&&state.selection.ids.length===1&&state.selection.primaryId===ownerNode&&state.viewport.device===device&&canvasAuthorScope(page(),device).device===scope.device&&JSON.stringify(canvasAuthorScope(page(),device).registry?.registry??null)===registrySignature&&paletteFavoritesUserId===owner&&!state.persistence.accountChanged&&namedResponsiveStylePresetsReady&&!accountPreferenceConflicts.has(field);
 const source=ready?captureResponsiveStyleScopes(node,device):{source:[],skipped:0,valid:false},selected=namedResponsiveStylePresets.find(item=>item.id===namedResponsiveStylePresetId);
 const target=ready?planResponsiveStylePresetForTarget(selected,node,device):null,targetSignature=JSON.stringify(target);
 const mutate=(action,needsSource=false)=>{
  if(!ready||namedResponsiveStylePresetBusy||!current())return;
  try{
   if(needsSource&&(!prepareSelectionChange()||!current()))throw Error('Javítsd a jelzett mezőt a mentés előtt.');
   if(action==='replace'&&!confirm('Frissíted a többnézetes mintát? A már alkalmazott elemek változatlanok.'))return;
   if(action==='remove'&&!confirm('Törlöd a kiválasztott saját többnézetes mintát? Az oldal nem változik.'))return;
   const captured=needsSource?captureResponsiveStyleScopes(page().nodes[ownerNode],device):null;
   if(needsSource&&!captured.valid)throw Error('Minden törésponton szükséges legalább egy hordozható megjelenési mező.');
   const result=editNamedResponsiveStylePresets(namedResponsiveStylePresets,{action,id:namedResponsiveStylePresetId,label:namedResponsiveStylePresetName,scopes:captured?.source,makeId:()=> 'responsive-style-'+crypto.randomUUID()},propertyPresetContract);
   saveNamedResponsiveStylePresets(result.items,result.selected);
  }catch(error){namedResponsiveStylePresetStatus=error.message;refreshNamedResponsiveStylePresetPanel('responsiveStylePresetLibraryName')}
 };
 const panel=renderNamedResponsiveStylePresets({items:namedResponsiveStylePresets,selected:namedResponsiveStylePresetId,open:namedResponsiveStylePresetOpen,name:namedResponsiveStylePresetName,sourceScopes:source.source.map(s=>({label:s.label,maxWidth:s.maxWidth,count:s.entries.length})),sourceReady:source.valid,sourceSkipped:source.skipped,targetPlan:target,ready,busy:namedResponsiveStylePresetBusy,editable:!state.persistence.authoredFrozen&&!isNodeEffectivelyLocked(page(),node),status:namedResponsiveStylePresetStatus,
  onOpen:value=>{namedResponsiveStylePresetOpen=value},onSelect:id=>{if(current()){namedResponsiveStylePresetId=id;refreshNamedResponsiveStylePresetPanel('responsiveStylePresetLibrarySelect')}},onName:value=>{namedResponsiveStylePresetName=value},
  onSave:()=>mutate('create',true),onRename:()=>mutate('rename'),onDuplicate:()=>mutate('duplicate'),onReplace:()=>mutate('replace',true),onDelete:()=>mutate('remove'),
  transferOpen:namedResponsiveStyleTransferOpen,importPreview:namedResponsiveStylePresetImport?.owner===owner&&namedResponsiveStylePresetImport?.revision===accountPreferenceRevisions[field]?namedResponsiveStylePresetImport.preview:[],onTransferOpen:value=>{namedResponsiveStyleTransferOpen=value},onExport:()=>void exportResponsiveStylePresetFile(owner),onImportFile:file=>void previewResponsiveStylePresetFile(file,owner),onImportApply:()=>applyResponsiveStylePresetImport(owner),onImportCancel:()=>{namedResponsiveStylePresetImport=null;namedResponsiveStylePresetStatus='Importelőnézet elvetve.';refreshNamedResponsiveStylePresetPanel('importNamedResponsiveStylePresetsFile')},
  onApply:()=>{
   if(!ready||!selected||namedResponsiveStylePresetBusy||!current()||!target?.valid||!prepareSelectionChange()||!current())return;
   const latest=namedResponsiveStylePresets.find(item=>item.id===selected.id);if(!latest||namedResponsiveStylePresetId!==selected.id||JSON.stringify(latest)!==JSON.stringify(selected))return;
   const plan=planResponsiveStylePresetForTarget(latest,page().nodes[ownerNode],device);
   if(!plan.valid||JSON.stringify(plan)!==targetSignature){namedResponsiveStylePresetStatus='A célértékek változtak. Ellenőrizd az új töréspont-előnézetet.';refreshNamedResponsiveStylePresetPanel();return}
   if(!confirm('Alkalmazod az eltérő megjelenésértékeket mind a '+plan.targets.length+' felsorolt töréspontra? Egyetlen Visszavonás állítja vissza.'))return;
   if(!current()||JSON.stringify(planResponsiveStylePresetForTarget(latest,page().nodes[ownerNode],device))!==targetSignature)return;
   const destinations=responsiveStyleTargetScopes(device).scopes.map(s=>s.id);if(plan.targets.length!==destinations.length||!destinations.every(id=>plan.targets.some(t=>t.device===id)))return;
   try{coreExecuteBatch(state,plan.targets.map(t=>({type:'responsive.set',payload:{nodeId:ownerNode,device:t.device,patch:t.patch}})),{label:'Eltérő megjelenésminta minden töréspontra',atomic:true});queueLocalCrashSnapshot();render();recordNamedPresetUse(selected.id);setStatus(plan.targets.length+' eltérő megjelenési nézet alkalmazva — egyetlen Visszavonás, mentés szükséges.');requestAnimationFrame(()=>$('#applyNamedResponsiveStylePreset')?.focus({preventScroll:true}))}catch(error){showError(error)}
  }
 });
 panel.querySelector('#applyNamedResponsiveStylePreset').dataset.inspectorCommand='responsive.set';return panel;
}

let namedPresetFavoriteIds=[],namedPresetRecentIds=[],namedPresetShortcutsReady=false,namedPresetFavoriteBusy=false,namedPresetCatalogOpen=false,namedPresetCatalogQuery='',namedPresetCatalogKind='all',namedPresetCatalogSort='library',namedPresetCatalogFavoriteOnly=false,namedPresetCatalogStatus='';
function resetNamedPresetCatalog(){namedPresetFavoriteIds=[];namedPresetRecentIds=[];namedPresetShortcutsReady=false;namedPresetFavoriteBusy=false;namedPresetCatalogOpen=false;namedPresetCatalogQuery='';namedPresetCatalogKind='all';namedPresetCatalogSort='library';namedPresetCatalogFavoriteOnly=false;namedPresetCatalogStatus='';$('#inspectorNamedPresetCatalog')?.remove()}
function namedPresetCatalogData(){
 return buildNamedPresetCatalog({properties:namedPropertyPresetsReady?namedPropertyPresets:[],styles:namedStylePresetsReady?namedStylePresets:[],responsive:namedResponsiveStylePresetsReady?namedResponsiveStylePresets:[],layouts:namedLayoutPresetsReady?namedLayoutPresets:[],groupLabel:id=>listPropertyGroups().find(g=>g.id===id)?.label||id,favorites:namedPresetFavoriteIds,recents:namedPresetRecentIds,query:namedPresetCatalogQuery,kind:namedPresetCatalogKind,sort:namedPresetCatalogSort,favoriteOnly:namedPresetCatalogFavoriteOnly});
}
function presetExists(id){return (namedPropertyPresetsReady&&namedPropertyPresets.some(x=>x.id===id))||(namedStylePresetsReady&&namedStylePresets.some(x=>x.id===id))||(namedResponsiveStylePresetsReady&&namedResponsiveStylePresets.some(x=>x.id===id))||(namedLayoutPresetsReady&&namedLayoutPresets.some(x=>x.id===id))}
function refreshNamedPresetCatalog(focusId=null){
 if(!state||state.persistence?.accountChanged||inspectorTab!=='design'||state.selection.ids.length!==1)return;
 const header=$('#inspectorBody .inspector-selection'),old=$('#inspectorNamedPresetCatalog'),node=page()?.nodes?.[state.selection.primaryId];if(!header?.isConnected||!node)return;
 const focused=old?.contains(document.activeElement)?document.activeElement:null,selection=focused?.id==='namedPresetCatalogSearch'?[focused.selectionStart,focused.selectionEnd]:null,active=focusId||focused?.id;
 if(old?.isConnected)namedPresetCatalogOpen=old.open;
 const next=mountNamedPresetCatalog(node);if(old?.isConnected){if(next)old.replaceWith(next);else old.remove()}else if(next){const group=$('#inspectorGroupCopy');if(group?.parentElement===header)header.insertBefore(next,group);else header.append(next)}
 if(active){const target=document.getElementById(active);if(target){target.focus({preventScroll:true});if(selection&&target.id==='namedPresetCatalogSearch'){try{target.setSelectionRange(...selection)}catch{}}}}
}
function saveNamedPresetShortcutField(field,next){
 const owner=paletteFavoritesUserId,max=field==='namedPresetFavoriteIds'?MAX_NAMED_PRESET_FAVORITES:MAX_NAMED_PRESET_RECENTS;
 if(!owner||!namedPresetShortcutsReady||accountPreferenceConflicts.has(field)||state?.persistence?.accountChanged||!isValidNamedPresetShortcutIds(next,max))return Promise.resolve(false);
 const normalized=[...next];
 accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(paletteFavoritesUserId!==owner||!namedPresetShortcutsReady||accountPreferenceConflicts.has(field)||state?.persistence?.accountChanged)return false;
  const revision=accountPreferenceRevisions[field];
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId:owner,[field]:normalized,baseRevisions:{[field]:revision}})});
  if(paletteFavoritesUserId!==owner||!namedPresetShortcutsReady)return false;
  if(saved?.data?.ownerUserId!==owner||!Number.isSafeInteger(saved?.data?.revisions?.[field])||saved.data.revisions[field]<=revision||!isValidNamedPresetShortcutIds(saved?.data?.[field],max)||JSON.stringify(saved.data[field])!==JSON.stringify(normalized))throw Error('A minták fiókbeállítása nem igazolható.');
  accountPreferenceRevisions[field]=saved.data.revisions[field];namedPresetCatalogStatus='Fiókhoz mentve, az oldal változatlan.';return true;
 }).catch(error=>{
  if(paletteFavoritesUserId!==owner)return false;
  if(error?.code==='PREFERENCES_OWNER_CHANGED'||error?.code==='EDITOR_ACCOUNT_CHANGED'||error?.status===401||error?.status===403){handleEditorAccountChanged();return false}
  if(error?.code==='PREFERENCES_CONFLICT'){accountPreferenceConflicts.add(field);namedPresetCatalogStatus='Másik munkamenet módosította a listát. Töltsd újra az Editort.'}else namedPresetCatalogStatus='A mintabeállítás fiókmentése sikertelen.';
  return false
 });
 return accountPreferenceWrite;
}
function toggleCatalogFavorite(id){
 if(!presetExists(id)||!namedPresetShortcutsReady||namedPresetFavoriteBusy||accountPreferenceConflicts.has('namedPresetFavoriteIds'))return;
 const owner=paletteFavoritesUserId,previous=[...namedPresetFavoriteIds];
 try{namedPresetFavoriteIds=toggleNamedPresetFavorite(previous,id)}catch(error){namedPresetCatalogStatus=error.message;refreshNamedPresetCatalog();return}
 namedPresetFavoriteBusy=true;refreshNamedPresetCatalog();void saveNamedPresetShortcutField('namedPresetFavoriteIds',namedPresetFavoriteIds).then(ok=>{if(paletteFavoritesUserId!==owner)return;if(!ok)namedPresetFavoriteIds=previous;namedPresetFavoriteBusy=false;refreshNamedPresetCatalog();requestAnimationFrame(()=>{const target=[...document.querySelectorAll('[data-preset-favorite]')].find(el=>el.dataset.presetFavorite===id)||$('#namedPresetCatalogFavoritesOnly');target?.focus({preventScroll:true})})});
}
function recordNamedPresetUse(id){
 if(!id||!presetExists(id)||!namedPresetShortcutsReady||accountPreferenceConflicts.has('namedPresetRecentIds'))return;
 // Recency comes from a successful explicit preset application, never from
 // opening a preview. Serialize independent own-account writes.
 const owner=paletteFavoritesUserId;
 const next=recordNamedPresetRecent(namedPresetRecentIds,id);if(JSON.stringify(next)===JSON.stringify(namedPresetRecentIds))return;
 namedPresetRecentIds=next;refreshNamedPresetCatalog();void saveNamedPresetShortcutField('namedPresetRecentIds',next).then(()=>{if(paletteFavoritesUserId===owner)refreshNamedPresetCatalog()});
}
function jumpNamedPresetCatalog(id,kind){
 if(!presetExists(id)||state.persistence?.accountChanged)return false;
 let panel,focus;
 if(kind==='property'&&namedPropertyPresets.some(item=>item.id===id)&&namedPropertyPresetsReady){
  const outer=$('#inspectorGroupCopy');panel=$('#inspectorNamedPropertyPresets');if(!outer||!panel)return false;
  inspectorGroupCopyOpen=outer.open=true;namedPropertyPresetOpen=panel.open=true;namedPropertyPresetId=id;focus='propertyPresetLibrarySelect';refreshNamedPropertyPresetPanel();
 }else if(kind==='style'&&namedStylePresets.some(item=>item.id===id)&&namedStylePresetsReady){
  panel=$('#inspectorNamedStylePresets');if(!panel)return false;namedStylePresetOpen=panel.open=true;namedStylePresetId=id;focus='stylePresetLibrarySelect';refreshNamedStylePresetPanel();
 }else if(kind==='responsive'&&namedResponsiveStylePresets.some(item=>item.id===id)&&namedResponsiveStylePresetsReady){
  panel=$('#inspectorNamedResponsiveStylePresets');if(!panel)return false;namedResponsiveStylePresetOpen=panel.open=true;namedResponsiveStylePresetId=id;focus='responsiveStylePresetLibrarySelect';refreshNamedResponsiveStylePresetPanel();
 }else if(kind==='layout'&&namedLayoutPresets.some(item=>item.id===id)&&namedLayoutPresetsReady){
  const node=page()?.nodes?.[state.selection.primaryId];if(!LAYOUT_TYPES.includes(node?.type))return false;
  panel=$('#inspectorNamedLayoutPresets');if(!panel)return false;
  namedLayoutPresetOpen=panel.open=true;namedLayoutPresetId=id;focus='layoutPresetLibrarySelect';
  inspectorQuery='';const input=inspector.querySelector('.inspector-search input');if(input)input.value='';inspectorCategory='all';
  for(const button of inspector.querySelectorAll('[data-inspector-category]'))if(button.tagName==='BUTTON')button.setAttribute('aria-pressed',String(button.dataset.inspectorCategory==='all'));
  filterInspector();refreshNamedLayoutPresetPanel();
 }else return false;
 requestAnimationFrame(()=>{const target=document.getElementById(focus);if(target?.isConnected){target.scrollIntoView({block:'nearest'});target.focus({preventScroll:true})}});return true;
}
function mountNamedPresetCatalog(node){
 const owner=paletteFavoritesUserId,ownerState=state,ownerPage=page()?.id,ownerNode=node.id,ownerSite=editorSiteScope(),data=namedPresetCatalogData();if(!owner||!data.total)return null;
 const current=()=>state===ownerState&&page()?.id===ownerPage&&editorSiteScope()===ownerSite&&state.selection.ids.length===1&&state.selection.primaryId===ownerNode&&paletteFavoritesUserId===owner&&!state.persistence.accountChanged;
 return renderNamedPresetCatalog({open:namedPresetCatalogOpen,query:namedPresetCatalogQuery,kind:namedPresetCatalogKind,sort:namedPresetCatalogSort,favoriteOnly:namedPresetCatalogFavoriteOnly,total:data.total,rows:data.rows.map(row=>({...row,jumpDisabled:row.kind==='layout'&&!LAYOUT_TYPES.includes(node.type)})),ready:namedPresetShortcutsReady&&!accountPreferenceConflicts.has('namedPresetFavoriteIds'),busy:namedPresetFavoriteBusy,status:namedPresetCatalogStatus,
 onOpen:value=>{namedPresetCatalogOpen=value},onQuery:value=>{if(current()){namedPresetCatalogQuery=value;refreshNamedPresetCatalog('namedPresetCatalogSearch')}},onKind:value=>{if(current()){namedPresetCatalogKind=value;refreshNamedPresetCatalog('namedPresetCatalogKind')}},onSort:value=>{if(current()){namedPresetCatalogSort=value;refreshNamedPresetCatalog('namedPresetCatalogSort')}},onFavoriteOnly:value=>{if(current()){namedPresetCatalogFavoriteOnly=value;refreshNamedPresetCatalog('namedPresetCatalogFavoritesOnly')}},onJump:(id,kind)=>{if(current())jumpNamedPresetCatalog(id,kind)},onFavorite:id=>{if(current())toggleCatalogFavorite(id)}});
}

let namedLayoutPresets=[],namedLayoutPresetsReady=false,namedLayoutPresetBusy=false,namedLayoutPresetOpen=false,namedLayoutPresetId='',namedLayoutPresetName='',namedLayoutPresetStatus='',namedLayoutTransferOpen=false,namedLayoutPresetImport=null;
function resetNamedLayoutPresets(){namedLayoutPresets=[];namedLayoutPresetsReady=false;namedLayoutPresetBusy=false;namedLayoutPresetOpen=false;namedLayoutPresetId='';namedLayoutPresetName='';namedLayoutPresetStatus='';namedLayoutTransferOpen=false;namedLayoutPresetImport=null;$('#inspectorNamedLayoutPresets')?.remove()}
function refreshNamedLayoutPresetPanel(focusId=null){
 if(!state||state.persistence?.accountChanged)return;
 const old=$('#inspectorNamedLayoutPresets'),node=state.selection.ids.length===1?page()?.nodes?.[state.selection.primaryId]:null;
 if(!old?.isConnected||!node||!LAYOUT_TYPES.includes(node.type))return;captureInspectorGroupDisclosure();
 const next=mountNamedLayoutPresetLibrary(node,state.viewport.device);if(next)old.replaceWith(next);else old.remove();
 if(focusId)requestAnimationFrame(()=>document.getElementById(focusId)?.focus({preventScroll:true}));
}
function saveNamedLayoutPresets(next,selected){
 const owner=paletteFavoritesUserId,field='namedLayoutPresets';
 if(!owner||!namedLayoutPresetsReady||namedLayoutPresetBusy||accountPreferenceConflicts.has(field)||!isValidNamedLayoutPresets(next,propertyPresetContract)||state?.persistence?.accountChanged)return false;
 namedLayoutPresetBusy=true;namedLayoutPresetStatus='Saját elrendezésminta mentése a fiókodhoz…';refreshNamedLayoutPresetPanel();
 accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(paletteFavoritesUserId!==owner||!namedLayoutPresetsReady||accountPreferenceConflicts.has(field)||state?.persistence?.accountChanged)return;
  const revision=accountPreferenceRevisions[field];
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId:owner,[field]:next,baseRevisions:{[field]:revision}})});
  if(paletteFavoritesUserId!==owner||!namedLayoutPresetsReady)return;
  if(saved?.data?.ownerUserId!==owner||!Number.isSafeInteger(saved?.data?.revisions?.[field])||saved.data.revisions[field]<=revision||!isValidNamedLayoutPresets(saved?.data?.[field],propertyPresetContract)||JSON.stringify(saved.data[field])!==JSON.stringify(next))throw Error('A fiókmentés nem igazolható.');
  accountPreferenceRevisions[field]=saved.data.revisions[field];namedLayoutPresets=normalizeNamedLayoutPresets(saved.data[field],propertyPresetContract);namedLayoutPresetId=selected;namedLayoutPresetName='';namedLayoutPresetImport=null;namedLayoutPresetStatus='Mentve a fiókodhoz. Az oldal változatlan.';
 }).catch(error=>{if(paletteFavoritesUserId!==owner)return;if(error?.code==='PREFERENCES_OWNER_CHANGED'||error?.code==='EDITOR_ACCOUNT_CHANGED'||error?.status===401||error?.status===403){handleEditorAccountChanged();return}if(error?.code==='PREFERENCES_CONFLICT'){accountPreferenceConflicts.add(field);namedLayoutPresetStatus='Másik munkamenet módosította az elrendezéskönyvtárat. Töltsd újra az Editort.'}else namedLayoutPresetStatus='A személyes minta mentése sikertelen; a korábbi lista megmaradt.'}).finally(()=>{if(paletteFavoritesUserId===owner){namedLayoutPresetBusy=false;refreshNamedLayoutPresetPanel('layoutPresetLibrarySelect');refreshNamedAllScopeMultiPanels();refreshNamedPresetCatalog()}});
 return true;
}
async function exportLayoutPresetFile(owner){
 const field='namedLayoutPresets';if(!owner||paletteFavoritesUserId!==owner||!namedLayoutPresetsReady||namedLayoutPresetBusy||accountPreferenceConflicts.has(field)||!namedLayoutPresets.length)return;
 namedLayoutPresetBusy=true;refreshNamedLayoutPresetPanel();
 try{if(!await currentPropertyPresetOwner(owner))return;const serialized=exportNamedLayoutLibrary(namedLayoutPresets,propertyPresetContract),url=URL.createObjectURL(new Blob([serialized],{type:'application/json'}));const anchor=document.createElement('a');anchor.href=url;anchor.download='youfreely-elrendezesmintak.json';document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);namedLayoutPresetStatus='A személyes elrendezésmintafájl elkészült.'}
 catch(error){if(paletteFavoritesUserId===owner)namedLayoutPresetStatus=error.message||'A minták exportja sikertelen.'}
 finally{if(paletteFavoritesUserId===owner){namedLayoutPresetBusy=false;refreshNamedLayoutPresetPanel('exportNamedLayoutPresets')}}
}
async function previewLayoutPresetFile(file,owner){
 const field='namedLayoutPresets',revision=accountPreferenceRevisions[field];
 if(!owner||paletteFavoritesUserId!==owner||!namedLayoutPresetsReady||namedLayoutPresetBusy||accountPreferenceConflicts.has(field))return;
 namedLayoutPresetImport=null;namedLayoutPresetBusy=true;refreshNamedLayoutPresetPanel();
 try{if(!file||file.size>NAMED_LAYOUT_TRANSFER_MAX_BYTES)throw Error('Az elrendezésmintafájl túl hosszú vagy érvénytelen.');if(!await currentPropertyPresetOwner(owner))return;const text=await file.text();if(paletteFavoritesUserId!==owner||accountPreferenceRevisions[field]!==revision||state?.persistence?.accountChanged)return;
  const imported=importNamedLayoutLibrary(text,propertyPresetContract),next=planNamedLayoutImport(namedLayoutPresets,imported,()=> 'layout-'+crypto.randomUUID(),propertyPresetContract);
  namedLayoutPresetImport={owner,revision,next,preview:imported.map(item=>({label:item.label,scopes:item.scopes.length}))};namedLayoutPresetStatus=imported.length+' új elrendezésminta ellenőrizve. Csak a Hozzáadás gombbal kerülnek a fiókkönyvtárba.';
 }catch(error){if(paletteFavoritesUserId===owner)namedLayoutPresetStatus=error.message||'Az importellenőrzés sikertelen.'}
 finally{if(paletteFavoritesUserId===owner){namedLayoutPresetBusy=false;refreshNamedLayoutPresetPanel()}}
}
function applyLayoutPresetImport(owner){
 const pending=namedLayoutPresetImport,field='namedLayoutPresets';
 if(!pending||pending.owner!==owner||paletteFavoritesUserId!==owner||pending.revision!==accountPreferenceRevisions[field]||state?.persistence?.accountChanged)return;
 saveNamedLayoutPresets(pending.next,pending.next.at(-1)?.id||'');
}
function captureNamedLayoutSource(node,device){
 if(!isRenderManagedLayout(node,page()))return {source:[],valid:false,message:'A tároló régi elrendezési módot használ. Előbb válassz egy gyári mintát az új elrendezés engedélyezéséhez.'};
 const {registry,scopes}=responsiveStyleTargetScopes(device),parent=node.parentId?getNode(page(),node.parentId):null,properties=groupCopyProperties(node).filter(isNamedLayoutProperty);let invalid=0;
 const source=scopes.map(scope=>{
  const values=coreResolveNodeStyle(node,scope.id,registry),entries=[];
  for(const property of properties){
   if(!coreIsLayoutPropertyRelevant(property,node,parent,scope.id,registry))continue;
   const raw=property.key==='display'?(values.display??'block'):values[property.key];if(raw===undefined||raw===null||raw==='')continue;
   try{const value=normalizeGroupCopyValue(node,property,raw);entries.push({id:property.id,key:property.key,value})}catch{invalid++}
  }
  return {id:scope.id,label:scope.label,maxWidth:scope.maxWidth,entries};
 });
 let valid=false;
 try{valid=invalid===0&&isValidNamedLayoutPresets(editNamedLayoutPresets([],{action:'create',label:'Ellenőrzés',scopes:source,makeId:()=> 'layout-preview'},propertyPresetContract).items,propertyPresetContract)}catch{}
 return {source,valid,message:valid?'': 'A forrás valamelyik nézete nem hordozható, vagy a menthető könyvtárkorlátot túllépi. Használj az Inspectorban támogatott Flex/Grid/normál értékeket.'};
}
function planNamedLayoutForTarget(preset,node,device){
 if(!preset||!node||!LAYOUT_TYPES.includes(node.type))return {valid:false,compatible:false,targets:[]};
 if(state.persistence.accountChanged||state.persistence.authoredFrozen||isNodeEffectivelyLocked(page(),node))return {valid:false,compatible:false,blocked:true,targets:[]};
 const {registry,scopes}=responsiveStyleTargetScopes(device),properties=groupCopyProperties(node).filter(isNamedLayoutProperty),contract={lookup:id=>properties.find(p=>p.id===id)??null,normalize:(property,value)=>normalizeGroupCopyValue(node,property,value)};
 const plan=planNamedLayoutPreset(preset,scopes,contract);if(!plan.valid)return plan;
 try{
  const payload={signature:plan.signature,targets:plan.targets},next=namedLayoutValuePatch(node,registry,payload,contract),candidate={...node,...next};
  return {valid:true,compatible:true,payload,targets:scopes.map(scope=>{
   const before=coreResolveNodeStyle(node,scope.id,registry),after=coreResolveNodeStyle(candidate,scope.id,registry),rows=[];
   for(const p of properties){
    const from=before[p.key],to=after[p.key],oldOwn=Object.hasOwn(node.responsive?.[scope.id]??{},p.key),newOwn=Object.hasOwn(candidate.responsive?.[scope.id]??{},p.key);
    if(from===to&&!oldOwn&&!newOwn)continue;
    rows.push({id:p.id,label:p.label,from:from===undefined?'Alapértelmezett':String(from),to:to===undefined?'Alapértelmezett':String(to),origin:oldOwn?'Saját érték':'Örökölt / alapstílus',effect:newOwn?'Új saját érték':'Korábbi elrendezési override eltávolítása'});
   }
   return {device:scope.id,label:scope.label,display:after.display||'block',rows};
  })};
 }catch{return {valid:false,compatible:false,targets:[]}}
}
function mountNamedLayoutPresetLibrary(node,device){
 if(!LAYOUT_TYPES.includes(node.type))return null;
 const owner=paletteFavoritesUserId,ownerState=state,ownerPage=page()?.id,ownerNode=node.id,ownerSite=editorSiteScope(),scope=canvasAuthorScope(page(),device),field='namedLayoutPresets',ready=Boolean(owner&&namedLayoutPresetsReady&&!accountPreferenceConflicts.has(field)),registrySignature=JSON.stringify(scope.registry?.registry??null);
 if(!namedLayoutPresets.some(item=>item.id===namedLayoutPresetId))namedLayoutPresetId=namedLayoutPresets[0]?.id||'';
 const current=()=>state===ownerState&&page()?.id===ownerPage&&page()?.nodes?.[ownerNode]&&editorSiteScope()===ownerSite&&state.selection.ids.length===1&&state.selection.primaryId===ownerNode&&state.viewport.device===device&&canvasAuthorScope(page(),device).device===scope.device&&JSON.stringify(canvasAuthorScope(page(),device).registry?.registry??null)===registrySignature&&paletteFavoritesUserId===owner&&!state.persistence.accountChanged&&namedLayoutPresetsReady&&!accountPreferenceConflicts.has(field);
 const source=ready?captureNamedLayoutSource(node,device):{source:[],valid:false,message:''},selected=namedLayoutPresets.find(item=>item.id===namedLayoutPresetId);
 const target=ready?planNamedLayoutForTarget(selected,node,device):null,targetSignature=JSON.stringify(target);
 const mutate=(action,needsSource=false)=>{
  if(!ready||namedLayoutPresetBusy||!current())return;
  try{
   if(needsSource&&(!prepareSelectionChange()||!current()))throw Error('Javítsd a jelzett mezőt a mentés előtt.');
   if(action==='replace'&&!confirm('Frissíted a saját elrendezésmintát? A már alkalmazott tárolók változatlanok.'))return;
   if(action==='remove'&&!confirm('Törlöd a kiválasztott saját elrendezésmintát? Az oldal nem változik.'))return;
   const captured=needsSource?captureNamedLayoutSource(page().nodes[ownerNode],device):null;
   if(needsSource&&!captured.valid)throw Error(captured.message);
   const result=editNamedLayoutPresets(namedLayoutPresets,{action,id:namedLayoutPresetId,label:namedLayoutPresetName,scopes:captured?.source,makeId:()=> 'layout-'+crypto.randomUUID()},propertyPresetContract);
   saveNamedLayoutPresets(result.items,result.selected);
  }catch(error){namedLayoutPresetStatus=error.message;refreshNamedLayoutPresetPanel('layoutPresetLibraryName')}
 };
 const panel=renderNamedLayoutPresets({items:namedLayoutPresets,selected:namedLayoutPresetId,open:namedLayoutPresetOpen,name:namedLayoutPresetName,sourceScopes:source.source.map(s=>({label:s.label,display:s.entries.find(e=>e.key==='display')?.value??'—',count:s.entries.length})),sourceReady:source.valid,sourceMessage:source.message,targetPlan:target,ready,busy:namedLayoutPresetBusy,editable:!state.persistence.authoredFrozen&&!isNodeEffectivelyLocked(page(),node),status:namedLayoutPresetStatus,
  onOpen:value=>{namedLayoutPresetOpen=value},onSelect:id=>{if(current()){namedLayoutPresetId=id;refreshNamedLayoutPresetPanel('layoutPresetLibrarySelect')}},onName:value=>{namedLayoutPresetName=value},
  onSave:()=>mutate('create',true),onRename:()=>mutate('rename'),onDuplicate:()=>mutate('duplicate'),onReplace:()=>mutate('replace',true),onDelete:()=>mutate('remove'),
  transferOpen:namedLayoutTransferOpen,importPreview:namedLayoutPresetImport?.owner===owner&&namedLayoutPresetImport?.revision===accountPreferenceRevisions[field]?namedLayoutPresetImport.preview:[],onTransferOpen:value=>{namedLayoutTransferOpen=value},onExport:()=>void exportLayoutPresetFile(owner),onImportFile:file=>void previewLayoutPresetFile(file,owner),onImportApply:()=>applyLayoutPresetImport(owner),onImportCancel:()=>{namedLayoutPresetImport=null;namedLayoutPresetStatus='Importelőnézet elvetve.';refreshNamedLayoutPresetPanel('importNamedLayoutPresetsFile')},
  onApply:()=>{
   if(!ready||!selected||namedLayoutPresetBusy||!current()||!target?.valid||!prepareSelectionChange()||!current())return;
   const latest=namedLayoutPresets.find(item=>item.id===selected.id);if(!latest||namedLayoutPresetId!==selected.id||JSON.stringify(latest)!==JSON.stringify(selected))return;
   const plan=planNamedLayoutForTarget(latest,page().nodes[ownerNode],device);
   if(!plan.valid||JSON.stringify(plan)!==targetSignature){namedLayoutPresetStatus='A célértékek változtak. Ellenőrizd az új töréspont-előnézetet.';refreshNamedLayoutPresetPanel();return}
   if(!confirm('Alkalmazod a saját elrendezésmintát mind a '+plan.targets.length+' töréspontra? A tároló Flex/Grid elrendezése és távolságai átíródnak, a gyermekek saját mezői és a tároló mérete/pozíciója megmarad. Egy lépésben visszavonható.'))return;
   if(!current()||JSON.stringify(planNamedLayoutForTarget(latest,page().nodes[ownerNode],device))!==targetSignature)return;
   if(command('layout.named-preset.apply',{nodeId:ownerNode,layout:plan.payload})){recordNamedPresetUse(selected.id);setStatus('Saját elrendezésminta alkalmazva minden törésponton – mentés szükséges.');requestAnimationFrame(()=>$('#applyNamedLayoutPreset')?.focus({preventScroll:true}))}
  }
 });
 panel.querySelector('#applyNamedLayoutPreset').dataset.inspectorCommand='layout.named-preset.apply';return panel;
}


const NAMED_ALL_SCOPE_MULTI_LIMIT=32;
let namedAllScopeMultiOpen={layout:false,responsive:false};
function resetNamedAllScopeMulti(){namedAllScopeMultiOpen={layout:false,responsive:false};$('#inspectorNamedLayoutMultiApply')?.remove();$('#inspectorNamedResponsiveStyleMultiApply')?.remove()}
function namedAllScopeMultiLibrary(kind){
 return kind==='layout'?{field:'namedLayoutPresets',items:namedLayoutPresets,selected:namedLayoutPresetId,ready:namedLayoutPresetsReady,busy:namedLayoutPresetBusy,select:id=>{namedLayoutPresetId=id}}:{field:'namedResponsiveStylePresets',items:namedResponsiveStylePresets,selected:namedResponsiveStylePresetId,ready:namedResponsiveStylePresetsReady,busy:namedResponsiveStylePresetBusy,select:id=>{namedResponsiveStylePresetId=id}};
}
function refreshNamedAllScopeMultiPanels(){
 if(!state||state.persistence?.accountChanged)return;
 const host=inspector?.querySelector('.multi-inspector');if(!host?.isConnected||state.selection.ids.length<2)return;
 const ids=[...state.selection.ids],device=state.viewport.device,ownerState=state,ownerPage=page()?.id,ownerSite=editorSiteScope();
 const ensure=()=>host.isConnected&&state===ownerState&&page()?.id===ownerPage&&editorSiteScope()===ownerSite&&state.viewport.device===device&&state.selection.ids.length===ids.length&&ids.every(id=>state.selection.ids.includes(id)&&page()?.nodes?.[id]);
 const nodes=ids.map(id=>page()?.nodes?.[id]);if(nodes.some(n=>!n))return;
 for(const kind of ['layout','responsive']){const id=kind==='layout'?'inspectorNamedLayoutMultiApply':'inspectorNamedResponsiveStyleMultiApply',old=document.getElementById(id),next=mountNamedAllScopeMultiApply(kind,nodes,device,ensure);if(old?.isConnected){if(next)old.replaceWith(next);else old.remove()}else if(next)host.append(next)}
}
function mountNamedAllScopeMultiApply(kind,nodes,device,ensureContext){
 const library=namedAllScopeMultiLibrary(kind),owner=paletteFavoritesUserId,scope=canvasAuthorScope(page(),device),ownerPage=page()?.id,ownerState=state,ownerSite=editorSiteScope(),ownerIds=nodes.map(n=>n.id),field=library.field,revision=accountPreferenceRevisions[field],registrySignature=JSON.stringify(scope.registry?.registry??null);
 const ready=Boolean(owner&&library.ready&&!accountPreferenceConflicts.has(field));
 if(!ready||!library.items.length||(kind==='layout'&&!nodes.some(n=>LAYOUT_TYPES.includes(n.type))))return null;
 const selected=library.items.find(item=>item.id===library.selected)??library.items[0];if(selected.id!==library.selected)library.select(selected.id);
 const current=()=>state===ownerState&&page()?.id===ownerPage&&editorSiteScope()===ownerSite&&state.viewport.device===device&&canvasAuthorScope(page(),device).device===scope.device&&JSON.stringify(canvasAuthorScope(page(),device).registry?.registry??null)===registrySignature&&paletteFavoritesUserId===owner&&!state.persistence.accountChanged&&!state.persistence.authoredFrozen&&accountPreferenceRevisions[field]===revision&&!accountPreferenceConflicts.has(field)&&namedAllScopeMultiLibrary(kind).ready&&ensureContext();
 const plans=()=>ownerIds.length>NAMED_ALL_SCOPE_MULTI_LIMIT?[]:ownerIds.map(id=>{const node=page()?.nodes?.[id],plan=kind==='layout'?planNamedLayoutForTarget(selected,node,device):planResponsiveStylePresetForTarget(selected,node,device);return {id,label:node?.name||node?.type||'Elem',...plan}});
 const initial=plans(),signature=JSON.stringify(initial),controlId=kind==='layout'?'namedLayoutMultiSelect':'namedResponsiveStyleMultiSelect',applyId=kind==='layout'?'applyNamedLayoutPresetMultiple':'applyNamedResponsiveStylePresetMultiple';
 const panel=renderNamedAllScopeMultiApply({kind,items:library.items,selected:selected.id,open:namedAllScopeMultiOpen[kind],ready,busy:library.busy,targets:initial,selectionCount:ownerIds.length,limit:NAMED_ALL_SCOPE_MULTI_LIMIT,
 onOpen:value=>{namedAllScopeMultiOpen[kind]=value},
 onSelect:id=>{if(!current()||!namedAllScopeMultiLibrary(kind).items.some(item=>item.id===id))return;library.select(id);refreshNamedAllScopeMultiPanels();requestAnimationFrame(()=>document.getElementById(controlId)?.focus({preventScroll:true}))},
 onApply:()=>{
  if(!current()||!prepareSelectionChange()||!current())return;
  const latest=namedAllScopeMultiLibrary(kind);if(latest.busy||latest.selected!==selected.id||JSON.stringify(latest.items.find(p=>p.id===selected.id))!==JSON.stringify(selected))return;
  const targets=plans();if(targets.length!==ownerIds.length||targets.some(t=>!t.valid)||JSON.stringify(targets)!==signature){setStatus('A célok változtak. Ellenőrizd az új töréspont-előnézetet.');refreshNamedAllScopeMultiPanels();return}
  if(!confirm('Alkalmazod a saját mintát mind a '+targets.length+' kijelölt elem minden töréspontjára? Egyetlen Visszavonás állítja vissza.'))return;
  if(!current()||JSON.stringify(plans())!==signature)return;
  const actions=kind==='layout'?targets.map(t=>({type:'layout.named-preset.apply',payload:{nodeId:t.id,layout:t.payload}})):targets.flatMap(t=>t.targets.map(s=>({type:'responsive.set',payload:{nodeId:t.id,device:s.device,patch:s.patch}})));
  try{coreExecuteBatch(state,actions,{label:kind==='layout'?'Elrendezésminta minden kijelölt tárolóra':'Többnézetes megjelenésminta minden kijelölt elemre',atomic:true});queueLocalCrashSnapshot();render();recordNamedPresetUse(selected.id);setStatus(targets.length+' elem mintája alkalmazva minden törésponton – egyetlen Visszavonás, mentés szükséges.');requestAnimationFrame(()=>document.getElementById(applyId)?.focus({preventScroll:true}))}catch(error){showError(error)}
 }
 });
 panel.querySelector('#'+applyId).dataset.inspectorCommand=kind==='layout'?'layout.named-preset.apply':'responsive.set';return panel;
}

let inspectorGroupClipboard=null,inspectorGroupCopyOpen=false,inspectorGroupChoice='typography';
function resetInspectorGroupClipboard(){inspectorGroupClipboard=null;inspectorGroupCopyOpen=false;inspectorGroupChoice='typography';$('#inspectorGroupCopy')?.remove();$('#inspectorGroupMultiPaste')?.remove()}
function groupCopyProperties(node){return listProperties({nodeType:node.type}).filter(property=>property.id!=='layout.display'||LAYOUT_TYPES.includes(node.type))}
function normalizeGroupCopyValue(node,property,value){const normalized=normalizeInspectorValue(property,value);if(!isAllowlistedDesignControlStyle(property.key,normalized,node.type))throw Error('Érvénytelen vizuális beállítás.');return normalized}
function groupCopyPreviewRows(node,physical,patch){
 return inspectorGroupPatchPreview(patch,groupCopyProperties(node),property=>{const resolved=resolveResponsiveValue(node.responsive,property.key,physical);return {value:resolved.value!==undefined?resolved.value:node.style?.[property.key],own:hasResponsiveOverride(node.responsive,property.key,physical)}});
}
function inspectorGroupSource(node,group,physical){
 const parent=node.parentId?getNode(page(),node.parentId):null;
 return captureInspectorPropertyGroup(group,groupCopyProperties(node),{
  readValue:property=>{const resolved=resolveResponsiveValue(node.responsive,property.key,physical);return resolved.value!==undefined?resolved.value:node.style?.[property.key]},
  normalize:(property,value)=>normalizeGroupCopyValue(node,property,value),isRelevant:property=>isLayoutPropertyRelevant(property,node,parent,physical)
 });
}
function inspectorGroupPastePlan(node,physical){
 const fence=containerRuleClipboardScope(),clip=inspectorGroupClipboard;
 if(!clip||!fence.owner||clip.owner!==fence.owner||clip.site!==fence.site||state?.persistence?.accountChanged||state?.persistence?.authoredFrozen||isNodeEffectivelyLocked(page(),node))return {patch:{},skipped:[],valid:false};
 const scope=canvasAuthorScope(page(),physical);
 if(clip.pageId===page()?.id&&clip.nodeId===node.id&&clip.scope===scope.device)return {patch:{},skipped:[],valid:false};
 const parent=node.parentId?getNode(page(),node.parentId):null;
 return planInspectorGroupPaste(clip.snapshot,groupCopyProperties(node),{normalize:(property,value)=>normalizeGroupCopyValue(node,property,value),isRelevant:property=>isLayoutPropertyRelevant(property,node,parent,physical)});
}
function mountInspectorGroupCopy(node){
 const ownerState=state,ownerPage=page()?.id,ownerNode=node.id,physical=state.viewport.device,fence=containerRuleClipboardScope(),scope=canvasAuthorScope(page(),physical);
 const label=inspectorResponsiveViewLabel(scope),options=inspectorGroupCopyOptions(listPropertyGroups(),groupCopyProperties(node));
 if(!options.length)return null;
 if(!options.some(item=>item.id===inspectorGroupChoice))inspectorGroupChoice=options[0].id;
 const current=()=>state===ownerState&&page()?.id===ownerPage&&page()?.nodes?.[ownerNode]&&state.selection.ids.length===1&&state.selection.primaryId===ownerNode&&state.viewport.device===physical&&canvasAuthorScope(page(),physical).device===scope.device&&containerRuleClipboardScope().owner===fence.owner&&containerRuleClipboardScope().site===fence.site&&!state.persistence.accountChanged;
 const copyPreview=inspectorGroupSource(node,inspectorGroupChoice,physical),pastePreview=inspectorGroupPastePlan(node,physical);
 const clipboardLabel=inspectorGroupClipboard&&fence.owner===inspectorGroupClipboard.owner&&fence.site===inspectorGroupClipboard.site?inspectorGroupClipboard.label:'';
 const rerenderFocus=id=>{const previous=$('#inspectorGroupCopy');if(!previous?.isConnected||!current())return;captureInspectorGroupDisclosure();const next=mountInspectorGroupCopy(page().nodes[ownerNode]);if(!next)return;previous.replaceWith(next);requestAnimationFrame(()=>document.getElementById(id)?.focus({preventScroll:true}))};
 const panel=renderInspectorGroupCopy({options,selected:inspectorGroupChoice,open:inspectorGroupCopyOpen,sourceLabel:label,targetLabel:label,copyCount:copyPreview.entries.length,clipboardLabel,pasteCount:Object.keys(pastePreview.patch).length,skipped:pastePreview.skipped.length,previewRows:groupCopyPreviewRows(node,physical,pastePreview.patch),copyDisabled:!fence.owner||state.persistence.accountChanged,pasteDisabled:!pastePreview.valid,
  onOpen:value=>{inspectorGroupCopyOpen=value},onSelect:value=>{if(!current()||!options.some(item=>item.id===value))return;inspectorGroupChoice=value;rerenderFocus('inspectorGroupCopySelect')},
  onCopy:()=>{if(!fence.owner||!current()||!prepareSelectionChange()||!current())return;const snapshot=inspectorGroupSource(page().nodes[ownerNode],inspectorGroupChoice,physical);if(!snapshot.entries.length)return;inspectorGroupClipboard={...fence,snapshot,pageId:ownerPage,nodeId:ownerNode,scope:scope.device,label:options.find(item=>item.id===snapshot.group)?.label+' · '+label+' · '+snapshot.entries.length+' mező'};setStatus('Tulajdonságcsoport másolva. A másolás nem írja át az oldalt.');rerenderFocus('inspectorGroupCopyButton')},
  onPaste:()=>{if(!current()||!prepareSelectionChange()||!current())return;const plan=inspectorGroupPastePlan(page().nodes[ownerNode],physical);if(!plan.valid)return;if(command('responsive.set',{nodeId:ownerNode,device:physical,patch:plan.patch})){setStatus(Object.keys(plan.patch).length+' csoportbeállítás beillesztve'+(plan.skipped.length?' · '+plan.skipped.length+' nem alkalmazható mező':'')+' — mentés szükséges.');requestAnimationFrame(()=>document.getElementById('inspectorGroupPasteButton')?.focus({preventScroll:true}))}}
 });
 const paste=panel.querySelector('#inspectorGroupPasteButton');paste.dataset.inspectorCommand='responsive.set';paste.dataset.inspectorKeys=JSON.stringify(Object.keys(pastePreview.patch).map(key=>'responsive.'+scope.device+'.'+key));
 panel.append(mountNamedPropertyPresetLibrary(node,physical));
 return panel;
}
function copySelectedAppearance(node){
  const scope=canvasAuthorScope(page()),snapshot=captureStyleSnapshot(node,scope.registry?{siteId:state.document.siteId,registry:scope.registry}:undefined);
  const hasAppearance=Object.values(snapshot.style).length>0||Object.values(snapshot.responsive).some(values=>Object.keys(values||{}).length>0);
  if(!hasAppearance){setStatus('Ezen az elemen még nincs másolható megjelenési stílus.');return}
  copiedStyleSnapshot={...snapshot,siteId:scope.registry?state.document.siteId:editorSiteScope(),sourcePageId:page()?.id};
  setStatus(`Megjelenés másolva innen: ${node.name||node.type}. A tartalom, méret és pozíció kimarad.`);
  renderInspector();
}
function pasteSelectedAppearance(node){
  if(!copiedStyleSnapshot)return;
  if(editorSiteScope()!==copiedStyleSnapshot.siteId){setStatus('A másolt stílus másik webhelyről származik, ezért nem alkalmazható.');return}
  if(page()?.id===copiedStyleSnapshot.sourcePageId&&node.id===copiedStyleSnapshot.sourceNodeId){setStatus('A forrás elemen már ugyanaz a stílus van.');return}
  if(command('style.snapshot.apply',{nodeId:node.id,snapshot:copiedStyleSnapshot}))setStatus(`A másolt megjelenés alkalmazva: ${node.name||node.type}. Mentéshez használd a Mentés gombot.`);
}
function renderMultiInspector(nodes){
 const panel=document.createElement('section');panel.className='multi-inspector';
 const title=document.createElement('h3');title.textContent=`${nodes.length} elem közös beállításai`;panel.append(title);
 const locked=nodes.some(node=>isNodeEffectivelyLocked(page(),node));
 const note=document.createElement('small');note.textContent=locked?'Zárolt elem is van kijelölve: a közös módosítás ezért tiltva van.':'A változás az összes kijelölt elemre egyszerre érvényes. Egyetlen Visszavonás visszaállítja az előző állapotot.';panel.append(note);
 const device=state.viewport.device;
 const ownerState=state,ownerPageId=page()?.id,ownerSite=editorSiteScope(),ownerIds=nodes.map(node=>node.id);
 const contextCurrent=()=>panel.isConnected!==false&&state===ownerState&&page()?.id===ownerPageId&&editorSiteScope()===ownerSite&&state.viewport.device===device&&state.selection.ids.length===ownerIds.length&&ownerIds.every(id=>state.selection.ids.includes(id)&&page()?.nodes?.[id]);
 const ensureContext=()=>{if(contextCurrent())return true;setStatus('A kijelölés, webhely vagy eszköznézet megváltozott; válaszd ki újra az elemeket.');return false};
 if(nodes.every(node=>node.component&&node.component.siteId===state.document.siteId&&getLibraryInstanceState(state.document,node.id).linked)){
  const detach=document.createElement('button');detach.type='button';detach.textContent='Kijelölt komponenspéldányok leválasztása';detach.dataset.inspectorCommand='block.detach-library-batch';detach.disabled=locked;detach.title='A könyvtári kapcsolat megszűnik, de a tartalom, rétegek és stílusok megmaradnak. Egyetlen Visszavonás visszaállítja.';
  detach.onclick=()=>{
   if(locked||!ensureContext()||!prepareSelectionChange()||!ensureContext())return;
   if(!confirm('Leválasztod az összes kijelölt komponenst? A rétegek és tartalom változatlanok maradnak.'))return;
   if(!ensureContext())return;
   if(command('block.detach-library-batch',{nodeIds:ownerIds,confirm:true}))setStatus('A kijelölt példányok leválasztva — mentés szükséges.');
  };panel.append(detach);
 }


 const layerActions=document.createElement('div');layerActions.className='layer-authoring-actions';layerActions.setAttribute('role','group');layerActions.setAttribute('aria-label','Kijelölt rétegek közös műveletei');
 for(const [kind,label] of layerBulkActions){const button=document.createElement('button'),plan=planBulkLayerChange(page(),state.selection,kind,device);button.type='button';button.textContent=label;button.disabled=!plan.actions.length;button.title=plan.reason||'Egyetlen visszavonható módosítás';button.onclick=()=>{if(ensureContext())changeBulkLayers(kind)};layerActions.append(button)}
 panel.append(layerActions);
 const pasteAppearance=document.createElement('button');pasteAppearance.type='button';pasteAppearance.className='style-paste-button';pasteAppearance.textContent='Másolt stílus alkalmazása a kijelölésre';
 pasteAppearance.dataset.inspectorCommand='style.snapshot.apply';pasteAppearance.setAttribute('aria-label',pasteAppearance.textContent);
 const appearanceTargets=()=>nodes.filter(node=>!(page()?.id===copiedStyleSnapshot?.sourcePageId&&node.id===copiedStyleSnapshot?.sourceNodeId));
 pasteAppearance.disabled=locked||!copiedStyleSnapshot||editorSiteScope()!==copiedStyleSnapshot.siteId||!appearanceTargets().length;
 pasteAppearance.title='A másolt megjelenés minden kijelölt cél elemre, minden eszköznézetben alkalmazható. A tartalom és geometria megmarad; egyetlen Visszavonás elegendő.';
 pasteAppearance.onclick=()=>{
  if(pasteAppearance.disabled||!ensureContext()||!prepareSelectionChange()||!ensureContext()||!copiedStyleSnapshot||editorSiteScope()!==copiedStyleSnapshot.siteId)return;
  const targets=appearanceTargets();
  if(!targets.length)return;
  try{
   executeBatch(state,targets.map(node=>({type:'style.snapshot.apply',payload:{nodeId:node.id,snapshot:copiedStyleSnapshot}})),{label:'Másolt megjelenés alkalmazása a kijelölésre',atomic:true});
   queueLocalCrashSnapshot();render();setStatus(`${targets.length} elem megjelenése módosult — mentés szükséges.`);
  }catch(error){showError(error)}
 };
 panel.append(pasteAppearance);
 const groupClip=inspectorGroupClipboard;
 if(groupClip){const groupOwner=containerRuleClipboardScope(),groupScope=canvasAuthorScope(page(),device);
 if(groupOwner.owner===groupClip.owner&&groupOwner.site===groupClip.site){
  const block=document.createElement('section');block.id='inspectorGroupMultiPaste';block.className='inspector-group-copy';
  const label=document.createElement('small');label.textContent='Másolt csoport: '+groupClip.label+' · cél: '+inspectorResponsiveViewLabel(groupScope);block.append(label);
  const plans=()=>ownerIds.map(nodeId=>{const target=page()?.nodes?.[nodeId];return target?{nodeId,...inspectorGroupPastePlan(target,device)}:{nodeId,valid:false,patch:{},skipped:[]}});
  const initialPlans=plans(),compatible=initialPlans.filter(plan=>plan.valid),skipped=initialPlans.reduce((sum,plan)=>sum+plan.skipped.length,0);
  const help=document.createElement('small');help.textContent=compatible.length+' / '+ownerIds.length+' alkalmazható elem'+(skipped?' · '+skipped+' nem alkalmazható mező':'')+'. Csak akkor illeszthető be, ha minden kijelölt elem kompatibilis.';block.append(help);
  const apply=document.createElement('button');apply.type='button';apply.id='inspectorGroupPasteMultiple';apply.dataset.inspectorCommand='responsive.set';apply.textContent='Másolt csoport beillesztése a kijelölésre';apply.disabled=locked||compatible.length!==ownerIds.length;
  apply.onclick=()=>{if(apply.disabled||!ensureContext()||!prepareSelectionChange()||!ensureContext()||groupClip!==inspectorGroupClipboard||canvasAuthorScope(page(),device).device!==groupScope.device||containerRuleClipboardScope().owner!==groupOwner.owner)return;
   const targets=plans();if(targets.some(plan=>!plan.valid))return;
   try{executeBatch(state,targets.map(plan=>({type:'responsive.set',payload:{nodeId:plan.nodeId,device,patch:plan.patch}})),{label:'Másolt tulajdonságcsoport a kijelölésre',atomic:true});queueLocalCrashSnapshot();render();setStatus(targets.length+' elem csoportbeállítása módosult — egyetlen Visszavonás, mentés szükséges.');requestAnimationFrame(()=>$('#inspectorGroupPasteMultiple')?.focus({preventScroll:true}))}catch(error){showError(error)}
  };block.append(apply);panel.append(block);
 }}
 const namedMulti=mountNamedPropertyPresetMultiApply(nodes,device,ensureContext);if(namedMulti)panel.append(namedMulti);
 const styleMulti=mountNamedStylePresetMultiApply(nodes,device,ensureContext);if(styleMulti)panel.append(styleMulti);
 for(const kind of ['layout','responsive']){const multi=mountNamedAllScopeMultiApply(kind,nodes,device,ensureContext);if(multi)panel.append(multi)}

 if(nodes.every(node=>CONTAINER_RESPONSIVE_TYPES.includes(node.type))){
  const applyRule=patch=>{if(locked||!ensureContext())return;command('container.responsive.batch',{nodeIds:ownerIds,patch});};
  panel.append(renderMultiContainerResponsiveInspector(nodes,applyRule,{disabled:locked,pasteDisabled:!canPasteContainerRule(),onPaste:()=>{if(canPasteContainerRule())applyRule(copiedContainerPatch())}}));
 }

 // Do not dispatch the focused control's change event from its own handler.
 const pendingAdvanced=new Set();
 const renderedKeys=new Set();
 const groupByKey=new Map();
 const apply=(patch,advancedKey=null)=>{if(locked||!ensureContext()||!flushLayerRename()||flushRichTextDraft?.()===false||!ensureContext())return false;
  if([...pendingAdvanced].some(key=>key!==advancedKey)){setStatus('Alkalmazd vagy vond vissza a függőben lévő összetett értéket az új módosítás előtt.');return false}
  try{
  executeBatch(state,nodes.map(node=>({type:'responsive.set',payload:{nodeId:node.id,device,patch}})),{label:'Több elem közös formázása'});
  if(advancedKey!==null)pendingAdvanced.delete(advancedKey);
  queueLocalCrashSnapshot();render();setStatus(`${nodes.length} elem közös megjelenése módosult. Mentés szükséges.`);return true;
 }catch(error){setStatus(error.message||'A közös formázás nem sikerült.');return false}};
 // Reuse the complete native Inspector, including site-scoped media picker,
 // color alpha/tokens, custom gradients and ordered multi-layer shadows.
 const makeTyped=(id,label)=>{
  const property=getProperty(id);
  if(!property?.responsive||!nodes.every(node=>listProperties({nodeType:node.type}).some(p=>p.id===id)&&(!property.layoutContext||isLayoutPropertyRelevant(property,node,page()?.nodes?.[node.parentId],device))))return;
  const key=property.key,values=nodes.map(node=>resolveNodeStyle(node,device)?.[key]),same=values.every(value=>value===values[0]);
  if(renderedKeys.has(key))return;renderedKeys.add(key);groupByKey.set(key,property.group);
  const row=document.createElement('div');row.className='multi-inspector-field multi-native-field';row.setAttribute('role','group');row.setAttribute('aria-label',label);
  row.dataset.propertyId=key;row.dataset.propertyCommand='responsive.set';row.dataset.propertyKey=key;
  const control=propertyInput({...property,disabled:locked},label,same?values[0]??'':'',value=>locked?false:apply({[key]:value}),{command:'responsive.set',key});
  control.dataset.multiNativeControl=key;row.append(control);
  if(!same){const hint=document.createElement('small');hint.className='content-field-help';hint.textContent='Eltérő értékek a kijelölt elemek között. Új érték kiválasztása mindegyikre érvényes.';row.append(hint)}
  const reset=document.createElement('button');reset.type='button';reset.className='secondary-action';reset.textContent='Öröklés';reset.setAttribute('aria-label',label+' – közös visszaállítás');
  reset.disabled=locked||!nodes.some(node=>Object.hasOwn(node.responsive?.[device]??{},key));
  reset.title='Csak az aktuális eszköznézet saját értékét törli.';
  reset.onclick=event=>{event.preventDefault();if(!reset.disabled)apply({[key]:undefined})};row.append(reset);panel.append(row);
 };
 const make=(label,key,kind,defaultValue,unit='')=>{
  if(renderedKeys.has(key))return;renderedKeys.add(key);groupByKey.set(key,listProperties({nodeType:nodes[0].type}).find(p=>p.responsive&&p.key===key)?.group||'size');
  const row=document.createElement('div');row.className='multi-inspector-field';row.setAttribute('role','group');row.setAttribute('aria-label',label);row.dataset.propertyId=key;row.dataset.propertyCommand='responsive.set';row.dataset.propertyKey=key;
  const text=document.createElement('span');text.textContent=label;row.append(text);
  const values=nodes.map(node=>resolveNodeStyle(node,device)?.[key]);
  const same=values.every(value=>value===values[0]);
  const mixed=!same;
  row.title=mixed?'Eltérő értékek a kijelölt elemek között':'';
  const input=document.createElement('input');input.type=kind;
  input.disabled=locked;input.setAttribute('aria-label',label);
  const value=same?values[0]:undefined;
  const property=unit?nodes.map(node=>listProperties({nodeType:node.type}).find(p=>p.key===key&&p.type==='dimension'&&p.responsive)):null;
  const dimension=property?.every(Boolean)?property[0]:null;
  const units=dimension?[...new Set((dimension.units||[]).filter(u=>u!=='0'))].filter(u=>property.every(p=>p.units?.includes(u))):[];
  const keywords=dimension?(dimension.intrinsicKeywords||[]).filter(u=>property.every(p=>p.intrinsicKeywords?.includes(u))):[];
  const numericUnits=units.filter(u=>u!=='auto');
  let unitSelect=null;
  const keywordSet=new Set([...units.filter(u=>u==='auto'),...keywords]);
  const saved=typeof value==='number'?String(value):String(value??'');
  const match=saved.match(/^(-?\d+(?:\.\d+)?)([a-z%]+)?$/);
  let currentUnit=match&&numericUnits.includes(match[2])?match[2]:keywordSet.has(saved)?saved:unit;
  if(dimension&&numericUnits.length){
   unitSelect=document.createElement('select');unitSelect.disabled=locked;unitSelect.dataset.multiUnitFor=key;unitSelect.setAttribute('aria-label',label+' mértékegysége');
   for(const optionValue of [...numericUnits,...keywordSet]){const option=document.createElement('option');option.value=optionValue;option.textContent=optionValue;unitSelect.append(option)}
   unitSelect.value=currentUnit;
  }
  if(kind==='color'){input.value=validHexColor(value)?value:defaultValue;input.title=same?'':'Eltérő értékek';input.onchange=()=>apply({[key]:input.value});}
  else{
   input.value=dimension?(match&&(!match[2]||numericUnits.includes(match[2]))?match[1]:''):value===undefined?'':String(value).replace(unit,'');input.placeholder=same?(value!==undefined&&input.value===''&&!keywordSet.has(saved)?'Egyéni érték':'Alapérték'):'Eltérő értékek';
   if(dimension&&keywordSet.has(currentUnit))input.disabled=true;
   input.setAttribute('aria-description',mixed?'A kijelölt elemek értékei eltérnek. Új érték megadásával mindegyiket módosítod.':'');
   input.min='0';input.max=key==='opacity'?'1':'2000';input.step=key==='opacity'?'0.05':'1';
   input.setAttribute('aria-label',label);
   input.inputMode='decimal';
   const validation=document.createElement('small');validation.className='property-validation';validation.id='multi-validation-'+key;validation.setAttribute('role','alert');input.setAttribute('aria-describedby',validation.id);
   const minimum=dimension&&['letterSpacing','wordSpacing','textIndent'].includes(key)?-2000:0;
   input.min=String(minimum);
   const max=key==='opacity'?1:2000;
   const candidate=()=>unitSelect&&keywordSet.has(unitSelect.value)?unitSelect.value:unit?`${Number(input.value)}${unitSelect?.value||unit}`:Number(input.value);
   const validate=()=>{
    const v=Number(input.value),keyword=Boolean(unitSelect&&keywordSet.has(unitSelect.value));
    let valid=keyword||Boolean(input.value.trim())&&Number.isFinite(v)&&v>=minimum&&v<=max;
    if(valid&&dimension){try{for(const p of property)normalizeInspectorValue(p,candidate())}catch{valid=false}}
    validation.textContent=valid?'':`${label}: ${minimum} és ${max} közötti számot adj meg.`;input.setAttribute('aria-invalid',String(!valid));return valid
   };
   input.oninput=validate;
   input.onchange=()=>{if(input.disabled||!validate())return;apply({[key]:candidate()})};
   if(unitSelect)unitSelect.onchange=()=>{
    if(locked||![...numericUnits,...keywordSet].includes(unitSelect.value))return;
    currentUnit=unitSelect.value;input.disabled=keywordSet.has(currentUnit);
    if(input.disabled||input.value.trim()){if(validate())apply({[key]:candidate()})}
    else{validation.textContent='';input.setAttribute('aria-invalid','false')}
   };
   row.append(validation);
  }
  row.append(input);if(unitSelect)row.append(unitSelect);else if(unit){const u=document.createElement('small');u.textContent=unit;row.append(u)}
  // Advanced CSS values use the same typed contract as the single Inspector.
  // An explicit apply button avoids replacing mixed/complex values by accident.
  const advancedProperties=nodes.map(node=>listProperties({nodeType:node.type}).find(p=>p.key===key&&p.responsive));
  const advanced=advancedProperties.every(Boolean)&&advancedProperties.every(p=>p.type==='box'||p.type==='dimension'&&p.fluidUnits?.length);
  if(advanced){
   const detail=document.createElement('div');detail.className='multi-advanced-value';
   const field=document.createElement('input');field.type='text';field.disabled=locked;field.dataset.multiAdvancedFor=key;field.setAttribute('aria-label',label+' – összetett érték');
   const box=advancedProperties[0].type==='box';
   field.placeholder=box?'8px 16px 12px 0':'clamp(16px, 3vw, 48px)';
   field.value=same&&value!==undefined?String(value):'';
   const error=document.createElement('small');error.className='property-validation';error.id='multi-advanced-validation-'+key;error.setAttribute('role','alert');field.setAttribute('aria-describedby',error.id);
   const button=document.createElement('button');button.type='button';button.textContent='Összetett érték alkalmazása';button.setAttribute('aria-label',label+' – összetett érték alkalmazása');button.disabled=true;
   const validateAdvanced=()=>{
    try{
     if(!field.value.trim())throw Error('Adj meg egy összetett értéket.');
     const normalized=advancedProperties.map(p=>normalizeInspectorValue(p,field.value));
     if(!normalized.every(v=>v===normalized[0]))throw Error('A kijelölt elemek eltérő értékformátumot igényelnek.');
     error.textContent='';field.setAttribute('aria-invalid','false');button.disabled=locked;return normalized[0];
    }catch(e){error.textContent=e.message;field.setAttribute('aria-invalid','true');button.disabled=true;return null}
   };
   field.oninput=()=>{if(!field.value.trim()){pendingAdvanced.delete(key);error.textContent='';field.setAttribute('aria-invalid','false');button.disabled=true;return}pendingAdvanced.add(key);if(validateAdvanced()!==null){error.textContent='A módosítás még nincs alkalmazva. Használd az Alkalmazás gombot vagy az Escape billentyűt.';}};
   button.onclick=event=>{event.preventDefault();if(locked||button.disabled)return;const normalized=validateAdvanced();if(normalized!==null&&!apply({[key]:normalized},key)){pendingAdvanced.add(key);error.textContent='A módosítás még nincs alkalmazva. Ellenőrizd a függőben lévő mezőket.'}};
   field.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();if(!button.disabled)button.onclick(event)}else if(event.key==='Escape'){event.preventDefault();pendingAdvanced.delete(key);field.value=same&&value!==undefined?String(value):'';error.textContent='';field.setAttribute('aria-invalid','false');button.disabled=true}};
   detail.append(field,button,error);row.append(detail);
  }
  const reset=document.createElement('button');reset.type='button';reset.className='secondary-action';reset.textContent='Öröklés';reset.setAttribute('aria-label',label+' – közös visszaállítás');
  reset.title='Csak az aktuális eszköznézet saját értékét törli mindegyik kijelölt elemnél.';
  reset.disabled=locked||!nodes.some(node=>Object.hasOwn(node.responsive?.[device]??{},key));
  reset.onclick=event=>{event.preventDefault();if(!reset.disabled)apply({[key]:undefined})};row.append(reset);
  panel.append(row);
 };
 makeTyped('background.color','Háttérszín');
 makeTyped('typography.color','Szövegszín');
 make('Betűméret','fontSize','number','16','px');
 make('Belső térköz','padding','number','16','px');
 make('Saroklekerekítés','borderRadius','number','8','px');
 make('Átlátszóság','opacity','number','1');
 // Use the same registered property options as the single-element Inspector.
 const makeSelect=(id,label,labels={})=>{
  const property=getProperty(id);
  if(!property?.responsive||property.type!=='select'||!Array.isArray(property.options)||!nodes.every(node=>listProperties({nodeType:node.type}).some(p=>p.id===id) && (!property.layoutContext||isLayoutPropertyRelevant(property,node,page()?.nodes?.[node.parentId],device))))return;
  const key=property.key;if(renderedKeys.has(key))return;renderedKeys.add(key);groupByKey.set(key,property.group);
  const row=document.createElement('div');row.className='multi-inspector-field';row.setAttribute('role','group');row.setAttribute('aria-label',label);row.dataset.propertyId=key;row.dataset.propertyCommand='responsive.set';row.dataset.propertyKey=key;
  const caption=document.createElement('span');caption.textContent=label;row.append(caption);
  const input=document.createElement('select');input.disabled=locked;input.setAttribute('aria-label',label);
  const values=nodes.map(node=>resolveNodeStyle(node,device)?.[key]),same=values.every(value=>value===values[0]);
  const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent=same?'Alapérték / egyéni érték':'Eltérő értékek';placeholder.disabled=true;input.append(placeholder);
  for(const value of property.options){const option=document.createElement('option');option.value=value;option.textContent=labels[value]||property.optionLabels?.[value]||value;input.append(option)}
  input.value=same&&property.options.includes(String(values[0]))?String(values[0]):'';
  input.onchange=()=>{if(!locked&&property.options.includes(input.value))apply({[key]:input.value})};
  row.append(input);
  const reset=document.createElement('button');reset.type='button';reset.className='secondary-action';reset.textContent='Öröklés';reset.setAttribute('aria-label',label+' – közös visszaállítás');
  reset.disabled=locked||!nodes.some(node=>Object.hasOwn(node.responsive?.[device]??{},key));
  reset.onclick=event=>{event.preventDefault();if(!reset.disabled)apply({[key]:undefined})};row.append(reset);panel.append(row);
 };
 makeSelect('typography.fontWeight','Betűvastagság');
 makeSelect('typography.fontStyle','Betűstílus',{normal:'Normál',italic:'Dőlt'});
 makeSelect('typography.textAlign','Szöveg igazítása',{left:'Balra',center:'Középre',right:'Jobbra',justify:'Sorkizárt'});
 makeSelect('typography.textTransform','Kis- és nagybetűk',{none:'Eredeti',uppercase:'Nagybetűs',lowercase:'Kisbetűs',capitalize:'Nagy kezdőbetű'});
 makeSelect('typography.textDecoration','Szövegdíszítés',{none:'Nincs',underline:'Aláhúzott','line-through':'Áthúzott',overline:'Föléhúzott'});
 makeSelect('border.style','Szegélystílus',{none:'Nincs',solid:'Folytonos',dashed:'Szaggatott',dotted:'Pontozott',double:'Dupla'});
 makeTyped('border.color','Szegélyszín');
 for(const side of ['top','right','bottom','left']){
  for(const suffix of ['Width','Style','Color']){
   const property=getProperty('border.'+side+suffix);if(!property)continue;
   if(property.type==='select')makeSelect(property.id,property.label);else makeTyped(property.id,property.label);
  }
 }

 const layoutHeading=document.createElement('h4');layoutHeading.textContent='Közös elrendezés és pozicionálás';panel.append(layoutHeading);
 makeSelect('position.position','Pozicionálás',{static:'Normál',relative:'Relatív',absolute:'Abszolút',fixed:'Rögzített',sticky:'Ragadós'});
 for(const id of ['position.x','position.y','position.zIndex','flex.grow','flex.shrink','flex.basis','flex.order']){
  const property=getProperty(id);if(property)makeTyped(id,property.label);
 }
 if(nodes.every(node=>LAYOUT_TYPES.includes(node.type))){
  makeSelect('layout.display','Megjelenítési mód',{block:'Blokk',flex:'Flexbox',grid:'Rács',inline:'Sorközi','inline-block':'Sorközi blokk',none:'Rejtett'});
  const recipes=document.createElement('div');recipes.className='multi-layout-recipes';recipes.setAttribute('role','group');recipes.setAttribute('aria-label','Közös reszponzív elrendezési minták');
  for(const preset of LAYOUT_PRESETS){
   const button=document.createElement('button');button.type='button';button.textContent=preset.label;button.dataset.multiLayoutPreset=preset.id;button.disabled=locked;button.title=preset.help+' — minden eszköznézet elrendezését módosítja.';
   button.onclick=()=>{
    if(locked||!ensureContext()||!prepareSelectionChange()||!ensureContext())return;
    if(!confirm('A minta minden kijelölt tároló elrendezését módosítja asztali, tablet és mobil nézetben. Folytatod?'))return;
    try{executeBatch(state,nodes.map(node=>({type:'layout.preset.apply',payload:{nodeId:node.id,presetId:preset.id}})),{label:'Közös elrendezésminta',atomic:true});queueLocalCrashSnapshot();render();setStatus('Közös reszponzív elrendezés beállítva — mentés szükséges.')}catch(error){showError(error)}
   };recipes.append(button);
  }
  panel.append(recipes);
  const automatic=document.createElement('button');automatic.type='button';automatic.textContent='Kijelölt tárolók gyermekeinek automatikus elhelyezése';automatic.dataset.inspectorCommand='layout.children.auto';
  const targets=nodes.filter(node=>['flex','grid'].includes(layoutMode(node,device))&&getChildren(page(),node.id).length>0);
  automatic.disabled=locked||!targets.length||targets.some(node=>getChildren(page(),node.id).some(child=>isNodeEffectivelyLocked(page(),child)));
  automatic.title='Az aktuális eszköznézetben állítja automatikusra a közvetlen gyermekek Flex/Grid elhelyezését.';
  automatic.onclick=()=>{
   if(automatic.disabled||!ensureContext()||!prepareSelectionChange()||!ensureContext())return;
   try{executeBatch(state,targets.map(node=>({type:'layout.children.auto',payload:{nodeId:node.id,device}})),{label:'Közös automatikus gyermekelhelyezés',atomic:true});queueLocalCrashSnapshot();render();setStatus('A gyermekek automatikus elhelyezése elkészült — mentés szükséges.')}catch(error){showError(error)}
  };panel.append(automatic);
 }
 for(const id of ['flex.wrap','flex.alignContent','flex.alignSelf','grid.columns','grid.rows','grid.column','grid.row','grid.autoFlow','grid.justifyItems','grid.justifySelf','grid.autoRows','grid.autoColumns','layout.scrollSnapType','layout.scrollPadding','layout.scrollSnapAlign','layout.scrollSnapStop','layout.scrollMargin',...['InlineStart','InlineEnd','BlockStart','BlockEnd'].flatMap(side=>['layout.scrollPadding'+side,'layout.scrollMargin'+side])]){
  const property=getProperty(id);if(property)makeSelect(id,property.label);
 }
 const gridParents=nodes.map(node=>page()?.nodes?.[node.parentId]).filter(parent=>parent&&layoutMode(parent,device)==='grid');
 if(gridParents.length===nodes.length){
  const warning=document.createElement('small');warning.className='content-field-help';warning.textContent='Azonos oszlop- vagy sorhely átfedést okozhat az egy rácsban lévő elemeknél. Ellenőrizd a vásznat és a fókuszsorrendet.';panel.append(warning);
 }
 makeSelect('flex.direction','Közös elrendezési irány',{row:'Vízszintes',column:'Függőleges','row-reverse':'Fordított vízszintes','column-reverse':'Fordított függőleges'});
 makeSelect('flex.justify','Közös főirányú elosztás');
 makeSelect('flex.align','Közös elemigazítás');
 makeSelect('layout.overflow','Túlcsordulás',{visible:'Látható',hidden:'Rejtett',clip:'Levágás',auto:'Automatikus',scroll:'Görgetés'});
 const effectsHeading=document.createElement('h4');effectsHeading.textContent='Közös háttér és vizuális hatások';panel.append(effectsHeading);
 makeTyped('background.image','Háttérkép');
 makeTyped('background.gradient','Háttérátmenet');
 makeSelect('background.size','Háttérkép illesztése');
 makeSelect('background.position','Háttérkép fókusza');
 makeSelect('background.repeat','Háttérkép ismétlése');
 makeSelect('background.origin','Háttér pozicionálási területe');
 makeSelect('background.clip','Háttér rajzolási területe');
 makeSelect('background.blend','Háttérrétegek színkeverése');
 makeTyped('shadow.box','Árnyék');
 makeSelect('typography.textShadow','Szövegárnyék');
 makeSelect('filter.effect','Képhatás');
 makeSelect('filter.backdrop','Üveghatás');
 makeSelect('filter.mixBlend','Elem színkeverése');
 makeSelect('filter.isolation','Színkeverési csoport elkülönítése');
 const typographyHeading=document.createElement('h4');typographyHeading.textContent='Közös részletes szövegformázás';panel.append(typographyHeading);
 const roles=document.createElement('div');roles.className='multi-layout-recipes multi-typography-recipes';roles.setAttribute('role','group');roles.setAttribute('aria-label','Közös szövegstílusok');
 for(const preset of TYPOGRAPHY_PRESETS){
  const button=document.createElement('button');button.type='button';button.textContent=preset.label;button.title=preset.help;button.dataset.multiTypographyPreset=preset.id;button.disabled=locked;button.onclick=()=>apply(typographyPresetPatch(preset.id,device));roles.append(button);
 }
 panel.append(roles);
 makeTyped('typography.fontFamily','Betűtípus');
 makeTyped('typography.lineHeight','Sormagasság');
 makeTyped('typography.wordSpacing','Szóközök távolsága');
 makeTyped('typography.textIndent','Első sor behúzása');
 makeTyped('typography.decorationColor','Szövegdíszítés színe');
 makeTyped('typography.strokeColor','Betűk körvonalának színe');
 for(const id of ['typography.textWrap','typography.overflowWrap','typography.wordBreak','typography.hyphens','typography.fontVariantNumeric','typography.fontKerning','typography.fontOpticalSizing','typography.fontVariantCaps','typography.fontVariantLigatures','typography.textAlignLast','typography.whiteSpace','typography.textOverflow','typography.lineClamp','typography.decorationThickness','typography.underlineOffset','typography.decorationStyle','typography.strokeWidth','typography.paintOrder','typography.direction','typography.writingMode','typography.textOrientation']){
  const property=getProperty(id);if(property)makeSelect(id,property.label);
 }
 const transformHeading=document.createElement('h4');transformHeading.textContent='Közös méretezés és transzformáció';panel.append(transformHeading);
 for(const id of ['size.inlineSize','size.blockSize','size.minInlineSize','size.maxInlineSize','size.minBlockSize','size.maxBlockSize','transform.rotate','transform.scale']){
  const property=getProperty(id);if(property)makeTyped(id,property.label);
 }
 for(const id of ['size.aspectRatio','transform.origin','transform.translate','spacing.marginInline','spacing.marginBlock','spacing.paddingInline','spacing.paddingBlock',...['InlineStart','InlineEnd','BlockStart','BlockEnd'].flatMap(side=>['spacing.margin'+side,'spacing.padding'+side]),'layout.overflowX','layout.overflowY']){
  const property=getProperty(id);if(property)makeSelect(id,property.label);
 }




 // Shared geometry edits use the same responsive command and single undo step.
 make('Szélesség','width','number','320','px');
 make('Magasság','height','number','180','px');
 make('Külső térköz','margin','number','0','px');
 if(nodes.every(node=>listProperties({nodeType:node.type}).some(p=>p.id==='flex.gap'&&isLayoutPropertyRelevant(p,node,page()?.nodes?.[node.parentId],device))))make('Elemek közötti távolság','gap','number','0','px');
 make('Minimális szélesség','minWidth','number','0','px');
 make('Maximális szélesség','maxWidth','number','1200','px');
 make('Minimális magasság','minHeight','number','0','px');
 make('Maximális magasság','maxHeight','number','1200','px');
 make('Szegélyvastagság','borderWidth','number','1','px');
 make('Betűköz','letterSpacing','number','0','px');
 for(const [id,label] of [['radius.topLeft','Bal felső sarok'],['radius.topRight','Jobb felső sarok'],['radius.bottomRight','Jobb alsó sarok'],['radius.bottomLeft','Bal alsó sarok'],['grid.rowGap','Sorok közötti távolság'],['grid.columnGap','Oszlopok közötti távolság']]){
  const property=getProperty(id);
  if(property&&nodes.every(node=>listProperties({nodeType:node.type}).some(p=>p.id===id)&&(!property.layoutContext||isLayoutPropertyRelevant(property,node,page()?.nodes?.[node.parentId],device))))make(label,property.key,'number','0','px');
 }

 const motionHeading=document.createElement('h4');motionHeading.textContent='Közös mozgás és átmenetek';panel.append(motionHeading);
 for(const id of ['animation.transition','motion.entry','motion.duration','motion.delay','motion.easing','motion.trigger']){
  const property=getProperty(id);if(property)makeSelect(id,property.label);
 }

 const additional=listProperties({nodeType:nodes[0].type}).filter(property=>property.responsive&&property.command==='responsive.set'&&!renderedKeys.has(property.key)&&['asset','box','color','dimension','font','number','select','shadow'].includes(property.type)&&property.id!=='layout.display'&&nodes.every(node=>listProperties({nodeType:node.type}).some(p=>p.id===property.id)&&(!property.layoutContext||isLayoutPropertyRelevant(property,node,page()?.nodes?.[node.parentId],device))));
 if(additional.length){
  const heading=document.createElement('h4');heading.textContent='További közös stílusbeállítások';panel.append(heading);
  for(const property of additional){if(property.type==='select'&&!property.customGradient)makeSelect(property.id,property.label);else makeTyped(property.id,property.label)}
 }
 // Reset only explicitly exposed style keys, never hidden content, other
 // viewports, states, layout metadata, or unregistered imported values.
 const resets=document.createElement('div');resets.className='multi-group-resets';resets.setAttribute('role','group');resets.setAttribute('aria-label','Közös nézetértékek visszaállítása');
 const groups=[['size','Méretezés'],['spacing','Térköz'],['position','Pozicionálás'],['layout','Elrendezés'],['flex','Flexbox'],['grid','Grid'],['typography','Szövegformázás'],['background','Háttér'],['border','Szegély'],['radius','Lekerekítés'],['shadow','Árnyék'],['opacity','Átlátszóság'],['transform','Transzformáció'],['filter','Képhatás'],['animation','Mozgás']];
 const createReset=(group,label)=>{
  const keys=[...groupByKey].filter(([key,g])=>group===null||g===group).map(([key])=>key);
  const actions=nodes.map(node=>({type:'responsive.set',payload:{nodeId:node.id,device,patch:Object.fromEntries(keys.filter(key=>Object.hasOwn(node.responsive?.[device]??{},key)).map(key=>[key,undefined]))}})).filter(action=>Object.keys(action.payload.patch).length);
  if(!actions.length)return;
  const count=actions.reduce((sum,action)=>sum+Object.keys(action.payload.patch).length,0);
  const button=document.createElement('button');button.type='button';button.textContent=label+' ('+count+')';button.dataset.multiResetGroup=group??'all';button.disabled=locked;
  button.title='Csak a kijelölt elemek aktuális eszköznézetének saját értékeit törli. Egy Visszavonás visszaállítja.';
  button.onclick=()=>{
   if(locked||!ensureContext()||!prepareSelectionChange()||!ensureContext())return;
   if(group===null&&!confirm('Visszaállítod a kijelölt elemek összes itt szerkeszthető saját stílusértékét az aktuális nézetben?'))return;
   try{executeBatch(state,actions,{label:'Közös '+label+' visszaállítása',atomic:true});queueLocalCrashSnapshot();render();setStatus('A saját nézetértékek visszaállítva — mentés szükséges.')}catch(error){showError(error)}
  };resets.append(button);
 };
 for(const [group,label] of groups)createReset(group,label);
 createReset(null,'Összes közös stílus visszaállítása');
 panel.append(resets);
 return panel;
}
function renderExistingContentInspector(node){
  const updateProps=(props,{render:fullRender=true,typingGroup}={})=>{
    const fresh=getNode(page(),node.id);if(!fresh||isNodeEffectivelyLocked(page(),fresh))return false;
    const saved=command('element.update',{nodeId:node.id,patch:{props:{...(fresh.props||{}),...props}}},{render:fullRender,typingGroup});
    if(saved&&!fullRender){renderCanvas();setStatus(persistenceStatus());syncPublishControls();}
    return saved;
  };
  const updateModel=(key,value,options)=>updateProps({[key]:value},options);
  if(node.type===NODE_TYPES.FORM&&isAuthoredContent(node)){
    // Existing drafts may contain previously hidden ordinary children.
    // Show an explicit repair instead of silently deleting them or treating
    // them as service Form schema fields.
    if(serviceFormHasChildren(node)){
      const warning=document.createElement('section');warning.className='property-validation';warning.dataset.validationKind='publication';warning.dataset.formChildRecovery='1';warning.setAttribute('role','note');
      const detail=document.createElement('p');detail.textContent=SERVICE_FORM_CHILD_MESSAGE;warning.append(detail);
      const button=document.createElement('button');button.type='button';button.className='property-reset';button.textContent='Oldalelemek áthelyezése az űrlap mellé ('+node.children.length+')';button.dataset.propertyCommand='hierarchy.extract-form-children';
      button.disabled=isNodeEffectivelyLocked(page(),node)||containsLockedNode(page(),node.id);
      if(button.disabled)button.title='Oldd fel az űrlap és gyermekei zárolását az áthelyezéshez.';
      button.onclick=()=>{if(command('hierarchy.extract-form-children',{nodeId:node.id}))setStatus('Az oldalelemek az űrlap mellé kerültek. Mentés és külön publikálás szükséges.');};
      warning.append(button);inspector.append(warning);
    }
    const scope=featureScope();
    const panel=renderFormsInspector(node,{locked:isNodeEffectivelyLocked(page(),node),draftSessions:scope.drafts,onPropsChange:updateProps,onSelect:id=>{
      const fresh=getNode(page(),node.id);if(!fresh||fresh.props?.formId===id&&fresh.props?.formBindingVersion===1)return;
      updateProps({formId:id,formBindingVersion:1});
    },fetcher:editorFormsFetch,onPaletteStateChange:()=>{syncContextualPalette();tryPendingFormPalette()},onPreviewDefinition:(definition,meta)=>{
      if(featureScope()!==scope)return;
      scope.previews.set(meta.formId,{definition,formStatus:meta.status,currentVersion:meta.currentVersion,publishedVersion:meta.publishedVersion,dirty:meta.dirty===true,fileUploadsEnabled:meta.fileUploadsEnabled,status:meta.status==='archived'?'Archivált űrlap · nem publikálható.':meta.dirty?'Nem mentett űrlappiszkozat · külön mentendő.':meta.currentVersion===meta.publishedVersion?'Mentett űrlap · csak vizuális előnézet.':'Mentett űrlappiszkozat · külön publikálandó.'});
      if(!inlineEditingId&&page()&&Object.values(page().nodes).some(candidate=>boundForm(candidate)===meta.formId))renderCanvas();
    }});
    inspector.append(panel,renderFormAppearanceInspector(node,{locked:isNodeEffectivelyLocked(page(),node),onChange:appearance=>updateProps({formAppearance:appearance},{render:false})}));return true;
  }
  if(!isAuthoredContent(node)&&['image','video','audio'].includes(node.type)){
    inspector.append(renderLegacyMediaInspector(node,updateProps,{pending:flush=>{flushRichTextDraft=flush}}));return true;
  }
  if(!isAuthoredContent(node)&&hasContentProfile(node,'basic-v1')){inspector.append(renderBasicContentInspector(node,updateProps,{pending:flush=>{flushRichTextDraft=flush}}));return true}
  if(hasContentProfile(node,'embed-v1')){inspector.append(renderEmbedInspector(node,(value,options)=>updateModel('embedContent',value,options),{pending:flush=>{flushRichTextDraft=flush}}));return true}
  if(hasContentProfile(node,'social-v1')){inspector.append(renderSocialLinksInspector(node,(value,options)=>updateModel('socialLinks',value,options),{pending:flush=>{flushRichTextDraft=flush}}));return true}
  if(hasContentProfile(node,'card-v1')){inspector.append(renderCardInspector(node,(value,options)=>updateModel('cardContent',value,options),{pending:flush=>{flushRichTextDraft=flush}}));return true}
  if(hasContentProfile(node,'countdown-v1')){inspector.append(renderCountdownInspector(node,(value,options)=>updateModel('countdown',value,options),{pending:flush=>{flushRichTextDraft=flush}}));return true}
  if(hasContentProfile(node,'divider-v1')){
    const cfg=normalizeDividerStyle(node.props?.decoration),section=document.createElement('section');
    section.className='decorative-inspector';
    section.append(Object.assign(document.createElement('h3'),{textContent:'Elválasztóvonal'}));
    const set=patch=>{
      const decoration=normalizeDividerStyle({...cfg,...patch});
      command('element.update',{nodeId:node.id,patch:{props:{...(node.props||{}),decoration}}});
    };
    const route=(control,key)=>{
      control.dataset.inspectorCommand='element.update';
      control.dataset.inspectorKey='props.decoration.'+key;
      return control;
    };
    const thickness=route(document.createElement('input'),'thickness');
    thickness.type='number';thickness.min='1';thickness.max='24';thickness.value=String(cfg.thickness);
    thickness.setAttribute('aria-label','Elválasztóvonal vastagsága');
    thickness.onchange=()=>set({thickness:Number(thickness.value)});
    const color=route(document.createElement('input'),'color');
    color.type='color';color.value=cfg.color;color.setAttribute('aria-label','Elválasztóvonal színe');
    color.onchange=()=>set({color:color.value});
    const style=route(document.createElement('select'),'lineStyle');
    style.setAttribute('aria-label','Elválasztóvonal mintázata');
    for(const value of DIVIDER_LINE_STYLES){const option=document.createElement('option');option.value=value;option.textContent=value;style.append(option)}
    style.value=cfg.lineStyle;style.onchange=()=>set({lineStyle:style.value});
    const shape=route(document.createElement('select'),'shape');shape.setAttribute('aria-label','Elválasztó alakja');
    for(const [value,label] of Object.entries(DIVIDER_SHAPES)){const option=document.createElement('option');option.value=value;option.textContent=label;shape.append(option)}
    shape.value=cfg.shape??'line';shape.onchange=()=>set({shape:shape.value});
    const height=route(document.createElement('input'),'shapeHeight');height.type='number';height.min='8';height.max='160';height.step='1';height.value=String(cfg.shapeHeight??64);height.setAttribute('aria-label','Alakzat magassága');
    height.onchange=()=>{if(height.valueAsNumber>=8&&height.valueAsNumber<=160&&Number.isInteger(height.valueAsNumber))set({shapeHeight:height.valueAsNumber});else height.value=String(cfg.shapeHeight??64);};
    const flip=route(document.createElement('input'),'shapeFlip');flip.type='checkbox';flip.checked=cfg.shapeFlip===true;flip.setAttribute('aria-label','Függőleges tükrözés');flip.onchange=()=>set({shapeFlip:flip.checked});
    section.append(shape,thickness,color,style,height,flip);inspector.append(section);return true;
  }
  if(hasContentProfile(node,'spacer-v1')){const section=document.createElement('section');section.className='decorative-inspector';section.append(Object.assign(document.createElement('h3'),{textContent:'Üres térköz'}));const device=state.viewport.device,current=resolveResponsiveValue(node.responsive,'height',device).value??node.style?.height??'64px';section.append(renderPropertyInput(getProperty('size.height'),'Térköz magassága',current,value=>command('responsive.set',{nodeId:node.id,device,patch:{height:value}})));inspector.append(section);return true}
  if(!isAuthoredContent(node)&&hasContentProfile(node,'structured-v1')){inspector.append(renderStructuredInspector(node,(model,options)=>updateModel('contentModel',model,options),{pending:flush=>{flushRichTextDraft=flush},updateProperties:(props,options)=>updateProps(props,options)}));return true}
  return false;
}
const INSPECTOR_TABS=Object.freeze(['design','content','advanced']);
function syncInspectorTabSemantics(){
  const buttons=[...document.querySelectorAll('.inspector-tabs [role="tab"]')];
  const activeIndex=Math.max(0,INSPECTOR_TABS.indexOf(inspectorTab));
  const activeButton=buttons[activeIndex];
  for(const[index,button]of buttons.entries()){
    const selected=index===activeIndex;
    button.setAttribute('aria-selected',String(selected));
    button.tabIndex=selected?0:-1;
    button.classList.toggle('active',selected);
  }
  const panel=$('#inspectorBody');
  if(panel&&activeButton)panel.setAttribute('aria-labelledby',activeButton.id);
}
function activateInspectorTab(name,{focus=false,persist=true}={}){
  if(!INSPECTOR_TABS.includes(name)||!flushLayerRename()||flushRichTextDraft?.()===false)return false;
  inspectorTab=name;
  if(persist)window.sanciEditor?.setInspectorTab?.(name,{notify:false});
  syncInspectorTabSemantics();
  renderInspector();syncContextualPalette();
  if(focus)document.querySelector(`#inspectorTab${name[0].toUpperCase()}${name.slice(1)}`)?.focus();
  return true;
}

function renderBreakpointBatch(nodes){
  const panel=document.createElement('details');panel.id='breakpointBatch';panel.className='layer-authoring-tools';
  const summary=document.createElement('summary');summary.textContent='Nézetértékek másolása / visszaállítása';panel.append(summary);
  const physical=state.viewport.device,authored=canvasAuthorScope(page(),physical),source=authored.device,originState=state,originPage=page()?.id,originSite=editorSiteScope(),ids=nodes.map(n=>n.id);
  const labels=authored.registry?Object.fromEntries(authored.registry.registry.scopes.map(item=>[item.id,item.label])):{desktop:'Asztali',tablet:'Tablet',mobile:'Telefon'};
  if(authored.registry)summary.textContent='Töréspontértékek másolása / visszaállítása';
  const help=document.createElement('small');help.textContent=labels[source]+(authored.registry?' szerkesztett töréspont':' nézet')+' · '+ids.length+' kijelölt réteg. Csak saját, regisztrált stílusértékek; az örökölt értékek, médiafüggő mezők, láthatóság, tartalom és interakciós állapotok nem változnak.';panel.append(help);
  const form=document.createElement('form');form.className='page-text-replace-form';
  const select=(id,label,options)=>{const wrapper=document.createElement('label');wrapper.textContent=label;const field=document.createElement('select');field.id=id;field.setAttribute('aria-label',label);for(const [value,title] of options){const option=document.createElement('option');option.value=value;option.textContent=title;field.append(option)}wrapper.append(field);form.append(wrapper);return field};
  const mode=select('breakpointBatchMode','Művelet',[['copy',authored.registry?'Saját értékek másolása másik töréspontra':'Saját értékek másolása másik nézetre'],['clear',authored.registry?'Saját értékek törlése az aktuális töréspontban':'Saját értékek törlése az aktuális nézetben']]);
  const target=select('breakpointBatchTarget',authored.registry?'Cél töréspont':'Cél nézet',Object.entries(labels).filter(([device])=>device!==source));
  const buttons=document.createElement('div');buttons.className='layer-authoring-actions';
  const preview=document.createElement('button');preview.type='submit';preview.textContent='Változások előnézete';
  const apply=document.createElement('button');apply.type='button';apply.id='breakpointBatchApply';apply.textContent='Jóváhagyott módosítások alkalmazása';apply.disabled=true;buttons.append(preview,apply);form.append(buttons);
  const status=document.createElement('p');status.id='breakpointBatchStatus';status.className='element-palette-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const results=document.createElement('ol');results.className='page-text-results';results.id='breakpointBatchResults';form.append(status,results);panel.append(form);
  let approved=null;
  const context=()=>state===originState&&page()?.id===originPage&&editorSiteScope()===originSite&&state.viewport.device===physical&&JSON.stringify(selectedNodes(state).map(n=>n.id))===JSON.stringify(ids)&&panel.isConnected&&(!authored.registry||canvasAuthorScope(page(),physical).context===authored.context);
  const currentPlan=()=>{if(!context())throw Error('A kijelölés vagy nézet megváltozott.');const current=page();return planResponsiveScopeActions(ids.map(id=>getNode(current,id)),{source,target:mode.value==='clear'?source:target.value,mode:mode.value,registry:authored.registry,propertiesFor:node=>listProperties({nodeType:node.type}),normalizeValue:normalizeInspectorValue,isLocked:node=>isNodeEffectivelyLocked(current,node)})};
  const signature=plan=>JSON.stringify([source,mode.value,target.value,plan]);
  const display=value=>value===undefined?'Örökölt / nincs saját érték':String(value).slice(0,160);
  const reset=()=>{approved=null;apply.disabled=true;results.replaceChildren();target.disabled=mode.value==='clear';status.textContent='Készíts előnézetet a jóváhagyáshoz.'};
  const show=(plan,changed=false)=>{
    results.replaceChildren();
    for(const change of plan.changes.slice(0,40)){const li=document.createElement('li'),title=document.createElement('strong'),value=document.createElement('small');title.textContent=(getNode(page(),change.nodeId)?.name||change.nodeId)+' · '+(change.label||change.key);value.textContent=display(change.before)+' → '+display(change.after);li.append(title,value);results.append(li)}
    for(const skip of plan.skipped.slice(0,10)){const li=document.createElement('li');li.textContent=(getNode(page(),skip.nodeId)?.name||skip.nodeId)+' · '+skip.key+' — '+skip.reason;results.append(li)}
    status.textContent=(changed?'A változások módosultak; ellenőrizd az új előnézetet. ':'')+(authored.registry?(mode.value==='clear'?labels[source]+' · saját értékek törlése · ':labels[source]+' → '+labels[target.value]+' · '):'')+plan.changes.length+' mező · '+plan.actions.length+' módosítandó réteg · '+plan.skipped.length+' kihagyott mező.'+(plan.changes.length>40||plan.skipped.length>10?' A lista rövidített.':'');
    approved=signature(plan);apply.disabled=!plan.actions.length;
  };
  form.addEventListener('change',reset);
  form.onsubmit=event=>{event.preventDefault();if(!prepareSelectionChange()||!context())return;try{show(currentPlan())}catch(error){reset();status.textContent=error.message}};
  apply.onclick=()=>{if(!approved||!prepareSelectionChange()||!context())return;try{const plan=currentPlan();if(signature(plan)!==approved){show(plan,true);return}if(!plan.actions.length)return;
      const options={label:'Nézetértékek tömeges módosítása',atomic:true};
      if(authored.registry){
        // Unlike regular Canvas controls, this reviewed operation chooses an
        // explicit destination scope ID, not a physical viewport preference.
        const destination=mode.value==='clear'?source:target.value;
        if(!context()||!authored.registry.ids.includes(destination)||!plan.actions.every(action=>action.type==='responsive.set'&&action.payload.device===destination&&ids.includes(action.payload.nodeId)))throw Error('A jóváhagyott cél töréspont megváltozott.');
        coreExecuteBatch(state,plan.actions,options);
      }else executeBatch(state,plan.actions,options);
      queueLocalCrashSnapshot();render();setStatus(plan.changes.length+' nézetérték módosítva — mentés szükséges.')}catch(error){reset();status.textContent=error.message;showError(error)}};
  if(nodes.some(node=>isNodeEffectivelyLocked(page(),node))){mode.disabled=true;target.disabled=true;preview.disabled=true;status.textContent='Zárolt kijelölés; a művelet nem indítható.'}
  return panel;
}

function captureInspectorGroupDisclosure(){
 const group=$('#inspectorGroupCopy'),layoutLibrary=$('#inspectorNamedLayoutPresets'),layoutTransfer=$('#namedLayoutPresetTransfer'),catalog=$('#inspectorNamedPresetCatalog'),responsiveStyleLibrary=$('#inspectorNamedResponsiveStylePresets'),responsiveStyleTransfer=$('#namedResponsiveStylePresetTransfer'),styleLibrary=$('#inspectorNamedStylePresets'),styleTransfer=$('#namedStylePresetTransfer'),styleAll=$('#namedStylePresetAllScopes'),styleMulti=$('#inspectorNamedStyleMultiApply'),library=$('#inspectorNamedPropertyPresets'),transfer=$('#namedPropertyPresetTransfer'),multi=$('#inspectorNamedPropertyMultiApply'),shortcuts=$('#inspectorPropertyShortcuts');
 if(group?.isConnected)inspectorGroupCopyOpen=group.open;
 if(catalog?.isConnected)namedPresetCatalogOpen=catalog.open;
 if(layoutLibrary?.isConnected)namedLayoutPresetOpen=layoutLibrary.open;
 if(layoutTransfer?.isConnected)namedLayoutTransferOpen=layoutTransfer.open;
 if(library?.isConnected)namedPropertyPresetOpen=library.open;
 if(styleLibrary?.isConnected)namedStylePresetOpen=styleLibrary.open;
 if(responsiveStyleLibrary?.isConnected)namedResponsiveStylePresetOpen=responsiveStyleLibrary.open;
 if(responsiveStyleTransfer?.isConnected)namedResponsiveStyleTransferOpen=responsiveStyleTransfer.open;
 if(styleTransfer?.isConnected)namedStylePresetTransferOpen=styleTransfer.open;
 if(styleAll?.isConnected)namedStylePresetAllScopesOpen=styleAll.open;
 if(styleMulti?.isConnected)namedStylePresetMultiOpen=styleMulti.open;
 if(transfer?.isConnected)namedPropertyPresetTransferOpen=transfer.open;
 if(multi?.isConnected)namedPropertyPresetMultiOpen=multi.open;
 if(shortcuts?.isConnected)inspectorShortcutPanelOpen=shortcuts.open;
}
function renderInspector(){
  captureInspectorGroupDisclosure();
  syncInspectorTabSemantics();
  const previousScrollTop=inspector.scrollTop;
  const focused=document.activeElement;
  const searchFocused=inspector.contains(focused)&&focused?.matches?.('.inspector-search input[type=search]');
  const searchSelection=searchFocused?[focused.selectionStart,focused.selectionEnd]:null;
  const multiFocused=inspector.contains(focused)?focused?.closest?.('.multi-inspector-field[data-property-id]'):null;
  const multiFocusId=multiFocused&&focused?.matches?.('input,select,textarea')&&!focused.closest('.typed-inspector-field')?multiFocused.dataset.propertyId:null;
  const multiFocusLabel=multiFocusId?focused.getAttribute('aria-label'):null;
  const multiFocusType=multiFocusId?focused.tagName:null;
  const focusedProperty=inspector.contains(focused)
    ? focused?.closest?.('.typed-inspector-field[data-property-id]') : null;
  // The Inspector is reconstructed on every Page Model edit. Remember only
  // typed field focus: rich text uses its own selection/bookmark lifecycle.
  const fieldInputs=focusedProperty?.querySelectorAll('input,select,textarea');
  const focusBookmark=focusedProperty && focused?.matches?.('input,select,textarea')
    ? {propertyId:focusedProperty.dataset.propertyId,
       ariaLabel:focused.getAttribute('aria-label'),
       index:[...fieldInputs].indexOf(focused),
       start:typeof focused.selectionStart==='number'?focused.selectionStart:null,
       end:typeof focused.selectionEnd==='number'?focused.selectionEnd:null}
    : null;
  const restoreScroll=()=>requestAnimationFrame(()=>{
    inspector.scrollTop=previousScrollTop;
    // Never steal focus from a next field reached by Tab, a toolbar action,
    // or a newly opened dialog. Only repair focus lost to DOM replacement.
    if(document.activeElement!==document.body)return;
    if(searchFocused){
      const search=inspector.querySelector('.inspector-search input[type=search]');
      if(search){search.focus({preventScroll:true});try{search.setSelectionRange(...searchSelection)}catch{}}
      return;
    }
    if(multiFocusId){
      const target=[...inspector.querySelectorAll('.multi-inspector-field[data-property-id]')]
        .find(row=>row.dataset.propertyId===multiFocusId);
      const inputs=[...(target?.querySelectorAll('input,select,textarea')||[])];
      const replacement=inputs.find(el=>el.tagName===multiFocusType&&el.getAttribute('aria-label')===multiFocusLabel)||inputs.find(el=>el.tagName===multiFocusType);
      if(replacement&&!replacement.disabled&&replacement.getClientRects().length)replacement.focus({preventScroll:true});
      return;
    }
    if(!focusBookmark)return;
    const replacement=[...inspector.querySelectorAll('.typed-inspector-field[data-property-id]')]
      .find(field=>field.dataset.propertyId===focusBookmark.propertyId);
    if(!replacement)return;
    const inputs=[...replacement.querySelectorAll('input,select,textarea')];
    const target=inputs.find(el=>el.getAttribute('aria-label')===focusBookmark.ariaLabel)||
      inputs[focusBookmark.index];
    if(!target||target.disabled||!target.getClientRects().length)return;
    target.focus({preventScroll:true});
    if(focusBookmark.start!==null&&focusBookmark.end!==null&&
       typeof target.setSelectionRange==='function'){
      try{target.setSelectionRange(focusBookmark.start,focusBookmark.end)}catch{}
    }
  });
  // Tab switches and direct selection changes do not pass through command().
  // Flush before removing the live contenteditable element from the DOM.
  if(!inlineEditingId){if(!flushLayerRename()||flushRichTextDraft?.()===false)return false;flushRichTextDraft=null;}
  richTextSelectionCleanup?.();richTextSelectionCleanup=null;
  const oldFormPanel=inspector.querySelector('.forms-inspector');if(oldFormPanel)disposeFormsInspector(oldFormPanel);
  sharedMotionTimeline?.dispose();sharedMotionTimeline=null;
  inspector.replaceChildren();
  renderInspectorSearch();
  const nodes=state?selectedNodes(state):[];
  if(!nodes.length){inspector.insertAdjacentHTML('beforeend','<div class="inspector-empty"><b>Inspector</b><span>Válassz ki egy elemet a vásznon vagy a Rétegek panelen.</span></div>');filterInspector();mountInspectorPropertyShortcuts();restoreScroll();return}
  if(nodes.length>1){
    const bulkMotion=renderBulkMotionControls(nodes);
    const sharedScopeKey=()=>JSON.stringify([state?.document?.siteId??null,loadedEditorScopes.get(state)?.ownerUserId??null]);
    const canRetimeRow=id=>Boolean(state&&!state.persistence?.accountChanged&&page()?.nodes?.[id]&&state.selection.ids.includes(id)&&!isNodeEffectivelyLocked(page(),page().nodes[id])&&getNodeVisibilityState(page(),id,state.viewport.device).effectiveVisible);
    sharedMotionTimeline=createSharedMotionTimeline({
      getContext:()=>({page:page(),selection:state?.selection,device:state?.viewport?.device,scopeKey:sharedScopeKey(),isVisible:id=>Boolean(page()&&getNodeVisibilityState(page(),id,state.viewport.device).effectiveVisible)}),
      getElement:id=>canvas.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`),
      prefersReducedMotion,onBeforePreview:()=>stopMotionPreview(false,false),canEditNode:canRetimeRow,
      onApplyChain:(ids,scope)=>{
        if(!prepareSelectionChange()||page()!==scope.page||state.viewport.device!==scope.device||sharedScopeKey()!==scope.scopeKey||
          state.selection.ids.length!==scope.ids.length||!state.selection.ids.every(id=>scope.ids.includes(id))||ids.length!==scope.ids.length||!ids.every(id=>scope.ids.includes(id)&&canRetimeRow(id)))return false;
        if(!command('page.motion-chain.set',{device:scope.device,ids}))return false;
        setStatus('Eseménylánc alkalmazva — mentés és publikálás külön művelet.');return true;
      },
      onApplyRetiming:(actions,scope)=>{
        if(!prepareSelectionChange()||page()!==scope.page||state.viewport.device!==scope.device||sharedScopeKey()!==scope.scopeKey||
          state.selection.ids.length!==scope.ids.length||!state.selection.ids.every(id=>scope.ids.includes(id))||
          !actions.every(action=>action.type==='motion.keyframes.set'&&action.payload.device===scope.device&&canRetimeRow(action.payload.nodeId)))return false;
        try{executeBatch(state,actions,{label:scope.mode==='sequence'?'Közös betöltési sorrend':'Közös kulcskockák időzítése',atomic:true});queueLocalCrashSnapshot();render();setStatus(scope.mode==='sequence'?'Betöltési sorrend alkalmazva — mentés szükséges.':'Közös időzítések alkalmazva — mentés szükséges.');return true}catch(error){showError(error);return false}
      }
    });
    bulkMotion.append(sharedMotionTimeline.element);inspector.append(renderBreakpointBatch(nodes),renderMultiInspector(nodes),bulkMotion);filterInspector();mountInspectorPropertyShortcuts();restoreScroll();return;
  }
  const node=nodes[0];
  const composition=createCompositionInputs(flush=>{flushRichTextDraft=flush});
  const header=document.createElement('div');header.className='inspector-selection';
  const headerName=document.createElement('b');headerName.textContent=node.name||node.type;
  const headerType=document.createElement('small');headerType.textContent=node.type;
  header.append(headerName,headerType);
  const styleActions=document.createElement('div');styleActions.className='style-copy-actions';
  const copyStyle=document.createElement('button');copyStyle.type='button';copyStyle.className='style-copy-button';copyStyle.textContent='Megjelenés másolása';copyStyle.setAttribute('aria-label','Megjelenés másolása');copyStyle.title='Szín, tipográfia, térköz, keret, árnyék és áttetszőség másolása. A tartalom, méret és pozíció megmarad.';copyStyle.onclick=()=>copySelectedAppearance(node);
  const pasteStyle=document.createElement('button');pasteStyle.type='button';pasteStyle.className='style-paste-button';pasteStyle.dataset.inspectorCommand='style.snapshot.apply';pasteStyle.dataset.inspectorKeys=JSON.stringify([...STYLE_SNAPSHOT_PROPERTIES.map(key=>`style.${key}`),...['desktop','tablet','mobile'].flatMap(view=>STYLE_SNAPSHOT_PROPERTIES.map(key=>`responsive.${view}.${key}`)),...(node.type==='root'?['metadata.rootStyleVersion']:[])]);pasteStyle.textContent='Másolt stílus alkalmazása';pasteStyle.setAttribute('aria-label','Másolt stílus alkalmazása');pasteStyle.disabled=!copiedStyleSnapshot||editorSiteScope()!==copiedStyleSnapshot.siteId||(page()?.id===copiedStyleSnapshot.sourcePageId&&node.id===copiedStyleSnapshot.sourceNodeId)||isNodeEffectivelyLocked(page(),node);pasteStyle.title='A másolt külső megjelenést alkalmazza erre az elemre; a tartalom, méret és pozíció változatlan marad.';pasteStyle.onclick=()=>pasteSelectedAppearance(node);
  styleActions.append(copyStyle,pasteStyle);
  const styleHelp=document.createElement('small');styleHelp.className='style-copy-help';styleHelp.textContent='Másik szövegnél ugyanazt a megjelenést használhatod. A méretet, pozíciót és tartalmat külön kezeli.';
  const brand=document.createElement('a');brand.className='inspector-brand-link';brand.href='/admin/design';brand.target='_blank';brand.rel='noopener';brand.textContent='Közös webhelystílusok · Brand Kit';header.append(styleActions,styleHelp,brand);if(inspectorTab==='design'){const catalog=mountNamedPresetCatalog(node);if(catalog)header.append(catalog);const groupCopy=mountInspectorGroupCopy(node);if(groupCopy)header.append(groupCopy);const styleLibrary=mountNamedStylePresetLibrary(node,state.viewport.device);if(styleLibrary)header.append(styleLibrary);const responsiveStyleLibrary=mountNamedResponsiveStylePresetLibrary(node,state.viewport.device);if(responsiveStyleLibrary)header.append(responsiveStyleLibrary)}inspector.append(header);
  const lockedAncestor=isLockedParent(page(),node),effectivelyLocked=isNodeEffectivelyLocked(page(),node);
  if(effectivelyLocked){const note=document.createElement('p');note.className='content-field-help inspector-locked-note';note.setAttribute('role','status');note.textContent=lockedAncestor?'Ez az elem egy zárolt tároló része, ezért a beállításai csak olvashatók. A szülő zárolásának feloldása után szerkeszthető.':'Ez az elem zárolt, ezért a beállításai csak olvashatók. A Stílus fülön a „Zárolt elem” jelölést kikapcsolva újra szerkesztheted.';inspector.append(note)}

  if(inspectorTab==='design'){
    inspector.append(renderInspectorCategories());
    inspector.append(renderBreakpointBatch(nodes),renderLayoutInspector(node));
    const nameProperty=getProperty('advanced.nodeName');
    const nameField=field(nameProperty.label,node.name,(value,options)=>{
      if(!String(value??'').trim())throw new Error('Az elem neve nem lehet üres.');
      const normalized=normalizeInspectorValue(nameProperty,value);
      const saved=commitInspectorText(nameProperty.command,{nodeId:node.id,patch:{[nameProperty.key]:normalized}},options);
      if(!saved)throw new Error('Az elem neve nem módosítható.');
      headerName.textContent=normalized;
      return saved;
    },isNodeEffectivelyLocked(page(),node),false,composition,nameProperty);
    nameField.dataset.propertyId=nameProperty.id;
    nameField.dataset.propertyCommand=nameProperty.command;
    nameField.dataset.propertyKey=nameProperty.key;
    inspector.append(nameField,renderGeometryInspector(node));
    if(['heading','text','richtext','button','link'].includes(node.type))inspector.append(renderTypographyPresets(node));
    if(node.type==='schedule'){
      inspector.append(renderScheduleInspector(node,composition));
      // Schedule configuration is type-specific content; it still shares the
      // same responsive design properties as every other partial node type.
      inspector.append(renderRegistryInspector(node,'primary'));
    }
    else inspector.append(renderRegistryInspector(node,'primary'));
    if(CONTAINER_RESPONSIVE_TYPES.includes(node.type)){
     const ownerState=state,ownerPage=page()?.id,ownerNode=node.id,scope=containerRuleClipboardScope();const locked=isNodeEffectivelyLocked(page(),node);
     const current=()=>state===ownerState&&page()?.id===ownerPage&&state.selection.primaryId===ownerNode&&containerRuleClipboardScope().owner===scope.owner&&editorSiteScope()===scope.site&&!state?.persistence?.accountChanged;
     inspector.append(renderContainerResponsiveInspector(node,value=>{if(current())command('container.responsive.set',{nodeId:ownerNode,value})},locked,{
      copyDisabled:!scope.owner,pasteDisabled:!canPasteContainerRule(),
      onCopy:()=>{if(!scope.owner||!current())return;copiedContainerResponsive={...scope,value:normalizeContainerResponsive(page().nodes[ownerNode].metadata?.containerResponsive,page().nodes[ownerNode])};renderInspector();setStatus('Konténerszabály másolva.');},
      onPaste:()=>{if(!current()||locked||!canPasteContainerRule())return;command('container.responsive.batch',{nodeIds:[ownerNode],patch:copiedContainerPatch()});}
     }));
    }
    const lockRow=document.createElement('label');lockRow.className='inspector-toggle';
    const lockInput=document.createElement('input');lockInput.type='checkbox';lockInput.className='inspector-lock-toggle';lockInput.dataset.inspectorCommand='element.lock.set';lockInput.dataset.inspectorKey='locked';lockInput.checked=Boolean(node.locked);lockInput.disabled=node.id===page()?.rootId||lockedAncestor;
    lockInput.onchange=()=>command('element.lock.set',{nodeId:node.id,locked:lockInput.checked});
    const lockText=document.createElement('span');lockText.textContent='Zárolt elem';lockRow.append(lockInput,lockText);inspector.append(lockRow);
  }else if(inspectorTab==='content'){
    if(node.type==='schedule')inspector.append(renderScheduleInspector(node,composition));
    else {
      const textTypes=new Set(['heading','text','richtext','button','link']);
      if(node.type==='richtext'){
        const currentRichText=node.props?.richText||plainTextToRichText('');
        const section=document.createElement('section');section.className='richtext-editor';
        const toolbar=document.createElement('div');toolbar.className='richtext-toolbar';
        const blockSelect=document.createElement('select');blockSelect.title='Aktuális blokk típusa';
        [['paragraph','Bekezdés'],['heading-1','H1'],['heading-2','H2'],['heading-3','H3'],
          ['heading-4','H4'],['heading-5','H5'],['heading-6','H6'],['bulleted-list','Felsorolás'],
          ['numbered-list','Számozott lista'],['quote','Idézet'],['code','Kódblokk']]
          .forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;blockSelect.append(option)});
        const alignmentSelect=document.createElement('select');alignmentSelect.className='richtext-align-select';alignmentSelect.title='A kurzor alatti bekezdés igazítása';alignmentSelect.setAttribute('aria-label','Bekezdés igazítása');
        [['left','Balra igazítás'],['center','Középre igazítás'],['right','Jobbra igazítás'],['justify','Sorkizárt']]
          .forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;alignmentSelect.append(option)});
        const paragraphTools=document.createElement('div');paragraphTools.className='richtext-tool-group';paragraphTools.setAttribute('aria-label','Bekezdés beállításai');
        const paragraphLabel=document.createElement('span');paragraphLabel.textContent='Bekezdés';paragraphLabel.className='richtext-tool-label';paragraphTools.append(paragraphLabel,blockSelect,alignmentSelect);toolbar.append(paragraphTools);
        const characterTools=document.createElement('div');characterTools.className='richtext-tool-group';characterTools.setAttribute('aria-label','Karakterformázás');
        const characterLabel=document.createElement('span');characterLabel.textContent='Karakter';characterLabel.className='richtext-tool-label';characterTools.append(characterLabel);toolbar.append(characterTools);
        const colorTools=document.createElement('div');colorTools.className='richtext-tool-group richtext-color-tools';colorTools.setAttribute('aria-label','Szövegszínek');
        const colorLabel=document.createElement('span');colorLabel.textContent='Színek';colorLabel.className='richtext-tool-label';colorTools.append(colorLabel);toolbar.append(colorTools);
        const toolTabs=document.createElement('div');toolTabs.className='richtext-tool-tabs';toolTabs.setAttribute('role','tablist');toolTabs.setAttribute('aria-label','Szövegformázási eszközök');
        const richTextTabIdBase='richtext-node-'+Array.from(String(node.id),character=>character.codePointAt(0).toString(16)).join('-');
        for(const [id,label,panel] of [['character','Karakter',characterTools],['paragraph','Bekezdés',paragraphTools],['color','Színek',colorTools]]){
          const button=document.createElement('button');button.type='button';button.id=`${richTextTabIdBase}-tab-${id}`;button.textContent=label;button.setAttribute('role','tab');button.setAttribute('aria-controls',`${richTextTabIdBase}-panel-${id}`);button.tabIndex=richTextToolTab===id?0:-1;button.setAttribute('aria-selected',String(richTextToolTab===id));
          panel.id=`${richTextTabIdBase}-panel-${id}`;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',button.id);
          button.onclick=()=>{richTextToolTab=id;toolTabs.querySelectorAll('button').forEach(item=>{item.setAttribute('aria-selected',String(item===button));item.tabIndex=item===button?0:-1});characterTools.hidden=id!=='character';paragraphTools.hidden=id!=='paragraph';colorTools.hidden=id!=='color'};toolTabs.append(button);
        }
        characterTools.hidden=richTextToolTab!=='character';paragraphTools.hidden=richTextToolTab!=='paragraph';colorTools.hidden=richTextToolTab!=='color';toolbar.prepend(toolTabs);toolTabs.onkeydown=event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const buttons=[...toolTabs.querySelectorAll('button')],index=buttons.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;event.preventDefault();buttons[next].click();buttons[next].focus()};
        const fontFamilyLabel=document.createElement('label');fontFamilyLabel.className='richtext-typography-control';fontFamilyLabel.title='Kijelölt szövegrész betűcsaládja';fontFamilyLabel.append(document.createTextNode('Betűcsalád'));
        const fontFamilySelect=document.createElement('select');fontFamilySelect.setAttribute('aria-label','Betűcsalád');fontFamilySelect.title='Betűcsalád alkalmazása a kijelölt szövegre';
        [['Alapértelmezett',''],...FONT_OPTIONS].forEach(([label,value])=>{const option=document.createElement('option');option.value=value;option.textContent=label;fontFamilySelect.append(option)});
        fontFamilyLabel.append(fontFamilySelect);characterTools.append(fontFamilyLabel);
        const fontPickerLabel=document.createElement('span');fontPickerLabel.id=richTextTabIdBase+'-custom-font-label';fontPickerLabel.textContent='Saját WOFF2 betűtípus a kijelölt szövegre';
        const pickerWrap=document.createElement('div');pickerWrap.className='richtext-typography-control';pickerWrap.style.cssText='flex:1 1 100%;min-width:0';pickerWrap.append(fontPickerLabel);
        let richTextFontSelection='',fontPickerBookmark=null;
        const fontPickerTextSnapshot=()=>{try{return JSON.stringify(richTextEditorToDocument(editor))}catch{return null}};
        const richTextFontPicker=mediaAssetPicker('',id=>{
          const fresh=getNode(page(),node.id);
          // The picker is asynchronous. A different page, node, document, or
          // edited text must not receive the old selection's font.
          if(!sameTableScope()||!fresh||isNodeEffectivelyLocked(page(),fresh)||composing||!fontPickerBookmark||
             fontPickerBookmark.model!==fresh.props?.richText||!fontPickerBookmark.range||
             fontPickerBookmark.text===null||fontPickerBookmark.text!==fontPickerTextSnapshot()){
            formatStatus.textContent='Jelöld ki újra a szövegrészt, majd válaszd ki a betűtípust.';return false;
          }
          const token=id?fontAssetToken(id):'';
          if(id&&!token)return false;
          savedFormatSelection=fontPickerBookmark.range;
          const ok=applyInlineStyle('fontFamily',token);
          if(ok){richTextFontSelection=id; fontPickerBookmark=null;}
          return ok;
        },{disabled:isNodeEffectivelyLocked(page(),node),mimes:['font/woff2'],selectedKind:'font',ariaLabelledBy:fontPickerLabel.id});
        richTextFontPicker.dataset.richtextFontAssetPicker='true';pickerWrap.append(richTextFontPicker);
        const captureFontPickerSelection=()=>{
          rememberSelection(false);
          fontPickerBookmark={model:getNode(page(),node.id)?.props?.richText,range:savedFormatSelection?structuredClone(savedFormatSelection):null,text:fontPickerTextSnapshot()};
        };
        richTextFontPicker.addEventListener('pointerdown',event=>{if(event.target.closest('button[aria-controls],.editor-media-selection button'))captureFontPickerSelection()},true);
        richTextFontPicker.addEventListener('click',event=>{if(event.detail===0&&event.target.closest('button[aria-controls],.editor-media-selection button'))captureFontPickerSelection()},true);
        const fontSizeLabel=document.createElement('label');fontSizeLabel.className='richtext-typography-control richtext-size-control';fontSizeLabel.title='Kijelölt szöveg mérete 8 és 96 képpont között';fontSizeLabel.append(document.createTextNode('Méret'));
        const fontSizeInput=document.createElement('input');fontSizeInput.type='number';fontSizeInput.min='8';fontSizeInput.max='96';fontSizeInput.step='1';fontSizeInput.value='16';fontSizeInput.setAttribute('aria-label','Betűméret képpontban');fontSizeLabel.append(fontSizeInput);characterTools.append(fontSizeLabel);
        const editor=document.createElement('div');editor.className='richtext-content richtext-editor-surface';
        const pasteMode=createRichTextPasteMode();
        const pastePlainLabel=document.createElement('label');pastePlainLabel.className='richtext-plain-paste';
        const pastePlain=document.createElement('input');pastePlain.type='checkbox';pastePlain.onchange=()=>pasteMode.setNextPlain(pastePlain.checked);
        pastePlainLabel.append(pastePlain,document.createTextNode('Következő beillesztés formázás nélkül'));pastePlainLabel.title='Ctrl/Cmd+Shift+V: egyszeri formázás nélküli beillesztés';toolbar.append(pastePlainLabel);
        editor.dataset.textNodeId=node.id;editor.contentEditable=isNodeEffectivelyLocked(page(),node)?'false':'true';applyTextSurfaceStyle(editor,node);editor.spellcheck=true;editor.setAttribute('role','textbox');
        editor.setAttribute('aria-label','Rich Text szerkesztő');editor.setAttribute('aria-multiline','true');
        renderRichTextEditor(editor,currentRichText);
        let linkTargetSelect;
        const movedCellBookmark=richTextBookmark?.nodeId===node.id?remapRichTextTableMoveBookmark(richTextBookmark.tableModel,node.props?.richText,richTextBookmark.tableCellSelection):null;
        const tableBookmarkIsCurrent=richTextBookmark?.nodeId===node.id&&(richTextBookmark.tableModel===node.props?.richText||richTextTableCellBookmarkCompatible(richTextBookmark.tableModel,node.props?.richText,richTextBookmark.tableCellSelection)||Boolean(movedCellBookmark));
        let richTextDirty=false, savedLinkSelection=richTextBookmark?.nodeId===node.id?richTextBookmark.range:null,
          savedFormatSelection=richTextBookmark?.nodeId===node.id?richTextBookmark.formatRange:null,
          savedBlockIndex=richTextBookmark?.nodeId===node.id?richTextBookmark.blockIndex:null,
          savedTableTarget=movedCellBookmark?.target??(tableBookmarkIsCurrent?richTextBookmark.tableTarget??null:null),
          savedTableCellSelection=movedCellBookmark??(tableBookmarkIsCurrent?richTextBookmark.tableCellSelection??null:null),
          savedTableInsertBlockIndex=tableBookmarkIsCurrent?richTextBookmark.tableInsertBlockIndex??null:null,
          savedBlockTransformSelection=richTextBookmark?.nodeId===node.id?richTextBookmark.transformSelection:null,composing=false,compositionRevision=0,
          savedSelectionOffsets=richTextBookmark?.nodeId===node.id?richTextBookmark.selectionOffsets??null:null;
        const typingGroup=crypto.randomUUID();
        const bookmarkedCanvas=richTextBookmark?.nodeId===node.id&&richTextBookmark.source==='canvas'
          ?canvas.querySelector(`.node[data-node-id="${CSS.escape(node.id)}"] .richtext-inline-surface`):null;
        let formattingSurface=bookmarkedCanvas||editor;
        const tableTools=document.createElement('details');tableTools.className='richtext-tool-group richtext-table-tools';tableTools.open=true;
        const tableSummary=document.createElement('summary');tableSummary.textContent='Táblázat szerkesztése';
        const tableToolContent=document.createElement('div');tableToolContent.style.cssText='display:flex;flex-wrap:wrap;gap:6px;max-width:100%';tableToolContent.setAttribute('role','group');tableToolContent.setAttribute('aria-label','Táblázatműveletek');
        const tableHint=document.createElement('p');tableHint.style.cssText='flex:1 1 100%;font-size:12px;margin:0';tableHint.textContent='A táblázatcellába kattintva módosíthatod a sorokat, oszlopokat és összevonásokat.';tableToolContent.append(tableHint);
        const tableScope={editorState:state,pageId:page()?.id,siteId:state?.document?.siteId,ownerId:loadedEditorScopes.get(state)?.ownerUserId};
        const sameTableScope=()=>Boolean(editor.isConnected&&state===tableScope.editorState&&!state?.persistence?.accountChanged&&page()?.id===tableScope.pageId&&state?.document?.siteId===tableScope.siteId&&loadedEditorScopes.get(state)?.ownerUserId===tableScope.ownerId&&state.selection.primaryId===node.id);
        const tableConfig=document.createElement('div');tableConfig.style.cssText='display:flex;flex:1 1 100%;flex-wrap:wrap;gap:8px;align-items:center;min-width:0';tableConfig.setAttribute('role','group');tableConfig.setAttribute('aria-label','Új táblázat mérete és fejléce');
        const tableDimension=(label,max)=>{
          const wrap=document.createElement('label');wrap.className='richtext-typography-control';wrap.style.cssText='flex:1 1 70px;min-width:0';wrap.append(document.createTextNode(label));
          const input=document.createElement('input');input.type='number';input.min='1';input.max=String(max);input.step='1';input.required=true;input.value='2';input.style.cssText='width:100%;min-height:44px';input.setAttribute('aria-label',label);input.setAttribute('aria-describedby','richtext-table-size-feedback');
          wrap.append(input);tableConfig.append(wrap);return input;
        };
        const tableRowsInput=tableDimension('Táblázat sorainak száma',100),tableColumnsInput=tableDimension('Táblázat oszlopainak száma',24);
        const tableHeaderLabel=document.createElement('label');tableHeaderLabel.className='inspector-toggle';tableHeaderLabel.style.cssText='flex:1 1 100%;min-height:44px;white-space:normal';
        const tableHeaderInput=document.createElement('input');tableHeaderInput.type='checkbox';tableHeaderInput.checked=true;tableHeaderLabel.append(tableHeaderInput,document.createTextNode('Az első sor fejléc'));tableConfig.append(tableHeaderLabel);
        const tableSizeFeedback=document.createElement('small');tableSizeFeedback.id='richtext-table-size-feedback';tableSizeFeedback.setAttribute('role','status');tableSizeFeedback.style.cssText='flex:1 1 100%;overflow-wrap:anywhere';tableConfig.append(tableSizeFeedback);
        tableToolContent.append(tableConfig);
        const tableOptions=()=>({rows:tableRowsInput.valueAsNumber,columns:tableColumnsInput.valueAsNumber,headerRow:tableHeaderInput.checked});
        const rangeStartButton=document.createElement('button');rangeStartButton.type='button';rangeStartButton.disabled=true;rangeStartButton.dataset.richtextTableAction='range-start';rangeStartButton.textContent='Tartomány kezdőcellája';rangeStartButton.setAttribute('aria-pressed','false');rangeStartButton.style.whiteSpace='normal';
        const rangeCancelButton=document.createElement('button');rangeCancelButton.type='button';rangeCancelButton.disabled=true;rangeCancelButton.dataset.richtextTableAction='range-cancel';rangeCancelButton.textContent='Tartomány kijelölésének törlése';rangeCancelButton.style.whiteSpace='normal';
        const rangeHint=document.createElement('small');rangeHint.className='richtext-table-range-feedback';rangeHint.setAttribute('role','status');rangeHint.style.cssText='flex:1 1 100%;overflow-wrap:anywhere';
        const copyRangeButton=document.createElement('button');copyRangeButton.type='button';copyRangeButton.disabled=true;copyRangeButton.dataset.richtextTableAction='range-copy';copyRangeButton.textContent='Tartomány másolása';copyRangeButton.style.whiteSpace='normal';
        const pasteRangeButton=document.createElement('button');pasteRangeButton.type='button';pasteRangeButton.disabled=true;pasteRangeButton.dataset.richtextTableAction='range-paste';pasteRangeButton.textContent='Beillesztés cellatartományba';pasteRangeButton.setAttribute('aria-pressed','false');pasteRangeButton.style.whiteSpace='normal';
        const clipboardHint=document.createElement('small');clipboardHint.className='richtext-table-clipboard-feedback';clipboardHint.id='richtext-table-clipboard-feedback';clipboardHint.setAttribute('role','status');clipboardHint.style.cssText='flex:1 1 100%;overflow-wrap:anywhere';
        for(const button of [copyRangeButton,pasteRangeButton])button.setAttribute('aria-describedby',clipboardHint.id);
        const rangeEditTools=document.createElement('div');rangeEditTools.style.cssText='display:flex;flex:1 1 100%;flex-wrap:wrap;gap:6px;min-width:0';rangeEditTools.setAttribute('role','group');rangeEditTools.setAttribute('aria-label','A kijelölt tartomány szerkesztése');
        const rangeEditSelect=document.createElement('select');rangeEditSelect.setAttribute('aria-label','Tartomány szerkesztési művelete');rangeEditSelect.style.cssText='flex:1 1 130px;min-width:0;max-width:100%;min-height:44px';
        const rangeEditLabels={
          'range-header':'Minden cella fejléc',
          'range-data':'Minden cella adatcella',
          'range-align-default':'Igazítás: alapértelmezett',
          'range-align-left':'Igazítás: balra',
          'range-align-center':'Igazítás: középre',
          'range-align-right':'Igazítás: jobbra',
          'range-align-justify':'Igazítás: sorkizárt',
          'range-clear':'Cellák tartalmának törlése'
        };
        for(const [action,label] of Object.entries(rangeEditLabels)){const option=document.createElement('option');option.value=action;option.textContent=label;rangeEditSelect.append(option)}
        const rangeEditButton=document.createElement('button');rangeEditButton.type='button';rangeEditButton.disabled=true;rangeEditButton.dataset.richtextTableAction='range-edit';rangeEditButton.textContent='Tartomány módosítása';rangeEditButton.style.cssText='min-height:44px;white-space:normal';
        rangeEditTools.append(rangeEditSelect,rangeEditButton);
        tableToolContent.append(rangeStartButton,rangeCancelButton,rangeHint,rangeEditTools,copyRangeButton,pasteRangeButton,clipboardHint);
        let tableRangeStart=null,rangeNotice='',inspectedTableModel=null,tablePasteRequest=null,clipboardNotice='';
        const sameTableCell=(a,b)=>Boolean(a&&b&&a.blockIndex===b.blockIndex&&a.rowIndex===b.rowIndex&&a.cellIndex===b.cellIndex);
        const snapshotTableTarget=(target,model)=>({target:{...target},savedModel:getNode(page(),node.id)?.props?.richText,snapshot:JSON.stringify(model)});
        const matchesTableSnapshot=(request,model)=>Boolean(request&&sameTableScope()&&model&&request.savedModel===getNode(page(),node.id)?.props?.richText&&request.snapshot===JSON.stringify(model));
        const clearStaleTableRange=model=>{
          if(tableRangeStart&&!matchesTableSnapshot(tableRangeStart,model)){
            tableRangeStart=null;rangeNotice='A szöveg vagy a szerkesztési környezet megváltozott; jelöld ki újra a tartományt.';
          }
        };
        const tableButtons=new Map();
        function refreshTableControls(model){
          inspectedTableModel=model;clearStaleTableRange(model);
          const actionStates=richTextTableActionState(model,savedTableTarget);
          const locked=isNodeEffectivelyLocked(page(),getNode(page(),node.id)||node);
          const blocked=locked||composing||!sameTableScope();
          const insertion=richTextTableInsertState(model,savedTableInsertBlockIndex,tableOptions());
          const rangeState=tableRangeStart?richTextTableRangeState(model,tableRangeStart.target,savedTableTarget):{allowed:false};
          const copyState=tableRangeStart?richTextTableCopyState(model,tableRangeStart.target,savedTableTarget):{allowed:false};
          const rangeEditState=copyState.allowed?richTextTableRangeActionState(model,tableRangeStart.target,savedTableTarget):{};
          rangeEditSelect.disabled=blocked||!copyState.allowed;
          for(const option of rangeEditSelect.options)option.disabled=!rangeEditState[option.value];
          rangeEditButton.disabled=blocked||!rangeEditState[rangeEditSelect.value];
          if(tablePasteRequest&&(!matchesTableSnapshot(tablePasteRequest,model)||!sameTableCell(tablePasteRequest.target,savedTableTarget)))tablePasteRequest.stale=true;
          previewRichTextTableRange(editor,blocked?null:tableRangeStart?.target,copyState.targets);
          for(const [action,button] of tableButtons)button.disabled=blocked||(action==='insert-table'?!insertion.allowed:action==='merge-range'?!rangeState.allowed:!actionStates[action]);
          // These are prospective insertion controls, not dirty Page Model
          // fields. Native validity and live feedback disable only insertion;
          // an unfinished size must not block saving other authored text.
          for(const input of [tableRowsInput,tableColumnsInput])input.disabled=blocked;
          tableConfig.setAttribute('aria-invalid',String(!tableRowsInput.validity.valid||!tableColumnsInput.validity.valid));
          tableHeaderInput.disabled=blocked;
          tableSizeFeedback.textContent=insertion.allowed?`${insertion.rows} × ${insertion.columns} · ${insertion.headerRow?'fejlécsorral':'fejléc nélkül'}`:insertion.reason;
          const cellFormat=richTextTableCellFormat(model,savedTableTarget);
          rangeStartButton.disabled=blocked||!cellFormat||Boolean(tablePasteRequest);rangeStartButton.setAttribute('aria-pressed',String(Boolean(tableRangeStart)));
          rangeCancelButton.disabled=blocked||!tableRangeStart;
          rangeHint.textContent=tableRangeStart
            ?`Kezdőcella: ${tableRangeStart.target.rowIndex+1}. sor, ${tableRangeStart.target.cellIndex+1}. cella. ${copyState.allowed?`${copyState.rows} × ${copyState.columns}, ${copyState.cells} cella másolható. ${rangeState.allowed?'Összevonáskor az összes tartalom soronként egy cellába kerül.':rangeState.reason}`:copyState.reason}`
            :rangeNotice||'Jelöld meg a kezdőcellát, majd válaszd ki az átellenes cellát a teljes téglalap módosításához, másolásához vagy összevonásához. Csak azonos típusú és igazítású, teljes cellák vonhatók össze.';
          copyRangeButton.disabled=blocked||!copyState.allowed;
          pasteRangeButton.disabled=blocked||(!tablePasteRequest&&!cellFormat);
          pasteRangeButton.setAttribute('aria-pressed',String(Boolean(tablePasteRequest)));
          pasteRangeButton.textContent=tablePasteRequest?'Tartománybeillesztés megszakítása':'Beillesztés cellatartományba';
          clipboardHint.textContent=tablePasteRequest
            ?tablePasteRequest.stale?'A cél vagy a tartalom megváltozott; a következő beillesztés elutasítva lesz. Szakítsd meg, majd jelöld ki újra a kezdőcellát.'
              :'A következő Ctrl/Cmd+V vagy mobilos Beillesztés a kijelölt kezdőcellától felülírja a vágólap teljes tartományát. HTML: formázás és összevonások; TSV: csak cellaszöveg.'
            :clipboardNotice||'Másolás: jelölj ki tartományt, majd használd a Másolás gombot vagy Ctrl/Cmd+C-t a szövegmezőben. Beillesztés: válassz célcellát, és kapcsold be a tartománybeillesztést. A táblázat mérete nem változik.';
          const alignLabels={default:'alapértelmezett',left:'balra',center:'középre',right:'jobbra',justify:'sorkizárt'};
          for(const [action,button] of tableButtons){
            if(action==='cell-header'||action==='cell-data')button.setAttribute('aria-pressed',String(Boolean(cellFormat&&(action==='cell-header'?cellFormat.header:!cellFormat.header))));
            else if(action.startsWith('cell-align-'))button.setAttribute('aria-pressed',String(Boolean(cellFormat&&action.slice(11)===cellFormat.align)));
          }
          tableHint.textContent=savedTableTarget?`Aktív cella: ${savedTableTarget.rowIndex+1}. sor, ${savedTableTarget.cellIndex+1}. cella${cellFormat?' · '+(cellFormat.header?'fejléc':'adatcella')+' · '+alignLabels[cellFormat.align]:''}. A törlés a sor/oszlop cellatartalmára is vonatkozik; Visszavonással visszaállítható. Mozgatáskor az összevont cellák épsége megmarad; a nem biztonságos műveletek inaktívak. Tab / Shift+Tab: következő / előző cella.`:'Kattints egy cellába a táblázat szerkesztéséhez, vagy bármely szövegblokkba egy új táblázat beszúrásához.';
        }
        function refreshFormattingControls(range,surface){
          let model;try{model=richTextEditorToDocument(surface)}catch{refreshTableControls(null);return}
          const format=readRichTextSelectionFormatting(model,range);
          refreshTableControls(model);
          const native=window.getSelection(),anchor=native?.anchorNode;
          const element=anchor&&surface.contains(anchor)?anchor.nodeType===Node.ELEMENT_NODE?anchor:anchor.parentElement:surface;
          const css=getComputedStyle(element);
          const selectedFamily=format.mixed.includes('fontFamily')?'':format.styles.fontFamily||'';
          fontFamilySelect.querySelectorAll('option[data-richtext-custom-font]').forEach(option=>{if(option.value!==selectedFamily)option.remove()});
          const selectedFontId=fontAssetId(selectedFamily)||'';
          if(selectedFontId&&![...fontFamilySelect.options].some(option=>option.value===selectedFamily)){const option=document.createElement('option');option.value=selectedFamily;option.textContent='Saját betűtípus · Médiatár';option.dataset.richtextCustomFont='true';fontFamilySelect.append(option)}
          fontFamilySelect.value=selectedFamily;
          if(richTextFontSelection!==selectedFontId){richTextFontSelection=selectedFontId;setMediaAssetPickerSelection(richTextFontPicker,selectedFontId);}
          fontFamilySelect.title=format.mixed.includes('fontFamily')?'Vegyes betűcsalád':format.styles.fontFamily||css.fontFamily;
          if(fontSizeInput.dataset.pending!=='true')fontSizeInput.value=format.mixed.includes('fontSize')?'':String(parseFloat(format.styles.fontSize||css.fontSize)||16);
          fontSizeInput.placeholder=format.mixed.includes('fontSize')?'Vegyes':'';
          for(const button of characterTools.querySelectorAll('[data-mark]')){
            const tag={bold:'strong,b',italic:'em,i',underline:'u',strikethrough:'s,strike',subscript:'sub',superscript:'sup',code:'code'}[button.dataset.mark];
            const value=range?format.marks[button.dataset.mark]:Boolean(element.closest(tag)&&surface.contains(element.closest(tag)));
            button.setAttribute('aria-pressed',String(value));
          }
          for(const input of colorTools.querySelectorAll('input[data-style-key]')){
            const key=input.dataset.styleKey,value=format.styles[key]||css[key];
            const rgb=String(value).match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            const hex=/^#[\da-f]{6}$/i.test(value)?value:/^#[\da-f]{3}$/i.test(value)?'#'+value.slice(1).split('').map(x=>x+x).join(''):rgb?'#'+rgb.slice(1,4).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):null;
            if(hex)input.value=hex;
            input.dataset.mixed=String(format.mixed.includes(key));
          }
          scope.textContent=range?'Kijelölt szövegrész · a vásznon és az Inspectorban ugyanaz':'Élő szöveg · jelölj ki szavakat a helyi formázáshoz';
        }
        const rememberSelection=(syncLinkFields=true)=>{
          const canvasEditor=canvas.querySelector(`.node[data-node-id="${CSS.escape(node.id)}"] .richtext-inline-surface`);
          const native=window.getSelection();
          const surface=canvasEditor&&native?.anchorNode&&canvasEditor.contains(native.anchorNode)?canvasEditor:editor;
          const offsets=getSelectionOffsets(surface);if(!offsets)return;
          // Keep the native anchor/focus direction too. Toolbar focus moves
          // commonly remove the DOM Range on touch devices; reducing this to
          // from/to here would discard a backward selection before the shared
          // Rich Text restore path can reattach it.
          formattingSurface=surface;savedSelectionOffsets={...offsets};
          const format=getRichTextFormattingSelection(surface);savedFormatSelection=format;
          savedBlockTransformSelection=getRichTextBlockTransformSelection(surface);
          // Same-block selections retain caret-in-link expansion; when a
          // native selection spans paragraphs/lists/cells, use canonical
          // per-block segments instead of dropping the link selection.
          const next=getRichTextBlockSelection(surface)||getRichTextFormattingSelection(surface);savedLinkSelection=next;
          savedTableTarget=getRichTextTableCellTarget(surface);savedTableCellSelection=getRichTextTableCellSelection(surface);savedTableInsertBlockIndex=getRichTextTableInsertionTarget(surface);
          let currentRichText;try{currentRichText=richTextEditorToDocument(surface)}catch(error){savedBlockIndex=null;savedTableTarget=null;savedTableCellSelection=null;savedTableInsertBlockIndex=null;refreshTableControls(null);formatStatus.textContent=error instanceof Error?error.message:String(error);return}
          if(linkTargetSelect)linkTargetSelect.value=readRichTextLinkTarget(currentRichText,next);
          if(syncLinkFields&&url){
            const href=readRichTextLinkHref(currentRichText,next);
            url.value=href==='mixed'?'':href;
            url.placeholder=href==='mixed'?'Vegyes hivatkozások':'/p/home vagy https://...';
            url.dispatchEvent(new Event('input',{bubbles:true}));
          }
          const index=getRichTextActiveBlockIndex(surface);
          if(index!==null){
            savedBlockIndex=index;const active=currentRichText.blocks[index];
            if(active){blockSelect.value=active.type==='heading'?`heading-${active.level||1}`:active.type;blockSelect.disabled=active.type==='table';alignmentSelect.value=active.align||'left';alignmentSelect.disabled=!['paragraph','heading','quote'].includes(active.type)}
          }
          richTextBookmark={nodeId:node.id,range:savedLinkSelection,formatRange:savedFormatSelection,blockIndex:savedBlockIndex,transformSelection:savedBlockTransformSelection,selectionOffsets:savedSelectionOffsets,tableTarget:savedTableTarget,tableCellSelection:savedTableCellSelection,tableInsertBlockIndex:savedTableInsertBlockIndex,tableModel:getNode(page(),node.id)?.props?.richText,source:surface===canvasEditor?'canvas':'inspector'};
          refreshFormattingControls(format,surface);
        };
        // Preserve a word selection when toolbar focus or DOM re-render removes the native Range.
        // Reattach to the Inspector copy if the original canvas surface is no longer mounted.
        const restoreFormattingSelection=()=>{
          if(!savedFormatSelection&&!savedSelectionOffsets)return false;
          const target=formattingSurface?.isConnected?formattingSurface:editor;
          if(!target.isConnected)return false;
          target.focus({preventScroll:true});
          // A per-block bookmark is authoritative for paragraph/list/table spans.
          // Flattened offsets do not include exactly the same block separators.
          const restored=(savedTableCellSelection&&restoreRichTextTableCellSelection(target,savedTableCellSelection))||
            (savedFormatSelection&&restoreRichTextFormattingSelection(target,savedFormatSelection))||
            (savedSelectionOffsets&&restoreSelectionOffsets(target,savedSelectionOffsets));
          if(!restored)return false;
          rememberSelection();return true;
        };
        const selectionObserver=()=>{if(!editor.isConnected){document.removeEventListener('selectionchange',selectionObserver);return}if(!toolbar.contains(document.activeElement)&&!linkControls.contains(document.activeElement))rememberSelection()};
        const refreshCanvasRichText=doc=>{syncEditorFontFaces(page());syncTextSurfaces(node.id,doc,editor)};
        const commitWithoutRender=(doc,group=null)=>{const saved=command('richtext.content.set',{nodeId:node.id,document:doc},{render:false,typingGroup:group});if(saved){richTextDirty=false;refreshCanvasRichText(doc);setStatus(persistenceStatus());syncPublishControls()}return saved};
        const formatStatus=document.createElement('small');formatStatus.className='richtext-format-feedback';formatStatus.setAttribute('role','status');
        const saveRich=(group=typingGroup)=>{
          if(composing){setStatus('Fejezd be az aktuális szövegbevitelt.');return false}if(!richTextDirty)return true;
          const saved=commitTextSurface(node.id,editor,group);
          if(saved)richTextDirty=false;
          return saved;
        };
        saveRich.dirty=()=>richTextDirty||composing;
        flushRichTextDraft=saveRich;
        const commitTableResult=(result,message='Táblázat módosítva. Egy Visszavonás visszaállítja; a Mentés nem publikál.')=>{
            if(result.changed===false)return false;
            const cellSelection=result.preserveSelection&&savedTableCellSelection?{...savedTableCellSelection,target:result.target}:null;
            if(command('richtext.content.set',{nodeId:node.id,document:result.document},{render:false})){
              richTextDirty=false;renderRichTextEditor(editor,result.document);refreshCanvasRichText(result.document);
              tableRangeStart=null;rangeNotice='';
              savedFormatSelection=null;savedLinkSelection=null;savedBlockIndex=null;savedTableTarget=null;savedTableCellSelection=null;savedTableInsertBlockIndex=null;
              savedBlockTransformSelection=null;savedSelectionOffsets=null;richTextBookmark=null;formattingSurface=editor;
              if(!restoreRichTextTableCellSelection(editor,cellSelection)&&!restoreRichTextTableCellTarget(editor,result.target)&&Number.isInteger(result.blockIndex)){
                const next=editor.children[result.blockIndex];if(next){editor.focus({preventScroll:true});const range=document.createRange();range.selectNodeContents(next);range.collapse(true);const selection=getSelection();selection.removeAllRanges();selection.addRange(range)}
              }
              rememberSelection();
              setStatus(persistenceStatus());syncPublishControls();formatStatus.textContent=message;
              return true;
            }
            return false;
        };
        const applyTableAction=action=>{
          const fresh=getNode(page(),node.id);if(!sameTableScope()||!fresh||isNodeEffectivelyLocked(page(),fresh))return;
          if(composing||flushRichTextDraft?.()===false){formatStatus.textContent='Fejezd be a szövegbevitelt a táblázat módosítása előtt.';return}
          try{
            const surface=formattingSurface?.isConnected?formattingSurface:editor;
            const model=richTextEditorToDocument(surface);
            clearStaleTableRange(model);
            const rangeEdit=Object.hasOwn(rangeEditLabels,action);
            if((action==='merge-range'||rangeEdit)&&!tableRangeStart)throw new Error('A tartomány már nem aktuális. Jelöld ki újra a kezdőcellát.');
            const result=action==='insert-table'?insertRichTextTable(model,savedTableInsertBlockIndex,tableOptions())
              :action==='merge-range'?mergeRichTextTableRange(model,tableRangeStart.target,savedTableTarget)
              :rangeEdit?editRichTextTableRange(model,tableRangeStart.target,savedTableTarget,action):editRichTextTable(model,savedTableTarget,action);
            if(action==='range-clear'&&result.changed){
              const {cells}=richTextTableCopyState(model,tableRangeStart.target,savedTableTarget);
              if(!window.confirm(`Törlöd a kijelölt ${cells} cella szövegét és inline formázását? A cellák, szerepük, igazításuk és összevonásaik megmaradnak. Egy Visszavonással visszaállíthatod a piszkozatot. A nyilvános oldal nem változik.`))return;
              if(!sameTableScope()||!matchesTableSnapshot(tableRangeStart,model)||isNodeEffectivelyLocked(page(),getNode(page(),node.id)))return;
            }
            commitTableResult(result,rangeEdit?'Cellatartomány módosítva. Egy Visszavonás visszaállítja; a Mentés nem publikál.':undefined);
          }catch(error){formatStatus.textContent=error instanceof Error?error.message:String(error);refreshTableControls(inspectedTableModel)}
        };
        const checkTableClipboardScope=()=>{
          const fresh=getNode(page(),node.id);
          if(!sameTableScope()||!fresh||isNodeEffectivelyLocked(page(),fresh)||composing||flushRichTextDraft?.()===false)
            throw new Error('A szerkesztési környezet megváltozott, vagy a szöveg még szerkesztés alatt áll.');
        };
        const prepareRangeCopy=()=>{
          checkTableClipboardScope();
          const surface=formattingSurface?.isConnected?formattingSurface:editor,model=richTextEditorToDocument(surface);
          clearStaleTableRange(model);
          if(!tableRangeStart)throw new Error('Jelöld ki újra a másolandó tartományt.');
          return {payload:richTextTableClipboardPayload(copyRichTextTableRange(model,tableRangeStart.target,savedTableTarget)),request:snapshotTableTarget(savedTableTarget,model),start:tableRangeStart.target};
        };
        const copyFeedback=message=>{
          if(!sameTableScope())return;
          clipboardNotice=message;refreshTableControls(inspectedTableModel);
        };
        copyRangeButton.onclick=async()=>{
          let copy;
          const isCurrent=()=>Boolean(copy&&matchesTableSnapshot(copy.request,inspectedTableModel)&&sameTableCell(copy.request.target,savedTableTarget)&&sameTableCell(copy.start,tableRangeStart?.target));
          try{
            copy=prepareRangeCopy();
            const {payload}=copy;
            // The async browser write starts in the explicit user gesture.
            // No clipboard or persisted model is cached in the Inspector.
            if(typeof navigator.clipboard?.write==='function'&&typeof ClipboardItem==='function'){
              await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([payload.html],{type:'text/html'}),'text/plain':new Blob([payload.text],{type:'text/plain'})})]);
              if(isCurrent())copyFeedback('A tartomány a vágólapra került HTML és TSV formátumban.');
            }else{
              if(!restoreRichTextTableCellTarget(editor,savedTableTarget))throw new Error('A kijelölt cella már nem létezik.');
              formattingSurface=editor;rememberSelection(false);
              if(!document.execCommand('copy'))throw new Error('A böngésző nem engedte a vágólapírást.');
            }
          }catch(error){
            // Do not steal focus or announce a delayed permission error in
            // another selection/account after an asynchronous clipboard write.
            if(copy&&!isCurrent())return;
            if(sameTableScope()&&savedTableTarget&&restoreRichTextTableCellTarget(editor,savedTableTarget)){formattingSurface=editor;rememberSelection(false)}
            copyFeedback(`${error instanceof Error?error.message:String(error)} Próbáld a Ctrl/Cmd+C billentyűparancsot a szövegmezőben.`);
          }
        };
        editor.addEventListener('copy',event=>{
          if(!tableRangeStart)return; // ordinary text copy remains native
          event.preventDefault();
          try{
            rememberSelection(false);
            const {payload}=prepareRangeCopy();
            if(!event.clipboardData)throw new Error('A böngésző nem adott vágólaphozzáférést.');
            event.clipboardData.setData('text/html',payload.html);event.clipboardData.setData('text/plain',payload.text);
            copyFeedback('A tartomány a vágólapra került HTML és TSV formátumban.');
          }catch(error){copyFeedback(error instanceof Error?error.message:String(error))}
        });
        pasteRangeButton.onclick=()=>{
          if(tablePasteRequest){tablePasteRequest=null;copyFeedback('A tartománybeillesztés megszakítva.');return}
          try{
            checkTableClipboardScope();
            const surface=formattingSurface?.isConnected?formattingSurface:editor,model=richTextEditorToDocument(surface);
            const target=savedTableTarget;
            if(!richTextTableCellFormat(model,target)||!restoreRichTextTableCellTarget(editor,target))throw new Error('Válaszd ki a cél táblázat kezdőcelláját.');
            formattingSurface=editor;rememberSelection(false);
            const current=richTextEditorToDocument(editor);
            if(JSON.stringify(current)!==JSON.stringify(model)||!sameTableCell(target,getRichTextTableCellTarget(editor)))throw new Error('A szerkesztési felület megváltozott. Válaszd ki újra a célcellát.');
            tableRangeStart=null;rangeNotice='';tablePasteRequest=snapshotTableTarget(target,current);clipboardNotice='';
            refreshTableControls(current);
          }catch(error){copyFeedback(error instanceof Error?error.message:String(error))}
        };
        const applyRangePaste=(event,plainText)=>{
          const request=tablePasteRequest;tablePasteRequest=null;
          try{
            checkTableClipboardScope();
            const model=richTextEditorToDocument(editor),target=getRichTextTableCellTarget(editor);
            if(request.stale||!matchesTableSnapshot(request,model)||!sameTableCell(request.target,target))throw new Error('A beillesztés célja vagy tartalma megváltozott; válaszd ki újra a célcellát.');
            const imported=importRichTextTableClipboard({html:event.clipboardData?.getData('text/html')||'',text:event.clipboardData?.getData('text/plain')||'',plainText});
            const result=pasteRichTextTableRange(model,target,imported.document,{plainText:imported.plainText});
            if(result.changed===false){copyFeedback('A tartomány már ugyanazt a tartalmat tartalmazza.');return}
            const saved=commitTableResult(result,'Cellatartomány beillesztve. Egy Visszavonás visszaállítja; a Mentés nem publikál.');
            copyFeedback(saved?'A tartomány beillesztve a piszkozatba.':'A beillesztés nem sikerült.');
          }catch(error){copyFeedback(error instanceof Error?error.message:String(error))}
        };
        for(const input of [tableRowsInput,tableColumnsInput,tableHeaderInput])input.oninput=()=>refreshTableControls(inspectedTableModel);
        rangeEditSelect.onchange=()=>refreshTableControls(inspectedTableModel);
        rangeEditButton.onpointerdown=event=>{rememberSelection(false);event.preventDefault()};
        rangeEditButton.onclick=()=>applyTableAction(rangeEditSelect.value);
        rangeStartButton.onpointerdown=rangeCancelButton.onpointerdown=copyRangeButton.onpointerdown=pasteRangeButton.onpointerdown=event=>{rememberSelection(false);event.preventDefault()};
        rangeStartButton.onclick=()=>{
          const fresh=getNode(page(),node.id);
          if(!sameTableScope()||!fresh||isNodeEffectivelyLocked(page(),fresh)||composing||flushRichTextDraft?.()===false)return;
          try{
            const surface=formattingSurface?.isConnected?formattingSurface:editor,model=richTextEditorToDocument(surface);
            if(!richTextTableCellFormat(model,savedTableTarget))throw new Error('Előbb helyezd a kurzort a tartomány kezdőcellájába.');
            tableRangeStart=snapshotTableTarget(savedTableTarget,model);
            rangeNotice='';refreshTableControls(model);
          }catch(error){tableRangeStart=null;rangeNotice=error instanceof Error?error.message:String(error);refreshTableControls(inspectedTableModel)}
        };
        rangeCancelButton.onclick=()=>{tableRangeStart=null;rangeNotice='A kijelölt tartomány törölve.';refreshTableControls(inspectedTableModel)};
        for(const [action,label] of [['insert-table','Új táblázat beszúrása'],['insert-row-before','Sor fölé'],['insert-row-after','Sor alá'],['insert-column-before','Oszlop balra'],['insert-column-after','Oszlop jobbra'],['move-row-up','Sor feljebb'],['move-row-down','Sor lejjebb'],['move-column-left','Oszlop balra mozgatása'],['move-column-right','Oszlop jobbra mozgatása'],['delete-row','Sor törlése'],['delete-column','Oszlop törlése'],['merge-right','Összevonás jobbra'],['merge-down','Összevonás lefelé'],['merge-range','Teljes tartomány összevonása'],['split-cell','Cella felosztása'],['cell-header','Cella fejlécként'],['cell-data','Cella adatcellaként'],['cell-align-default','Cella igazítása: alapértelmezett'],['cell-align-left','Cella igazítása: balra'],['cell-align-center','Cella igazítása: középre'],['cell-align-right','Cella igazítása: jobbra'],['cell-align-justify','Cella igazítása: sorkizárt'],['delete-table','Táblázat törlése']]){
          const button=document.createElement('button');button.type='button';button.dataset.richtextTableAction=action;button.textContent=label;button.disabled=true;button.style.whiteSpace='normal';if(action==='delete-table')button.title='A teljes táblázat törlése, tartalmával együtt. Visszavonható.';
          button.setAttribute('aria-label',label);button.onpointerdown=event=>{rememberSelection(false);event.preventDefault()};button.onclick=()=>applyTableAction(action);
          tableButtons.set(action,button);tableToolContent.append(button);
        }
        tableTools.append(tableSummary,tableToolContent);paragraphTools.append(tableTools);
        toolbar.onpointerdown=()=>rememberSelection(false);
        blockSelect.onpointerdown=()=>rememberSelection(false);
        blockSelect.setAttribute('aria-label','Szövegblokkok típusa');
        blockSelect.onchange=()=>{
          if(composing){formatStatus.textContent='Fejezd be a szövegbevitelt a blokk átalakítása előtt.';return}
          const doc=richTextEditorToDocument(editor);
          const targets=savedBlockTransformSelection||getRichTextBlockTransformSelection(editor)||
            savedFormatSelection?.segments;
          const indices=targets?.map(item=>item.blockIndex)??
            [savedBlockIndex??getRichTextActiveBlockIndex(editor)].filter(index=>index!==null);
          if(!indices.length){formatStatus.textContent='Előbb helyezd a kurzort egy szövegblokkba.';return}
          const type=blockSelect.value.startsWith('heading-')?'heading':blockSelect.value;
          const level=type==='heading'?Number(blockSelect.value.split('-')[1]):1;
          try{
            const next=transformRichTextBlockTypes(doc,indices,type,level,targets);
            // Block conversion changes top-level indices. Save the model-aligned
            // text offset rather than trying to restore obsolete block indices.
            const selectionOffsets=getSelectionOffsets(formattingSurface)||savedSelectionOffsets;
            if(command('richtext.content.set',{nodeId:node.id,document:next},{render:false})){
              richTextDirty=false;renderRichTextEditor(editor,next);refreshCanvasRichText(next);
              savedFormatSelection=null;savedLinkSelection=null;savedBlockIndex=null;
              savedBlockTransformSelection=null;savedTableTarget=null;savedTableCellSelection=null;savedTableInsertBlockIndex=null;richTextBookmark=null;formattingSurface=editor;
              savedSelectionOffsets=selectionOffsets;
              if(selectionOffsets&&restoreSelectionOffsets(editor,selectionOffsets))rememberSelection();
              setStatus(persistenceStatus());syncPublishControls();
              formatStatus.textContent='Blokktípus módosítva. A külön Mentés nem publikálja az oldalt.';
            }
          }catch(error){
            formatStatus.textContent=error instanceof Error?error.message:String(error);
            const block=doc.blocks[indices[0]];
            if(block)blockSelect.value=block.type==='heading'?'heading-'+(block.level||1):block.type;
          }
        };
        alignmentSelect.onpointerdown=()=>rememberSelection(false);
        alignmentSelect.onchange=()=>{
          const doc=richTextEditorToDocument(editor),index=savedBlockIndex??getRichTextActiveBlockIndex(editor);if(index===null){formatStatus.textContent='Előbb kattints abba a bekezdésbe, amelyet igazítani szeretnél.';return}
          try{const selection=savedFormatSelection||getRichTextFormattingSelection(editor),indices=selection?.segments?.map(segment=>segment.blockIndex)??[index],next=updateRichTextBlockAlignment(doc,indices,alignmentSelect.value);if(command('richtext.content.set',{nodeId:node.id,document:next},{render:false})){richTextDirty=false;renderRichTextEditor(editor,next);refreshCanvasRichText(next);restoreFormattingSelection();setStatus(persistenceStatus());syncPublishControls()}}catch(error){formatStatus.textContent=error instanceof Error?error.message:String(error)}
        };
        const applyMarkActions=new Map();
        for(const [mark,label,glyph] of [['bold','Félkövér','B'],['italic','Dőlt','I'],['underline','Aláhúzott','U'],['strikethrough','Áthúzott','S'],['subscript','Alsó index','x₂'],['superscript','Felső index','x²'],['code','Kódformázás','</>']]){
          const button=document.createElement('button');button.type='button';button.textContent=glyph;button.dataset.mark=mark;button.title=label;
          button.setAttribute('aria-label',label);button.onpointerdown=event=>{rememberSelection(false);event.preventDefault()};
          const applyMark=()=>{
            const nativeSelection=window.getSelection();
            const hasNativeSelection=Boolean(nativeSelection?.rangeCount&&!nativeSelection.isCollapsed&&formattingSurface.contains(nativeSelection.anchorNode)&&formattingSurface.contains(nativeSelection.focusNode));
            // The canvas and Inspector are two views of one document. Prefer a
            // live canvas selection when it exists, so all marks (including
            // multi-block code) use the structured Page Model operation rather
            // than the browser's legacy execCommand fallback.
            const nativeRange=hasNativeSelection?getRichTextFormattingSelection(formattingSurface):null;
            const range=nativeRange||savedFormatSelection||getRichTextFormattingSelection(editor);
            if(!range&&!hasNativeSelection&&!savedSelectionOffsets){button.title='Előbb jelölj ki egy szövegrészt.';return}
            if(composing){button.title='Várd meg a mobilos szövegbevitel befejezését.';return}
            try{
              if(!range){
                const commands={bold:'bold',italic:'italic',underline:'underline',strikethrough:'strikeThrough',subscript:'subscript',superscript:'superscript'};
                if(!commands[mark])throw new Error('A több blokkra kiterjedő kódformázás még nem támogatott.');
                formattingSurface.focus();if(!hasNativeSelection&&savedSelectionOffsets)restoreSelectionOffsets(formattingSurface,savedSelectionOffsets);
                if(!document.execCommand(commands[mark],false,null))throw new Error('A böngésző nem tudta végrehajtani a formázást.');
                const doc=richTextEditorToDocument(formattingSurface);if(commitWithoutRender(doc)){renderRichTextEditor(editor,doc);restoreFormattingSelection();button.title=label+' alkalmazva';}return;
              }
              const source=nativeRange?formattingSurface:editor;
              const doc=richTextEditorToDocument(source),next=updateRichTextInlineMark(doc,range,mark);
              if(command('richtext.content.set',{nodeId:node.id,document:next},{render:false})){
                richTextDirty=false;renderRichTextEditor(editor,next);refreshCanvasRichText(next);if(!restoreFormattingSelection()&&range.blockIndex!==undefined){restoreRichTextBlockSelection(editor,range);rememberSelection()}setStatus(persistenceStatus());syncPublishControls();button.title=label+' alkalmazva';
              }
            }catch(e){button.title=e instanceof Error?e.message:String(e)}
          };
          button.onclick=applyMark;applyMarkActions.set(mark,applyMark);
          characterTools.append(button);
        }
        const applyInlineStyle=(key,value)=>{
          const range=savedFormatSelection||getRichTextFormattingSelection(editor);if(!range){formatStatus.textContent='Előbb jelölj ki egy szövegrészt.';return false}
          try{const doc=richTextEditorToDocument(editor),next=updateRichTextInlineStyle(doc,range,key,value);if(command('richtext.content.set',{nodeId:node.id,document:next},{render:false})){richTextDirty=false;renderRichTextEditor(editor,next);refreshCanvasRichText(next);if(!restoreFormattingSelection()&&range.blockIndex!==undefined){restoreRichTextBlockSelection(editor,range);rememberSelection()}setStatus(persistenceStatus());syncPublishControls();return true}}catch(error){formatStatus.textContent=error instanceof Error?error.message:String(error)}return false
        };
        fontFamilySelect.onpointerdown=()=>rememberSelection(false);fontFamilySelect.onchange=()=>applyInlineStyle('fontFamily',fontFamilySelect.value);
        fontSizeInput.onpointerdown=()=>rememberSelection(false);fontSizeInput.oninput=()=>{fontSizeInput.dataset.pending='true'};fontSizeInput.onchange=()=>{const size=Number(fontSizeInput.value);delete fontSizeInput.dataset.pending;if(!Number.isInteger(size)||size<8||size>96){formatStatus.textContent='A betűméret 8 és 96 képpont között lehet.';return}applyInlineStyle('fontSize',`${size}px`)};
        fontSizeInput.onblur=()=>{if(fontSizeInput.dataset.pending==='true')fontSizeInput.onchange()};fontSizeInput.onkeydown=event=>{if(['Tab','Enter'].includes(event.key)&&fontSizeInput.dataset.pending==='true'){fontSizeInput.onchange();if(event.key==='Enter'){event.preventDefault();fontSizeInput.blur()}}};
        for(const [key,label] of [['color','Betűszín'],['backgroundColor','Kiemelés színe']]){
          const wrapper=document.createElement('label');wrapper.className='richtext-color-control';wrapper.title=label;
          const text=document.createElement('span');text.textContent=label;
          const input=document.createElement('input');input.type='color';input.value=key==='color'?'#243247':'#fff29a';input.setAttribute('aria-label',label);
          input.dataset.styleKey=key;input.onpointerdown=()=>rememberSelection(false);input.onchange=()=>applyInlineStyle(key,input.value);
          wrapper.append(text,input);colorTools.append(wrapper);
        }
        formatStatus.textContent='Jelölj ki szavakat a vásznon vagy itt, majd formázd őket. Az alapstílus a Stílus fülön állítható.';
        formatStatus.classList.add('richtext-tool-help');toolbar.append(formatStatus);
        const helpDetails=document.createElement('details');helpDetails.className='richtext-editor-help';
        const helpSummary=document.createElement('summary');helpSummary.textContent='ⓘ Mit lehet itt szerkeszteni?';
        const helpContent=document.createElement('div');helpContent.innerHTML='<p><b>Bekezdés:</b> címsor, bekezdés, lista, idézet vagy kódblokk; a szöveg igazítása külön állítható.</p><p><b>Kijelölt szöveg:</b> félkövér, dőlt, aláhúzott/áthúzott, felső/alsó index, kód, betűcsalád és méret, szín, kiemelés és biztonságos hivatkozás.</p><p><b>Word és Excel:</b> a beillesztett szöveg, alapformázás, link, lista, táblázat, cellaigazítás és szabályos összevont cellák megmaradnak. A képek, megjegyzések, diagramok és a képletek működése nem része a szöveges importnak; a képlet nem fut le, legfeljebb a vágólapon látható értéke kerül be.</p><p>A beillesztés és a Mentés piszkozatot módosít. A webhely látogatói csak a külön <b>Publikálás</b> után látják.</p>';
        helpDetails.append(helpSummary,helpContent);toolbar.append(helpDetails);
        const linkControls=document.createElement('div');linkControls.className='richtext-link-controls';
        const url=document.createElement('input');url.type='url';url.placeholder='/p/home vagy https://...';
        url.setAttribute('aria-label','Hivatkozás címe');
        url.onpointerdown=()=>rememberSelection(false);
        linkTargetSelect=document.createElement('select');linkTargetSelect.setAttribute('aria-label','Link megnyitása');
        [['auto','Automatikus · külső link új lapon'],['_self','Ugyanebben a lapon'],['_blank','Új lapon'],['mixed','Vegyes · célok megőrzése']]
          .forEach(([value,label])=>{const option=document.createElement('option');option.value=value;option.textContent=label;if(value==='mixed')option.disabled=true;linkTargetSelect.append(option)});
        linkTargetSelect.onpointerdown=()=>rememberSelection(false);
        const addLink=document.createElement('button');addLink.type='button';addLink.textContent='Link beállítása';
        const removeLink=document.createElement('button');removeLink.type='button';removeLink.textContent='Link eltávolítása';
        const linkFeedback=document.createElement('small');linkFeedback.setAttribute('role','status');
        const changeLink=href=>{
          const range=savedLinkSelection||getRichTextBlockSelection(editor)||getRichTextFormattingSelection(editor);
          if(!range){linkFeedback.textContent='Jelölj ki egy szövegrészt előbb.';return;}
          try{
            const target=linkTargetSelect.value==='mixed'?'preserve':linkTargetSelect.value;
            const doc=updateRichTextInlineLink(richTextEditorToDocument(editor),range,href,target);
            linkFeedback.textContent='';
            const offsets=getSelectionOffsets(formattingSurface)||savedSelectionOffsets;
            if(command('richtext.content.set',{nodeId:node.id,document:doc},{render:false})){
              richTextDirty=false;const temporary=document.createElement('div');renderRichTextEditor(temporary,doc);editor.replaceChildren(...temporary.childNodes);
              refreshCanvasRichText(doc);savedSelectionOffsets=offsets;restoreFormattingSelection();setStatus(persistenceStatus());syncPublishControls();
            }
          }catch(e){linkFeedback.textContent=e instanceof Error?e.message:String(e)}
        };
        addLink.onclick=()=>changeLink(url.value);
        removeLink.onclick=()=>changeLink(null);
        editor.addEventListener('paste',event=>{
          event.preventDefault();const plainText=pasteMode.consume();pastePlain.checked=false;
          if(tablePasteRequest){applyRangePaste(event,plainText);return}
          if(composing||isNodeEffectivelyLocked(page(),getNode(page(),node.id)||node)){formatStatus.textContent='Fejezd be a szövegbevitelt, vagy oldd fel a zárolást.';return}
          try{
            const imported=normalizeRichText(importRichTextClipboard({html:event.clipboardData?.getData('text/html')||'',text:event.clipboardData?.getData('text/plain')||'',plainText}));
            if(!pasteRichTextDocument(editor,imported))throw new Error('A beillesztés helyét nem sikerült meghatározni.');
            editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertFromPaste'}));
            const tables=imported.blocks.filter(block=>block.type==='table').length;
            formatStatus.textContent=plainText?'Formázás nélküli szöveg beillesztve.':tables?'Táblázat beillesztve. Az Excel-képletek és makrók nem kerülnek át, csak a cellák megjelenített értékei. Az érvényes sor- és oszlopösszevonások megmaradnak.':'Biztonságos szövegformázás beillesztve. Képek, makrók és futtatható tartalom nem kerül át.';
            setStatus(persistenceStatus());
          }catch(error){formatStatus.textContent=error instanceof Error?error.message:String(error)}
        });
        editor.addEventListener('input',event=>{
          richTextDirty=true;flushRichTextDraft=saveRich;
          // The DOM has changed, so block/link ranges must be recalculated.
          // Keep a fresh text-offset bookmark after the browser has placed
          // the caret, otherwise Undo/Redo or an Inspector rebuild loses it.
          savedLinkSelection=null;savedFormatSelection=null;savedSelectionOffsets=null;savedTableTarget=null;savedTableCellSelection=null;savedTableInsertBlockIndex=null;richTextBookmark=null;
          requestAnimationFrame(()=>{if(editor.isConnected)rememberSelection()});
          if(!composing)saveRich(event.inputType==='insertFromPaste'?null:typingGroup);
        });
        editor.addEventListener('focus',()=>{flushRichTextDraft=saveRich});
        editor.addEventListener('keydown',event=>{
          if(event.key==='Escape'&&tablePasteRequest&&!event.isComposing&&!composing){event.preventDefault();event.stopPropagation();tablePasteRequest=null;copyFeedback('A tartománybeillesztés megszakítva.');return}
          if(pasteMode.handleKeydown(event))return;
          if(event.key==='Tab'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.isComposing&&!composing&&navigateRichTextTableCell(editor,event.shiftKey?-1:1)){event.preventDefault();event.stopPropagation();rememberSelection();return;}
          if(!(event.ctrlKey||event.metaKey)||event.altKey)return;
          if(event.key.toLowerCase()==='k'){
            event.preventDefault();rememberSelection();
            url.focus({preventScroll:true});
            return;
          }
          const mark={b:'bold',i:'italic',u:'underline'}[event.key.toLowerCase()];
          if(!mark)return;
          event.preventDefault();rememberSelection();applyMarkActions.get(mark)?.();
        });
        editor.addEventListener('beforeinput',event=>{
          if(event.cancelable&&/^(?:delete|insert)/.test(event.inputType)&&crossesRichTextTableBoundary(editor)){event.preventDefault();formatStatus.textContent='Több táblázatcellát érintő szerkesztéshez használd a táblázatműveleteket.';return}
          richTextDirty=true;
        });
        editor.addEventListener('compositionstart',()=>{compositionRevision++;composing=true});
        editor.addEventListener('compositionupdate',()=>{composing=true});
        editor.addEventListener('compositionend',()=>{
          richTextDirty=true;const revision=compositionRevision;
          // Wait until the mobile keyboard has delivered its final input event
          // before reconciling the document or updating the canvas surface.
          requestAnimationFrame(()=>{
            if(revision!==compositionRevision)return;
            composing=false;
            if(editor.isConnected){saveRich();rememberSelection()}
          });
        });
        document.addEventListener('selectionchange',selectionObserver);richTextSelectionCleanup=()=>document.removeEventListener('selectionchange',selectionObserver);
        editor.addEventListener('paste',()=>requestAnimationFrame(rememberSelection));
        editor.addEventListener('mouseup',rememberSelection);
        editor.addEventListener('keyup',rememberSelection);
        editor.addEventListener('touchend',()=>requestAnimationFrame(rememberSelection));
        editor.addEventListener('blur',event=>{
          pasteMode.clearShortcut();
          if(richTextDirty&&!section.contains(event.relatedTarget))saveRich();
        });
        url.onfocus=()=>rememberSelection();
        url.onkeydown=event=>{
          if(event.key==='Escape'){
            event.preventDefault();
            // The mobile shell also uses Escape to close its panels. This
            // field owns Escape while a Rich Text link edit is in progress:
            // keep the Inspector mounted so the exact selection can return.
            event.stopPropagation();
            // Returning from a URL input is a caret operation. Prefer the
            // exact text-offset bookmark over a structural formatting range,
            // which may no longer match after an Inspector rerender.
            const target=formattingSurface?.isConnected?formattingSurface:editor;
            target.focus({preventScroll:true});
            if(!savedSelectionOffsets||!restoreSelectionOffsets(target,savedSelectionOffsets))restoreFormattingSelection();
          }else if(event.key==='Enter'){
            event.preventDefault();
            changeLink(url.value);
          }
        };
        const pagePicker=pageLinkPicker(pages,url);pagePicker.onpointerdown=()=>rememberSelection(false);pagePicker.style.gridColumn='1 / -1';linkControls.append(url,pagePicker,linkTargetSelect,addLink,removeLink,linkFeedback);
        const clearFormat=document.createElement('button');clearFormat.type='button';clearFormat.textContent='Alapformázás';clearFormat.setAttribute('aria-label','Kijelölt szöveg formázásának törlése');clearFormat.title='Az elem alapstílusának visszaállítása a kijelölt szavakon. A szöveg és a linkek megmaradnak.';
        clearFormat.onpointerdown=event=>{rememberSelection(false);event.preventDefault()};
        clearFormat.onclick=()=>{const range=savedFormatSelection;if(!range){formatStatus.textContent='Előbb jelölj ki egy szövegrészt.';return}const doc=clearRichTextInlineFormatting(richTextEditorToDocument(editor),range);if(commitWithoutRender(doc)){renderRichTextEditor(editor,doc);restoreFormattingSelection()}};
        // The custom asset controls follow the existing mark buttons. In a narrow
        // Inspector, adding them above the buttons scrolls the selected text
        // off-screen when a mark is clicked, breaking a subsequent native drag.
        characterTools.append(clearFormat,pickerWrap);
        const scope=document.createElement('div');scope.className='richtext-scope-banner';scope.setAttribute('role','status');scope.textContent='Élő szöveg · kijelölt rész formázása';
        section.append(scope,editor,toolbar,linkControls);
        if(isNodeEffectivelyLocked(page(),node)){toolbar.inert=true;linkControls.inert=true;pastePlain.disabled=true}
        requestAnimationFrame(()=>{
          if(!editor.isConnected)return;
          if(richTextBookmark?.nodeId===node.id&&savedSelectionOffsets){
            const target=formattingSurface?.isConnected?formattingSurface:editor;
            target.focus({preventScroll:true});
            if(!restoreRichTextTableCellSelection(target,savedTableCellSelection))restoreSelectionOffsets(target,savedSelectionOffsets);
            if(movedCellBookmark)rememberSelection(false);
            if(savedSelectionOffsets.collapsed&&savedTableTarget&&JSON.stringify(getRichTextTableCellTarget(target))!==JSON.stringify(savedTableTarget))restoreRichTextTableCellTarget(target,savedTableTarget);
          }
          refreshFormattingControls(null,formattingSurface?.isConnected?formattingSurface:editor);
        });
        inspector.append(section);
      }else if(textTypes.has(node.type))inspector.append(renderPlainTextEditor(node));
      let refreshPageInteractionControls=()=>{};
      if(hasContentProfile(node,'code-v1'))inspector.append(renderCodeSnippetInspector(node,(model,{render:fullRender=true,typingGroup}={})=>{
        const saved=command('element.update',{nodeId:node.id,patch:{props:{...(node.props||{}),codeSnippet:model}}},{render:fullRender,typingGroup});
        if(saved&&!fullRender){renderCanvas();setStatus(persistenceStatus());syncPublishControls();}
        return saved;
      },{pending:flush=>{flushRichTextDraft=flush}}));
      else if(renderExistingContentInspector(node)){}
      else if(Object.hasOwn(CONTENT_FIELDS,node.type))inspector.append(renderElementContentControls(node,{
        exclude:textTypes.has(node.type)?['text']:[],
        resolveExternalField:key=>key==='text'?inspector.querySelector(`.plain-text-editor[data-text-node-id="${CSS.escape(node.id)}"]`):null,
        pages,pageNodes:page()?.nodes,pending:flush=>{flushRichTextDraft=flush},
        apply:(patch,{typingGroup,render:fullRender=false}={})=>{const property=Object.hasOwn(patch,'href')?getProperty('content.href'):null;const saved=command(property?.command||'content.properties.set',{nodeId:node.id,patch},{render:fullRender,typingGroup});if(saved&&!fullRender){renderCanvas();setStatus(persistenceStatus());syncPublishControls();if(node.type==='button'&&Object.hasOwn(patch,'href'))refreshPageInteractionControls()}return saved}
      }));
      else if(STRUCTURAL_TYPES.includes(node.type))inspector.append(Object.assign(document.createElement('p'),{className:'content-field-help',textContent:'Ez a tároló a gyermekeit jeleníti meg. Tartalomhoz adj hozzá szöveget, képet vagy más elemet.'}));
      else if(!textTypes.has(node.type))inspector.append(Object.assign(document.createElement('p'),{className:'content-field-help',textContent:'Ehhez az elemhez a közös szolgáltatás és a részletes szerkesztő még hiányzik. A meglévő adatok megmaradnak.'}));
      if(isAuthoredContent(node)&&['button','form'].includes(node.type)){
        const owner=state,ownerPage=page()?.id,ownerSite=editorSiteScope(),ownerNodeId=node.id;
        let controls=null;
        const apply=interactions=>{
          const current=page(),target=current?.nodes?.[ownerNodeId];
          if(!controls?.isConnected||state!==owner||current?.id!==ownerPage||editorSiteScope()!==ownerSite||
             state.selection.ids.length!==1||state.selection.primaryId!==ownerNodeId||!target||isNodeEffectivelyLocked(current,target)){
            setStatus('A kijelölés vagy webhely megváltozott; nyisd meg újra az oldalinterakciót.');return false;
          }
          return command('element.update',{nodeId:ownerNodeId,patch:{interactions}});
        };
        const hasHref=target=>Boolean(typeof target?.props?.href==='string'&&target.props.href.trim());
        let linkMode=hasHref(node);
        controls=renderPageInteractionControls(node,page(),apply,effectivelyLocked);
        inspector.append(controls);
        // Keep the actively edited URL input (including caret/IME) mounted.
        // Only rebuild its sibling action picker when link mode changes.
        refreshPageInteractionControls=()=>{
          const current=page(),target=current?.nodes?.[ownerNodeId];
          if(!controls?.isConnected||state!==owner||current?.id!==ownerPage||editorSiteScope()!==ownerSite||
             state.selection.primaryId!==ownerNodeId||!target||hasHref(target)===linkMode)return;
          linkMode=hasHref(target);
          const next=renderPageInteractionControls(target,current,apply,isNodeEffectivelyLocked(current,target));
          controls.replaceWith(next);controls=next;
        };
      }
    }
  }else{
    inspector.append(renderRegistryInspector(node,'advanced'));
    inspector.append(renderAccessibilityInspector(node),renderStatesInspector(node));
    if(node.type==='root')inspector.append(renderPageSeoInspector(page(),{disabled:isNodeEffectivelyLocked(page(),node),onTransition:value=>command('page.view-transition.set',{value}),onChange:value=>{if(command('page.open-graph.set',{value}))setStatus('Megosztási metaadat módosítva — mentés és publikálás külön művelet.')}}));
    if(node.type==='root'){
      const chainPanel=document.createElement('section');chainPanel.className='shared-motion-sequence';
      const title=document.createElement('h3');title.textContent='Oldal eseményláncai';chainPanel.append(title);
      const note=document.createElement('p');note.className='content-field-help';note.textContent='Több animált réteg kijelölésével hozz létre láncot. A lánc eltávolítása után az elemek önálló idővonalai megmaradnak. Törlés vagy nem kompatibilis indítás előtt távolítsd el az érintett láncot.';chainPanel.append(note);
      for(const [device,label] of [['desktop','Asztali'],['tablet','Tablet'],['mobile','Mobil']]){
        const chain=resolvePageMotionChain(page(),device);if(!chain.valid||!chain.ids.length)continue;
        const row=document.createElement('p');row.textContent=label+': '+chain.ids.map(id=>page().nodes[id]?.name||'Elem').join(' → ');chainPanel.append(row);
        const clear=document.createElement('button');clear.type='button';clear.dataset.motionChainClear=device;clear.textContent=label+' eseménylánc törlése';clear.disabled=effectivelyLocked||chain.ids.some(id=>isNodeEffectivelyLocked(page(),page().nodes[id]));
        clear.onclick=()=>{if(clear.isConnected&&state.selection.primaryId===node.id&&page()?.rootId===node.id&&!clear.disabled&&command('page.motion-chain.set',{device,ids:null}))setStatus('Eseménylánc törölve — az önálló animációk megmaradtak.');};chainPanel.append(clear);
      }
      inspector.append(chainPanel);
    }
    inspector.append(field('Node ID',node.id,()=>{},true),field('Típus',node.type,()=>{},true),field('Szülő ID',node.parentId||'',()=>{},true));
  }
  const actions=document.createElement('div');actions.className='inspector-actions';const del=document.createElement('button');del.type='button';del.className='danger-action';del.dataset.inspectorCommand='element.delete';del.dataset.inspectorNodeId=node.id;const deleteIds=[node.id],pageNodes=page()?.nodes??{};for(let index=0;index<deleteIds.length;index++)deleteIds.push(...(pageNodes[deleteIds[index]]?.children??[]));del.dataset.inspectorKeys=JSON.stringify([...deleteIds.map(id=>`nodes.${id}`),...(node.parentId?[`nodes.${node.parentId}.children`]:[])]);del.textContent='Törlés';const lockedParent=isLockedParent(page(),node);const lockedSubtree=containsLockedNode(page(),node.id);del.disabled=node.id===page()?.rootId||isNodeEffectivelyLocked(page(),node)||lockedParent||lockedSubtree;del.title=lockedParent?'A zárolt szülő gyerekei nem törölhetők':del.disabled?'A gyökér vagy zárolt elemet tartalmazó réteg nem törölhető':'Kijelölt elem és teljes al-fája törlése';del.onclick=()=>{if(del.disabled)return;const current=page();if(!current||!confirmNodeDeletion(current,[node.id])){if(current)setStatus('A törlés megszakítva.');return}command('element.delete',{nodeId:node.id})};actions.append(del);inspector.append(actions);
  if(effectivelyLocked){
    // Content and legacy inspectors share this boundary with typed Style fields.
    // Disable every mutation at the DOM boundary, but preserve search, category
    // navigation, state preview, explanations and the way back out of the lock.
    for(const control of inspector.querySelectorAll('input,select,textarea,button')){
      if((control.matches('.inspector-lock-toggle')&&!lockedAncestor)||control.matches('.property-info-toggle,.style-copy-button,[data-motion-preview-action],[aria-label="Állapot előnézete"]')||control.closest('.inspector-search,.inspector-category-nav,.richtext-tool-tabs'))continue;
      control.disabled=true;
    }
    for(const editor of inspector.querySelectorAll('[contenteditable]'))editor.contentEditable='false';
  }
  filterInspector();mountInspectorPropertyShortcuts();restoreScroll()
}
function paintLayerDrop(row,placement,touch=false){
  document.querySelectorAll('.layer-row[data-layer-drop]').forEach(item=>{
    if(item!==row||!placement){delete item.dataset.layerDrop;item.classList.remove('drag-over','mobile-drag-over')}
  });
  if(!row||!placement)return;
  row.dataset.layerDrop=placement;
  const nested=placement==='inside';
  row.classList.toggle('drag-over',nested&&!touch);
  row.classList.toggle('mobile-drag-over',nested&&touch);
}
function clearHierarchyDrag(){hierarchyDrag.nodeId=null;hierarchyDrag.overId=null;paintLayerDrop(null,null);document.querySelectorAll('.layer-row.dragging').forEach(el=>el.classList.remove('dragging'))}
function clearMobileHierarchyDrag(){clearTimeout(mobileHierarchyDrag.timer);mobileHierarchyDrag.active=false;mobileHierarchyDrag.timer=null;mobileHierarchyDrag.nodeId=null;mobileHierarchyDrag.overId=null;mobileHierarchyDrag.placement=null;mobileHierarchyDrag.pointerId=null;mobileHierarchyDrag.suppressClick=false;paintLayerDrop(null,null,true);document.querySelectorAll('.layer-row.mobile-dragging,.layer-drag-handle.armed').forEach(el=>el.classList.remove('mobile-dragging','armed'))}
function isLockedParent(current,node){let ancestorId=node?.parentId;while(ancestorId){const ancestor=getNode(current,ancestorId);if(!ancestor)return false;if(ancestor.locked)return true;ancestorId=ancestor.parentId}return false}
function isNodeEffectivelyLocked(current,node){return Boolean(node?.locked||isLockedParent(current,node))}
function getLayerMoveAction(current,nodeId,kind){return resolveLayerMove(current,nodeId,kind)}
function moveSelectedLayer(kind,{restoreFocus=false}={}){const current=page(),nodeId=state?.selection?.ids?.length===1?state.selection.primaryId:null,action=nodeId&&current?getLayerMoveAction(current,nodeId,kind):null;if(!action)return false;const moved=command(action.type,action.payload);if(moved){setStatus('Rétegsorrend frissítve — mentés szükséges');if(restoreFocus)focusVisibleLayer($('#layersTree'),page(),nodeId)}return moved}
function getPointerLayerDrop(current,sourceId,targetId,event,row){
  const placement=layerDropIntent(current,sourceId,targetId,event.clientY,row.getBoundingClientRect());
  return {placement,action:resolveLayerDrop(current,sourceId,targetId,placement)};
}
function startLayerPointerDrag(id,event,handle){
  if(event.pointerType!=='mouse'||event.button!==0)return;
  const current=page(),node=current?getNode(current,id):null;
  if(!node||node.id===current?.rootId||isNodeEffectivelyLocked(current,node))return;
  event.preventDefault();event.stopPropagation();
  layerPointerDrag={active:false,nodeId:id,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,handle,overId:null,placement:null};
  try{handle.setPointerCapture(event.pointerId)}catch{}
}
function moveLayerPointerDrag(event){
  const drag=layerPointerDrag;
  if(event.pointerType!=='mouse'||drag.nodeId===null||event.pointerId!==drag.pointerId)return;
  const dx=Math.abs(event.clientX-drag.startX),dy=Math.abs(event.clientY-drag.startY);
  if(!drag.active&&Math.max(dx,dy)<6)return;
  event.preventDefault();event.stopPropagation();drag.active=true;
  drag.handle?.closest('.layer-row')?.classList.add('dragging');
  const row=document.elementFromPoint(event.clientX,event.clientY)?.closest('#layersTree .layer-row');
  const current=page(),targetId=row?.dataset.nodeId;
  const result=current&&targetId?getPointerLayerDrop(current,drag.nodeId,targetId,event,row):null;
  drag.overId=result?.action?targetId:null;drag.placement=result?.action?result.placement:null;
  paintLayerDrop(row,drag.placement);
}
function finishLayerPointerDrag(event,cancelled=false){
  const drag=layerPointerDrag;
  if(event.pointerType!=='mouse'||drag.nodeId===null||event.pointerId!==drag.pointerId)return;
  if(drag.active){event.preventDefault();event.stopPropagation()}
  const row=!cancelled&&drag.active?document.elementFromPoint(event.clientX,event.clientY)?.closest('#layersTree .layer-row'):null;
  const current=page(),result=current&&row?getPointerLayerDrop(current,drag.nodeId,row.dataset.nodeId,event,row):null;
  drag.handle?.closest('.layer-row')?.classList.remove('dragging');
  try{if(drag.handle?.hasPointerCapture(event.pointerId))drag.handle.releasePointerCapture(event.pointerId)}catch{}
  layerPointerDrag={active:false,nodeId:null,pointerId:null,startX:0,startY:0,handle:null,overId:null,placement:null};
  paintLayerDrop(null,null);
  if(result?.action)command(result.action.type,result.action.payload);
}
function handleLayerDragStart(id,event,row){const current=page();const node=current?getNode(current,id):null;if(!node||node.id===current?.rootId||isNodeEffectivelyLocked(current,node)){event.preventDefault();return}hierarchyDrag.nodeId=id;hierarchyDrag.overId=null;row.classList.add('dragging');if(event.dataTransfer){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id)}}
function handleLayerDragOver(id,event,row){
  const current=page();if(!hierarchyDrag.nodeId||!current)return;event.preventDefault();
  const {action,placement}=getPointerLayerDrop(current,hierarchyDrag.nodeId,id,event,row);
  hierarchyDrag.overId=action?id:null;
  if(event.dataTransfer)event.dataTransfer.dropEffect=action?'move':'none';
  paintLayerDrop(row,action?placement:null);
}
function handleLayerDrop(id,event,row){
  event.preventDefault();const current=page(),sourceId=hierarchyDrag.nodeId;
  const result=sourceId&&current?getPointerLayerDrop(current,sourceId,id,event,row):null;
  clearHierarchyDrag();if(result?.action)command(result.action.type,result.action.payload);
}
function handleMobileLayerDragStart(id,event,handle){if(event.pointerType!=='touch'||mobileHierarchyDrag.nodeId!==null)return;event.preventDefault();event.stopPropagation();const current=page();const node=current?getNode(current,id):null;if(!node||node.id===current?.rootId||isNodeEffectivelyLocked(current,node))return;clearMobileHierarchyDrag();mobileHierarchyDrag.nodeId=id;mobileHierarchyDrag.pointerId=event.pointerId;mobileHierarchyDrag.startX=event.clientX;mobileHierarchyDrag.startY=event.clientY;mobileHierarchyDrag.suppressClick=true;handle.classList.add('armed');mobileHierarchyDrag.timer=setTimeout(()=>{mobileHierarchyDrag.timer=null;mobileHierarchyDrag.active=true;const row=handle.closest('.layer-row');row?.classList.add('mobile-dragging')},450)}
function handleMobileLayerDragMove(event){
  if(event.pointerType!=='touch'||!mobileHierarchyDrag.nodeId||event.pointerId!==mobileHierarchyDrag.pointerId)return;event.preventDefault();event.stopPropagation();
  const dx=Math.abs(event.clientX-mobileHierarchyDrag.startX),dy=Math.abs(event.clientY-mobileHierarchyDrag.startY);
  if(!mobileHierarchyDrag.active){if(dx>10||dy>10)clearMobileHierarchyDrag();return}
  const row=document.elementFromPoint(event.clientX,event.clientY)?.closest('.layer-row'),current=page(),id=row?.dataset.nodeId;
  const result=current&&id?getPointerLayerDrop(current,mobileHierarchyDrag.nodeId,id,event,row):null;
  mobileHierarchyDrag.overId=result?.action?id:null;mobileHierarchyDrag.placement=result?.action?result.placement:null;
  paintLayerDrop(row,mobileHierarchyDrag.placement,true);
}
function handleMobileLayerDragEnd(event){
  if(event.pointerType!=='touch'||event.pointerId!==mobileHierarchyDrag.pointerId)return;event.preventDefault();event.stopPropagation();
  const current=page(),{nodeId,active}=mobileHierarchyDrag;
  // The release point is authoritative: a stale preview must never move a
  // layer when the finger ends outside the tree or on an incompatible row.
  const row=active?document.elementFromPoint(event.clientX,event.clientY)?.closest('#layersTree .layer-row'):null;
  const result=current&&nodeId&&row?getPointerLayerDrop(current,nodeId,row.dataset.nodeId,event,row):null;
  clearMobileHierarchyDrag();if(result?.action)command(result.action.type,result.action.payload);
}
function duplicateLayer(id){
  if(!state||!flushLayerRename()||!commitActiveInspectorControl()||flushRichTextDraft?.()===false)return false;
  const current=page(),node=current&&getNode(current,id);
  if(!node||node.id===current.rootId||isNodeEffectivelyLocked(current,node)||containsLockedNode(current,id)){setStatus('A gyökér vagy zárolt elemet tartalmazó réteg nem másolható.');return false}
  const duplicated=command('element.duplicate',{nodeId:id});
  if(duplicated)setStatus('A réteg és al-fája bekerült a piszkozatba — mentés szükséges.');
  return duplicated;
}
function beginLayerRename(id){
  if(!flushLayerRename())return false;
  const current=page();
  const node=current?getNode(current,id):null;
  if(!node||node.id===current.rootId||isNodeEffectivelyLocked(current,node))return false;
  const entry=document.querySelector(`#layersTree .layer-entry[data-node-id="${CSS.escape(id)}"]`);
  if(!entry)return false;
  entry.querySelector('.layer-rename-editor')?.remove();
  const form=document.createElement('form');
  form.className='layer-rename-editor';
  form.noValidate=true;
  form.setAttribute('aria-label',`Réteg átnevezése: ${node.name||node.type}`);
  const input=document.createElement('input');
  input.type='text';
  input.value=node.name||'';
  input.required=true;
  input.setAttribute('aria-required','true');
  input.setAttribute('aria-invalid','false');
  input.setAttribute('aria-label','Réteg neve');
  const status=document.createElement('small');
  status.className='layer-rename-status';
  status.id=`layer-rename-status-${crypto.randomUUID()}`;
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  input.setAttribute('aria-describedby',status.id);
  let composing=false,compositionRevision=0;
  const save=document.createElement('button');
  save.type='submit';
  save.textContent='Mentés';
  const cancel=document.createElement('button');
  cancel.type='button';
  cancel.textContent='Mégse';
  cancel.setAttribute('aria-label','Réteg átnevezésének megszakítása');
  const renameState=state,renamePageId=current.id;
  const close=(focus=true)=>{if(pendingLayerRename===commit)pendingLayerRename=null;form.remove();syncPublishControls();if(focus)entry.querySelector('.layer-row')?.focus()};
  form.append(input,save,cancel,status);
  const commit=()=>{
    if(composing){setStatus('Fejezd be a szövegbevitelt a folytatás előtt.');input.focus();return false}
    const name=input.value.trim();
    if(!name){input.setAttribute('aria-invalid','true');status.textContent='A réteg neve nem lehet üres.';input.focus();return false}
    if(state!==renameState||page()?.id!==renamePageId||!getNode(page(),id)){setStatus('A réteg már nem érhető el.');input.focus();return false}
    const latest=getNode(page(),id);
    if(name===(latest.name||'')){close(false);return true}
    pendingLayerRename=null;
    if(!command('element.update',{nodeId:id,patch:{name}},{render:false})){pendingLayerRename=commit;input.focus();return false}
    close(false);setStatus(persistenceStatus());syncPublishControls();return true;
  };
  commit.dirty=()=>input.value.trim()!==(getNode(page(),id)?.name||'');
  pendingLayerRename=commit;
  form.addEventListener('submit',event=>{
    event.preventDefault();event.stopPropagation();
    if(commit()){render();document.querySelector(`#layersTree .layer-row[data-node-id="${CSS.escape(id)}"]`)?.focus()}
  });
  input.addEventListener('input',()=>{input.setAttribute('aria-invalid','false');status.textContent='';syncPublishControls()});
  input.addEventListener('compositionstart',()=>{compositionRevision++;composing=true});
  input.addEventListener('compositionend',()=>{
    composing=true;
    const revision=++compositionRevision;
    // Some mobile IMEs deliver the confirmed replacement after compositionend.
    // Keep Enter/Escape inert until that final input can update this field.
    requestAnimationFrame(()=>{if(revision===compositionRevision&&form.isConnected)composing=false});
  });
  input.addEventListener('keydown',event=>{
    if(composing||event.isComposing||event.keyCode===229){
      if(event.key==='Enter'||event.key==='Escape')event.preventDefault();
      event.stopPropagation();
      return;
    }
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close()}
  });
  cancel.addEventListener('click',close);
  entry.append(form);
  input.focus();
  input.select();
  return true;
}
// Keep roving focus on an exposed treeitem, independently of Page Model selection.
const LAYER_VIRTUAL_ROW_HEIGHT=92,LAYER_VIRTUAL_OVERSCAN=16,LAYER_VIRTUAL_VIEWPORT_MAX=580,LAYER_VIRTUALIZE_AFTER=120;
let layerVirtualState=null;
function visibleLayerRows(root){return root?[...root.querySelectorAll('.layer-row')]:[]}
function setLayerTabStop(root,row){for(const item of root.querySelectorAll('.layer-row'))item.tabIndex=item===row?0:-1}
function layerSelectionPath(current,id){return selectionBreadcrumbModel(current,{ids:id?[id]:[],primaryId:id}).items}
function visibleLayerRow(root,current,id,{rows=visibleLayerRows(root),fallback=true}={}){
  if(layerVirtualState?.root===root&&layerVirtualState.indexById.has(id)&&!rows.some(row=>row.dataset.nodeId===id)){
    layerVirtualState.mount(id,{scroll:true});rows=visibleLayerRows(root);
  }
  const byId=new Map(rows.map(row=>[row.dataset.nodeId,row]));
  if(byId.has(id))return byId.get(id);
  for(const item of layerSelectionPath(current,id).reverse())if(byId.has(item.id))return byId.get(item.id);
  return fallback?rows[0]:null;
}
function focusVisibleLayer(root,current,id){
  if(!root||!current)return;
  const row=visibleLayerRow(root,current,id);
  if(row){setLayerTabStop(root,row);row.focus({preventScroll:true});row.scrollIntoView({block:'nearest'})}
  else $('#leftPanelLayers .layers-tools > input')?.focus({preventScroll:true});
}
function layerTreeTopBranches(current){return getChildren(current,current.rootId).filter(node=>getChildren(current,node.id).length>0)}
function changeLayerTreeView(kind){
  if(!flushLayerRename())return;
  const current=page(),root=$('#layersTree'),search=$('#leftPanelLayers .layers-tools > input');
  if(!current||!root)return;
  const id=state.selection.primaryId,collapsed=collapsedLayerNodesByPage.get(current.id)||new Set(),next=new Set(collapsed);
  if(kind==='reveal'){
    const path=layerSelectionPath(current,id);if(!path.length)return;
    for(const item of path.slice(0,-1))next.delete(item.id);
    if(search)search.value='';
  }else{
    if(normalizePaletteSearch(search?.value))return;
    if(kind==='expand')next.clear();
    else if(kind==='collapse'){
      next.delete(current.rootId);
      for(const node of layerTreeTopBranches(current))next.add(node.id);
      const otherTotal=[...collapsedLayerNodesByPage].reduce((count,[pageId,ids])=>count+(pageId===current.id?0:ids.size),0);
      if(otherTotal+next.size>MAX_ACCOUNT_COLLAPSED_LAYER_NODES){
        const status=$('#layerTreeViewStatus');if(status)status.textContent='Legfeljebb 96 összecsukott réteg menthető. Nyiss ki más ágakat előbb.';return;
      }
    }else return;
  }
  if(next.size!==collapsed.size||[...next].some(nodeId=>!collapsed.has(nodeId))){
    collapsedLayerNodesByPage.set(current.id,next);touchedLayerTreePages.add(current.id);queueAccountLayerTreeWrite(current.id);
  }
  renderLayers({focusId:id||current.rootId});
}
function setLayerTreeIsolation(enabled){
 const current=page();if(!current)return false;
 if(enabled){
  const selectedIds=state.selection.ids.filter(id=>id!==current.rootId&&getNode(current,id));
  if(!selectedIds.length){const status=$('#layerTreeViewStatus');if(status)status.textContent='Az elkülönítéshez jelölj ki legalább egy nem gyökér réteget.';return false}
  layerIsolationByPage.set(current.id,new Set(selectedIds));
 }else layerIsolationByPage.delete(current.id);
 renderLayers({focusId:state.selection.primaryId||current.rootId});
 setStatus(enabled?'A rétegfa nézete csak a kijelölt rétegeket és a szükséges hierarchiát mutatja. Az oldal és a mentett fiókbeállítások nem módosultak.':'A teljes rétegfa nézete visszaállt. Az oldal nem módosult.');
 return true;
}
function mountLayerTreeViewControls(root){
  if($('#layerTreeViewControls'))return;
  const tools=$('#leftPanelLayers .layers-tools');if(!tools)return;
  const group=document.createElement('div');group.id='layerTreeViewControls';group.className='layer-tree-view-controls';
  group.setAttribute('role','group');group.setAttribute('aria-label','Rétegfa nézete');
  for(const [id,label,kind] of [['revealSelectedLayer','Kijelölt megkeresése','reveal'],['expandAllLayers','Mind kinyit','expand'],['collapseTopLayers','Fő ágak összecsukása','collapse']]){
    const button=document.createElement('button');button.type='button';button.id=id;button.textContent=label;button.setAttribute('aria-controls',root.id);
    button.addEventListener('click',()=>changeLayerTreeView(kind));group.append(button);
  }
  const isolation=document.createElement('details');isolation.id='layerTreeIsolationControls';isolation.className='layer-tree-isolation-tools';
  const isolationSummary=document.createElement('summary');isolationSummary.textContent='Rétegek ideiglenes elkülönítése';isolation.append(isolationSummary);
  const isolationActions=document.createElement('div');isolationActions.className='layer-tree-isolation-actions';isolationActions.setAttribute('role','group');isolationActions.setAttribute('aria-label','Rétegek ideiglenes elkülönítése');
  for(const [id,label,enabled] of [['isolateSelectedLayers','Kijelöltek elkülönítése',true],['clearLayerIsolation','Teljes rétegfa visszaállítása',false]]){
    const button=document.createElement('button');button.type='button';button.id=id;button.textContent=label;button.setAttribute('aria-controls',root.id);
    button.addEventListener('click',()=>setLayerTreeIsolation(enabled));isolationActions.append(button);
  }
  isolation.append(isolationActions);group.append(isolation);
  const status=document.createElement('p');status.id='layerTreeViewStatus';status.className='element-palette-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  group.append(status);root.after(group);
}
// Bulk selection is UI state only. Explicit edits still use a single atomic
// canonical transaction; a rejected action leaves every selected node intact.
const layerSelectionActions=[['siblings','Azonos szint kijelölése'],['children','Közvetlen gyermekek'],['invert','Kijelölés megfordítása ezen a szinten'],['matches','Keresési találatok kijelölése'],['clear','Kijelölés megszüntetése']];
const layerBulkActions=[['show','Megjelenítés ezen a nézeten'],['hide','Elrejtés ezen a nézeten'],['lock','Kijelöltek zárolása'],['unlock','Kijelöltek feloldása']];
let layerMatchedIds=[];
function changeLayerSelection(kind){
  if(!prepareSelectionChange())return;
  const current=page();if(!current)return;
  const ids=layerSelectionPlan(current,state.selection,kind,layerMatchedIds);
  if(!ids.length&&!['clear','invert'].includes(kind))return;
  layerKeyboardRangeAnchorId=null;
  setSelection(state,ids,state.selection.primaryId);
  render();setStatus(ids.length?`${ids.length} réteg kijelölve.`:'A kijelölés megszűnt.');
}
function changeBulkLayers(kind){
  if(!prepareSelectionChange())return;
  const plan=planBulkLayerChange(page(),state.selection,kind,state.viewport.device);
  if(!plan.actions.length){setStatus(plan.reason);return}
  try{
    executeBatch(state,plan.actions,{label:'Kijelölt rétegek közös módosítása',atomic:true});
    render();setStatus(`${plan.actions.length} réteg módosítva — mentés szükséges.`);
  }catch(error){setStatus(error.message||'A rétegek közös módosítása nem sikerült.')}
}
function mountLayerWorkControls(root){
  if($('#layerWorkControls'))return;
  const tools=$('#layerTreeViewControls');if(!tools)return;
  const details=document.createElement('details');details.id='layerWorkControls';details.className='layer-authoring-tools';
  const summary=document.createElement('summary');summary.textContent='Csoportos kijelölés és műveletek';details.append(summary);
  const selection=document.createElement('div');selection.className='layer-authoring-actions';selection.setAttribute('role','group');selection.setAttribute('aria-label','Kijelölési műveletek');
  for(const [kind,label] of layerSelectionActions){const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.layerSelect=kind;button.setAttribute('aria-controls',root.id);button.onclick=()=>changeLayerSelection(kind);selection.append(button)}
  const bulk=document.createElement('div');bulk.className='layer-authoring-actions';bulk.setAttribute('role','group');bulk.setAttribute('aria-label','Közös rétegmódosítások');
  for(const [kind,label] of layerBulkActions){const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.layerBulk=kind;button.setAttribute('aria-controls',root.id);button.onclick=()=>changeBulkLayers(kind);bulk.append(button)}
  const status=document.createElement('p');status.id='layerWorkStatus';status.className='element-palette-status';status.setAttribute('role','status');
  details.append(selection,bulk,status);tools.after(details);
}
function syncLayerWorkControls(current,searching,matchingIds,isolationVisibleIds=null){
  layerMatchedIds=searching?[...matchingIds].filter(id=>id!==current.rootId&&(!isolationVisibleIds||isolationVisibleIds.has(id))):[];
  const primary=state.selection.primaryId,ids=state.selection.ids;
  for(const button of document.querySelectorAll('#layerWorkControls [data-layer-select]')){
    const kind=button.dataset.layerSelect,plan=layerSelectionPlan(current,state.selection,kind,layerMatchedIds);
    button.disabled=kind==='clear'?ids.length===0:kind==='invert'?!primary||!getNode(current,primary):!plan.length;
  }
  for(const button of document.querySelectorAll('#layerWorkControls [data-layer-bulk]')){
    const plan=planBulkLayerChange(current,state.selection,button.dataset.layerBulk,state.viewport.device);
    button.disabled=!plan.actions.length;button.title=plan.reason||'Egyetlen visszavonható piszkozatmódosítás';
  }
  const status=$('#layerWorkStatus');if(status)status.textContent=`${ids.length} kijelölt réteg · ${state.viewport.device==='desktop'?'Asztali':state.viewport.device==='tablet'?'Tablet':'Mobil'} nézet. A kijelölés önmagában nem módosítja az oldalt.`;
}
let textReplacePageId=null,textReplacePreview=null;
let mediaReferenceReplacement=null;
function mountMediaReferenceReplacement(){
 const host=$('#layerWorkControls');if(!host)return;
 if(mediaReferenceReplacement&&!mediaReferenceReplacement.element.isConnected){mediaReferenceReplacement.dispose();mediaReferenceReplacement=null;}
 if(!mediaReferenceReplacement){
  mediaReferenceReplacement=renderMediaReferenceReplacement({
   getDocument:()=>state&&!state.persistence.accountChanged?state.document:null,
   getAccountScope:()=>state&&!state.persistence.accountChanged?loadedEditorScopes.get(state)?.ownerUserId:null,
   getSelection:()=>state&&!state.persistence.accountChanged?state.selection.ids:[],
   onNavigate:request=>{
    if(!state||state.persistence.accountChanged||persistenceBlocked()||!prepareSelectionChange())return false;
    const owner=loadedEditorScopes.get(state)?.ownerUserId,editorState=state;
    if(!owner)return false;
    let target=resolveMediaReferenceNavigation(state.document,request);if(!target)return false;
    if(target.route?.device&&target.route.device!==state.viewport.device&&!setDevice(target.route.device))return false;
    if(state!==editorState||state.persistence.accountChanged||loadedEditorScopes.get(state)?.ownerUserId!==owner)return false;
    target=resolveMediaReferenceNavigation(state.document,request);if(!target)return false;
    resetMobileMultiSelectForPageChange();layerKeyboardRangeAnchorId=target.nodeId;
    execute(state,{type:'selection.set',payload:{ids:[target.nodeId],primaryId:target.nodeId}});
    inspectorQuery='';inspectorCategory='all';inspectorTab=target.route?.tab||'design';
    window.sanciEditor?.setInspectorTab?.(inspectorTab,{notify:false});
    if(render()===false)return false;window.sanciEditor?.openPanel?.('right');
    requestAnimationFrame(()=>{
      if(state!==editorState||state.persistence.accountChanged||loadedEditorScopes.get(state)?.ownerUserId!==owner||state.selection.primaryId!==target.nodeId||!resolveMediaReferenceNavigation(state.document,request))return;
      const result=target.route?focusMediaReferenceInspectorField(inspector,target):null;
      setStatus(result?.found?(result.exact?'Médiahasználati hely megnyitva.':'Kapcsolódó média mező megnyitva; a nézeti felülírás eltérhet.'):'A médiahasználat rétege kijelölve: '+target.layerLabel);
    });return true;
   },
   onApply:payload=>{
    if(!state||persistenceBlocked()||state.persistence.saving||!prepareSelectionChange())return false;
    const saved=command('media.references.replace',payload);
    if(saved){setStatus('Médiaforrások cserélve a piszkozatban — mentés szükséges.');return true;}
    return false;
   }
  });
  host.append(mediaReferenceReplacement.element);
 }
 mediaReferenceReplacement.refresh();
}

function mountTextReplace(){
  if($('#pageTextReplace'))return;
  const host=$('#layerWorkControls');if(!host)return;
  const details=document.createElement('details');details.id='pageTextReplace';details.className='layer-authoring-tools';
  const summary=document.createElement('summary');summary.textContent='Szöveg keresése és cseréje';details.append(summary);
  const form=document.createElement('form');form.className='page-text-replace-form';
  const field=(id,label,maxLength)=>{const wrap=document.createElement('label');wrap.textContent=label;const input=document.createElement('input');input.type='text';input.id=id;input.maxLength=maxLength;wrap.append(input);form.append(wrap);return input};
  const search=field('pageTextSearch','Keresett szöveg',TEXT_REPLACE_LIMITS.searchLength);
  const replacement=field('pageTextReplacement','Csere erre (üresen törli a találatot)',TEXT_REPLACE_LIMITS.replacementLength);
  const scopeLabel=document.createElement('label');scopeLabel.textContent='Hatókör';const scope=document.createElement('select');scope.id='pageTextScope';
  for(const [value,label] of [['page','Aktuális oldal'],['selection','Kijelölt rétegek és gyermekeik']]){const opt=document.createElement('option');opt.value=value;opt.textContent=label;scope.append(opt)}scopeLabel.append(scope);form.append(scopeLabel);
  const targetLabel=document.createElement('label');targetLabel.textContent='Keresés helye';const target=document.createElement('select');target.id='pageTextTarget';
  for(const [value,label] of [['content','Elemek szöveges tartalma'],['names','Rétegek neve (tartalmi szerepű nevek védve)']]){const opt=document.createElement('option');opt.value=value;opt.textContent=label;target.append(opt)}targetLabel.append(target);form.append(targetLabel);
  const caseLabel=document.createElement('label');caseLabel.className='page-text-case';const caseInput=document.createElement('input');caseInput.type='checkbox';caseInput.id='pageTextCase';caseLabel.append(caseInput,document.createTextNode('Kis- és nagybetűk megkülönböztetése'));form.append(caseLabel);
  const wordLabel=document.createElement('label');wordLabel.className='page-text-case';const wordInput=document.createElement('input');wordInput.type='checkbox';wordInput.id='pageTextWholeWord';wordLabel.append(wordInput,document.createTextNode('Csak teljes szavak'));form.append(wordLabel);
  const note=document.createElement('small');note.textContent='Tartalom módban a támogatott statikus szövegmezőket keresi, rétegnév módban csak a nem gyökér rétegek nevét; a publikus tartalomhoz vagy natív megjelenéshez kötődő nevek kimaradnak. A teljes szavas keresés a magyar ékezeteket, számokat és aláhúzást is figyelembe veszi. Rich Textben nem cserél több formázott szövegrészen át. Linkcél, médiaforrás, kód és dinamikus adat nem módosul. Előnézet szükséges.';form.append(note);
  const actions=document.createElement('div');actions.className='layer-authoring-actions';
  const preview=document.createElement('button');preview.type='submit';preview.textContent='Csere előnézete';
  const apply=document.createElement('button');apply.type='button';apply.id='pageTextApply';apply.textContent='Jóváhagyott cserék alkalmazása';apply.disabled=true;
  actions.append(preview,apply);form.append(actions);
  const status=document.createElement('p');status.id='pageTextReplaceStatus';status.className='element-palette-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const results=document.createElement('ol');results.id='pageTextReplaceResults';results.className='page-text-results';form.append(status,results);
  function invalidate(){textReplacePreview=null;apply.disabled=true;results.replaceChildren();status.textContent='Készíts új előnézetet a cseréhez.'}
  function plan(){return planPageTextReplace(page(),{search:search.value,replacement:replacement.value,caseSensitive:caseInput.checked,wholeWord:wordInput.checked,target:target.value,selectionIds:scope.value==='selection'?[...state.selection.ids]:null})}
  function signature(value){return JSON.stringify([page()?.id,search.value,replacement.value,caseInput.checked,wordInput.checked,target.value,scope.value,scope.value==='selection'?state.selection.ids:[],value.actions,value.results])}
  function showPlan(value,changed=false){
    results.replaceChildren();
    for(const result of value.results.slice(0,40)){
      const li=document.createElement('li'),title=document.createElement('strong'),sample=document.createElement('small');
      title.textContent=`${result.name} · ${result.count} találat`;sample.textContent=result.status==='ready'?`${result.before} → ${result.after}`:`${result.before} · ${result.reason||'Változatlan'}`;li.append(title,sample);
      if(result.fields?.length){
        for(const field of result.fields.slice(0,12)){
          const detail=document.createElement('small');detail.textContent=`${field.label} · ${field.count}: ${field.before}${result.status==='ready'?' → '+field.after:''}`;li.append(detail);
        }
        if(result.fields.length>12){const more=document.createElement('small');more.textContent=`+ ${result.fields.length-12} további mező`;li.append(more);}
      }
      results.append(li);
    }
    textReplacePreview=signature(value);apply.disabled=!value.actions.length;
    status.textContent=`${changed?'Az oldal vagy kijelölés megváltozott; ellenőrizd az új előnézetet. ':''}${value.matchCount} találat · ${value.changedNodeCount} módosítható réteg · ${value.blockedCount} kihagyott találat.${value.results.length>40?' Az első 40 réteg előnézete látható.':''}`;
  }
  form.addEventListener('input',invalidate);
  form.onsubmit=event=>{event.preventDefault();if(!prepareSelectionChange())return;try{showPlan(plan())}catch(error){invalidate();status.textContent=error.message||'Az előnézet nem készíthető el.'}};
  apply.onclick=()=>{
    if(!textReplacePreview||!prepareSelectionChange())return;
    try{
      const value=plan();if(signature(value)!==textReplacePreview){showPlan(value,true);return}
      if(!value.actions.length)return;
      executeBatch(state,value.actions,{label:'Oldalszöveg keresése és cseréje',atomic:true});
      invalidate();status.textContent=`${value.changeCount} csere ${value.changedNodeCount} rétegen — mentés szükséges.`;
      render();setStatus(status.textContent);
    }catch(error){invalidate();status.textContent=error.message||'A szövegcsere nem sikerült.'}
  };
  details.append(form);host.after(details);
}
function syncTextReplacePage(current){
  if(textReplacePageId===current.id)return;
  textReplacePageId=current.id;textReplacePreview=null;
  for(const id of ['pageTextSearch','pageTextReplacement']){const field=$('#'+id);if(field)field.value=''}
  const scope=$('#pageTextScope');if(scope)scope.value='page';
  const target=$('#pageTextTarget');if(target)target.value='content';
  for(const id of ['pageTextCase','pageTextWholeWord']){const check=$('#'+id);if(check)check.checked=false;}
  const apply=$('#pageTextApply');if(apply)apply.disabled=true;
  $('#pageTextReplaceResults')?.replaceChildren();const status=$('#pageTextReplaceStatus');if(status)status.textContent='';
}
let recentLayerOwnerState=null,recentLayerPageId=null,recentLayerIds=[],recentLayerSuppressedSelection=null;
function resetRecentLayerSelection(){recentLayerOwnerState=null;recentLayerPageId=null;recentLayerIds=[];recentLayerSuppressedSelection=null;$('#recentLayerSelectionHost')?.remove()}
function syncRecentLayerSelection(current,allowed){
 if(!current||!state||state.persistence?.accountChanged){resetRecentLayerSelection();return}
 if(recentLayerOwnerState!==state||recentLayerPageId!==current.id){resetRecentLayerSelection();recentLayerOwnerState=state;recentLayerPageId=current.id}
 const selection=state.selection;
 if(selection.primaryId!==recentLayerSuppressedSelection)recentLayerSuppressedSelection=null;
 recentLayerIds=recentLayerSelection(current,recentLayerIds,recentLayerSuppressedSelection?null:selection,selectionBreadcrumbModel);
 let host=$('#recentLayerSelectionHost');
 if(!host){const anchor=$('#layerTreeViewControls');if(!anchor)return;host=document.createElement('div');host.id='recentLayerSelectionHost';anchor.after(host)}
 renderRecentLayerSelection(host,current,recentLayerIds,{allowed,pathModel:selectionBreadcrumbModel,selected:selection.ids.length===1?selection.primaryId:null,onSelect:id=>{
  if(state!==recentLayerOwnerState||page()?.id!==recentLayerPageId||state.persistence?.accountChanged||!recentLayerIds.includes(id)||(allowed&&!allowed.has(id))||!prepareSelectionChange())return;
  if(command('selection.set',{ids:[id],primaryId:id}))canvas.querySelector('.node[data-node-id="'+CSS.escape(id)+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
 },onClear:()=>{recentLayerIds=[];recentLayerSuppressedSelection=state.selection.primaryId;syncRecentLayerSelection(current,allowed)}});
}
function renderLayers({focusId=null}={}){
  if(!flushLayerRename())return;
  $('#leftPanelLayers')?.querySelector('[data-validation-kind="publication"][data-recovery-kind="unsupported-node"]')?.remove();
  const root=$('#layersTree');
  const current=page();
  const referenceButton=$('#showLayerReferences'),selectedIds=state?.selection?.ids||[];
  if(referenceButton)referenceButton.disabled=selectedIds.length!==1||!current||!current.nodes?.[selectedIds[0]];
  if(!root||!current){mediaReferenceReplacement?.dispose();mediaReferenceReplacement=null;return;}
  if(layerPointerDrag.nodeId!==null){layerPointerDrag.handle?.closest('.layer-row')?.classList.remove('dragging');layerPointerDrag={active:false,nodeId:null,pointerId:null,startX:0,startY:0,handle:null,overId:null,placement:null};paintLayerDrop(null,null)}
  if(hierarchyDrag.nodeId)clearHierarchyDrag();
  if(mobileHierarchyDrag.nodeId)clearMobileHierarchyDrag();
  if(layerVirtualState?.root===root&&layerVirtualState.frame)cancelAnimationFrame(layerVirtualState.frame);
  const searchInput=$('#leftPanelLayers .layers-tools > input');
  if(searchInput&&!searchInput.dataset.layerSearchReady){
    searchInput.dataset.layerSearchReady='true';
    searchInput.type='search';
    searchInput.setAttribute('aria-label','Réteg keresése név, típus vagy tartalom alapján');
    searchInput.setAttribute('aria-controls',root.id);
    const searchStatus=document.createElement('p');
    searchStatus.id='layerSearchStatus';searchStatus.className='element-palette-status';
    searchStatus.setAttribute('role','status');searchStatus.setAttribute('aria-live','polite');
    searchStatus.hidden=true;searchInput.after(searchStatus);
    const clearSearch=()=>{
      searchInput.value='';
      renderLayers();
      const selected=layerVirtualState?.root===root?layerVirtualState.mount(state.selection.primaryId,{scroll:true}):null;
      if(selected)setLayerTabStop(root,selected);
    };
    searchInput.addEventListener('input',()=>{
      renderLayers();
      if(!normalizePaletteSearch(searchInput.value)){
        const selected=layerVirtualState?.root===root?layerVirtualState.mount(state.selection.primaryId,{scroll:true}):null;
        if(selected)setLayerTabStop(root,selected);
      }
    });
    searchInput.addEventListener('keydown',event=>{if(event.key==='Escape'&&searchInput.value){event.preventDefault();event.stopPropagation();clearSearch()}});
  }
  const query=normalizePaletteSearch(searchInput?.value),searching=Boolean(query);
  const matchingIds=new Set(),visibleIds=new Set();
  if(searching){
    for(const node of Object.values(current.nodes)){
      if(!matchesLayerSearch(node,query))continue;
      matchingIds.add(node.id);
      let cursor=node;
      while(cursor&&!visibleIds.has(cursor.id)){
        visibleIds.add(cursor.id);
        cursor=cursor.parentId?getNode(current,cursor.parentId):null;
      }
    }
  }
  let isolationVisibleIds=null;
  const isolationIds=layerIsolationByPage.get(current.id);
  if(isolationIds?.size){
    for(const id of [...isolationIds])if(id===current.rootId||!getNode(current,id))isolationIds.delete(id);
    if(isolationIds.size)isolationVisibleIds=layerIsolationScope(current,isolationIds);else layerIsolationByPage.delete(current.id);
  }
  const displayedMatchCount=isolationVisibleIds?[...matchingIds].filter(id=>isolationVisibleIds.has(id)).length:matchingIds.size;
  const searchStatus=$('#layerSearchStatus');
  if(searchStatus){searchStatus.hidden=!searching;searchStatus.textContent=searching?(displayedMatchCount?`${displayedMatchCount} találat — a szülőrétegekkel együtt.`:'Nincs egyező réteg.'):''}
  const childrenFor=id=>getChildren(current,id).filter(child=>(!searching||visibleIds.has(child.id))&&(!isolationVisibleIds||isolationVisibleIds.has(child.id)));
  mountLayerTreeViewControls(root);mountLayerWorkControls(root);syncRecentLayerSelection(current,isolationVisibleIds);mountTextReplace();syncTextReplacePage(current);mountMediaReferenceReplacement();mountLayerReferenceUsages();
  const oldActive=root.dataset.pageId===current.id&&root.contains(document.activeElement)?document.activeElement:null;
  const oldId=oldActive?.dataset.nodeId;
  const oldControl=['layer-rename','layer-visibility-toggle','layer-lock-toggle','layer-duplicate'].find(name=>oldActive?.classList.contains(name));
  if(layerVirtualState?.root===root&&layerVirtualState.onScroll)root.removeEventListener('scroll',layerVirtualState.onScroll);
  if(layerVirtualState?.root===root&&layerVirtualState.onResize)window.removeEventListener('resize',layerVirtualState.onResize);
  const previousScrollTop=root.dataset.pageId===current.id?root.scrollTop:0;
  root.replaceChildren();root.dataset.pageId=current.id;root.classList.add('layers-tree-virtual');
  const collapsedLayerNodes=collapsedLayerNodesByPage.get(current.id)||new Set();
  collapsedLayerNodesByPage.set(current.id,collapsedLayerNodes);
  let pruned=false;
  for(const nodeId of [...collapsedLayerNodes])if(!getNode(current,nodeId)||getChildren(current,nodeId).length===0){collapsedLayerNodes.delete(nodeId);pruned=true}
  if(pruned&&paletteFavoritesUserId&&accountWorkspaceReady){touchedLayerTreePages.add(current.id);queueAccountLayerTreeWrite()}
  const visibleDescriptors=[];
  const collectVisible=(id,depth=0,siblingIndex=0,siblingCount=1)=>{
    const node=getNode(current,id);if(!node)return;
    const children=childrenFor(id),collapsed=children.length>0&&!searching&&collapsedLayerNodes.has(id);
    visibleDescriptors.push({id,depth,siblingIndex,siblingCount});
    if(!collapsed)children.forEach((child,index)=>collectVisible(child.id,depth+1,index,children.length));
  };
  if((!searching||visibleIds.has(current.rootId))&&(!isolationVisibleIds||isolationVisibleIds.has(current.rootId)))collectVisible(current.rootId,0,0,1);
  const walk=(id,depth=0,siblingIndex=0,siblingCount=1)=>{
    const node=getNode(current,id);
    if(!node)return;
    const locked=isNodeEffectivelyLocked(current,node);
    const inheritedLock=isLockedParent(current,node);
    const entry=document.createElement('div');
    entry.className='layer-entry';
    entry.dataset.nodeId=id;
    entry.dataset.parentId=node.parentId||'';
    entry.setAttribute('role','none');
    const row=document.createElement('button');
    row.type='button';
    row.dataset.nodeId=id;
    row.draggable=node.id!==current.rootId&&!locked;
    row.className=`layer-row ${state.selection.primaryId===id?'active':''} ${locked?'locked':''} ${inheritedLock?'locked-ancestor':''}`;
    row.tabIndex=-1;
    row.addEventListener('focus',()=>{if(!row.closest('.layer-children[hidden]'))setLayerTabStop(root,row)});
    row.setAttribute('role','treeitem');
    row.setAttribute('aria-level',String(depth+1));
    row.setAttribute('aria-posinset',String(siblingIndex+1));
    row.setAttribute('aria-setsize',String(siblingCount));
    row.setAttribute('aria-selected',String(state.selection.ids.includes(id)));
    row.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight Home End Shift+ArrowUp Shift+ArrowDown Control+Space Meta+Space Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight Delete Backspace');
    row.setAttribute('aria-description','Fel/le: rétegnavigáció; Home/End: első/utolsó látható réteg; balra: összecsukás vagy szülő; jobbra: kinyitás vagy első gyermek; Shift+fel/le: tartomány kijelölése; Ctrl vagy Command+Space: többes kijelölés; Alt+fel/le: egy kijelölt réteg átrendezése; Alt+balra/jobbra: kijjebb/beljebb helyezés; Delete vagy Backspace: kijelölt elemek törlése; F2: átnevezés. A gyökér és a zárolt elemek nem mozgathatók vagy törölhetők.');
    row.style.paddingLeft=`${8+depth*14}px`;
    const children=childrenFor(id);
    const collapsed=children.length>0&&!searching&&collapsedLayerNodes.has(id);
    row.innerHTML=`<span class="layer-caret" aria-hidden="true">${children.length?(collapsed?'▸':'▾'):'·'}</span><strong>${escapeHtml(node.name||node.type)}</strong><small>${escapeHtml(node.type)}</small><span class="layer-drag-handle" aria-hidden="true">⠿</span>${locked?`<span class="layer-lock" title="${node.locked?'Zárolt elem':'Zárolt tároló része'}" aria-label="${node.locked?'Zárolt elem':'Zárolt tároló része'}">🔐</span>`:''}`;
    if(children.length)row.setAttribute('aria-expanded',String(!collapsed));
    row.addEventListener('keydown',event=>{
      if(event.key==='F2'&&node.id!==current.rootId&&!locked){event.preventDefault();event.stopPropagation();beginLayerRename(id)}
      if(event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)){
        event.preventDefault();event.stopPropagation();
        if(state.selection.ids.length!==1||state.selection.primaryId!==id){setStatus('Réteg-átrendezéshez pontosan egy elemet jelölj ki.');return}
        const moved=moveSelectedLayer({ArrowUp:'up',ArrowDown:'down',ArrowLeft:'outdent',ArrowRight:'indent'}[event.key],{restoreFocus:true});
        if(!moved)setStatus(locked||node.id===current.rootId?'A gyökér vagy zárolt réteg nem rendezhető át.':'Nincs átrendezhető réteg ebbe az irányba.');
        return;
      }
      if(!event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&['ArrowLeft','ArrowRight'].includes(event.key)){
        event.preventDefault();event.stopPropagation();
        const collapsedNow=!searching&&collapsedLayerNodes.has(id);
        if(event.key==='ArrowLeft'){
          if(!searching&&children.length&&!collapsedNow){toggleLayerCollapsed(id);return}
          if(node.parentId)selectNodeInteraction(node.parentId,event,{focusLayerRow:true});
          return;
        }
        if(!searching&&children.length&&collapsedNow){toggleLayerCollapsed(id);return}
        const firstChild=children[0];if(firstChild)selectNodeInteraction(firstChild.id,event,{focusLayerRow:true});
        return;
      }
      const modifier=event.ctrlKey||event.metaKey;
      if(modifier&&!event.altKey&&event.shiftKey===false&&(event.key===' '||event.code==='Space')){
        event.preventDefault();event.stopPropagation();
        if(node.id===current.rootId)return;
        if(!selectNodeInteraction(id,event,{keyboardAnchorId:layerKeyboardRangeAnchorId||state.selection.primaryId||id}))return;
        const target=layerVirtualState?.root===root?layerVirtualState.mount(id,{scroll:true}):root.querySelector(`.layer-row[data-node-id="${CSS.escape(id)}"]`);
        if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'})}
        return;
      }
      if(event.altKey||modifier||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
      const rows=layerVirtualState?.root===root?layerVirtualState.descriptors:visibleLayerRows(root),index=layerVirtualState?.root===root?layerVirtualState.indexById.get(id):rows.findIndex(candidate=>candidate===row);
      if(index<0||rows.length===0)return;
      const nextIndex=event.key==='Home'?0:event.key==='End'?rows.length-1:index+(event.key==='ArrowDown'?1:-1);
      event.preventDefault();event.stopPropagation();
      const bounded=Math.max(0,Math.min(rows.length-1,nextIndex)),targetId=layerVirtualState?.root===root?rows[bounded]?.id:rows[bounded]?.dataset.nodeId;
      if(!targetId||targetId===id)return;
      const anchorId=event.shiftKey?(layerKeyboardRangeAnchorId||state.selection.primaryId||id):null;
      if(!selectNodeInteraction(targetId,event,{anchorId,focusLayerRow:true}))return;
      if(state.selection.primaryId!==targetId)return;
      const target=layerVirtualState?.root===root?layerVirtualState.mount(targetId,{scroll:true}):root.querySelector(`.layer-row[data-node-id="${CSS.escape(targetId)}"]`);
      const restoreFocus=()=>{
        if(state.selection.primaryId!==targetId||!root.isConnected)return;
        const mounted=layerVirtualState?.root===root?layerVirtualState.mount(targetId,{scroll:true}):root.querySelector(`.layer-row[data-node-id="${CSS.escape(targetId)}"]`);
        if(mounted){setLayerTabStop(root,mounted);mounted.focus({preventScroll:true});mounted.scrollIntoView({block:'nearest'})}
      };
      if(target){setLayerTabStop(root,target);target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});requestAnimationFrame(restoreFocus)}
    });
    const handle=row.querySelector('.layer-drag-handle');
    row.ondragstart=event=>handleLayerDragStart(id,event,row);
    row.ondragover=event=>handleLayerDragOver(id,event,row);
    row.ondragleave=event=>{if(hierarchyDrag.overId!==id||event.relatedTarget instanceof Node&&row.contains(event.relatedTarget))return;hierarchyDrag.overId=null;paintLayerDrop(null,null)};
    row.ondrop=event=>handleLayerDrop(id,event,row);
    row.ondragend=()=>clearHierarchyDrag();
    handle?.addEventListener('pointerdown',event=>startLayerPointerDrag(id,event,handle));
    handle?.addEventListener('pointermove',moveLayerPointerDrag);
    handle?.addEventListener('pointerup',event=>finishLayerPointerDrag(event));
    handle?.addEventListener('pointercancel',event=>finishLayerPointerDrag(event,true));
    handle?.addEventListener('pointerdown',event=>handleMobileLayerDragStart(id,event,handle));
    handle?.addEventListener('pointermove',event=>handleMobileLayerDragMove(event));
    handle?.addEventListener('pointerup',event=>handleMobileLayerDragEnd(event));
    handle?.addEventListener('pointercancel',event=>{if(event.pointerId===mobileHierarchyDrag.pointerId)clearMobileHierarchyDrag()});
    row.onpointerdown=event=>{if(event.pointerType==='touch'){event.stopPropagation();handleMobilePointerDown(id,event)}};
    row.onpointermove=event=>{if(event.pointerType==='touch')handleMobilePointerMove(event)};
    row.onpointerup=event=>{if(event.pointerType==='touch'){event.stopPropagation();handleMobilePointerUp(id,event)}};
    row.onpointercancel=event=>{if(event.pointerType==='touch')handleMobilePointerCancel(event)};
    row.onclick=event=>{event.stopPropagation();if(mobileTouch.active&&mobileTouch.suppressClick){mobileTouch.suppressClick=false;return}if(!searching&&event.target?.closest('.layer-caret')&&children.length){if(selectNodeInteraction(id,event))toggleLayerCollapsed(id);return}selectNodeInteraction(id,event,{focusLayerRow:true})};
    entry.append(row);
    if(node.id!==current.rootId){
      const rename=document.createElement('button');
      rename.type='button';
      rename.className='layer-rename';
      rename.dataset.nodeId=id;
      rename.textContent='✎';
      rename.setAttribute('aria-label',`Réteg átnevezése: ${node.name||node.type}`);
      rename.title=locked?(inheritedLock?'A zárolt tároló része; a szülő feloldása után nevezhető át':'A zárolt elem nem nevezhető át'):'Réteg átnevezése';
      rename.disabled=locked;
      rename.onclick=event=>{event.preventDefault();event.stopPropagation();beginLayerRename(id)};
      entry.append(rename);
      const visible=isVisibleOnDevice(node,state.viewport.device);
      const toggle=document.createElement('button');
      toggle.type='button';
      toggle.className='layer-visibility-toggle';
      toggle.dataset.nodeId=id;
      toggle.dataset.device=state.viewport.device;
      toggle.setAttribute('aria-pressed',String(visible));
      toggle.setAttribute('aria-label',`${visible?'Elrejtés':'Megjelenítés'}: ${node.name||node.type} (${state.viewport.device})`);
      toggle.title=`${visible?'Elrejtés':'Megjelenítés'} ezen az eszközön: ${state.viewport.device}`;
      toggle.textContent=visible?'◉':'○';
      toggle.disabled=locked;
      toggle.onclick=event=>{
        event.preventDefault();event.stopPropagation();
        if(command('element.visibility.set',{nodeId:id,device:state.viewport.device,visible:!visible})){renderCanvas();renderLayers();setStatus(persistenceStatus());syncPublishControls()}
      };
      entry.append(toggle);
      const lockToggle=document.createElement('button');
      lockToggle.type='button';
      lockToggle.className='layer-lock-toggle';
      lockToggle.dataset.nodeId=id;
      lockToggle.setAttribute('aria-label',`Réteg zárolása: ${node.name||node.type}`);
      lockToggle.setAttribute('aria-pressed',String(Boolean(node.locked)));
      lockToggle.textContent=node.locked?'🔒':'🔓';
      lockToggle.disabled=inheritedLock;
      lockToggle.title=inheritedLock?'A zárolt tároló része; először a szülő zárolását oldd fel':node.locked?'Réteg zárolásának feloldása':'Réteg zárolása';
      if(inheritedLock)lockToggle.setAttribute('aria-description',lockToggle.title);
      lockToggle.onclick=event=>{
        event.preventDefault();event.stopPropagation();
        if(lockToggle.disabled||!flushLayerRename()||!commitActiveInspectorControl()||flushRichTextDraft?.()===false)return;
        const activePage=page(),target=activePage&&getNode(activePage,id);
        if(!target||target.id===activePage.rootId||isLockedParent(activePage,target))return;
        const nextLocked=!target.locked;
        if(command('element.lock.set',{nodeId:id,locked:nextLocked})){
          setStatus(nextLocked?'Réteg zárolva — mentés szükséges.':'Réteg feloldva — mentés szükséges.');
          root.querySelector(`.layer-lock-toggle[data-node-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
        }
      };
      entry.append(lockToggle);
      const duplicate=document.createElement('button');
      duplicate.type='button';
      duplicate.className='layer-duplicate';
      duplicate.dataset.nodeId=id;
      duplicate.textContent='⧉';
      duplicate.setAttribute('aria-label',`Réteg másolása: ${node.name||node.type}`);
      duplicate.title=locked?(inheritedLock?'A zárolt tároló része; a szülő feloldása után másolható':'A zárolt elem nem másolható'):'Réteg és teljes al-fája másolása a piszkozatba';
      if(!locked&&containsLockedNode(current,id))duplicate.title='A réteg zárolt leszármazottat tartalmaz; előbb oldd fel.';
      duplicate.disabled=locked||containsLockedNode(current,id);
      duplicate.onclick=event=>{event.preventDefault();event.stopPropagation();if(!duplicate.disabled)duplicateLayer(id)};
      entry.append(duplicate);
    }
    return entry;
  };
  const virtualContent=document.createElement('div');virtualContent.className='layer-virtual-content';virtualContent.setAttribute('role','presentation');
  let viewportMax=Math.min(LAYER_VIRTUAL_VIEWPORT_MAX,Math.max(160,Math.floor(window.innerHeight*.58)));
  root.style.height=`${Math.min(visibleDescriptors.length*LAYER_VIRTUAL_ROW_HEIGHT,viewportMax)}px`;
  root.replaceChildren(virtualContent);
  const indexById=new Map(visibleDescriptors.map((item,index)=>[item.id,index]));
  const renderWindow=(forcedIndex=null)=>{
    const activeNodeId=document.activeElement?.dataset?.nodeId,activeClass=document.activeElement?.classList?.contains('layer-row')?'layer-row':
      ['layer-rename','layer-visibility-toggle','layer-lock-toggle','layer-duplicate'].find(name=>document.activeElement?.classList?.contains(name));
    const count=visibleDescriptors.length,visibleCount=Math.max(1,Math.ceil((root.clientHeight||viewportMax)/LAYER_VIRTUAL_ROW_HEIGHT));
    if(forcedIndex!==null){const maxScroll=Math.max(0,count*LAYER_VIRTUAL_ROW_HEIGHT-(root.clientHeight||viewportMax));root.scrollTop=Math.max(0,Math.min(maxScroll,forcedIndex*LAYER_VIRTUAL_ROW_HEIGHT-(root.clientHeight||viewportMax)/2));}
    const first=count<=LAYER_VIRTUALIZE_AFTER?0:Math.max(0,Math.floor(root.scrollTop/LAYER_VIRTUAL_ROW_HEIGHT)-LAYER_VIRTUAL_OVERSCAN);
    const last=count<=LAYER_VIRTUALIZE_AFTER?count:Math.min(count,first+visibleCount+LAYER_VIRTUAL_OVERSCAN*2);
    virtualContent.style.height=`${count*LAYER_VIRTUAL_ROW_HEIGHT}px`;
    const mountedIndexes=Array.from({length:Math.max(0,last-first)},(_,offset)=>first+offset);
    if(activeNodeId&&activeClass&&indexById.has(activeNodeId)){
      const focusedIndex=indexById.get(activeNodeId);
      if(focusedIndex<first||focusedIndex>=last)mountedIndexes.push(focusedIndex);
    }
    const draggingId=[layerPointerDrag.nodeId,hierarchyDrag.nodeId,mobileHierarchyDrag.nodeId].find(id=>id!==null&&id!==undefined);
    if(draggingId&&indexById.has(draggingId))mountedIndexes.push(indexById.get(draggingId));
    mountedIndexes.sort((a,b)=>a-b);
    const wanted=new Set(mountedIndexes),existing=new Map();
    for(const entry of [...virtualContent.children]){
      const index=Number(entry.dataset.virtualIndex);
      if(wanted.has(index))existing.set(index,entry);else entry.remove();
    }
    for(const index of mountedIndexes){
      let entry=existing.get(index);
      if(!entry){const item=visibleDescriptors[index];entry=walk(item.id,item.depth,item.siblingIndex,item.siblingCount);entry.dataset.virtualIndex=String(index);}
      entry.style.top=`${index*LAYER_VIRTUAL_ROW_HEIGHT}px`;entry.style.height=`${LAYER_VIRTUAL_ROW_HEIGHT}px`;
      const next=[...virtualContent.children].find(candidate=>Number(candidate.dataset.virtualIndex)>index);
      if(next&&entry.nextSibling!==next)virtualContent.insertBefore(entry,next);
      else if(!next&&virtualContent.lastElementChild!==entry)virtualContent.append(entry);
    }
    if(activeNodeId&&activeClass){const active=virtualContent.querySelector(`.${activeClass}[data-node-id="${CSS.escape(activeNodeId)}"]`);if(active&&active!==document.activeElement)active.focus({preventScroll:true})}
  };
  const onScroll=()=>{if(layerVirtualState?.root!==root)return;if(layerVirtualState.frame)return;layerVirtualState.frame=requestAnimationFrame(()=>{if(layerVirtualState?.root!==root)return;layerVirtualState.frame=0;renderWindow()})};
  const onResize=()=>{if(layerVirtualState?.root!==root||layerVirtualState.frame)return;layerVirtualState.frame=requestAnimationFrame(()=>{if(layerVirtualState?.root!==root)return;layerVirtualState.frame=0;viewportMax=Math.min(LAYER_VIRTUAL_VIEWPORT_MAX,Math.max(160,Math.floor(window.innerHeight*.58)));root.style.height=`${Math.min(visibleDescriptors.length*LAYER_VIRTUAL_ROW_HEIGHT,viewportMax)}px`;renderWindow()})};
  layerVirtualState={root,current,descriptors:visibleDescriptors,indexById,renderWindow,onScroll,onResize,frame:0,mount(id,{scroll=false}={}){const index=indexById.get(id);if(index===undefined)return null;if(scroll)renderWindow(index);else renderWindow();return root.querySelector(`.layer-row[data-node-id="${CSS.escape(id)}"]`)}};
  root.scrollTop=previousScrollTop;renderWindow();root.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onResize,{passive:true});
  const rows=visibleLayerRows(root),primaryId=state.selection.primaryId,selected=rows.find(row=>row.dataset.nodeId===primaryId);
  const preferred=focusId||oldId;
  const tabStop=preferred?visibleLayerRow(root,current,preferred,{rows}):selected||
    (searching?rows.find(row=>matchingIds.has(row.dataset.nodeId)):visibleLayerRow(root,current,primaryId,{rows}))||rows[0];
  setLayerTabStop(root,tabStop);
  if(focusId||oldId){
    const control=!focusId&&oldControl&&tabStop?.dataset.nodeId===oldId?tabStop.parentElement.querySelector(`.${oldControl}`):null;
    if(control&&!control.disabled)control.focus({preventScroll:true});
    else if(tabStop){tabStop.focus({preventScroll:true});tabStop.scrollIntoView({block:'nearest'})}
    else searchInput?.focus({preventScroll:true});
  }
  const reveal=$('#revealSelectedLayer'),expand=$('#expandAllLayers'),collapse=$('#collapseTopLayers'),viewStatus=$('#layerTreeViewStatus');
  const isolate=$('#isolateSelectedLayers'),clearIsolation=$('#clearLayerIsolation');
  if(reveal)reveal.disabled=!primaryId||!getNode(current,primaryId);
  if(isolate)isolate.disabled=!state.selection.ids.some(id=>id!==current.rootId&&getNode(current,id));
  if(clearIsolation)clearIsolation.disabled=!isolationVisibleIds;
  if(expand)expand.disabled=searching||collapsedLayerNodes.size===0;
  if(collapse)collapse.disabled=searching||(!collapsedLayerNodes.has(current.rootId)&&layerTreeTopBranches(current).every(node=>collapsedLayerNodes.has(node.id)));
  const primaryVisible=Boolean(primaryId&&layerVirtualState?.root===root&&layerVirtualState.indexById.has(primaryId));
  if(viewStatus)viewStatus.textContent=isolationVisibleIds?'Csak a kijelöltek, leszármazottaik és szülőútvonaluk látható. Ez a nézet ideiglenes és nem mentődik.':primaryId&&!primaryVisible?'A kijelölt réteg rejtve van a rétegfában.':'';
  syncLayerWorkControls(current,searching,matchingIds,isolationVisibleIds);
}
function toggleLayerCollapsed(nodeId){
  const current=page(),node=current&&getNode(current,nodeId),children=current&&node?getChildren(current,nodeId):[];
  if(!current||!node||children.length===0)return false;
  let collapsed=collapsedLayerNodesByPage.get(current.id);if(!collapsed){collapsed=new Set();collapsedLayerNodesByPage.set(current.id,collapsed)}
  if(collapsed.has(nodeId))collapsed.delete(nodeId);else{
   const total=[...collapsedLayerNodesByPage.values()].reduce((count,ids)=>count+ids.size,0);
   if(total>=MAX_ACCOUNT_COLLAPSED_LAYER_NODES){const status=$('#layerTreeViewStatus');if(status)status.textContent='Legfeljebb 96 összecsukott réteg menthető a fiókbeállítások között; nyiss ki egy másik réteget előbb.';return false}
   collapsed.add(nodeId);
  }
  touchedLayerTreePages.add(current.id);
  queueAccountLayerTreeWrite(current.id);
  renderLayers({focusId:nodeId});return true;
}
function syncPublishControls(){
 const current=page(),meta=current&&pages.find(x=>x.id===current.id),published=Boolean(meta?.isPublished);
 const dirty=Boolean(state?.persistence?.dirty||pendingLayerRename?.dirty?.()),busy=Boolean(state?.persistence?.saving),frozen=state?.persistence?.authoredFrozen===true,blocked=Boolean(state?.persistence?.conflict||state?.persistence?.recovery||state?.persistence?.accountChanged);
 document.querySelector('.editor-app')?.classList.toggle('authored-breakpoints-frozen',frozen);
 const draftAhead=published&&(Boolean(meta?.hasUnpublishedChanges)||Number(meta?.publishedRevisionVersion??0)<Number(meta?.revision??0));
 const route=sanciPageRoute(current,state?.document?.siteId),shell=isSanciSiteShell(current,state?.document?.siteId);
 const publishLabel=published?(dirty||draftAhead?'Újrapublikálás':'Publikálva'):'Publikálás';
 for(const id of ['publish','mobilePublish']){const button=$('#'+id);if(button){button.textContent=publishLabel;button.title=route?'Publikus útvonal: '+route.path:shell?'Globális SANCI-fejléc és lábléc':'Publikálás';button.disabled=!current||busy||blocked||frozen||(!dirty&&!draftAhead&&published);button.setAttribute?.('aria-busy',String(busy))}}
 for(const id of ['unpublish','mobileUnpublish']){const button=$('#'+id);if(button){button.hidden=!published;button.disabled=!published||busy||blocked}}
 const saveButton=$('#save');if(saveButton){saveButton.disabled=!current||busy||blocked||frozen;saveButton.setAttribute?.('aria-busy',String(busy))}
 const select=$('#pageSelect');if(select)select.disabled=busy||Boolean(state?.persistence?.accountChanged);
 for(const id of ['retrySaveRecovery','reloadConflictPage','exportConflictDraft']){const button=$('#'+id);if(button)button.disabled=busy}
 const conflictCopy=$('#saveConflictDraftCopy');if(conflictCopy){conflictCopy.hidden=!state?.persistence?.conflict||!loadedEditorScopes.get(state)||Boolean(state?.persistence?.accountChanged);conflictCopy.disabled=busy||conflictCopy.hidden}
 const comparePreview=$('#compareCanvasViews');if(comparePreview)comparePreview.disabled=!current||busy;const localCompare=$('#localCanvasCompare');if(localCompare)localCompare.disabled=!current||busy||Boolean(state?.persistence?.accountChanged);
 const preview=$('#preview');if(preview)preview.title=dirty?'A mentett piszkozat előnézete; a nem mentett helyi módosítások nem láthatók.':'A mentett piszkozat előnézete';
}
function showUnsupportedPublishRecovery(){
  const current=page();
  const unsupported=firstUnsupportedPublicationNode(current);
  const message=unsupportedPublicationMessage(unsupported);
  if(current){
    if(unsupported)setSelection(state,[unsupported.id],unsupported.id);
    window.sanciEditor?.showLeftTab?.('layers',{save:false});
    render();
    const layers=$('#leftPanelLayers'),tree=$('#layersTree');
    if(layers&&tree){
      // A retry can encounter another unsupported node. Keep one current
      // recovery announcement instead of accumulating stale aria-alerts.
      layers.querySelectorAll('[data-recovery-kind="unsupported-node"]').forEach(note=>note.remove());
      const note=document.createElement('p');note.className='property-validation';note.dataset.validationKind='publication';note.dataset.recoveryKind='unsupported-node';note.setAttribute('role','alert');note.textContent=message;layers.insertBefore(note,tree);
      if(unsupported){const row=tree.querySelector(`.layer-row[data-node-id="${CSS.escape(unsupported.id)}"]`);requestAnimationFrame(()=>{if(row?.isConnected){row.focus({preventScroll:true});row.scrollIntoView({block:'nearest',behavior:'smooth'})}})}
    }
  }
  setStatus(message);
}
function showStaleUnsupportedPublishResponse(){
  // The server validated the immutable snapshot sent with the request. If the
  // user changed the Page Model while that request was in flight, that error
  // cannot identify a blocker in the current draft. Never focus or announce a
  // node from the stale snapshot as though it still existed.
  $('#leftPanelLayers')?.querySelectorAll('[data-recovery-kind="unsupported-node"]').forEach(note=>note.remove());
  setStatus('A piszkozat a publikálási kérés óta módosult. A szerver az elküldött korábbi változatot utasította el; ellenőrizd a mostani piszkozatot, majd külön próbáld újra a publikálást.');
}
function clearRevisionCompareHighlights(){
 revisionCompareHighlights.clear();revisionCompareHighlightKey=null;revisionCompareHighlightPageId=null;
 canvas?.querySelectorAll('.node[data-revision-compare-change]').forEach(node=>{delete node.dataset.revisionCompareChange;node.querySelector('[data-revision-compare-badge]')?.remove()});
}
function paintRevisionCompareHighlights(root=canvas){
 if(revisionCompareHighlights.size&&(revisionCompareHighlightPageId!==state?.document?.activePageId||revisionCompareHighlightKey!==JSON.stringify(state?.document??null))){clearRevisionCompareHighlights();return}
 if(!root||!revisionCompareHighlights.size)return;
 for(const node of root.querySelectorAll('.node[data-node-id]')){const kind=revisionCompareHighlights.get(node.dataset.nodeId);if(!kind)continue;node.dataset.revisionCompareChange=kind;const badge=document.createElement('span');badge.className='revision-compare-badge';badge.dataset.revisionCompareBadge='1';badge.setAttribute('aria-hidden','true');badge.textContent=kind==='added'?'Új':'Módosult';node.querySelector('.node-head')?.append(badge)}
}
function setRevisionCompareHighlights(diff,pageId=page()?.id){
 clearRevisionCompareHighlights();if(!diff||!pageId)return;
 for(const id of diff.addedIds||[])revisionCompareHighlights.set(id,'added');
 for(const id of diff.changedIds||[])revisionCompareHighlights.set(id,'changed');
 if(!revisionCompareHighlights.size)return;
 revisionCompareHighlightPageId=pageId;revisionCompareHighlightKey=JSON.stringify(state?.document??null);paintRevisionCompareHighlights();
 queueMicrotask(()=>{const root=$('#revisionCompare');if(root&&!root.hidden&&!root.querySelector('.revision-compare-overlay-note'))appendRevisionCompareOverlayNote(root,true)});
 return true;
}
function appendRevisionCompareOverlayNote(root,applied){
 const note=document.createElement('p');note.className='revision-compare-overlay-note';note.setAttribute('role','status');note.textContent=applied?'Vászonjelölés: zöld keret = új réteg, borostyán keret = módosult réteg. Az eltávolított elemek az összehasonlító listában láthatók.':'Vászonjelölés csak a jelenlegi piszkozat és a legfrissebb mentés összevetésénél használható.';root.append(note);
}
function renderRevisionPanel(){
 const root=$('#revisionList');if(!root)return;const comparison=$('#revisionCompare');if(revisionCompareDocumentKey&&(revisionComparePageId!==page()?.id||revisionCompareDocumentKey!==JSON.stringify(state?.document??null))){revisionCompareRequestSequence++;revisionCompareDocumentKey=null;revisionComparePageId=null;if(comparison){comparison.hidden=true;comparison.replaceChildren()}}
 root.replaceChildren();
 if(pages.find(item=>item.id===page()?.id)?.isPublished){const published=document.createElement('button');published.type='button';published.className='revision-compare-button revision-published-compare';published.textContent='Piszkozat összehasonlítása a publikálttal';published.setAttribute('aria-label','A jelenlegi piszkozat összehasonlítása a publikált oldallal');published.onclick=()=>comparePublishedRevision();root.append(published)}
 if(!revisionHistory.length){const empty=document.createElement('div');empty.className='revision-empty';empty.textContent='Nincs korábbi revision.';root.append(empty);return}
 for(let index=0;index<revisionHistory.length;index++){const rev=revisionHistory[index],older=revisionHistory[index+1];const row=document.createElement('div');row.className='revision-row';const info=document.createElement('div');info.className='revision-info';const title=document.createElement('strong');title.textContent=`v${rev.version}`;const note=document.createElement('span');note.textContent=rev.note||'Editor mentés';const author=document.createElement('small');author.textContent=rev.author||'Szerző nélkül';const date=document.createElement('small');date.textContent=rev.created_at?new Date(rev.created_at).toLocaleString('hu-HU'):'—';info.append(title,note,author,date);const actions=document.createElement('div');actions.className='revision-actions';const compare=document.createElement('button');compare.type='button';compare.className='revision-compare-button';compare.textContent='Összehasonlítás';compare.setAttribute('aria-label',`v${rev.version} összehasonlítása a jelenlegi piszkozattal`);compare.onclick=()=>compareRevision(Number(rev.version));const button=document.createElement('button');button.type='button';button.className='revision-restore';button.textContent='Visszaállítás';button.disabled=state?.persistence?.authoredFrozen===true||Number(rev.version)===state?.persistence?.lastSavedRevision;button.title=button.disabled?(state?.persistence?.authoredFrozen?'A töréspontos szerkesztés szünetel.':'Ez az aktuális revision'):'Ezt a revisiont állítja vissza új revisionként';button.onclick=()=>rollbackToRevision(Number(rev.version));if(older){const pair=document.createElement('button');pair.type='button';pair.className='revision-compare-button';pair.textContent='Előzővel';pair.title='Összehasonlítás a közvetlenül korábbi mentéssel';pair.setAttribute('aria-label',`v${rev.version} összehasonlítása v${older.version} mentéssel`);pair.onclick=()=>compareRevisionPair(Number(rev.version),Number(older.version));actions.append(pair)}actions.append(compare,button);row.append(info,actions);root.append(row)}
}
function revisionCompareList(label,items){if(!items.length)return null;const section=document.createElement('section'),heading=document.createElement('strong'),list=document.createElement('ul');heading.textContent=`${label} (${items.length})`;for(const item of items.slice(0,12)){const entry=document.createElement('li');entry.textContent=typeof item==='string'?item:`${item.label} · ${item.categories.join(', ')}`;list.append(entry)}section.append(heading,list);if(items.length>12){const more=document.createElement('small');more.textContent=`További ${items.length-12} eltérés`;section.append(more)}return section}
async function compareRevision(version){
 const editor=state,pageId=page()?.id,scope=loadedEditorScopes.get(editor),root=$('#revisionCompare');if(!editor||!pageId||!scope||!root||!Number.isSafeInteger(version)||version<1)return;
 if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false)return;
  clearRevisionCompareHighlights();const request=++revisionCompareRequestSequence;root.hidden=false;root.replaceChildren();const loading=document.createElement('p');loading.textContent=`v${version} összehasonlítása a jelenlegi piszkozattal…`;root.append(loading);
 try{
  const result=await api(`/api/admin/editor?pageId=${encodeURIComponent(pageId)}&revision=${encodeURIComponent(version)}`,{cache:'no-store',persistence:true});if(request!==revisionCompareRequestSequence||state!==editor||page()?.id!==pageId)return;
  const data=result?.data;if(data?.pageId!==pageId||data?.version!==version||data?.ownerUserId!==scope.ownerUserId||!canonical(data.document,pageId)||data.document.siteId!==editor.document.siteId)throw new Error('Az összehasonlítás válasza nem egyezik az aktuális fiókkal, oldallal és verzióval.');
  const diff=comparePageRevisionDocuments(editor.document,data.document);setRevisionCompareHighlights(diff,pageId);root.replaceChildren();const heading=document.createElement('strong');heading.textContent=`v${version} mentés ↔ jelenlegi piszkozat (v${editor.persistence.lastSavedRevision}${editor.persistence.dirty?' · nem mentett helyi módosításokkal':''})`;const summary=document.createElement('p');summary.textContent=`Rétegek: ${diff.historicalCount} → ${diff.currentCount}. Hozzáadva: ${diff.added.length}; eltávolítva: ${diff.removed.length}; módosítva: ${diff.changed.length}.`;root.append(heading,summary);
  for(const section of [revisionCompareList('Oldal/dokumentum eltérések',[...diff.pageChanges,...diff.documentChanges]),revisionCompareList('Új rétegek',diff.added),revisionCompareList('Eltávolított rétegek',diff.removed),revisionCompareList('Módosított rétegek',diff.changed)])if(section)root.append(section);
  if(!diff.pageChanges.length&&!diff.documentChanges.length&&!diff.added.length&&!diff.removed.length&&!diff.changed.length){const same=document.createElement('p');same.textContent='A rétegek és beállításaik megegyeznek.';root.append(same)}const note=document.createElement('small');note.textContent='Csak összehasonlítás: nem ment, nem állít vissza és nem publikál. A publikus oldal változatlan.';root.append(note);revisionCompareDocumentKey=JSON.stringify(editor.document);revisionComparePageId=pageId;
 }catch(error){if(request!==revisionCompareRequestSequence||state!==editor)return;root.replaceChildren();const message=document.createElement('p');message.textContent=`Az összehasonlítás nem tölthető be: ${error.message}`;root.append(message)}
}
async function compareRevisionPair(newerVersion,olderVersion){
 const editor=state,pageId=page()?.id,scope=loadedEditorScopes.get(editor),root=$('#revisionCompare');if(!editor||!pageId||!scope||!root||!Number.isSafeInteger(newerVersion)||!Number.isSafeInteger(olderVersion)||newerVersion<=olderVersion||olderVersion<1)return;
 if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false)return;
 clearRevisionCompareHighlights();const request=++revisionCompareRequestSequence;root.hidden=false;root.replaceChildren();const loading=document.createElement('p');loading.textContent=`v${newerVersion} és v${olderVersion} mentés összehasonlítása…`;root.append(loading);
 try{
  const [newerResponse,olderResponse]=await Promise.all([newerVersion,olderVersion].map(version=>api(`/api/admin/editor?pageId=${encodeURIComponent(pageId)}&revision=${encodeURIComponent(version)}`,{cache:'no-store',persistence:true})));if(request!==revisionCompareRequestSequence||state!==editor||page()?.id!==pageId)return;
  const snapshots=[newerResponse?.data,olderResponse?.data];for(let index=0;index<snapshots.length;index++){const data=snapshots[index],version=index===0?newerVersion:olderVersion;if(data?.pageId!==pageId||data?.version!==version||data?.ownerUserId!==scope.ownerUserId||!canonical(data.document,pageId)||data.document.siteId!==editor.document.siteId)throw new Error('Az összehasonlítás válasza nem egyezik az aktuális fiókkal, oldallal és mentéssel.')}
  const diff=comparePageRevisionDocuments(snapshots[0].document,snapshots[1].document),canvasMarked=setRevisionCompareHighlights(newerVersion===editor.persistence.lastSavedRevision&&!editor.persistence.dirty?diff:null,pageId);root.replaceChildren();const heading=document.createElement('strong');heading.textContent=`v${newerVersion} mentés ↔ v${olderVersion} mentés`;const summary=document.createElement('p');summary.textContent=`Rétegek: ${diff.historicalCount} → ${diff.currentCount}. Hozzáadva: ${diff.added.length}; eltávolítva: ${diff.removed.length}; módosítva: ${diff.changed.length}.`;root.append(heading,summary);if(!canvasMarked)appendRevisionCompareOverlayNote(root,false);
  for(const section of [revisionCompareList('Oldal/dokumentum eltérések',[...diff.pageChanges,...diff.documentChanges]),revisionCompareList('Új rétegek',diff.added),revisionCompareList('Eltávolított rétegek',diff.removed),revisionCompareList('Módosított rétegek',diff.changed)])if(section)root.append(section);
  if(!diff.pageChanges.length&&!diff.documentChanges.length&&!diff.added.length&&!diff.removed.length&&!diff.changed.length){const same=document.createElement('p');same.textContent='A két mentés rétegei és beállításai megegyeznek.';root.append(same)}const note=document.createElement('small');note.textContent='Csak összehasonlítás: nem ment, nem állít vissza és nem publikál. A publikus oldal változatlan.';root.append(note);revisionCompareDocumentKey=JSON.stringify(editor.document);revisionComparePageId=pageId;
 }catch(error){if(request!==revisionCompareRequestSequence||state!==editor)return;root.replaceChildren();const message=document.createElement('p');message.textContent=`Az összehasonlítás nem tölthető be: ${error.message}`;root.append(message)}
}
async function comparePublishedRevision(){
 const editor=state,pageId=page()?.id,scope=loadedEditorScopes.get(editor),root=$('#revisionCompare');if(!editor||!pageId||!scope||!root||!pages.find(item=>item.id===pageId)?.isPublished)return;
 if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false)return;
 clearRevisionCompareHighlights();const request=++revisionCompareRequestSequence;root.hidden=false;root.replaceChildren();const loading=document.createElement('p');loading.textContent='A piszkozat és a legutóbbi publikált verzió összehasonlítása…';root.append(loading);
 try{
  const result=await api(`/api/admin/editor?pageId=${encodeURIComponent(pageId)}&comparePublished=1`,{cache:'no-store',persistence:true});if(request!==revisionCompareRequestSequence||state!==editor||page()?.id!==pageId)return;
  const data=result?.data;if(data?.pageId!==pageId||data?.ownerUserId!==scope.ownerUserId||typeof data.publishedRevisionId!=='string'||!canonical(data.publishedDocument,pageId)||data.publishedDocument.siteId!==editor.document.siteId||data.publishedDocument.revision<1)throw new Error('Az összehasonlítás válasza nem egyezik az aktuális fiókkal, oldallal és publikált verzióval.');
  const diff=comparePageRevisionDocuments(editor.document,data.publishedDocument);setRevisionCompareHighlights(diff,pageId);root.replaceChildren();const heading=document.createElement('strong');heading.textContent=`Publikált v${data.publishedDocument.revision} ↔ jelenlegi piszkozat (v${editor.persistence.lastSavedRevision}${editor.persistence.dirty?' · nem mentett helyi módosításokkal':''})`;const summary=document.createElement('p');summary.textContent=`Rétegek: ${diff.historicalCount} → ${diff.currentCount}. Hozzáadva: ${diff.added.length}; eltávolítva: ${diff.removed.length}; módosítva: ${diff.changed.length}.`;root.append(heading,summary);
  for(const section of [revisionCompareList('Oldal/dokumentum eltérések',[...diff.pageChanges,...diff.documentChanges]),revisionCompareList('Új rétegek',diff.added),revisionCompareList('Eltávolított rétegek',diff.removed),revisionCompareList('Módosított rétegek',diff.changed)])if(section)root.append(section);
  if(!diff.pageChanges.length&&!diff.documentChanges.length&&!diff.added.length&&!diff.removed.length&&!diff.changed.length){const same=document.createElement('p');same.textContent='A piszkozat és a publikált oldal rétegei és beállításai megegyeznek.';root.append(same)}const note=document.createElement('small');note.textContent='Csak összehasonlítás: nem ment, nem állít vissza és nem publikál. A publikus oldal változatlan.';root.append(note);revisionCompareDocumentKey=JSON.stringify(editor.document);revisionComparePageId=pageId;
 }catch(error){if(request!==revisionCompareRequestSequence||state!==editor)return;root.replaceChildren();const message=document.createElement('p');message.textContent=`Az összehasonlítás nem tölthető be: ${error.message}`;root.append(message)}
}
function renderPageList(){const select=$('#pageSelect'),list=$('#pageList');select.replaceChildren();list.replaceChildren();const ordered=[...pages].sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0));pages=ordered;const query=$('#pageFilterQuery')?.value||'',status=$('#pageFilterStatus')?.value||'all';const visible=filterPageCatalog(pages,archivedPages,{query,status,currentId:page()?.id??null});const statusLine=$('#pageFilterResults'),clear=$('#pageFilterClear');if(statusLine)statusLine.textContent=visible.visible+' / '+visible.total+' oldal'+(visible.currentHidden?' · A szerkesztett oldal nem látszik a találatokban.':'')+(visible.isFiltered?' · Sorrendezéshez töröld a szűrőket.':'');if(clear)clear.disabled=!visible.isFiltered;for(const item of pages){const option=document.createElement('option');option.value=item.id;option.textContent=(item.parentPageId?'↳ ':'')+(item.title||item.slug);select.append(option)}if(page()?.id)select.value=page().id;for(const item of visible.active){const row=document.createElement('div');row.className='page-row '+(item.id===page()?.id?'active':'');const selectButton=document.createElement('button');selectButton.type='button';selectButton.className='page-row-select';selectButton.innerHTML='<span class="page-icon">▧</span><strong>'+escapeHtml(item.title||item.slug)+'</strong><small class="page-meta">'+(item.isPublished?(item.hasUnpublishedChanges?'ÉLŐ · MÓDOSÍTOTT PISZKOZAT':'ÉLŐ'):'PISZKOZAT')+(item.parentPageId?' · Szülő: '+escapeHtml(pages.find(p=>p.id===item.parentPageId)?.title||'ismeretlen'):'')+'</small>';const paths=document.createElement('small');paths.className='page-meta page-paths';const itemModel=item.id===page()?.id?page():item.content?.pages?.[item.id],bound=sanciPageRoute(itemModel,state?.document?.siteId),shared=isSanciSiteShell(itemModel,state?.document?.siteId);
 paths.textContent='Piszkozat: /p/'+item.slug+(bound||item.draftPublicRoute?' · Kapcsolt cél: '+(bound?.path||item.draftPublicRoute):shared||item.draftSiteShell?' · Globális keret':'')+(item.isPublished&&item.publishedSlug?' · Élő: '+(item.publishedSiteShell?'globális keret':item.publishedPublicRoute||'/p/'+item.publishedSlug):' · Nincs élő URL');selectButton.append(paths);selectButton.onclick=()=>loadPage(item.id).catch(showError);const upButton=document.createElement('button');upButton.type='button';upButton.className='page-order';upButton.textContent='↑';upButton.title='Oldal feljebb';upButton.setAttribute('aria-label','Oldal feljebb');upButton.disabled=!visible.reorderAllowed||(item.sortOrder??0)<=0;upButton.onclick=e=>{e.stopPropagation();movePage(item.id,-1).catch(showError)};const downButton=document.createElement('button');downButton.type='button';downButton.className='page-order';downButton.textContent='↓';downButton.title='Oldal lejjebb';downButton.setAttribute('aria-label','Oldal lejjebb');downButton.disabled=!visible.reorderAllowed||item===pages[pages.length-1];downButton.onclick=e=>{e.stopPropagation();movePage(item.id,1).catch(showError)};const editButton=document.createElement('button');editButton.type='button';editButton.className='page-edit';editButton.textContent='✎';editButton.title='Oldal beállításai: '+(item.title||item.slug);editButton.setAttribute('aria-label','Oldal beállításai: '+(item.title||item.slug));editButton.onclick=e=>{e.stopPropagation();editPageMeta(item.id).catch(showError)};const duplicateButton=document.createElement('button');duplicateButton.type='button';duplicateButton.className='page-duplicate';duplicateButton.textContent='⧉';duplicateButton.title='Oldal másolása: '+(item.title||item.slug);duplicateButton.setAttribute('aria-label','Oldal másolása: '+(item.title||item.slug));duplicateButton.onclick=e=>{e.stopPropagation();duplicatePage(item.id)};const deleteButton=document.createElement('button');deleteButton.type='button';deleteButton.className='page-delete';deleteButton.textContent='×';deleteButton.title='Oldal törlése: '+(item.title||item.slug);deleteButton.setAttribute('aria-label','Oldal törlése: '+(item.title||item.slug));deleteButton.onclick=e=>{e.stopPropagation();deletePage(item.id)};const actions=document.createElement('div');actions.className='page-row-actions';actions.setAttribute('aria-label','Oldal műveletei');const archiveButton=document.createElement('button');archiveButton.type='button';archiveButton.textContent='Archiválás';archiveButton.setAttribute('aria-label','Oldal archiválása: '+(item.title||item.slug));archiveButton.onclick=e=>{e.stopPropagation();changePageArchive(item.id,true).catch(showError)};const parentButton=document.createElement('button');parentButton.type='button';parentButton.textContent='Szülő';parentButton.title='Szülőoldal beállítása: '+(item.title||item.slug);parentButton.setAttribute('aria-label',parentButton.title);parentButton.onclick=e=>{e.stopPropagation();editPageParent(item.id).catch(showError)};actions.append(upButton,downButton,editButton,parentButton,duplicateButton,archiveButton,deleteButton);row.append(selectButton,actions);list.append(row)}if(visible.archived.length){const heading=document.createElement('h3');heading.textContent='Archivált oldalak';list.append(heading);for(const item of visible.archived){const row=document.createElement('div');row.className='page-row';const title=document.createElement('strong');title.textContent=item.title||item.slug;const archivePath=document.createElement('small');archivePath.className='page-meta page-paths';archivePath.textContent='Archivált: /p/'+item.slug;const restore=document.createElement('button');restore.type='button';restore.textContent='Visszaállítás piszkozatként';restore.setAttribute('aria-label','Oldal visszaállítása piszkozatként: '+(item.title||item.slug));restore.onclick=()=>changePageArchive(item.id,false).catch(showError);row.append(title,archivePath,restore);list.append(row)}}if(!visible.visible){const empty=document.createElement('p');empty.className='empty-state';empty.textContent=visible.isFiltered?'Nincs a keresésnek megfelelő oldal.':'Még nincs oldal ezen a webhelyen.';list.append(empty)}}
function focusScheduleNode(){
  if(!flushLayerRename())return false;
  const current=page();
  if(!current)return false;
  const node=Object.values(current.nodes||{}).find(item=>item.type===NODE_TYPES.SCHEDULE);
  if(!node){setStatus('Nincs Adásrend elem az oldalon');return false}
  execute(state,{type:'selection.set',payload:{ids:[node.id],primaryId:node.id}});
  inspectorTab='design';window.sanciEditor?.setInspectorTab?.(inspectorTab,{notify:false});
  document.querySelectorAll('.inspector-tabs button').forEach((button,index)=>button.classList.toggle('active',index===0));
  render();
  document.querySelector('#schedulePanelStatus')?.replaceChildren(document.createTextNode(`Kijelölve: ${node.name||'Adásrend'}`));
  window.sanciEditor?.openPanel?.('right');
  return true;
}
let breakpointDialog;
function syncBreakpointDialog(){const menu=$('#canvasViewportMenu');if(!menu)return;if(!breakpointDialog)breakpointDialog=mountAuthoredBreakpointDialog(menu,{getState:()=>state,getScope:value=>[loadedEditorScopes.get(value)?.ownerUserId??null,paletteFavoritesUserId??null],enabled:value=>Boolean(value&&canAuthorBreakpoints(value)&&!value.persistence.saving&&!value.persistence.accountChanged),preview:previewBreakpointCommand,geometryPreview:breakpointGeometryPreview,apply:(value,review)=>execute(value,{type:'page.breakpoints.apply',payload:{review}}),onApplied:()=>{queueLocalCrashSnapshot();render();setStatus('Töréspontok módosítva — mentés szükséges.');}});breakpointDialog.sync();}
function render(){
  syncBreakpointDialog();
  if(revisionCompareHighlights.size)queueMicrotask(()=>paintRevisionCompareHighlights());
  queueLocalCrashSnapshot();
  if(!flushLayerRename()||flushRichTextDraft?.()===false)return false;
  if(inlineEditingId&&state?.selection?.primaryId!==inlineEditingId)inlineEditingId=null;
  syncMobileMultiSelectUI();syncNodeClipboardActions();syncPublishControls();renderCanvas();syncCanvasZoomActions();renderInspector();if(state?.persistence?.authoredFrozen){for(const input of inspector.querySelectorAll('input:not([type=search]),textarea,select,button')){if(!input.closest('.inspector-search'))input.disabled=true;}for(const editable of canvas.querySelectorAll('[contenteditable=true]'))editable.contentEditable='false';}renderLayers();renderRevisionPanel();syncContextualPalette();refreshFormCanvasPreviews();
  if(state){$('#selection').textContent=`Kijelölés: ${state.selection.primaryId||'—'}`;const announcement=$('#canvasSelectionAnnouncement'),current=page(),primary=current?.nodes?.[state.selection.primaryId],selectedCount=state.selection.ids.filter(id=>current?.nodes?.[id]).length;if(announcement){const name=String(primary?.name||primary?.type||'elem').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,96)||'elem',message=primary?`${name} kijelölve${selectedCount>1?`, ${selectedCount} elem a kijelölésben`:''}`:'Nincs kijelölt elem';if(announcement.textContent!==message)announcement.textContent=message}$('#revision').textContent=`Mentés verziója: ${state.persistence.lastSavedRevision}`;setStatus(persistenceStatus())}
  const schedule=state?Object.values(page()?.nodes||{}).find(node=>node.type===NODE_TYPES.SCHEDULE):null;
  const scheduleStatus=$('#schedulePanelStatus');
  if(scheduleStatus)scheduleStatus.textContent=schedule?(state?.selection?.primaryId===schedule.id?`Kijelölve: ${schedule.name||'Adásrend'}`:'Adásrend elem elérhető — kattints a kiválasztáshoz.'):'Nincs Adásrend elem ezen az oldalon.';
}
function showError(e){const message=e instanceof Error?e.message:String(e);if(!e?.diagnosticRecorded)diagnostics.add({source:'ui',code:'SANCI-UI-E001',message,error:e});setStatus(e?.editorRecoveryStatus||'Hiba');window.__sanciEditorBoot?.fail(message,e);if(e?.editorRecoveryStatus)setStatus(e.editorRecoveryStatus);alert(message)}
async function movePage(id,delta){if(filterPageCatalog(pages,archivedPages,{query:$('#pageFilterQuery')?.value||'',status:$('#pageFilterStatus')?.value||'all'}).isFiltered)return;const item=pages.find(x=>x.id===id);if(!item)return;const target=(item.sortOrder??0)+delta;if(target<0||target>=pages.length)return;setStatus('Oldalsorrend frissítése…');try{const result=await api('/api/admin/pages',{method:'PATCH',body:JSON.stringify({id,sortOrder:target,expectedLifecycleToken:expectedPageLifecycle(item),expectedListLifecycleToken:expectedListLifecycle(item)})});const updated=result.data;if(updated){const index=pages.findIndex(x=>x.id===id);if(index>=0)pages[index]={...pages[index],...updated};}await loadPages();setStatus('Mentve')}catch(e){showError(e)}}
async function editPageMeta(id){if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false)return;if(state?.persistence?.saving||persistenceBlocked()){alert('Várd meg a folyamatban lévő mentést.');return}if(page()?.id===id&&state?.persistence?.dirty){alert('Először mentsd az aktuális módosításokat, majd módosítsd az oldal beállításait.');return}const meta=pages.find(x=>x.id===id);if(!meta)return;const title=prompt('Oldal neve',meta.title||'');if(title===null)return;const trimmedTitle=title.trim();if(!trimmedTitle)return alert('Az oldal neve nem lehet üres.');const suggested=String(trimmedTitle).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');const slug=prompt('Slug (az új URL csak külön publikálás után lesz élő)',meta.slug||suggested);if(slug===null)return;const trimmedSlug=slug.trim().toLowerCase();if(!trimmedSlug)return alert('A slug nem lehet üres.');
 if(trimmedSlug!==meta.slug){let usages;try{const catalog=await loadCompletePageRouteCatalog();usages=collectPageSlugUsages(catalog,id,meta.slug,[location.origin,...verifiedRouteOrigins])}catch(error){return alert('A piszkozatoldalak teljes útvonalhivatkozás-listája nem ellenőrizhető; a slug módosítása megszakadt. '+(pageRouteCatalogFeedback(error)||'Frissítsd az oldalakat és próbáld újra.'))}if(!usages.complete)return alert('A piszkozatoldalak teljes útvonalhivatkozás-listája nem ellenőrizhető; a slug módosítása megszakadt. Frissítsd az oldalakat és próbáld újra.');let published;try{published=await api('/api/admin/pages?publishedRouteUsages=1&slug='+encodeURIComponent(meta.slug))}catch(e){return alert('A publikált útvonalhivatkozások teljes listája nem ellenőrizhető; a slug módosítása megszakadt. '+(e instanceof Error?e.message:''))}if(published?.data?.complete!==true||!Array.isArray(published.data.references))return alert('A publikált útvonalhivatkozások teljes listája nem ellenőrizhető; a slug módosítása megszakadt.');const references=[...usages.references.map(item=>({...item,published:false})),...published.data.references.map(item=>({...item,published:true}))];if(references.length){const sources=[...new Set(references.map(item=>item.sourcePageName))],sample=references.slice(0,5).map(item=>`${item.published?'Publikált':'Piszkozat'} · ${item.sourcePageName}: ${item.displayHref||item.href}`).join('\n');const aliasWarning=verifiedRouteOriginsComplete?'':'\nAz ellenőrzött saját domainek listája nem teljes, ezért más hoston lévő abszolút linkek kimaradhatnak.';if(!confirm(`A /p/${meta.slug} útvonal ${references.length} belső hivatkozás célja ${sources.length} oldalon (${usages.references.length} piszkozat, ${published.data.references.length} publikált).\n\n${sample}${references.length>5?'\n…':''}\n\nA slug módosítása nem írja át ezeket a linkeket. Az új piszkozat-útvonal csak külön publikálás után lesz élő. Folytatod?${aliasWarning}`))return}}
 const initialState=state,editingCurrent=page()?.id===id,original=JSON.stringify(state?.document??null);
const expectedVersion=editingCurrent?state.persistence.lastSavedRevision:meta.revision;
if(initialState)beginPersistence(initialState,'Oldal frissítése…');
try{
 const result=await api('/api/admin/pages',{method:'PATCH',persistence:true,body:JSON.stringify({id,title:trimmedTitle,slug:trimmedSlug,expectedVersion,expectedLifecycleToken:expectedPageLifecycle(meta)})});
 const updated=result?.data;verifyPageLifecycleAck(updated,expectedPageLifecycle(meta));if(updated?.id!==id||!Number.isSafeInteger(updated.revision)||updated.revision<expectedVersion||updated.revision>expectedVersion+1)throw persistenceError('Az oldalbeállítás módosítása nem ellenőrizhető.', 'AMBIGUOUS_WRITE');
 const i=pages.findIndex(x=>x.id===id);if(i>=0)pages[i]={...pages[i],...updated,content:updated.content||pages[i].content};
 if(initialState)finishPersistence(initialState);
 renderPageList();
 if(editingCurrent&&state===initialState){
  if(pendingEditorInput()||JSON.stringify(state.document)!==original){showRevisionConflict(new Error('A szerver oldalbeállításai frissültek, de közben helyi módosítás történt.'),id);return}
  if(!await loadPage(id,{discardConfirmed:true})&&state===initialState){showRevisionConflict(new Error('Az oldalbeállítások módosultak, de a friss változat betöltése nem sikerült.'),id);return}
 }
 setStatus(persistenceStatus());
}catch(e){if(initialState)finishPersistence(initialState);if(editingCurrent&&state===initialState)showWriteRecovery(e,id,'metadata');else showError(e)}
}
async function duplicatePage(id){if(state?.persistence?.saving||persistenceBlocked()){setStatus(persistenceStatus());return}if(!flushLayerRename()||flushRichTextDraft?.()===false)return;const meta=pages.find(x=>x.id===id);if(!meta)return;if(page()?.id===id&&state?.persistence?.dirty){alert('Először mentsd az aktuális módosításokat, majd készíts másolatot.');return}const title=prompt('Másolat neve',`${meta.title||meta.slug} másolata`);if(title===null)return;const trimmedTitle=title.trim();if(!trimmedTitle)return alert('Az oldal neve nem lehet üres.');const suggested=trimmedTitle.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');const slug=prompt('A másolat piszkozatának slugja',suggested);if(slug===null)return;const trimmedSlug=slug.trim().toLowerCase();if(!trimmedSlug)return alert('A slug nem lehet üres.');setStatus('Oldal másolása…');try{const result=await api('/api/admin/pages',{method:'POST',body:JSON.stringify({sourcePageId:id,title:trimmedTitle,slug:trimmedSlug,expectedVersion:page()?.id===id?state.persistence.lastSavedRevision:meta.revision,expectedLifecycleToken:expectedPageLifecycle(meta),expectedListLifecycleToken:expectedListLifecycle(meta)})});const copy=result.data;if(!copy?.id)throw new Error('A másolat válasza hiányos.');await loadPages();await loadPage(copy.id);setStatus('Másolat piszkozatként létrehozva')}catch(e){showError(e)}}
async function editPageParent(id){
  if(state?.persistence?.saving||persistenceBlocked()){setStatus(persistenceStatus());return}
  const item=pages.find(p=>p.id===id);if(!item)return;
  const descendants=new Set([id]);let changed=true;while(changed){changed=false;for(const candidate of pages)if(!descendants.has(candidate.id)&&descendants.has(candidate.parentPageId)){descendants.add(candidate.id);changed=true}}const options=[{id:null,title:'Gyökéroldal'},...pages.filter(p=>!descendants.has(p.id)).map(p=>({id:p.id,title:p.title||p.slug}))];
  const lines=options.map((p,index)=>`${index}. ${p.title}${p.id===item.parentPageId?' (jelenlegi)':''}`).join('\n');
  const answer=prompt(`Szülőoldal: ${item.title||item.slug}\nVálassz számot. A módosítás piszkozat; az élő kapcsolat csak külön publikáláskor változik.\n${lines}`,String(options.findIndex(p=>p.id===item.parentPageId)));
  if(answer===null)return;const index=answer.trim()===''?NaN:Number(answer.trim());if(!Number.isInteger(index)||index<0||index>=options.length){alert('Érvénytelen szülőoldal.');return}
  const parentPageId=options[index].id;if(parentPageId===item.parentPageId)return;
  const initialState=state,wasCurrent=page()?.id===id;
  if(initialState)beginPersistence(initialState,'Szülőoldal módosítása…');
  try{
   const result=await api('/api/admin/pages',{method:'PATCH',persistence:true,body:JSON.stringify({action:'setParent',id,parentPageId,expectedLifecycleToken:expectedPageLifecycle(item),expectedListLifecycleToken:expectedListLifecycle(item),expectedParentPageId:wasCurrent?state.persistence.expectedParentPageId:item.parentPageId??null})});
   verifyPageLifecycleAck(result?.data,expectedPageLifecycle(item));if(result?.data?.id!==id||result.data.parentPageId!==parentPageId)throw persistenceError('A szülőoldal módosítása nem ellenőrizhető.', 'AMBIGUOUS_WRITE');
   if(wasCurrent&&state===initialState)state.persistence.expectedParentPageId=parentPageId;
   if(initialState)finishPersistence(initialState);
   await loadPages();setStatus('Szülőoldal piszkozat mentve');
  }catch(error){if(initialState)finishPersistence(initialState);if(wasCurrent&&state===initialState)showWriteRecovery(error,id,'parent');else throw error}
}
async function changePageArchive(id,archive){
 if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false)return;
 if(state?.persistence?.saving||persistenceBlocked()){alert('Várd meg a folyamatban lévő mentést vagy ellenőrzést.');return}
 if(state?.persistence?.dirty){alert('Először mentsd az aktuális módosításokat.');return}
 const item=(archive?pages:archivedPages).find(x=>x.id===id);if(!item)return;
 if(!confirm(archive?`Archiválod a(z) „${item.title||item.slug}” oldalt? A nyilvános oldal nem lesz elérhető; később piszkozatként visszaállítható.`:'Visszaállítod az oldalt piszkozatként? Nem kerül automatikusan publikálásra.'))return;
 const initialState=state,wasCurrent=page()?.id===id,expectedVersion=wasCurrent?state.persistence.lastSavedRevision:item.revision;
 if(initialState)beginPersistence(initialState,archive?'Oldal archiválása…':'Oldal visszaállítása…');
 try{
  const result=await api('/api/admin/pages',{method:'PATCH',persistence:true,body:JSON.stringify({id,action:archive?'archive':'restore',expectedVersion,expectedLifecycleToken:expectedPageLifecycle(item)})});
  const data=result?.data;verifyPageLifecycleAck(data,expectedPageLifecycle(item),{changed:data?.changed!==false});if(data?.id!==id||Boolean(data.archivedAt)!==archive||data.isPublished!==false)throw persistenceError('Az oldal állapotváltozása nem ellenőrizhető.', 'AMBIGUOUS_WRITE');
  if(initialState)finishPersistence(initialState);
  if(archive&&wasCurrent&&state===initialState){
   if(state.persistence.dirty||pendingEditorInput()){await loadPages();showRevisionConflict(new Error('Az oldal archiválva, de közben helyi módosítás keletkezett. Exportáld a helyi változatot, majd nyiss másik oldalt.'),id);return}
   state=null;revisionHistory=[];rememberPageId(null);flushRichTextDraft=null;
  }
  await loadPages();setStatus(archive?'Oldal archiválva':'Oldal visszaállítva — piszkozat');
 }catch(error){if(initialState)finishPersistence(initialState);if(wasCurrent&&state===initialState&&failedWriteKind(error)!=='rejected'){showWriteRecovery(error,id,archive?'archive':'restore');return}throw error}
}
async function deletePage(id){
 if(state?.persistence?.saving||persistenceBlocked()){setStatus(persistenceStatus());return}
 if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false)return;
 if(page()?.id===id&&state?.persistence?.dirty){alert('Először mentsd az aktuális módosításokat, majd töröld az oldalt.');return}
 const meta=pages.find(x=>x.id===id);if(!meta)return;
 if(!confirm(`Biztosan törlöd ezt az oldalt?\n\n${meta.title||meta.slug}\n\nEz a művelet az oldal szerveroldali tartalmát is törli.`))return;
 const initialState=state,wasCurrent=page()?.id===id,expectedVersion=wasCurrent?state.persistence.lastSavedRevision:meta.revision;
 if(initialState)beginPersistence(initialState,'Oldal törlése…');
 try{
  const result=await api('/api/admin/pages',{method:'DELETE',persistence:true,body:JSON.stringify({id,expectedVersion,expectedLifecycleToken:expectedPageLifecycle(meta)})});
  verifyPageLifecycleAck(result?.data,expectedPageLifecycle(meta),{changed:true});if(result?.data?.id!==id||result.data.deleted!==true)throw persistenceError('A törlés eredménye nem ellenőrizhető.', 'AMBIGUOUS_WRITE');
  if(initialState)finishPersistence(initialState);
  if(wasCurrent&&state===initialState){
   if(state.persistence.dirty||pendingEditorInput()){await loadPages();showRevisionConflict(new Error('Az oldal törölve, de közben helyi módosítás keletkezett. Exportáld a helyi változatot, majd nyiss másik oldalt.'),id);return}
   state=null;revisionHistory=[];rememberPageId(null);flushRichTextDraft=null;
  }
  await loadPages();setStatus(persistenceStatus());
 }catch(error){if(initialState)finishPersistence(initialState);if(wasCurrent&&state===initialState)showWriteRecovery(error,id,'delete');else showError(error)}
}
async function loadPages(){creatorPageCapacityLimit=10;setStatus('Oldalak betöltése…');verifiedRouteOrigins=[];verifiedRouteOriginsComplete=true;const data=await api('/api/admin/pages');if(!Array.isArray(data.data))throw new Error('Hibás oldallistázó válasz');verifiedRouteOrigins=Array.isArray(data.verifiedRouteOrigins)?data.verifiedRouteOrigins.filter(value=>typeof value==='string'):[];verifiedRouteOriginsComplete=data.verifiedRouteOriginsComplete!==false;const archiveData=await api('/api/admin/pages?archived=1&meta=1');if(!Array.isArray(archiveData.data))throw new Error('Hibás archívum-válasz');pageListLifecycleToken=readPageLifecycleToken(data.listLifecycleToken);for(const row of [...data.data,...archiveData.data]){readPageLifecycleToken(row.lifecycleToken);readPageLifecycleToken(row.listLifecycleToken)}pages=data.data;archivedPages=archiveData.data;creatorPageCapacityLimit=creatorScope&&data.pageCapacityLimit===11?11:10;renderPageList();const initialId=initialPageId(requestedPageId(),pages);if(!state&&initialId)await loadPage(initialId);else if(state){renderPageList();syncPublishControls();setStatus(persistenceStatus())}else{rememberPageId(null);setStatus('Nincs oldal')}}
// Recovery gets a bounded, fixed vocabulary. Raw validator messages can
// include untrusted IDs/labels, so never expose any matched substring.
function loadRecoveryCategories(error){
 const raw=error instanceof Error?error.message:'';
 const kinds=[
  [/missing child \[invalid\]|invalid child id|children must be an array|invalid children collection/i,'Hibás gyermeklista'],
  [/missing child |missing node/i,'Hiányzó gyermekhivatkozás'],
  [/duplicate child id/i,'Ismételt gyermekhivatkozás'],
  [/invalid node(?::| record:)/i,'Hibás elemrekord'],
  [/page id mismatch/i,'Oldalazonosító eltérés'],
  [/maximum hierarchy depth exceeded/i,'Rétegmélységi korlát'],
  [/maximum page (?:node|child reference) count exceeded/i,'Rétegszám-korlát'],
  [/töréspont/i,'Töréspont-regiszter'],
  [/documentumazonosító|dokumentumazonosító|page must be an object|page\.id and page\.rootId|page\.nodes must be an object|root node missing/i,'Hibás oldalszerkezet']
 ];
 const labels=kinds.filter(([pattern])=>pattern.test(raw)).map(([,label])=>label);
 return 'Ellenőrzési kategória: '+(labels.length?labels.join(', '):'Nem támogatott dokumentum')+'.';
}
async function loadPage(id,{discardConfirmed=false}={}){
 closeLocalDraftCompare();
 if(state?.persistence?.saving){renderPageList();setStatus(persistenceStatus());return false}
 if(!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false){renderPageList();return false}
 if((state?.persistence?.dirty||persistenceBlocked())&&!discardConfirmed&&!confirm('Nem mentett vagy nem ellenőrzött módosítások vannak. Elveted őket az oldal betöltésével?')){pageLoadRequestSequence++;renderPageList();setStatus(persistenceStatus());return false}
 const requestSequence=++pageLoadRequestSequence,loadingState=state,loadingSnapshot=JSON.stringify(state?.document??null);
 setStatus('Oldal betöltése…');const meta=pages.find(x=>x.id===id);if(!meta)throw new Error('Az oldal nem található.');
 let data;
 try{data=await api('/api/admin/editor?pageId='+encodeURIComponent(id),{persistence:true,safeDiagnostic:true})}catch(error){
  if(requestSequence!==pageLoadRequestSequence)return false;
  const denied=Number(error?.status)===401||Number(error?.status)===403;
  const message=denied?'Ehhez az oldalhoz jelenleg nincs aktív hozzáférés. Az aktuális oldal és a helyi módosítások megmaradnak; ellenőrizd a jogosultságot, majd próbáld újra.':'Az oldal most nem tölthető be. Az aktuális oldal és a helyi módosítások megmaradnak; próbáld újra később.';
  diagnostics.add({source:'api',code:denied?'SANCI-EDITOR-PERM-E001':'SANCI-EDITOR-LOAD-E001',message,context:'/api/admin/editor'});
  const safeError=new Error(message);safeError.diagnosticRecorded=true;safeError.editorRecoveryStatus=denied?'Oldalbetöltési hiba — nincs aktív hozzáférés; az aktuális oldal és a helyi módosítások megmaradnak.':'Oldalbetöltési hiba — az oldal nem érhető el; az aktuális oldal és a helyi módosítások megmaradnak.';throw safeError;
 }
 if(requestSequence!==pageLoadRequestSequence)return false;
 const hadRename=Boolean(pendingLayerRename);
 const renameReady=state===loadingState&&flushLayerRename();
 if(state===loadingState&&hadRename&&renameReady)renderLayers();
 if(state!==loadingState||state?.persistence?.saving||!renameReady||pendingEditorInput()||JSON.stringify(state?.document??null)!==loadingSnapshot){renderPageList();setStatus('Az oldal betöltése megszakadt: közben helyi módosítás történt.');return false}
 const snapshot=data?.data,document=snapshot?.page?.document,revisions=snapshot?.revisions;
 let loadedRevision,loadedState;
 try{
  if(!canonical(document,id))throw new Error('A szerver dokumentumazonosítója vagy verziója nem érvényes.');
  const latestRevision=editorSnapshotVersion(snapshot);
  // Validate before altering the current document or visible list metadata.
  const modelPage=document.pages[id],authored=Object.hasOwn(modelPage.settings??{},'authoredBreakpoints');if(authored&&snapshot.authoredBreakpointsReady!==true&&snapshot.authoredBreakpointsFrozen!==true)throw Error('A szerkesztett töréspont funkció még nincs engedélyezve.');
  const registry=authored?bindAuthoredViewport(document,{siteId:document.siteId,pageId:id,expectedDocumentRevision:latestRevision,expectedPageRevision:latestRevision}).registry:undefined;
  const nextState=createEditorState(document,{allowInvalidAuthoredContent:true,allowInvalidPageInteractions:true,registry,enableAuthoredBreakpoints:snapshot.authoredBreakpointsReady===true});
  nextState.document.revision=latestRevision;nextState.document.pages[id].revision=latestRevision;markSaved(nextState,latestRevision);nextState.persistence.authoredFrozen=snapshot.authoredBreakpointsFrozen===true;
  loadedRevision=latestRevision;loadedState=nextState;
 }catch(validationError){
  const categories=loadRecoveryCategories(validationError);
  const message='A kiválasztott oldal hibás vagy nem támogatott dokumentumot tartalmaz. A jelenlegi oldal és a helyi módosítások megmaradtak; próbáld újra később.';
  diagnostics.add({source:'validation',code:'SANCI-VALID-DOC-E001',message:'A kiválasztott oldal dokumentuma nem tölthető be; az aktív oldal és a helyi módosítások megmaradtak. '+categories,context:'/api/admin/editor'});
  const error=new Error(message+' '+categories);error.diagnosticRecorded=true;error.editorRecoveryStatus='Oldalbetöltési hiba — az aktuális oldal és a helyi módosítások megmaradnak.';throw error;
 }
 const latestRevision=loadedRevision,nextState=loadedState;
 const serverPage=snapshot.page;
 nextState.persistence.expectedLifecycleToken=readPageLifecycleToken(serverPage.lifecycleToken);
 nextState.persistence.expectedParentPageId=Object.hasOwn(serverPage,'parentPageId')?serverPage.parentPageId??null:meta.parentPageId??null;
 resetMobileMultiSelectForPageChange();revisionHistory=revisions;
 meta.revision=latestRevision;meta.content=document;meta.parentPageId=nextState.persistence.expectedParentPageId;meta.lifecycleToken=nextState.persistence.expectedLifecycleToken;
 for(const key of ['title','slug','description','isPublished','publishedRevisionId','publishedSlug','hasUnpublishedChanges','publishedParentPageId'])if(Object.hasOwn(serverPage,key))meta[key]=serverPage[key];
 meta.publishedRevisionVersion=meta.publishedRevisionId?Number(revisions.find(rev=>rev.id===meta.publishedRevisionId)?.version||0):0;
 attachLocalCrashPage(snapshot,nextState);state=nextState;clearPersistenceRecovery();rememberPageId(id);renderPageList();render();setStatus(persistenceStatus());return true;
}
async function rollbackToRevision(version){
 if(state?.persistence?.authoredFrozen){setStatus(persistenceStatus());return;}
 const hadPendingRename=Boolean(pendingLayerRename?.dirty?.());
 if(!state||state.persistence.saving||persistenceBlocked()||!flushLayerRename()||!commitActiveInspectorControl()||inspectorValidationError()||flushRichTextDraft?.()===false)return;
 if(state.persistence.dirty){setStatus(hadPendingRename?'Előbb mentsd a rétegnév módosítását a visszaállításhoz.':'Előbb mentsd az aktuális módosításokat a visszaállításhoz.');return}
 const current=page(),latest=state.persistence.lastSavedRevision;
 if(!current||!Number.isSafeInteger(version)||version<1||version===latest)return;
 if(!confirm(`Biztosan visszaállítod a(z) v${version} revisiont?\n\nA jelenlegi mentett draft nem vész el véglegesen: a visszaállítás új revisionként jön létre.`))return;
 const rollbackState=state,rollbackSnapshot=JSON.stringify(state.document),expectedOwnerUserId=loadedEditorScopes.get(state)?.ownerUserId;
 beginPersistence(rollbackState,`v${version} visszaállítása…`);
 try{
  const result=await api('/api/admin/editor?pageId='+encodeURIComponent(current.id),{method:'PUT',persistence:true,body:JSON.stringify({pageId:current.id,version,expectedVersion:latest,expectedLifecycleToken:rollbackState.persistence.expectedLifecycleToken,...(expectedOwnerUserId?{expectedOwnerUserId}:{})})});
  verifySaveResponse(result,current.id,latest,false);verifyPageLifecycleAck(result?.data,rollbackState.persistence.expectedLifecycleToken);
  if(expectedOwnerUserId&&Object.hasOwn(result?.data||{},'ownerUserId')&&result.data.ownerUserId!==expectedOwnerUserId)throw persistenceError('A visszaállítás fiókazonossága eltér.', 'EDITOR_ACCOUNT_CHANGED');
  finishPersistence(rollbackState);
  if(state!==rollbackState)return;
  const hadRename=Boolean(pendingLayerRename),renameReady=flushLayerRename();
  if(hadRename&&renameReady)renderLayers();
  if(!renameReady||pendingEditorInput()||JSON.stringify(state.document)!==rollbackSnapshot){showRevisionConflict(new Error('A visszaállítás elkészült, de közben helyi módosítás keletkezett; a helyi változatot megőriztük.'),current.id);return}
  if(await loadPage(current.id,{discardConfirmed:true}))setStatus(`v${version} visszaállítva`);
  else if(state===rollbackState&&!state.persistence.conflict)showRevisionConflict(new Error('A visszaállítás elkészült, de a helyi változat nem cserélhető le biztonságosan.'),current.id);
 }catch(e){finishPersistence(rollbackState);if(state===rollbackState)showWriteRecovery(e,current.id,'rollback')}
}
function pageSlugFromTitle(value){return String(value||'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80).replace(/-+$/g,'')}
function pageStartScope(){return {siteId:state?.document?.siteId,customTemplates:savedEditorTemplates}}
function savedTemplateListItems(items,siteId){
 if(!Array.isArray(items)||items.some(item=>!item||typeof item.id!=='string'||item.siteId!==siteId||!['user','site'].includes(item.visibilityScope)||typeof item.name!=='string'||!item.name.trim()||item.name.length>160||!Number.isSafeInteger(item.templateVersion)||item.templateVersion<1||!Number.isSafeInteger(item.revision)||item.revision<1||typeof item.updatedAt!=='string'||!Number.isFinite(Date.parse(item.updatedAt))))throw new Error('A sablonkönyvtár válasza nem érvényes.');
 return items.map(item=>({...item,siteId,version:item.templateVersion,preview:[item.visibilityScope==='site'?'Webhelyi sablon':'Saját sablon',item.description||'Leválasztott piszkozatként alkalmazható.',`Sablonverzió ${item.templateVersion}`],category:Object.hasOwn(SAVED_TEMPLATE_CATEGORIES,item.category)?item.category:'page'}));
}
async function fetchSavedTemplateList(ownerUserId,siteId,archived=false){
 const query=new URLSearchParams({expectedOwnerId:ownerUserId,expectedSiteId:siteId});if(archived)query.set('archived','1');
 const response=await api('/api/admin/editor-templates?'+query.toString());return savedTemplateListItems(response?.data?.items,siteId);
}
async function loadSavedPageTemplates(){
 const ownerUserId=paletteFavoritesUserId,siteId=state?.document?.siteId;
 const scope=ownerUserId&&siteId?`${ownerUserId}:${siteId}`:'';
 if(!scope){savedEditorTemplates=[];savedEditorArchivedTemplates=[];savedEditorTemplatesScope='';savedEditorTemplatesOwnerId='';savedEditorTemplatesLoadFailed=false;savedEditorArchivedTemplatesLoaded=false;savedEditorTemplateStatusMessage='';return false}
 if(savedEditorTemplatesScope!==scope){savedEditorTemplates=[];savedEditorArchivedTemplates=[];savedEditorTemplatesScope=scope;savedEditorTemplatesOwnerId=ownerUserId;savedEditorTemplatesLoadFailed=false;savedEditorArchivedTemplatesLoaded=false;savedEditorTemplateStatusMessage=''}
 try{
  const items=await fetchSavedTemplateList(ownerUserId,siteId);
  if(paletteFavoritesUserId!==ownerUserId||state?.document?.siteId!==siteId)return false;
  savedEditorTemplatesLoadFailed=false;savedEditorTemplates=items;
  if(savedEditorTemplateArchiveOpen){savedEditorArchivedTemplates=await fetchSavedTemplateList(ownerUserId,siteId,true);if(paletteFavoritesUserId!==ownerUserId||state?.document?.siteId!==siteId)return false;savedEditorArchivedTemplatesLoaded=true}
  renderSavedEditorTemplateManager();
  return true;
 }catch(error){
  if(paletteFavoritesUserId===ownerUserId&&state?.document?.siteId===siteId){savedEditorTemplates=[];savedEditorTemplatesLoadFailed=true;$('#newPageTemplateStatus').textContent='A saját sablonkönyvtár most nem érhető el. A gyári sablonok továbbra is használhatók.';}
  return false;
 }
}
function renderSavedEditorTemplateManager(){
 const section=$('#editorTemplateManagement'),list=$('#editorTemplateManagementList'),toggle=$('#toggleArchivedEditorTemplates');if(!section||!list||!toggle)return;
 section.hidden=!savedEditorTemplateManagerOpen;
 const managerButton=$('#manageSavedEditorTemplates');if(managerButton){managerButton.setAttribute('aria-expanded',String(savedEditorTemplateManagerOpen));managerButton.disabled=savedEditorTemplateMutationBusy}
 toggle.textContent=savedEditorTemplateArchiveOpen?'Aktív sablonok megjelenítése':'Archív sablonok megjelenítése';toggle.setAttribute('aria-expanded',String(savedEditorTemplateArchiveOpen));
 const items=savedEditorTemplateArchiveOpen?savedEditorArchivedTemplates:savedEditorTemplates;list.replaceChildren();
 $('#editorTemplateManagementStatus').textContent=savedEditorTemplatesLoadFailed?'A könyvtár nem érhető el. Frissítsd az ablakot, mielőtt újra próbálkozol.':savedEditorTemplateMutationBusy?'Sablonművelet folyamatban…':savedEditorTemplateStatusMessage|| (items.length?`${items.length} ${savedEditorTemplateArchiveOpen?'archív ':'aktív '}sablon ezen a webhelyen.`:savedEditorTemplateArchiveOpen?'Nincs archivált sablon.':'Nincs mentett sablon ezen a webhelyen.');
 $('#savedEditorTemplateTransfer')?.remove();
 if(!savedEditorTemplateManagerOpen)return;
 if(!savedEditorTemplateArchiveOpen)renderSavedTemplateTransfer(list);
 for(const item of items){
  const row=document.createElement('li'),heading=document.createElement('div');heading.className='editor-template-row-heading';const title=document.createElement('strong');title.textContent=item.name;const meta=document.createElement('small');meta.textContent=`${item.visibilityScope==='site'?'Webhelyi megosztás':'Privát · csak a tulajdonos'} · v${item.templateVersion} · módosítva ${new Date(item.updatedAt).toLocaleDateString('hu-HU')}`;title.append(meta);heading.append(title);row.append(heading);const details=document.createElement('p');details.className='editor-template-meta';details.textContent=SAVED_TEMPLATE_CATEGORIES[item.category]+(item.description?' · '+item.description:'');row.append(details);
  const actions=document.createElement('div');actions.className='editor-template-row-actions';
  if(savedEditorTemplateArchiveOpen){const restore=document.createElement('button');restore.type='button';restore.textContent='Visszaállítás';restore.disabled=savedEditorTemplateMutationBusy;restore.setAttribute('aria-label',`${item.name} visszaállítása`);restore.onclick=()=>mutateSavedEditorTemplate(item,'restore');actions.append(restore)}
  else{
   // Template actions live inside the page-start form. Never nest another
   // form here or let Enter/submit create an unintended page.
   const beginNameAction=(trigger,action)=>{
    row.querySelector('.editor-template-rename-form')?.remove();
    const fields=document.createElement('div');fields.className='editor-template-rename-form';
    const label=document.createElement('label');label.textContent=action==='rename'?'Új sablonnév':action==='share'?'A webhelyi másolat neve':'A saját másolat neve';
    const input=document.createElement('input');input.name='name';input.maxLength=160;input.required=true;input.value=action==='rename'?item.name:`${item.name} – ${action==='share'?'megosztott':'másolat'}`.slice(0,160);
    label.append(input);
    if(action==='share'){const help=document.createElement('p');help.className='editor-template-meta';help.textContent='Új, önálló másolat készül az aktív webhely szerkesztői számára. Nem lesz nyilvános, és a privát eredeti megmarad.';fields.append(help)}
    const save=document.createElement('button');save.type='button';save.textContent=action==='rename'?'Név mentése':action==='share'?'Megosztott másolat létrehozása':'Másolat mentése';
    const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Mégse';cancel.onclick=()=>{fields.remove();trigger.focus()};
    fields.append(label,save,cancel);row.append(fields);input.focus();input.select();
    save.onclick=()=>{if(input.reportValidity())mutateSavedEditorTemplate(item,action,input.value.trim())};
    input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();save.click()}});
   };
   const duplicate=document.createElement('button');duplicate.type='button';duplicate.textContent='Saját másolat';duplicate.disabled=savedEditorTemplateMutationBusy;duplicate.setAttribute('aria-label',`${item.name} saját másolat készítése`);duplicate.onclick=()=>beginNameAction(duplicate,'duplicate');
   const rename=document.createElement('button');rename.type='button';rename.textContent='Átnevezés';rename.disabled=savedEditorTemplateMutationBusy;rename.setAttribute('aria-label',`${item.name} átnevezése`);rename.onclick=()=>beginNameAction(rename,'rename');
   const share=document.createElement('button');share.type='button';share.textContent='Megosztott másolat';share.disabled=savedEditorTemplateMutationBusy;share.setAttribute('aria-label',`${item.name} megosztott másolat készítése`);share.onclick=()=>beginNameAction(share,'share');
   const edit=document.createElement('button');edit.type='button';edit.textContent='Adatok szerkesztése';edit.disabled=savedEditorTemplateMutationBusy;edit.setAttribute('aria-label',`${item.name} adatainak szerkesztése`);edit.onclick=()=>{
    row.querySelector('.editor-template-metadata')?.remove();
    const fields=document.createElement('fieldset');fields.className='editor-template-metadata';
    const legend=document.createElement('legend');legend.textContent='Sablon adatai';fields.append(legend);
    const field=(labelText,control)=>{const label=document.createElement('label');label.textContent=labelText;label.append(control);fields.append(label);return control};
    const name=field('Sablon neve',document.createElement('input'));name.maxLength=160;name.required=true;name.value=item.name;
    const description=field('Leírás',document.createElement('textarea'));description.maxLength=500;description.rows=3;description.value=item.description||'';
    const category=field('Kategória',document.createElement('select'));for(const [value,label] of Object.entries(SAVED_TEMPLATE_CATEGORIES))category.add(new Option(label,value));category.value=item.category;
    const buttons=document.createElement('div');buttons.className='editor-template-row-actions';
    const save=document.createElement('button');save.type='button';save.textContent='Adatok mentése';
    const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Mégse';cancel.onclick=()=>{fields.remove();edit.focus()};
    save.onclick=()=>{if(!name.reportValidity())return;mutateSavedEditorTemplate(item,'metadata',name.value.trim(),{description:description.value.trim(),category:category.value})};
    fields.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target===name){event.preventDefault();save.click()}});
    buttons.append(save,cancel);fields.append(buttons);row.append(fields);name.focus();
   };
   const current=page(),canRefresh=Boolean(current?.id&&state?.document?.siteId===item.siteId&&!state?.persistence?.saving&&!state?.persistence?.dirty&&!persistenceBlocked());
   const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Frissítés az aktuális oldalból';refresh.disabled=savedEditorTemplateMutationBusy||!canRefresh;refresh.setAttribute('aria-label',`${item.name} frissítése az aktuális mentett oldalból`);refresh.title=canRefresh?'A sablon új verziója a szerveren mentett oldalból készül. A publikált oldal változatlan.':'Előbb mentsd az aktuális oldalt, és várd meg a mentés befejezését.';refresh.onclick=()=>{if(confirm(`Frissíted a(z) „${item.name}” sablont a jelenlegi oldal utolsó mentett változatából? Ez a sablont használó jövőbeli új oldalakat érinti; a mostani oldal és a publikált webhely nem változik.`))mutateSavedEditorTemplate(item,'update')};
   const archive=document.createElement('button');archive.type='button';archive.textContent='Archiválás';archive.disabled=savedEditorTemplateMutationBusy;archive.setAttribute('aria-label',`${item.name} archiválása`);archive.onclick=()=>{if(confirm(`Archiválod ezt a sablont: „${item.name}”? A törlés helyett visszaállítható archívumba kerül.`))mutateSavedEditorTemplate(item,'archive')};actions.append(duplicate);if(item.visibilityScope==='user')actions.append(share);actions.append(rename,edit,refresh,archive)
  }
  const exportButton=document.createElement('button');exportButton.type='button';exportButton.textContent='Webhelyi JSON export';exportButton.disabled=savedEditorTemplateMutationBusy;exportButton.setAttribute('aria-label',`${item.name} webhelyi JSON exportálása`);exportButton.onclick=()=>exportSavedTemplate(item,savedEditorTemplateArchiveOpen,false);actions.append(exportButton);
  const portableExportButton=document.createElement('button');portableExportButton.type='button';portableExportButton.textContent='Megosztható JSON export';portableExportButton.disabled=savedEditorTemplateMutationBusy;portableExportButton.title='Csak általános, médiatár- és platformkapcsolat nélküli elemek vihetők át másik webhelyre.';portableExportButton.setAttribute('aria-label',`${item.name} másik webhelyen megosztható JSON exportálása`);portableExportButton.onclick=()=>exportSavedTemplate(item,savedEditorTemplateArchiveOpen,true);actions.append(portableExportButton);
  row.append(actions);list.append(row);
 }
}
function savedTemplateTransferScope(){
 const ownerUserId=paletteFavoritesUserId,siteId=state?.document?.siteId,scope=ownerUserId&&siteId?`${ownerUserId}:${siteId}`:'';
 return scope&&scope===savedEditorTemplatesScope&&ownerUserId===savedEditorTemplatesOwnerId?{ownerUserId,siteId,scope}:null;
}
function sameSavedTemplateTransferScope(context){const current=savedTemplateTransferScope();return Boolean(current&&current.scope===context.scope&&current.ownerUserId===context.ownerUserId&&current.siteId===context.siteId)}
function savedTemplateTransferError(message){const output=$('#editorTemplateManagementError');output.textContent=message;output.hidden=false}
function renderSavedTemplateTransfer(list){
 const context=savedTemplateTransferScope();
 const fields=document.createElement('fieldset');fields.id='savedEditorTemplateTransfer';fields.className='editor-template-metadata';fields.disabled=!context||savedEditorTemplateMutationBusy||savedEditorTemplatesLoadFailed;
 const legend=document.createElement('legend');legend.textContent='Sablonfájl importálása';fields.append(legend);
 const help=document.createElement('p');help.className='editor-template-meta';help.textContent='A webhelyi fájl ezen a webhelyen importálható. A megosztható fájl általános tartalmat visz másik webhelyre új privát sablonként; platformkapcsolatot, űrlapot, médiatár-függőséget és egyedi kódot nem tartalmazhat. Mindkét import leválasztott piszkozat; meglévő sablon, oldal és publikált tartalom nem változik.';fields.append(help);
 const fileLabel=document.createElement('label');fileLabel.textContent='Sablon JSON-fájl';const file=document.createElement('input');file.type='file';file.accept='.json,application/json';fileLabel.append(file);fields.append(fileLabel);
 const nameLabel=document.createElement('label');nameLabel.textContent='Új privát sablon neve';const name=document.createElement('input');name.type='text';name.maxLength=160;name.disabled=true;nameLabel.append(name);fields.append(nameLabel);
 const status=document.createElement('p');status.className='editor-template-meta';status.setAttribute('role','status');fields.append(status);
 const submit=document.createElement('button');submit.type='button';submit.textContent='Importálás privát sablonként';submit.disabled=true;fields.append(submit);list.before(fields);
 let selected=null,sequence=0;
 function canImport(){return selected&&name.value.trim()&&name.value.trim().length<=160&&sameSavedTemplateTransferScope(context)&&!savedEditorTemplateMutationBusy}
 name.oninput=()=>{submit.disabled=!canImport()};
 name.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();if(!submit.disabled)submit.click()}};
 file.onchange=async()=>{
  const generation=++sequence,chosen=file.files?.[0];selected=null;submit.disabled=true;name.disabled=true;name.value='';status.textContent='';
  if(!chosen||!context)return;
  try{
   if(chosen.size>SAVED_TEMPLATE_TRANSFER_MAX_BYTES)throw new Error('A sablonfájl túl nagy (200 KB).');
   const raw=new TextDecoder('utf-8',{fatal:true}).decode(await chosen.arrayBuffer());
   const manifest=validateTransferForScope(JSON.parse(raw),context.siteId);
   if(generation!==sequence||!fields.isConnected||!sameSavedTemplateTransferScope(context))return;
   selected=manifest;name.value=`${manifest.name} – import`.slice(0,160);name.disabled=false;status.textContent=`Ellenőrzött ${manifest.transferScope==='portable'?'megosztható, másik webhelyen is használható':'webhelyi'} sablonfájl: ${manifest.name} · ${SAVED_TEMPLATE_CATEGORIES[manifest.category]} · ${Object.keys(manifest.document.pages[manifest.document.activePageId].nodes).length} elem.`;submit.disabled=!canImport();
  }catch(error){if(generation===sequence&&fields.isConnected&&sameSavedTemplateTransferScope(context))status.textContent=error instanceof Error?error.message:'A sablonfájl nem olvasható.'}
 };
 submit.onclick=()=>{if(canImport())importSavedTemplate(context,selected,name.value.trim())};
}
function validateTransferForScope(manifest,siteId){
 if(manifest?.version!==2)return validateSavedTemplateTransfer(manifest,siteId);
 if(!canAuthorBreakpoints(state)||manifest.siteId!==siteId)throw Error('A szerkesztett töréspontos sablon ezen a webhelyen nem érhető el.');const document=manifest.document,pageId=document?.activePageId,source=document?.pages?.[pageId];const registry=bindAuthoredViewport(document,{siteId,pageId,expectedDocumentRevision:document.revision,expectedPageRevision:source?.revision}).registry;return validateSavedTemplateTransfer(manifest,siteId,registry);
}
async function exportSavedTemplate(item,archived,portable=false){
 const context=savedTemplateTransferScope();if(!context||item.siteId!==context.siteId||savedEditorTemplateMutationBusy||savedEditorTemplatesLoadFailed)return;
 $('#editorTemplateManagementError').hidden=true;savedEditorTemplateMutationBusy=true;renderSavedEditorTemplateManager();
 try{
  const query=new URLSearchParams({id:item.id,export:'1',expectedOwnerId:context.ownerUserId,expectedSiteId:context.siteId});if(archived)query.set('archived','1');if(portable)query.set('portable','1');
  const response=await api('/api/admin/editor-templates?'+query.toString());
  if(!sameSavedTemplateTransferScope(context))return;
  if(response?.data?.id!==item.id||response.data.siteId!==context.siteId||response.data.revision!==item.revision)throw new Error('A sablon közben megváltozott. A letöltés nem indult el; frissítsd a listát.');
  const manifest=validateTransferForScope(response.data.manifest,context.siteId);
  if(response.data.transferScope!==(portable?'portable':'site')||manifest.transferScope!==(portable?'portable':undefined))throw new Error('A szerver nem igazolta vissza a kért sablonmegosztási hatókört.');
  if(portable){manifest.siteId='*';manifest.document.siteId='*'}
  if(manifest.name!==item.name||manifest.description!==item.description||manifest.category!==item.category)throw new Error('A sablonfájl adatai nem egyeznek a kiválasztott sablonnal.');
  const blob=new Blob([JSON.stringify(manifest)],{type:'application/json'}),objectUrl=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=objectUrl;link.download=`youfreely-sablon-${item.id.slice(0,8)}${portable?'-megoszthato':''}.json`;document.body.append(link);try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000)}
  savedEditorTemplateStatusMessage=portable?'A megosztható sablonfájl letöltése elindult. Másik webhelyen új privát sablonként importálható; az eredeti változatlan.':'A webhelyi JSON-sablonfájl letöltése elindult. Új, leválasztott másolat; az eredeti változatlan.';
 }catch(error){if(sameSavedTemplateTransferScope(context))savedTemplateTransferError(error instanceof Error?error.message:'A sablonfájl exportálása nem sikerült.')}
 finally{savedEditorTemplateMutationBusy=false;renderSavedEditorTemplateManager()}
}
async function importSavedTemplate(context,manifest,name){
 if(!sameSavedTemplateTransferScope(context)||savedEditorTemplateMutationBusy||savedEditorTemplatesLoadFailed||!name||name.length>160)return;
 $('#editorTemplateManagementError').hidden=true;savedEditorTemplateMutationBusy=true;renderSavedEditorTemplateManager();
 try{
  const response=await api('/api/admin/editor-templates',{method:'POST',body:JSON.stringify({action:'import',expectedOwnerId:context.ownerUserId,expectedSiteId:context.siteId,name,manifest})});
  if(!sameSavedTemplateTransferScope(context))return;
  const data=response?.data;
  if(typeof data?.id!=='string'||data.siteId!==context.siteId||data.visibilityScope!=='user'||data.name!==name||data.description!==manifest.description||data.category!==manifest.category||data.revision!==1||data.templateVersion!==1||data.schemaVersion!==1||data.archivedAt!==null)throw new Error('A szerver nem igazolta vissza az új privát sablont. Frissítsd a könyvtárat.');
  if(!await loadSavedPageTemplates())throw new Error('A sablon mentve, de a könyvtár frissítése nem sikerült. Frissítsd a listát az aktuális állapot ellenőrzéséhez.');
  if(!sameSavedTemplateTransferScope(context))return;
  savedEditorTemplateStatusMessage='Az új privát sablon importálása elkészült. Meglévő sablon, piszkozat vagy publikált oldal nem változott.';renderPageStartCards();
 }catch(error){if(sameSavedTemplateTransferScope(context))savedTemplateTransferError(error instanceof Error?error.message:'A sablon importálása nem sikerült.')}
 finally{savedEditorTemplateMutationBusy=false;renderSavedEditorTemplateManager()}
}
async function mutateSavedEditorTemplate(item,action,name='',metadata={}){
 const ownerUserId=paletteFavoritesUserId,siteId=state?.document?.siteId,currentPageId=action==='update'?page()?.id:null,scope=ownerUserId&&siteId?`${ownerUserId}:${siteId}`:'';
 if(!item||!scope||scope!==savedEditorTemplatesScope||ownerUserId!==savedEditorTemplatesOwnerId||item.siteId!==siteId||savedEditorTemplateMutationBusy)return;
 if(action==='share'&&item.visibilityScope!=='user')return;
 if(action==='update'&&(!currentPageId||state?.persistence?.saving||state?.persistence?.dirty||persistenceBlocked())){const error=$('#editorTemplateManagementError');error.textContent='Mentsd az aktuális oldalt, és várd meg a mentés végét, mielőtt sablont frissítesz.';error.hidden=false;return}
 if(['rename','metadata','duplicate','share'].includes(action)&&(!name||name.length>160)){const error=$('#editorTemplateManagementError');error.textContent='A sablon neve 1–160 karakter legyen.';error.hidden=false;return}
 if(action==='metadata'&&(typeof metadata.description!=='string'||metadata.description.length>500||!Object.hasOwn(SAVED_TEMPLATE_CATEGORIES,metadata.category))){const error=$('#editorTemplateManagementError');error.textContent='Ellenőrizd a sablon leírását és kategóriáját.';error.hidden=false;return}
 $('#editorTemplateManagementError').hidden=true;
 const beforeScope=scope;savedEditorTemplateMutationBusy=true;renderSavedEditorTemplateManager();
 try{
  const response=await api('/api/admin/editor-templates',{method:'POST',body:JSON.stringify({action,id:item.id,expectedRevision:item.revision,...(['rename','duplicate','metadata','share'].includes(action)?{name}:{}),...(action==='metadata'?{description:metadata.description,category:metadata.category}:{}),...(action==='update'?{sourcePageId:currentPageId}:{}),expectedOwnerId:ownerUserId,expectedSiteId:siteId})});
  if(paletteFavoritesUserId!==ownerUserId||state?.document?.siteId!==siteId||savedEditorTemplatesScope!==beforeScope)return;
  if(action==='duplicate'||action==='share'){
   if(typeof response?.data?.id!=='string'||response.data.id===item.id||response.data.sourceId!==item.id||response.data.siteId!==siteId||response.data.visibilityScope!==(action==='share'?'site':'user')||response.data.name!==name||response.data.revision!==1||response.data.templateVersion!==1)throw new Error('A szerver nem igazolta vissza a leválasztott sablonmásolatot és láthatóságát.');
  }else if(response?.data?.id!==item.id||response?.data?.siteId!==siteId||response?.data?.revision!==item.revision+1||(action==='rename'&&response?.data?.name!==name)||(action==='metadata'&&(response?.data?.name!==name||response?.data?.description!==metadata.description||response?.data?.category!==metadata.category||response?.data?.templateVersion!==item.templateVersion||response?.data?.visibilityScope!==item.visibilityScope||response?.data?.archivedAt!==null))||(action==='update'&&response?.data?.templateVersion!==item.templateVersion+1)||(action==='archive'&&!response?.data?.archivedAt)||(action==='restore'&&response?.data?.archivedAt!==null))throw new Error('A szerver nem igazolta vissza a sablon módosítását.');
  savedEditorArchivedTemplates=[];savedEditorArchivedTemplatesLoaded=false;
  if(!await loadSavedPageTemplates())throw new Error('A sablon módosítása mentve, de a könyvtár frissítése nem sikerült. Frissítsd a listát az aktuális állapot ellenőrzéséhez.');
  savedEditorTemplateStatusMessage=action==='share'?'Megosztott webhelyi sablonmásolat készült. A privát eredeti és a publikált oldal változatlan.':action==='duplicate'?'Elkészült a saját, privát sablonmásolat. Az eredeti sablon és a publikált oldal változatlan.':action==='rename'?'A sablon neve elmentve. Az oldal piszkozatát és közzétett változatát ez nem módosította.':action==='metadata'?'A sablon adatai elmentve. A tartalmi verzió, a piszkozat és a publikált oldal változatlan.':action==='update'?'A sablon új verziója elmentve. Az oldal piszkozatát és közzétett változatát ez nem módosította.':action==='archive'?'A sablon az archívumba került; később visszaállítható.':'A sablon visszaállt az aktív könyvtárba.';renderPageStartCards();
 }catch(error){
  if(paletteFavoritesUserId===ownerUserId&&state?.document?.siteId===siteId&&savedEditorTemplatesScope===beforeScope){
   const message=error?.code==='TEMPLATE_REVISION_CONFLICT'?'A sablon közben megváltozott. Frissítettem a listát; ellenőrizd az új állapotot.':error instanceof Error?error.message:'A sablonművelet nem sikerült.';
   savedEditorArchivedTemplates=[];savedEditorArchivedTemplatesLoaded=false;
   try{await loadSavedPageTemplates();renderPageStartCards()}catch{}
   const output=$('#editorTemplateManagementError');output.textContent=message;output.hidden=false;
  }
 }finally{savedEditorTemplateMutationBusy=false;renderSavedEditorTemplateManager()}
}
let previousUnboundSlug='';
function currentTemplateRouteTarget(){
 if(pageStartScope().siteId!=='site-default')return null;
 return sanciRouteForTemplate(pageStartTemplate)||(pageStartTemplate==='sanci-native-site-shell'?{slug:SANCI_SITE_SHELL_SLUG,path:null,shell:true}:null);
}
function syncNewPageRouteChoice({reset=false}={}){
 const choice=$('#newPageRouteChoice'),check=$('#newPageBindRoute'),slug=$('#newPageSlug'),target=currentTemplateRouteTarget();if(!choice||!check||!slug)return;
 if(reset){if(check.checked&&previousUnboundSlug)slug.value=previousUnboundSlug;check.checked=false;slug.readOnly=false;previousUnboundSlug=''}
 choice.hidden=!target;check.disabled=pageCreateBusy||!target;
 if(!target){check.checked=false;slug.readOnly=false;return}
 $('#newPageRouteLabel').textContent=target.shell?'Globális fejléc és lábléc létrehozása':('Kapcsolás a publikus URL-hez: '+target.path);
 $('#newPageRouteHelp').textContent=target.shell?'A mentett piszkozat nem változtat az élő webhelyen. Külön publikálás után a 29 SANCI-útvonal és az Editor natív publikus oldalai ezt a közös fejlécet és láblécet kapják. Az oldalak tartalma nem változik. Visszavonáskor az alapértelmezett keret tér vissza.':'Csak külön Publikálás után vált a kiválasztott élő URL a szerkeszthető verzióra. Visszavonáskor az eredeti fix oldal tér vissza. A többi oldal nem változik.';
 if(check.checked){slug.value=target.slug;slug.readOnly=true}else slug.readOnly=false;
}
function saveTemplatePreference(field,values){
 const ownerUserId=paletteFavoritesUserId;
 if(!ownerUserId||!templatePreferencesReady||accountPreferenceConflicts.has(field))return Promise.resolve(false);
 const normalized=normalizeTemplatePreferenceIds(values,field==='templateFavoriteIds'?MAX_EDITOR_TEMPLATE_FAVORITES:MAX_RECENT_EDITOR_TEMPLATES);
 if(field==='templateFavoriteIds')templateFavoriteIds=normalized;else recentTemplateIds=normalized;
 syncPageStartFilter();
 accountPreferenceWrite=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(paletteFavoritesUserId!==ownerUserId||accountPreferenceConflicts.has(field))return false;
  const body=JSON.stringify({ownerUserId,[field]:normalized,baseRevisions:{[field]:accountPreferenceRevisions[field]}});
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body});
  if(paletteFavoritesUserId!==ownerUserId)return false;
  const revision=saved?.data?.revisions?.[field];if(!Number.isSafeInteger(revision)||revision<accountPreferenceRevisions[field])throw new Error('A fiókbeállítás új verziója nem igazolható.');
  accountPreferenceRevisions[field]=revision;
  const current=field==='templateFavoriteIds'?templateFavoriteIds:recentTemplateIds;
  if(current.join('\0')===normalized.join('\0')){const status=$('#newPageTemplateStatus');if(status)status.textContent=field==='templateFavoriteIds'?'A sablonkedvencek a fiókodhoz mentve.':'A legutóbb használt sablonok a fiókodhoz mentve.'}
  return true;
 }).catch(error=>{
  if(paletteFavoritesUserId!==ownerUserId)return false;
  if(error?.code==='PREFERENCES_CONFLICT'||error?.code==='PREFERENCES_OWNER_CHANGED'){
   accountPreferenceConflicts.add(field);const status=$('#newPageTemplateStatus');if(status)status.textContent='A sablonbeállítást egy másik munkamenet módosította. A választás ebben a munkamenetben megmaradt; töltsd újra az Editort a legfrissebb fiókbeállításhoz.';
  }else{const status=$('#newPageTemplateStatus');if(status)status.textContent='A sablonbeállítás ezen a munkameneten megmaradt, de a fiókszinkron most nem érhető el.'}
  return false;
 });
 return accountPreferenceWrite;
}
function toggleSelectedTemplateFavorite(){
 const template=listEditorTemplates(pageStartScope()).find(item=>item.id===pageStartTemplate),key=templatePreferenceId(template);
 if(!key||!templatePreferencesReady||!paletteFavoritesUserId)return;
 templateFavoriteIds=toggleTemplatePreferenceId(templateFavoriteIds,key);
 const button=$('#newPageTemplateFavorite'),selected=templateFavoriteIds.includes(key);
 if(button){button.setAttribute('aria-pressed',String(selected));button.textContent=selected?'★':'☆';button.setAttribute('aria-label',`${selected?'Eltávolítás a kedvencekből':'Hozzáadás a kedvencekhez'}: ${template.label}`)}
 const status=$('#newPageTemplateStatus');if(status)status.textContent=selected?`${template.label} elmentve a fiókod sablonkedvencei közé.`:`${template.label} eltávolítva a fiókod sablonkedvencei közül.`;
 void saveTemplatePreference('templateFavoriteIds',templateFavoriteIds);
}
function recordRecentTemplate(templateId){
 const template=listEditorTemplates(pageStartScope()).find(item=>item.id===templateId),key=templatePreferenceId(template);
 if(!key||!templatePreferencesReady||!paletteFavoritesUserId)return Promise.resolve(false);
 recentTemplateIds=rememberTemplatePreferenceId(recentTemplateIds,key);
 return saveTemplatePreference('recentTemplateIds',recentTemplateIds);
}
function pageStartTemplateItems(){
 const items=filterEditorTemplates($('#newPageTemplateSearch')?.value||'',$('#newPageTemplateCategory')?.value||'all',pageStartScope()),view=$('#newPageTemplateView')?.value||'all';
 if(view==='favorites')return items.filter(item=>templateFavoriteIds.includes(templatePreferenceId(item)));
 if(view==='recent')return items.filter(item=>recentTemplateIds.includes(templatePreferenceId(item)));
 return items;
}
function emptyTemplateViewMessage(){const view=$('#newPageTemplateView')?.value;return view==='favorites'?'Még nincs sablonkedvenced. A kiválasztott sablon előnézeténél csillagozhatod.':view==='recent'?'Még nem használtál sablont.':'Nincs találat. Módosítsd a keresést vagy a típust.'}
function syncPageStartFilter(){
  const cards=$('#newPageTemplates'),search=$('#newPageTemplateSearch'),category=$('#newPageTemplateCategory');
  if(!cards||!search||!category)return;
  const pageCount=pages.length+archivedPages.length,pageLimitReached=Boolean(creatorScope)&&pageCount>=creatorPageCapacityLimit,capacityError=$('#newPageError');
  if(capacityError){if(pageLimitReached){capacityError.textContent=`Elérted a webhely ${creatorPageCapacityLimit} oldalas keretét (${pageCount}/${creatorPageCapacityLimit}). Az archivált oldalak is beleszámítanak.`;capacityError.hidden=false}else if(/^Elérted a webhely (?:10|11) oldalas keretét/.test(capacityError.textContent)){capacityError.textContent='';capacityError.hidden=true}}
  const matching=new Set(pageStartTemplateItems().map(item=>item.id));
  const buttons=[...cards.querySelectorAll('[data-template-id]')];
  const visible=buttons.filter(card=>matching.has(card.dataset.templateId));
  const selectedVisible=visible.some(card=>card.dataset.templateId===pageStartTemplate);
  for(const card of buttons){
    card.hidden=!matching.has(card.dataset.templateId);
    card.disabled=pageCreateBusy;
    card.tabIndex=!card.hidden&&(selectedVisible?card.dataset.templateId===pageStartTemplate:card===visible[0])?0:-1;
  }
  $('#newPageTemplateResults').textContent=(visible.length
    ? `${visible.length} / ${buttons.length} sablon${selectedVisible?'':' · Válassz egy látható sablont a létrehozáshoz.'}`
    : emptyTemplateViewMessage())+(savedEditorTemplatesLoadFailed?' · A saját könyvtár jelenleg nem elérhető.':'');
  $('#createNewPage').disabled=pageCreateBusy||!selectedVisible||pageLimitReached;
  search.disabled=pageCreateBusy;category.disabled=pageCreateBusy;const view=$('#newPageTemplateView');if(view)view.disabled=pageCreateBusy;
  $('#cancelNewPage').disabled=pageCreateBusy;$('#cancelNewPageClose').disabled=pageCreateBusy;syncNewPageRouteChoice();
}
function renderPageStartTemplate(templateId=pageStartTemplate){
  if(pageCreateBusy)return false;
  const template=listEditorTemplates(pageStartScope()).find(item=>item.id===templateId);if(!template)return false;
  const changed=pageStartTemplate!==template.id;pageStartTemplate=template.id;if(changed)syncNewPageRouteChoice({reset:true});
  const cards=$('#newPageTemplates'),preview=$('#newPagePreviewContent'),title=$('#newPagePreviewTitle');if(!cards||!preview||!title)return false;
  for(const card of cards.querySelectorAll('[data-template-id]')){const selected=card.dataset.templateId===template.id;card.setAttribute('aria-checked',String(selected));card.tabIndex=selected?0:-1}
  title.textContent=template.label;preview.replaceChildren();if(template.publicPath){const path=document.createElement('li');path.textContent='Forrás: '+template.publicPath+' · új szerkeszthető piszkozat, nem automatikus csere';preview.append(path)}for(const line of template.preview){const item=document.createElement('li');item.textContent=line;preview.append(item)}
  const favorite=$('#newPageTemplateFavorite'),favoriteKey=templatePreferenceId(template),isFavorite=Boolean(favoriteKey&&templateFavoriteIds.includes(favoriteKey));if(favorite){favorite.hidden=!favoriteKey;favorite.disabled=!templatePreferencesReady||!paletteFavoritesUserId||pageCreateBusy;favorite.setAttribute('aria-pressed',String(isFavorite));favorite.textContent=isFavorite?'★':'☆';favorite.setAttribute('aria-label',`${isFavorite?'Eltávolítás a kedvencekből':'Hozzáadás a kedvencekhez'}: ${template.label}`);favorite.title=templatePreferencesReady?'Sablon kedvencek mentése a fiókodhoz':'A sablonkedvencek betöltése folyamatban van.'}
  $('#newPageTemplateStatus').textContent=`Kiválasztva: ${template.label}. A sablon ${template.version}. verziója kompatibilis az Editor ${template.schemaVersion}. sémájával.`;
  syncPageStartFilter();
  return true;
}
function renderPageStartCards(){
  const cards=$('#newPageTemplates'),category=$('#newPageTemplateCategory');if(!cards||!category)return;
  const templates=listEditorTemplates(pageStartScope());
  const brandOption=category.querySelector('option[value="sanci"]');
  if(templates.some(item=>item.category==='sanci')){if(!brandOption)category.add(new Option('SANCI márka','sanci'))}else brandOption?.remove();
  const customOption=category.querySelector('option[value="custom"]');if(templates.some(item=>item.category==='custom')){if(!customOption)category.add(new Option('Saját sablonok','custom'))}else customOption?.remove();
  for(const [key,label] of Object.entries(SAVED_TEMPLATE_CATEGORIES)){const value='custom:'+key,option=Array.from(category.options).find(entry=>entry.value===value);if(templates.some(item=>item.savedCategory===key)){if(!option)category.add(new Option('Mentett · '+label,value))}else option?.remove()}
  cards.replaceChildren();for(const template of templates){
    const card=document.createElement('button');card.type='button';card.className='new-page-template';card.dataset.templateId=template.id;card.setAttribute('role','radio');card.setAttribute('aria-checked','false');card.tabIndex=-1;
    const name=document.createElement('strong');name.textContent=template.label;const description=document.createElement('span');description.textContent=template.description;const version=document.createElement('small');version.textContent=template.category==='custom'?`Sablon ${template.version} · ${SAVED_TEMPLATE_CATEGORIES[template.savedCategory]} · ${template.scope==='site'?'Webhelyi':'Privát'}`:`Sablon ${template.version} · ${template.sectionCount===null?"Egyszerű indítás":template.sectionCount+" szekció"}`;card.append(name,description,version);card.onclick=()=>renderPageStartTemplate(template.id);cards.append(card);
  }
  if(!renderPageStartTemplate(pageStartTemplate)){pageStartTemplate='blank-page';renderPageStartTemplate('blank-page')}
  renderSavedEditorTemplateManager();
 }
function initializePageStartDialog(){
  const cards=$('#newPageTemplates');if(!cards)return;
  renderPageStartCards();
  $('#manageSavedEditorTemplates')?.addEventListener('click',()=>{
    savedEditorTemplateManagerOpen=!savedEditorTemplateManagerOpen;
    renderSavedEditorTemplateManager();
  });
  $('#toggleArchivedEditorTemplates')?.addEventListener('click',async()=>{
    if(!savedEditorTemplateArchiveOpen&&!savedEditorArchivedTemplatesLoaded){
      const ownerUserId=paletteFavoritesUserId,siteId=state?.document?.siteId;if(!ownerUserId||!siteId)return;
      savedEditorTemplateMutationBusy=true;renderSavedEditorTemplateManager();
      const error=$('#editorTemplateManagementError');error.hidden=true;error.textContent='';
      try{const items=await fetchSavedTemplateList(ownerUserId,siteId,true);if(paletteFavoritesUserId!==ownerUserId||state?.document?.siteId!==siteId)return;savedEditorArchivedTemplates=items;savedEditorArchivedTemplatesLoaded=true}
      catch(error){const output=$('#editorTemplateManagementError');output.textContent=error instanceof Error?error.message:'Az archív sablonok nem érhetők el.';output.hidden=false;return}
      finally{savedEditorTemplateMutationBusy=false;renderSavedEditorTemplateManager()}
    }
    savedEditorTemplateArchiveOpen=!savedEditorTemplateArchiveOpen;renderSavedEditorTemplateManager();
  });
  cards.onkeydown=event=>{if(!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(event.key))return;const items=[...cards.querySelectorAll('[role="radio"]:not([hidden]):not(:disabled)')];if(!items.length)return;event.preventDefault();const current=Math.max(0,items.indexOf(document.activeElement)),step=['ArrowRight','ArrowDown'].includes(event.key)?1:-1,next=(current+step+items.length)%items.length;items[next].focus();items[next].click()};
  $('#newPageTemplateSearch').oninput=syncPageStartFilter;$('#newPageTemplateCategory').onchange=syncPageStartFilter;$('#newPageTemplateView').onchange=syncPageStartFilter;$('#newPageTemplateFavorite')?.addEventListener('click',toggleSelectedTemplateFavorite);
  renderPageStartTemplate('blank-page');
  const title=$('#newPageName'),slug=$('#newPageSlug'),dialog=$('#newPageDialog'),form=$('#newPageForm');
  title.oninput=()=>{if(!$('#newPageBindRoute').checked&&slug.dataset.touched!=='true')slug.value=pageSlugFromTitle(title.value)};$('#newPageBindRoute').onchange=()=>{if($('#newPageBindRoute').checked){previousUnboundSlug=slug.value}else{slug.value=previousUnboundSlug||pageSlugFromTitle(title.value);previousUnboundSlug=''}syncNewPageRouteChoice()};slug.oninput=()=>{slug.dataset.touched='true';slug.value=slug.value.toLowerCase()};
  const close=()=>{if(!pageCreateBusy)dialog?.close()};dialog?.addEventListener('cancel',event=>{if(pageCreateBusy)event.preventDefault()});$('#cancelNewPage')?.addEventListener('click',close);$('#cancelNewPageClose')?.addEventListener('click',close);
  form?.addEventListener('submit',async event=>{
    event.preventDefault();if(event.target!==form||pageCreateBusy||!pageStartTemplateItems().some(item=>item.id===pageStartTemplate))return;
    const cleanTitle=title.value.trim(),cleanSlug=slug.value.trim().toLowerCase(),error=$('#newPageError'),button=$('#createNewPage');error.hidden=true;error.textContent='';
    if(!cleanTitle||cleanTitle.length>160){error.textContent='Az oldal neve 1–160 karakter legyen.';error.hidden=false;title.focus();return}
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)||cleanSlug.length>80){error.textContent='A slug kisbetűt, számot és egyes kötőjeleket tartalmazhat.';error.hidden=false;slug.focus();return}
    if(!flushLayerRename()||flushRichTextDraft?.()===false){error.textContent='Előbb fejezd be a mező szerkesztését.';error.hidden=false;return}
    if(!commitActiveInspectorControl()||inspectorValidationError()){
      error.textContent='Az aktuális oldal egyik mezője hibás vagy nincs befejezve. Javítsd a mezőt, majd próbáld újra az új oldal létrehozását.';error.hidden=false;return;
    }
    if(state?.persistence?.saving){error.textContent='Várd meg az aktuális mentés végét.';error.hidden=false;return}
    if(state?.persistence?.dirty){error.textContent='Előbb mentsd az aktuális módosításokat. A helyi változtatások megmaradnak.';error.hidden=false;return}
    let createdId=null;const creationEditor=state,creationOwnerUserId=paletteFavoritesUserId,creationSiteId=state?.document?.siteId;pageCreateBusy=true;syncPageStartFilter();button.disabled=true;title.disabled=true;slug.disabled=true;cards.setAttribute('aria-busy','true');$('#newPageTemplateStatus').textContent='A sablon előkészítése…';
    try{
      const scope=pageStartScope();let document;
      if(!creationEditor||!creationOwnerUserId||!creationSiteId||creationEditor.persistence?.accountChanged)throw new Error('A bejelentkezett fiók vagy webhely nem ellenőrizhető. Frissítsd az Editort.');
      if(pageStartTemplate.startsWith('saved:')){
        const source=savedEditorTemplates.find(item=>`saved:${item.id}`===pageStartTemplate);
        if(!source||source.siteId!==scope.siteId||paletteFavoritesUserId!==savedEditorTemplatesOwnerId)throw new Error('A sablon vagy a bejelentkezett fiók megváltozott. Frissítsd a listát.');
        const query=new URLSearchParams({id:source.id,expectedOwnerId:paletteFavoritesUserId,expectedSiteId:scope.siteId});
        const detail=await api('/api/admin/editor-templates?'+query.toString());
        if(detail?.data?.siteId!==scope.siteId||detail?.data?.id!==source.id)throw new Error('A sablon webhelye megváltozott. Nem készült oldal.');
        document=instantiateSavedPageTemplate(detail.data,{title:cleanTitle,slug:cleanSlug,siteId:scope.siteId});
      }else document=instantiateEditorTemplate(pageStartTemplate,{title:cleanTitle,slug:cleanSlug,bindPublicRoute:$('#newPageBindRoute').checked,...pageStartScope()});
      const id=document.activePageId;
      const result=await api('/api/admin/pages',{method:'POST',body:JSON.stringify({id,title:cleanTitle,slug:cleanSlug,description:document.pages[id].metadata.description||'',isPublished:false,document,expectedOwnerUserId:creationOwnerUserId,expectedListLifecycleToken:pageListLifecycleToken})});
      if(result?.data?.id!==id||result?.data?.isPublished===true)throw new Error('A szerver nem igazolta vissza az új piszkozatot. Ellenőrizd az oldallistát, mielőtt újra próbálkozol.');
      // The write preflight protects the request from an already-stale tab. A
      // shared browser can still switch accounts while the server is handling
      // this POST, so fence the response before refreshing or opening a page.
      let currentSession;try{currentSession=await api('/api/auth/session')}catch{
        if(state===creationEditor&&!creationEditor.persistence?.accountChanged)handleEditorAccountChanged('A fiók a piszkozat létrehozása közben már nem ellenőrizhető. A választ új munkaterületben nem nyitjuk meg.');
        const accountChanged=new Error('A fiók a piszkozat létrehozása közben már nem ellenőrizhető.');accountChanged.code='EDITOR_ACCOUNT_CHANGED';throw accountChanged;
      }
      if(state!==creationEditor||creationEditor.persistence?.accountChanged||creationEditor.document.siteId!==creationSiteId||currentSession?.data?.authenticated!==true||currentSession?.data?.user?.id!==creationOwnerUserId){
        if(state===creationEditor&&!creationEditor.persistence?.accountChanged)handleEditorAccountChanged('A fiók a piszkozat létrehozása közben megváltozott. A választ új munkaterületben nem nyitjuk meg.');
        const accountChanged=new Error('A fiók a piszkozat létrehozása közben megváltozott.');accountChanged.code='EDITOR_ACCOUNT_CHANGED';throw accountChanged;
      }
      createdId=id;void recordRecentTemplate(pageStartTemplate);dialog.close();setStatus('Új oldal piszkozatként létrehozva');await loadPages();
      if(!await loadPage(id))throw new Error('Az új piszkozat létrejött, de az aktuális Editor nem váltott át rá. Ellenőrizd az oldallistát, mielőtt újra próbálkozol.');
      setStatus('Új piszkozat megnyitva — mentés és publikálás külön történik.');
    }catch(e){if(e?.code==='EDITOR_ACCOUNT_CHANGED'){if(state===creationEditor&&!creationEditor.persistence?.accountChanged)handleEditorAccountChanged(e.message||'A fiók a piszkozat létrehozása közben megváltozott. A korábbi munkaterületet újratöltésig elrejtjük.');return}if(createdId){setStatus('A piszkozat létrejött, de nem sikerült automatikusan megnyitni. Frissítsd az oldallistát.');try{await loadPages()}catch{}}else{const code=e?.code;if(code==='PAGE_LIMIT_REACHED'&&creatorScope){creatorPageCapacityLimit=10;try{await loadPages()}catch{}}error.textContent=code==='PAGE_LIMIT_REACHED'?(e.message+' Frissítsd az oldallistát.'):e instanceof Error?e.message:String(e);error.hidden=false;$('#newPageTemplateStatus').textContent='A létrehozás nem sikerült. A kiválasztott sablon és az űrlap adatai megmaradtak.';}}
    finally{pageCreateBusy=false;title.disabled=false;slug.disabled=false;cards.removeAttribute('aria-busy');syncPageStartFilter()}
  });
}
function openSaveTemplateDialog(){
 const current=page(),dialog=$('#saveEditorTemplateDialog');
 if(!current||!current.id||!state?.document?.siteId||!paletteFavoritesUserId){setStatus('A sablon mentéséhez válassz egy mentett oldalt és ellenőrzött fiókot.');return}
 if(state.persistence?.saving||state.persistence?.dirty||persistenceBlocked()){setStatus('Előbb mentsd az aktuális oldal módosításait; a sablon csak a szerver által mentett változatból készül.');return}
 $('#saveEditorTemplateName').value=(current.name||'Új sablon').slice(0,160);
 $('#saveEditorTemplateDescription').value='';$('#saveEditorTemplateCategory').value='page';$('#saveEditorTemplateScope').value='user';$('#saveEditorTemplateError').hidden=true;$('#saveEditorTemplateStatus').textContent='A sablon a szerveren mentett oldalból készül, és alapértelmezésben csak a fiókod számára lesz látható.';
 if(!dialog.open)dialog.showModal();$('#saveEditorTemplateName').focus();
}
function initializeSaveTemplateDialog(){
 const form=$('#saveEditorTemplateForm'),dialog=$('#saveEditorTemplateDialog');if(!form||!dialog)return;
 $('#savePageAsTemplate')?.addEventListener('click',openSaveTemplateDialog);
 $('#cancelSaveEditorTemplate')?.addEventListener('click',()=>dialog.close());$('#cancelSaveEditorTemplateFooter')?.addEventListener('click',()=>dialog.close());
 form.addEventListener('submit',async event=>{
  event.preventDefault();const current=page(),ownerUserId=paletteFavoritesUserId,siteId=state?.document?.siteId,name=$('#saveEditorTemplateName').value.trim(),description=$('#saveEditorTemplateDescription').value.trim(),category=$('#saveEditorTemplateCategory').value,visibilityScope=$('#saveEditorTemplateScope').value,error=$('#saveEditorTemplateError'),button=$('#createEditorTemplate');
  error.hidden=true;error.textContent='';
  if(!current?.id||!ownerUserId||!siteId){error.textContent='A fiók vagy az oldal nem ellenőrizhető.';error.hidden=false;return}
  if(state.persistence?.saving||state.persistence?.dirty||persistenceBlocked()){error.textContent='Mentsd az oldalt, mielőtt sablont készítesz belőle.';error.hidden=false;return}
  if(!name||name.length>160||description.length>500||!Object.hasOwn(SAVED_TEMPLATE_CATEGORIES,category)||!['user','site'].includes(visibilityScope)){error.textContent='Ellenőrizd a sablon nevét, leírását és megosztási módját.';error.hidden=false;return}
  button.disabled=true;$('#saveEditorTemplateStatus').textContent='Sablon mentése…';
  try{
   const response=await api('/api/admin/editor-templates',{method:'POST',body:JSON.stringify({action:'create',expectedOwnerId:ownerUserId,expectedSiteId:siteId,sourcePageId:current.id,name,description,category,visibilityScope})});
   if(paletteFavoritesUserId!==ownerUserId||state?.document?.siteId!==siteId)throw new Error('A fiók vagy a webhely időközben megváltozott. Frissítsd az Editort.');
   if(response?.data?.siteId!==siteId||response?.data?.name!==name||response?.data?.description!==description||response?.data?.category!==category||response?.data?.visibilityScope!==visibilityScope)throw new Error('A szerver nem igazolta vissza a sablon webhelyét és láthatóságát.');
   await loadSavedPageTemplates();dialog.close();setStatus(visibilityScope==='site'?'Sablon mentve és megosztva ezen a webhelyen.':'Sablon személyesen mentve; más fiók nem látja.');
  }catch(cause){const message=cause instanceof Error?cause.message:String(cause);error.textContent=message||'A sablonmentés eredménye nem ellenőrizhető. Frissítsd a sablonlistát, mielőtt újra próbálkozol.';error.hidden=false;$('#saveEditorTemplateStatus').textContent='A mentett oldal nem változott.';error.tabIndex=-1;error.focus({preventScroll:true});error.scrollIntoView({block:'nearest',behavior:'instant'})}
  finally{button.disabled=false}
 });
}
async function createNew(){if(pageCreateBusy||persistenceBlocked()){setStatus(persistenceStatus());return}if(!flushLayerRename()||flushRichTextDraft?.()===false)return;if(state?.persistence?.saving){setStatus('Várd meg az aktuális mentés végét az új oldalhoz.');return}if(state?.persistence?.dirty){setStatus('Előbb mentsd az aktuális módosításokat; a helyi munka megmarad.');return}const dialog=$('#newPageDialog');if(!dialog)return;
 // Opening the page-start flow supersedes an in-flight page-picker request.
 // Otherwise its late response can replace the retained page after Cancel/Escape.
 pageLoadRequestSequence++;if(page()?.id){renderPageList();setStatus(persistenceStatus())}
 const accountReady=await editorBootReady;if(!accountReady||!paletteFavoritesUserId){setStatus('A fiókellenőrzés még folyamatban van. Próbáld újra az új oldal létrehozását.');return}await loadSavedPageTemplates();renderPageStartCards();syncNewPageRouteChoice({reset:true});pageStartTemplate='blank-page';$('#newPageTemplateSearch').value='';$('#newPageTemplateCategory').value='all';$('#newPageTemplateView').value='all';$('#newPageName').value='Új oldal';$('#newPageSlug').value='uj-oldal';$('#newPageSlug').dataset.touched='false';$('#newPageError').hidden=true;renderPageStartTemplate('blank-page');if(!dialog.open)dialog.showModal();$('#newPageName').focus()}
function commitActiveInspectorControl(){
  const input=document.activeElement;if(!state||!input||!inspector.contains(input)||!input.matches('input,textarea,select'))return true;
  if(typeof input.onchange==='function'&&input.dataset.focusValue!==String(input.type==='checkbox'?input.checked:input.value)){
    if(state?.persistence)state.persistence.error=null;input.dispatchEvent(new Event('change',{bubbles:true}));if(state?.persistence?.error)return false;
  }
  return !input.closest('.field')?.querySelector('.property-validation')?.textContent&&!input.matches('[aria-invalid="true"]');
}
function inspectorValidationError({visibleOnly=false,selectionOnly=false}={}){
  // Publication-only requirements do not invalidate a draft save. They are
  // independently checked again by validatePageForPublication on Publish.
  return [...inspector.querySelectorAll('.property-validation')]
    .find(element=>element.dataset.validationKind!=='publication'&&
      // Imported legacy recovery warnings are not transient edits. Keep their
      // persisted data untouched and allow selection of another layer.
      (!selectionOnly||(element.dataset.validationKind!=='stored'&&!element.matches('.structured-inspector-error,.card-content-inspector-error')))&&
      element.textContent.trim()&&(!visibleOnly||element.getClientRects().length>0));
}
function revealInspectorValidationError(error){
  if(!error||!inspector.contains(error))return;
  // Search and category filters must not hide the field explaining why a
  // Save/Publish attempt was rejected. Keep the authored input intact.
  inspectorQuery='';
  inspectorCategory='all';
  const search=inspector.querySelector('.inspector-search input[type="search"]');
  if(search)search.value='';
  inspector.querySelectorAll('.inspector-category-nav button').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.inspectorCategory==='all'));
  });
  filterInspector();
  const group=error.closest('.inspector-group');
  if(group){
    group.hidden=false;
    const title=group.querySelector(':scope > .inspector-group-title');
    if(!group.classList.contains('is-open')){
      // Existing accordion click also updates its persisted openGroups map.
      if(title?.getAttribute('role')==='button')title.click();
      else{
        group.classList.add('is-open');
        title?.setAttribute('aria-expanded','true');
      }
    }
  }
  window.sanciEditor?.openPanel?.('right');
  requestAnimationFrame(()=>{
    if(!error.isConnected)return;
    const field=error.closest('.typed-inspector-field,.field,.multi-inspector-field');
    const input=field?.querySelector('input:not(:disabled),textarea:not(:disabled),select:not(:disabled)');
    if(input?.getClientRects().length)input.focus({preventScroll:true});
    error.scrollIntoView({block:'nearest',behavior:'smooth'});
  });
}

inspector.addEventListener('focusin',event=>{const input=event.target;if(input.matches('input,textarea,select'))input.dataset.focusValue=String(input.type==='checkbox'?input.checked:input.value)});
inspector.addEventListener('change',event=>{const input=event.target;if(input.matches('input,textarea,select'))input.dataset.focusValue=String(input.type==='checkbox'?input.checked:input.value)});
async function save(publish=false){
  if(!state)return;
  if(state.persistence.authoredFrozen){setStatus(persistenceStatus());return;}
  if(state.persistence.accountChanged){setStatus('A fiók azonossága megváltozott — a mentés nem indult el.');return}
  if(!flushLayerRename())return;
  if(!commitActiveInspectorControl()||inspectorValidationError()){
    // Validation survives focus loss; never silently save an older model.
    setStatus('Javítsd a jelzett mezőt mentés vagy publikálás előtt.');
    revealInspectorValidationError(inspectorValidationError());
    return;
  }
  if(state.persistence.saving||persistenceBlocked()){setStatus(persistenceStatus());return}
  if(flushRichTextDraft?.()===false){setStatus('Javítsd a jelzett tartalommezőt mentés előtt.');return}
  const current=page();if(!current)return;
  if(publish){try{validatePageForPublication(current,{registry:canvasAuthorScope(current).registry})}catch(error){if(error.nodeId){setSelection(state,[error.nodeId],error.nodeId);inspectorTab='content';window.sanciEditor?.setInspectorTab?.(inspectorTab,{notify:false});render();window.sanciEditor?.openPanel?.('right');const note=document.createElement('p');note.className='property-validation';note.dataset.validationKind='publication';note.setAttribute('role','alert');note.textContent=error.message;inspector.prepend(note)}setStatus(error.message);return}}
  const meta=pages.find(x=>x.id===current.id);if(!meta)return;
  if(publish){
   const route=sanciPageRoute(current,state.document.siteId),shell=isSanciSiteShell(current,state.document.siteId);
   if(shell&&!validatePublicSanciShell(current,{siteId:state.document.siteId})){setStatus('A globális kerethez érvényes, látható fejléc és lábléc szükséges. A piszkozat menthető.');return}
   if(route&&!confirm('A publikálás módosítja ezt az élő útvonalat: '+route.path+'\nVisszavonáskor az eredeti fix oldal tér vissza. Folytatod?'))return;
   if(shell){
    const affected=[...new Set([...SANCI_BRAND_ROUTES.map(route=>route.path),...pages.filter(item=>item.isPublished&&item.id!==current.id&&item.publishedSlug&&item.publishedSlug!==SANCI_SITE_SHELL_SLUG).map(item=>item.publishedPublicRoute||'/p/'+item.publishedSlug)])];
    const impact=affected.length?'\nÉrintett publikus útvonalak: '+affected.join(', '):'';
    if(!confirm('A publikálás minden SANCI-oldal fejlécét és láblécét módosítja. Az oldalak törzstartalma változatlan.'+impact+'\nFolytatod?'))return;
   }
  }
  const stateAtStart=state,pageId=current.id;
  const submittedDocument=structuredClone(stateAtStart.document);
  const submittedHistoryPosition=stateAtStart.history?.position;
  const expectedOwnerUserId=loadedEditorScopes.get(stateAtStart)?.ownerUserId;
  const submittedJson=JSON.stringify(submittedDocument);
  // Only the revision of the loaded snapshot may authorize a save; mutable
  // document revisions and refreshed page-list metadata are not CAS tokens.
  const expectedVersion=stateAtStart.persistence.lastSavedRevision;
  if(!Number.isSafeInteger(expectedVersion)||expectedVersion<0){showRevisionConflict(new Error('A betöltött verzió nem ellenőrizhető. Töltsd újra az oldalt.'),pageId);return}
  beginPersistence(stateAtStart,publish?'Publikálás…':'Mentés…');
  try{
    const result=await api(`/api/admin/editor?pageId=${encodeURIComponent(pageId)}`,{method:'POST',persistence:true,body:JSON.stringify({pageId,document:submittedDocument,publish,expectedVersion,expectedLifecycleToken:stateAtStart.persistence.expectedLifecycleToken,...(expectedOwnerUserId?{expectedOwnerUserId}:{}),expectedParentPageId:stateAtStart.persistence.expectedParentPageId,note:publish?'Editor v2 publikálás':'Editor v2 mentés'})});
    const version=verifySaveResponse(result,pageId,expectedVersion,publish);verifyPageLifecycleAck(result?.data,stateAtStart.persistence.expectedLifecycleToken);
    if(expectedOwnerUserId&&Object.hasOwn(result?.data||{},'ownerUserId')&&result.data.ownerUserId!==expectedOwnerUserId)throw persistenceError('A mentés fiókazonossága nem egyezik az oldal betöltésekor ellenőrzött fiókkal.', 'EDITOR_ACCOUNT_CHANGED');
    const hadRename=Boolean(pendingLayerRename),renameReady=state!==stateAtStart||!pendingLayerRename||flushLayerRename();
    if(state===stateAtStart&&hadRename&&renameReady)renderLayers();
    const unchanged=state===stateAtStart&&renameReady&&!pendingEditorInput()&&JSON.stringify(stateAtStart.document)===submittedJson;
    stateAtStart.document.revision=version;if(stateAtStart.document.pages?.[pageId])stateAtStart.document.pages[pageId].revision=version;
    meta.revision=version;
    if(state===stateAtStart)revisionHistory=[{id:result.data.revisionId,version,note:publish?'Editor v2 publikálás':'Editor v2 mentés'},...revisionHistory.filter(revision=>Number(revision.version)!==version)].slice(0,30);
    if(unchanged){markSaved(stateAtStart,version)}else{stateAtStart.persistence.saving=false;stateAtStart.persistence.dirty=true;stateAtStart.persistence.error=null;markSaved(stateAtStart,version,{historyPosition:submittedHistoryPosition});stateAtStart.persistence.dirty=true}
    stateAtStart.persistence.operation=null;stateAtStart.persistence.conflict=null;stateAtStart.persistence.recovery=null;localCrashSaveAcknowledged(stateAtStart,submittedDocument,result?.data?.ownerUserId);
    const i=pages.findIndex(x=>x.id===pageId);
    if(i>=0){const previous=pages[i];const savedDocument={...submittedDocument,revision:version,pages:{...submittedDocument.pages,[pageId]:{...submittedDocument.pages[pageId],revision:version}}};pages[i]={...previous,content:savedDocument,isPublished:publish||Boolean(previous.isPublished),hasUnpublishedChanges:!publish&&Boolean(previous.isPublished),publishedRevisionId:publish?result.data.revisionId:previous.publishedRevisionId,publishedParentPageId:publish?stateAtStart.persistence.expectedParentPageId:previous.publishedParentPageId,publishedSlug:publish?previous.slug:previous.publishedSlug,...(publish?{publishedPublicRoute:sanciPageRoute(submittedDocument.pages[pageId],submittedDocument.siteId)?.path??null,publishedSiteShell:isSanciSiteShell(submittedDocument.pages[pageId],submittedDocument.siteId)}:{}),publishedRevisionVersion:publish?version:Number(previous.publishedRevisionVersion??0),revision:version};}
    if(state===stateAtStart){
      clearPersistenceRecovery();renderPageList();renderRevisionPanel();syncPublishControls();
      // The save response advances both revisions in place. Drop
      // stale media confirmations without remounting an active Inspector.
      mediaReferenceReplacement?.refresh();
      const revision=$('#revision');if(revision)revision.textContent=`Mentés verziója: ${version}`;
      // Do NOT remount canvas/Inspector on acknowledgment: text/IME edits
      // entered while the POST was pending still belong to the author.
      setStatus(unchanged?(publish?'Publikálva':(pages.find(x=>x.id===pageId)?.isPublished?'Mentve — a nyilvános oldal változatlan':'Mentve')):'A mentett verzió elkészült; további helyi módosítások még nincsenek mentve');
    }
    return result;
  }catch(e){
    stateAtStart.persistence.saving=false;stateAtStart.persistence.error=e instanceof Error?e.message:String(e);stateAtStart.persistence.operation=null;
    if(state===stateAtStart&&publish&&e?.status===409&&e?.code==='UNSUPPORTED_EDITOR_NODE_TYPE'){
      if(!pendingEditorInput()&&JSON.stringify(stateAtStart.document)===submittedJson)showUnsupportedPublishRecovery();else showStaleUnsupportedPublishResponse();
      syncPublishControls();return;
    }
    stateAtStart.persistence.dirty=true;
    if(state===stateAtStart){showWriteRecovery(e,pageId,publish?'publish':'save');syncPublishControls()}
  }
}
async function unpublishPage(){
 if(!state||state.persistence.saving||persistenceBlocked()||!flushLayerRename()||flushRichTextDraft?.()===false)return;
 const current=page(),meta=current&&pages.find(x=>x.id===current.id);
 if(!current||!meta?.isPublished)return;
 const route=sanciPageRoute(current,state.document.siteId),shell=isSanciSiteShell(current,state.document.siteId);
 if(!confirm(route?'Visszavonod a '+route.path+' natív publikációját? Az eredeti fix oldal tér vissza.':shell?'Visszavonod a globális fejléc/lábléc publikációját? Az alapértelmezett keret tér vissza.':'Biztosan visszavonod ennek az oldalnak a publikálását?'))return;
 const initialState=state,expectedVersion=state.persistence.lastSavedRevision,expectedOwnerUserId=loadedEditorScopes.get(state)?.ownerUserId;
 beginPersistence(initialState,'Publikálás visszavonása…');
 try{
  const result=await api('/api/admin/editor?pageId='+encodeURIComponent(current.id),{method:'POST',persistence:true,body:JSON.stringify({pageId:current.id,action:'unpublish',expectedVersion,expectedLifecycleToken:initialState.persistence.expectedLifecycleToken,...(expectedOwnerUserId?{expectedOwnerUserId}:{})})});
  if(expectedOwnerUserId&&Object.hasOwn(result?.data||{},'ownerUserId')&&result.data.ownerUserId!==expectedOwnerUserId)throw persistenceError('A visszavonás fiókazonossága eltér.', 'EDITOR_ACCOUNT_CHANGED');
  if(result?.data?.pageId!==current.id||result?.data?.published!==false||result.data.version!==expectedVersion)throw persistenceError('A visszavonás eredménye nem ellenőrizhető.', 'AMBIGUOUS_WRITE');
  const lifecycleToken=verifyPageLifecycleAck(result?.data,initialState.persistence.expectedLifecycleToken,{changed:result?.data?.changed!==false});
  initialState.persistence.expectedLifecycleToken=lifecycleToken;if(state===initialState&&state.persistence.dirty)queueLocalCrashSnapshot();
  const i=pages.findIndex(x=>x.id===current.id);if(i>=0)pages[i]={...pages[i],lifecycleToken,isPublished:false,publishedSlug:null,publishedPublicRoute:null,publishedSiteShell:false,hasUnpublishedChanges:false};
  finishPersistence(initialState);
  if(state===initialState){renderPageList();syncPublishControls();setStatus(state.persistence.dirty||pendingEditorInput()?'Publikálás visszavonva — nem mentett helyi módosítások':'Publikálás visszavonva')}
 }catch(e){finishPersistence(initialState);if(state===initialState)showWriteRecovery(e,current.id,'unpublish')}
}

function renderCanvasDevicePresetOptions(){
 const select=$('#canvasDevicePreset');if(!select)return;
 const selected=select.value,builtIn=document.createElement('optgroup');builtIn.label='Képernyőminták';
 for(const preset of PREVIEW_DEVICE_PRESETS){const option=document.createElement('option');option.value=preset.id;option.textContent=`${preset.label} · ${preset.width} × ${preset.height} px`;builtIn.append(option)}
 select.replaceChildren();const custom=document.createElement('optgroup');custom.label='Saját, fiókhoz mentett minták';
 for(const preset of customDevicePresets){const option=document.createElement('option');option.value=preset.id;option.textContent=`${preset.label} · ${preset.width} × ${preset.height} px`;option.dataset.customPreset='true';custom.append(option)}
 select.append(builtIn);if(custom.children.length)select.append(custom);select.value=selected;
 if(!select.value)select.value='';
 syncCanvasDevicePresetControls();
}
function syncCanvasDevicePresetControls(){
 const select=$('#canvasDevicePreset');
 const save=$('#saveCanvasDevicePreset'),remove=$('#deleteCanvasDevicePreset'),name=$('#canvasDevicePresetName');
 if(save)save.disabled=!customDevicePresetsReady||!paletteFavoritesUserId||customDevicePresets.length>=MAX_CUSTOM_DEVICE_PRESETS;
 if(remove)remove.disabled=!customDevicePresetsReady||!customDevicePresets.some(item=>item.id===select.value);
 if(name)name.disabled=!customDevicePresetsReady||!paletteFavoritesUserId||customDevicePresets.length>=MAX_CUSTOM_DEVICE_PRESETS;
}
function syncCanvasViewportFields(width,{force=false}={}){
 const widthInput=$('#canvasWidth'),heightInput=$('#canvasHeight'),range=$('#canvasWidthRange'),preset=$('#canvasDevicePreset'),fold=$('#canvasFoldToggle');
 if(!force&&[widthInput,heightInput,range,preset,fold].includes(document.activeElement))return;
 const view=canvasViewportView();
 if(widthInput)widthInput.value=String(width);
 if(heightInput)heightInput.value=String(view.height);
 if(range)range.value=String(width);
 if(preset){preset.value=[...PREVIEW_DEVICE_PRESETS,...customDevicePresets].find(item=>item.width===width&&item.height===view.height)?.id||'';syncCanvasDevicePresetControls()}
 if(fold)fold.checked=view.fold;
}
async function persistCustomDevicePresets(next){
 const userId=paletteFavoritesUserId,status=$('#canvasDevicePresetStatus');
 const announce=message=>{if(status)status.textContent=message};
 if(!userId||!customDevicePresetsReady){announce('Jelentkezz be, és töltsd be a fiókbeállításokat a saját képernyőminták kezeléséhez.');return false}
 if(accountPreferenceConflicts.has('customDevicePresets')){announce('Másik munkamenet módosította a saját képernyőmintákat. Frissítsd az Editort a mentés előtt.');return false}
 if(!isValidCustomDevicePresets(next)){announce(`Legfeljebb ${MAX_CUSTOM_DEVICE_PRESETS} egyedi minta menthető; ellenőrizd a nevet és a 240–2560 px méreteket.`);return false}
 announce('Saját képernyőminták mentése a fiókodhoz…');
 const operation=accountPreferenceWrite.catch(()=>{}).then(async()=>{
  if(paletteFavoritesUserId!==userId||accountPreferenceConflicts.has('customDevicePresets'))throw Object.assign(new Error('A bejelentkezett fiók vagy a beállítás megváltozott.'),{code:'PREFERENCES_OWNER_CHANGED'});
  const saved=await api('/api/admin/editor/preferences',{method:'PUT',body:JSON.stringify({ownerUserId:userId,customDevicePresets:next,baseRevisions:{customDevicePresets:accountPreferenceRevisions.customDevicePresets}})});
  const revision=saved?.data?.revisions?.customDevicePresets;
  if(!Number.isSafeInteger(revision)||revision<=accountPreferenceRevisions.customDevicePresets||!isValidCustomDevicePresets(saved?.data?.customDevicePresets))throw new Error('A képernyőminták mentése nem igazolható.');
  if(paletteFavoritesUserId!==userId)throw Object.assign(new Error('A bejelentkezett fiók megváltozott.'),{code:'PREFERENCES_OWNER_CHANGED'});
  accountPreferenceRevisions.customDevicePresets=revision;customDevicePresets=normalizeCustomDevicePresets(saved.data.customDevicePresets);renderCanvasDevicePresetOptions();announce('A saját képernyőminták elmentve a fiókodhoz, és másik eszközön is visszatölthetők.');return true;
 });
 accountPreferenceWrite=operation;
 try{return await operation}catch(error){if(error?.code==='PREFERENCES_CONFLICT'||error?.code==='PREFERENCES_OWNER_CHANGED'){accountPreferenceConflicts.add('customDevicePresets');announce('A fiók vagy a képernyőminták időközben megváltoztak. A lista nem íródott felül; töltsd újra az Editort.')}else announce('A fiókhoz mentés nem sikerült. A változtatás nem került át másik fiókba.');renderCanvasDevicePresetOptions();return false}
}
function saveCurrentCanvasDevicePreset(){
 const name=$('#canvasDevicePresetName'),width=normalizePreviewWidth($('#canvasWidth')?.value),height=normalizePreviewWidth($('#canvasHeight')?.value),label=String(name?.value||'').trim();
 const status=$('#canvasDevicePresetStatus');
 if(!name||!label){if(status)status.textContent='Adj nevet a képernyőmintának.';name?.focus();return}
 let id;try{id=customDevicePresetId(globalThis.crypto?.randomUUID?.())}catch{id=null}
 if(!id){if(status)status.textContent='A biztonságos egyedi azonosító létrehozása nem sikerült. Frissítsd az oldalt, majd próbáld újra.';return}
 const next=[...customDevicePresets,{id,label,width,height}];
 if(!isValidCustomDevicePresets(next)){if(status)status.textContent=`A név 1–32 karakter legyen, a méretek pedig 240–2560 px között. Legfeljebb ${MAX_CUSTOM_DEVICE_PRESETS} saját minta tartható meg.`;return}
 void persistCustomDevicePresets(next).then(saved=>{if(saved&&name)name.value=''});
}
function deleteSelectedCanvasDevicePreset(){
 const selected=$('#canvasDevicePreset')?.value,preset=customDevicePresets.find(item=>item.id===selected);if(!preset)return;
 if(!window.confirm(`Törlöd a saját „${preset.label}” képernyőmintát a fiókodból?`))return;
 void persistCustomDevicePresets(customDevicePresets.filter(item=>item.id!==preset.id));
}
let localDraftCompareDialog=null;
function closeLocalDraftCompare(){const dialog=localDraftCompareDialog;if(!dialog)return;for(const frame of dialog.querySelectorAll('iframe.local-draft-compare-frame')){frame.removeAttribute('srcdoc');frame.remove()}if(dialog.open)dialog.close();dialog.remove();localDraftCompareDialog=null;}
window.addEventListener('pagehide',closeLocalDraftCompare);
function openLocalDraftCompare(){
 if(!state||state.persistence.accountChanged||persistenceBlocked()||!prepareSelectionChange()||pendingEditorInput()){setStatus('A helyi összehasonlításhoz fejezd be a szerkesztett mezőt, illetve állítsd helyre a jogosult munkamenetet.');return}
 const current=page();if(!current)return;closeLocalDraftCompare();
 const initiator=document.activeElement,origin=location.origin,stylesheets=[...document.querySelectorAll('head link[rel="stylesheet"]')].map(link=>link.href),fontCss=$('#editor-media-font-faces')?.textContent||'';
 const dialog=document.createElement('dialog');dialog.id='localDraftCompareDialog';dialog.className='local-draft-compare-dialog';dialog.setAttribute('aria-labelledby','localDraftCompareTitle');dialog.setAttribute('aria-describedby','localDraftCompareHelp');
 const header=document.createElement('header'),title=document.createElement('h2'),close=document.createElement('button');title.id='localDraftCompareTitle';title.textContent='Helyi piszkozat összehasonlítása';close.type='button';close.className='subtle-btn';close.textContent='Bezárás';close.onclick=()=>dialog.close();header.append(title,close);
 const help=document.createElement('p');help.id='localDraftCompareHelp';help.textContent='A pillanatnyi helyi szerkesztővászon három valódi CSS méretben. Nem ment és nem publikál. Külső média, élő adatok, lejátszás, linkek és aktív űrlapműveletek szünetelnek; a teljes látogatói ellenőrzéshez használd a mentett előnézetet.';
 const cards=document.createElement('div');cards.className='local-draft-compare-cards';const views=[];
 try{
  for(const device of Object.keys(VIEWPORT_WIDTHS)){
   const width=sizes[device],height=canvasViewportView(device).height,scope=canvasAuthorScope(current,device),styleLabel=authoredScopeLabel(scope)||({desktop:'Asztali',tablet:'Tablet',mobile:'Telefon'}[device]);
   const detached=document.implementation.createHTMLDocument('Local visual snapshot');const pc=detached.createElement('div');pc.className='page-canvas';pc.dataset.device=device;pc.style.width=width+'px';pc.style.minHeight=height+'px';pc.style.setProperty('--creator-preview-vw',width/100+'px');configureOrdinaryPublicGeometry(pc,current,width);applyTokenVariables(pc,editorTokens);pc.append(renderNode(current,current.rootId,false,null,{document:detached,device}));applyStateStyles(pc,current,device);
   const frame=document.createElement('iframe');frame.className='local-draft-compare-frame';frame.dataset.localDraftDevice=device;frame.title=`${({desktop:'Asztali',tablet:'Tablet',mobile:'Telefon'})[device]} helyi piszkozat · ${width} × ${height} px`;frame.setAttribute('sandbox','allow-same-origin');frame.referrerPolicy='no-referrer';frame.style.width=width+'px';frame.style.height=height+'px';frame.srcdoc=localDraftPreviewSrcdoc(pc,{origin,creatorScope,stylesheets,fontCss});
   const card=document.createElement('section'),label=document.createElement('h3'),stage=document.createElement('div');card.className='local-draft-compare-card';label.textContent=`${({desktop:'Asztali',tablet:'Tablet',mobile:'Telefon'})[device]} · ${width} × ${height} px · Stílus: ${styleLabel}`;stage.className='local-draft-compare-stage';stage.append(frame);card.append(label,stage);cards.append(card);views.push({card,stage,frame,width,height});
  }
 }catch{for(const {frame} of views)frame.remove();setStatus('A helyi vizuális összehasonlítás most nem készíthető el biztonságosan. A piszkozat változatlan.');return}
 dialog.append(header,help,cards);document.body.append(dialog);localDraftCompareDialog=dialog;
 const resize=()=>{for(const {card,stage,frame,width,height} of views){const scale=Math.min(1,Math.max(1,card.clientWidth-4)/width);stage.style.width=width*scale+'px';stage.style.height=height*scale+'px';frame.style.transform=`scale(${scale})`}};
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
 dialog.addEventListener('close',()=>{observer?.disconnect();for(const {frame} of views){frame.removeAttribute('srcdoc');frame.remove()}dialog.remove();if(localDraftCompareDialog===dialog)localDraftCompareDialog=null;const target=initiator?.isConnected&&initiator.getClientRects().length?initiator:$('#canvasMode');target?.focus({preventScroll:true})},{once:true});
 dialog.showModal();resize();for(const {card} of views)observer?.observe(card);close.focus();
}
let savedPreviewChoiceDialog=null;
function showSavedPreviewChoice({compare=false}={}){
 const initialState=state,initialPageId=page()?.id;
 if(!initialState||!initialPageId)return;
 savedPreviewChoiceDialog?.remove();
 const dialog=document.createElement('dialog');dialog.className='design-audit-dialog';dialog.setAttribute('aria-labelledby','savedPreviewChoiceTitle');dialog.setAttribute('aria-describedby','savedPreviewChoiceMessage');
 const shell=document.createElement('div');shell.className='design-audit-dialog-shell';
 const title=document.createElement('h2');title.id='savedPreviewChoiceTitle';title.textContent='Melyik változatot szeretnéd látni?';
 const message=document.createElement('p');message.id='savedPreviewChoiceMessage';message.textContent=compare?'A három nézet ugyanazt a mentett piszkozatot mutatja. A nem mentett helyi módosításaid még nem látszanak.':'Ez a mentett verzió. A legutóbbi módosításaid még nem látszanak az előnézetben.';
 const hint=document.createElement('p');hint.textContent=compare?'A Mentés és összehasonlítás csak a piszkozatot menti. Nem publikál.':'A Mentés és előnézet csak a piszkozatot menti. Nem publikál.';
 const actions=document.createElement('div');actions.className='public-parity-actions';
 const savePreview=document.createElement('button');savePreview.type='button';savePreview.className='primary-btn';savePreview.textContent=compare?'Mentés és összehasonlítás':'Mentés és előnézet';savePreview.disabled=Boolean(initialState.persistence.saving||persistenceBlocked());
 const oldPreview=document.createElement('button');oldPreview.type='button';oldPreview.className='subtle-btn';oldPreview.textContent=compare?'Mentett verzió összehasonlítása':'Mentett verzió előnézete';
 const cancel=document.createElement('button');cancel.type='button';cancel.className='subtle-btn';cancel.textContent='Mégse';
 actions.append(savePreview,oldPreview);if(compare){const local=document.createElement('button');local.type='button';local.className='subtle-btn';local.textContent='Helyi piszkozat összehasonlítása';local.onclick=()=>{dialog.close();if(samePage())openLocalDraftCompare()};actions.append(local)}actions.append(cancel);shell.append(title,message,hint,actions);dialog.append(shell);document.body.append(dialog);savedPreviewChoiceDialog=dialog;
 const samePage=()=>state===initialState&&page()?.id===initialPageId;
 dialog.addEventListener('close',()=>{dialog.remove();if(savedPreviewChoiceDialog===dialog)savedPreviewChoiceDialog=null},{once:true});
 cancel.onclick=()=>dialog.close();
 oldPreview.onclick=()=>{dialog.close();if(samePage())openSavedPreview({compare,allowStale:true})};
 savePreview.onclick=async()=>{
  if(!samePage()||initialState.persistence.saving||persistenceBlocked()){dialog.close();return}
  // Reserve the tab during the click, not after the awaited network save.
  const tab=window.open('about:blank','_blank');if(tab)tab.opener=null;
  dialog.close();
  const result=await save(false);
  if(!result||!samePage()||initialState.persistence.dirty||pendingEditorInput()){tab?.close();return}
  if(tab&&!tab.closed){openSavedPreview({compare,allowStale:true,targetWindow:tab});return}
  setStatus(compare?'Piszkozat mentve. A böngésző nem nyitotta meg az új lapot; nyisd meg ismét a Mentett nézetek összehasonlítása műveletet.':'Piszkozat mentve. A böngésző nem nyitotta meg az új lapot; kattints az Előnézet gombra.');
 };
 dialog.showModal();(savePreview.disabled?oldPreview:savePreview).focus();
}
function openSavedPreview({compare=false,inspectChannel=null,allowStale=false,targetWindow=null}={}){
 const p=page(),device=state?.viewport?.device||'desktop';if(!p)return;
 const savedRevision=state?.persistence?.lastSavedRevision;
 if(!Number.isSafeInteger(savedRevision)||savedRevision<0){setStatus('A mentett verzió nem ellenőrizhető; töltsd újra az oldalt az előnézet előtt.');targetWindow?.close();return}
 if(state.persistence.dirty||pendingEditorInput()){if(!allowStale){showSavedPreviewChoice({compare});return}setStatus('A mentett piszkozat előnézete; a nem mentett helyi módosítások nem láthatók.');}
 const query=new URLSearchParams({preview:'1',pageId:p.id,revision:String(savedRevision),device,width:String(sizes[device]),height:String(canvasViewportView(device).height)});
 if(compare){query.set('compare','1');for(const view of Object.keys(VIEWPORT_WIDTHS)){query.set(view+'Width',String(sizes[view]));query.set(view+'Height',String(canvasViewportView(view).height))}}
 if(typeof inspectChannel==='string'&&/^sanci9517-editor-parity-[a-f0-9]{64}$/.test(inspectChannel))query.set('inspectChannel',inspectChannel);
 const url=creatorScope?creatorScope+'/preview?'+query.toString():'/p/'+encodeURIComponent(p.slug)+'?'+query.toString();
 if(targetWindow&&!targetWindow.closed){targetWindow.location.replace(url);return}
 window.open(url,'_blank','noopener,noreferrer');
}

let publicParityChannel=null,publicParityTimer=null;
function readParityNodes(scope,rootId,scale=1){
 if(!scope||!rootId||!Number.isFinite(scale)||scale<=0)return null;
 const root=scope.querySelector('.node[data-node-id="'+CSS.escape(rootId)+'"]');if(!root)return null;
 const origin=root.getBoundingClientRect(),nodes=[];
 // Selection/resize handles can carry the same data-node-id; measure only
 // the actual node boxes, not editor interaction controls.
 for(const element of scope.querySelectorAll('.node[data-node-id]')){
  const id=element.dataset.nodeId;if(!id)continue;
  const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
  // The plain-text Editor wrapper needs relative positioning for its selection
  // controls. In the corresponding ordinary, unmanaged desktop public
  // heading, the unpositioned default is static. Do not treat this technical
  // wrapper difference as authored positioning; explicit offsets still compare.
  const technicalHeadingPosition=scope.dataset.publicGeometry==='ordinary'&&scope.dataset.publicNarrow!=='1'&&(element.dataset.publicLegacyHeading==='1'||page()?.nodes?.[id]?.type==='text'||(!element.classList.contains('richtext-empty')&&element.querySelector(':scope > .richtext-content:not(.richtext-inline-surface)')))&&!element.classList.contains('managed-layout')&&!element.style.position&&style.position==='relative';
  const authoredNode=page()?.nodes?.[id],device=state?.viewport?.device||'desktop';
  const surface=element.querySelector(':scope > .plain-text-content-surface');const surfaceStyle=surface?getComputedStyle(surface):null;
  const computed={};for(const key of PUBLIC_PARITY_STYLE_KEYS)computed[key]=PUBLIC_PARITY_AUTHORED_STYLE_KEYS.includes(key)&&!hasAuthoredParityStyle(page(),authoredNode,key,device)?'':parityComputedValue(style,key,surfaceStyle);
  nodes.push({id,rect:{left:(rect.left-origin.left)/scale,top:(rect.top-origin.top)/scale,width:rect.width/scale,height:rect.height/scale},display:style.display,position:technicalHeadingPosition?'static':style.position,style:computed});
 }
 return nodes;
}
// Visitor comparison is an independent, inert rendering of the saved Canvas.
// Only domain data, never public markup or measured geometry, feeds the layout.
function visitorScheduleData(current,pending){
 const rows=pending.schedules??[],out=new Map();
 if(!Array.isArray(rows)||rows.length>500)throw Error('INVALID_VISITOR_SCHEDULE');
 for(const row of rows){
  if(!Array.isArray(row)||row.length!==2)throw Error('INVALID_VISITOR_SCHEDULE');
  const [id,value]=row,node=current.nodes?.[id];
  if(!node||node.type!=='schedule'||out.has(id)||!value||typeof value.failed!=='boolean'||!Number.isFinite(value.now)||Math.abs(value.now)>8.64e15)throw Error('INVALID_VISITOR_SCHEDULE');
  const cfg=normalizeScheduleConfig(node.props?.schedule);
  if(value.key!==scheduleSourceKey(cfg,value.weekStart)||value.failed&&value.items?.length!==0)throw Error('INVALID_VISITOR_SCHEDULE');
  const items=projectScheduleItems(value.items,cfg);
  if(cfg.mode==='week'&&(!SCHEDULE_WEEK_VIEWS.includes(value.view)||typeof value.initial!=='boolean'||typeof value.dayPicker!=='boolean'||value.selectedDay!==undefined&&!/^\d{4}-\d{2}-\d{2}$/.test(value.selectedDay)))throw Error('INVALID_VISITOR_WEEK');
  out.set(id,{cfg,items,failed:value.failed,now:value.now,weekStart:value.weekStart,view:value.view,initial:value.initial,dayPicker:value.dayPicker,selectedDay:value.selectedDay});
 }
 for(const node of Object.values(current.nodes))if(node.type==='schedule'&&getNodeVisibilityState(current,node.id,pending.device).effectiveVisible&&!out.has(node.id))throw Error('MISSING_VISITOR_SCHEDULE');
 return out;
}
function renderVisitorSchedule(host,el,node,data){
 if(!data)throw Error('MISSING_VISITOR_SCHEDULE');
 const {cfg,items,failed,weekStart,now}=data;
 el.dataset.creatorScheduleState=failed?'unavailable':items.length?'ready':'empty';
 el.classList.add('visual-schedule');
 host.classList.remove('schedule-preview-host');
 host.classList.add('visitor-schedule-content');
 if(cfg.mode==='week'){
  el.dataset.scheduleWeekNode=node.id;
  // Match the visitor's default painted gradient only when no authored fill or
  // image is present. An explicit foreground affects exposed panel labels.
  const resolved=resolveNodeStyle(node,state.viewport.device);
  if(el.style.backgroundImage==='none'&&!el.style.backgroundColor&&!resolved.background&&!resolved.backgroundImage)el.style.removeProperty('background-image');
  const notice=failed?'<p class="visual-schedule-error" role="status">'+(data.initial?'Az adásrend most nem tölthető be. A hetet újra kiválasztva ismét próbálkozhatsz.':'A heti adások nem tölthetők be. Próbáld újra.')+'</p>':'';
  host.innerHTML=notice+renderScheduleWeek(items,weekStart,cfg,currentBudapestDate(new Date(now)),{unavailable:failed,view:data.view,dayPicker:data.dayPicker===true,selectedDay:data.selectedDay,now});
 }else{
  const header='<div class="visual-schedule-header"><strong>Adásrend</strong></div>';
  host.innerHTML=failed?header+'<p class="visual-schedule-error" role="status">Az adásrend átmenetileg nem tölthető be. Kérjük, próbáld meg később.</p>':(cfg.hideHeading?'':header)+renderScheduleList(items,cfg,{now})+(cfg.showCalendarExport?'<p class="sanci-week-export-status" role="status" aria-live="polite"></p>':'');
 }
 if(creatorScope)for(const image of host.querySelectorAll('img[src^="/media/"]')){const id=image.getAttribute('src').slice(7);if(/^[0-9a-f-]{36}$/i.test(id))image.src=creatorScope+'/media?id='+id}
}
async function measureVisitorCanvas(current,pending){
 const data=visitorScheduleData(current,pending);
 const pc=document.createElement('div');pc.className='page-canvas';pc.dataset.device=pending.device;pc.dataset.pageId=current.id;pc.dataset.visitorComparison='1';for(const limit of [1100,760,440])if(pending.width<=limit)pc.setAttribute('data-visitor-max-'+limit,'');pc.style.setProperty('--visitor-week-padding',Math.min(30,Math.max(16,pending.width*.025))+'px');pc.style.setProperty('--visitor-week-heading',Math.min(27,Math.max(18,pending.width*.024))+'px');pc.style.setProperty('--visitor-next-title',Math.min(24,Math.max(18,pending.width*.02))+'px');pc.style.setProperty('--visitor-next-time',Math.min(22,Math.max(16,pending.width*.018))+'px');pc.inert=true;pc.setAttribute('aria-hidden','true');pc.style.width=pending.contentWidth+'px';pc.style.setProperty('--creator-preview-vw',pending.width/100+'px');configureOrdinaryPublicGeometry(pc,current,pending.width,pending.contentWidth);applyTokenVariables(pc,editorTokens);
 pc.append(renderNode(current,current.rootId,false,data));applyStateStyles(pc,current,pending.device);
 pending.comparisonCanvas=pc;canvas.append(pc);
 try{
  // The comparison creates new text surfaces. Trigger layout, then wait for
  // their actual font faces instead of measuring a transient fallback font.
  pc.getBoundingClientRect();
  if(document.fonts?.ready){let fontTimer;try{const ready=await Promise.race([document.fonts.ready.then(()=>true),new Promise(resolve=>{fontTimer=setTimeout(()=>resolve(false),5000)})]);if(!ready)throw Error('VISITOR_FONT_TIMEOUT');}finally{clearTimeout(fontTimer)}}
  const images=[...pc.querySelectorAll('img')].filter(image=>/^\/api\/admin\/media\?id=[0-9a-f-]{36}$/i.test(image.getAttribute('src')||''));
  for(const image of images)image.loading='eager';
  let timer;try{await Promise.race([Promise.allSettled(images.map(image=>image.decode())),new Promise(resolve=>{timer=setTimeout(resolve,3000)})])}finally{clearTimeout(timer)}
  if(publicParityPending!==pending||!isCurrentPublicParitySession(pending))throw Error('STALE_VISITOR_COMPARISON');
  return readParityNodes(pc,current.rootId,1);
 }finally{pc.remove();pending.comparisonCanvas=null}
}
async function renderPublicParityResult(){
 const status=$('#publicParityStatus'),list=$('#publicParityResults'),current=page(),pending=publicParityPending;if(!status||!list||!current||!pending)return;
 if(!isCurrentPublicParitySession(pending)){status.textContent='Az oldal, a fiók vagy a képernyőméret közben megváltozott; nyisd meg az összevetést újra.';list.replaceChildren();closePublicParityChannel();return}
 let canvasNodes;
 try{canvasNodes=await measureVisitorCanvas(current,pending)}catch{if(publicParityPending===pending)status.textContent=isCurrentPublicParitySession(pending)?'A látogatói állapot nem ellenőrizhető; az összevetés megszakadt.':'Az oldal, a fiók, a mentési állapot vagy a képernyőméret közben megváltozott; nyisd meg az összevetést újra.';return}
 if(publicParityPending!==pending||!isCurrentPublicParitySession(pending))return;
 if(!canvasNodes){status.textContent='A szerkesztővászon gyökérrétege nem mérhető. Nyisd meg újra az összevetést.';return}
 const result=compareRenderedNodeGeometry(canvasNodes,pending.publicNodes,{tolerance:1});list.replaceChildren();
 if(!result.ok){status.textContent='A kapott rétegazonosítók vagy geometriai adatok nem egyértelműek; az összevetés biztonságosan megszakadt.';return}
 const total=result.canvasOnly.length+result.publicOnly.length+result.geometry.length,unsaved=state.persistence.dirty||pendingEditorInput();
 status.textContent=`${result.canvasCount} vászonréteg és ${result.publicCount} publikus réteg összevetve (${pending.width} px). ${total?`${total} eltérés`:'Nincs mért eltérés'} (1 px tűrés). A publikus nézet a szerveren mentett piszkozat; ${unsaved?'a nem mentett vászonmódosítások eltérésként jelenhetnek meg.':'nincs nem mentett módosítás.'} Látogatói állapotú vászon, csak olvasás: nem ment és nem publikál.`;
 const styleLabels={
  boxSizing:'dobozméret',paddingTop:'felső belső térköz',paddingRight:'jobb belső térköz',paddingBottom:'alsó belső térköz',paddingLeft:'bal belső térköz',rowGap:'sorok közti térköz',columnGap:'oszlopok közti térköz',flexDirection:'flex iránya',flexWrap:'flex tördelése',justifyContent:'főtengely igazítása',alignItems:'keresztirányú igazítás',alignContent:'sorok igazítása',visibility:'láthatóság',opacity:'átlátszóság',zIndex:'rétegsorrend',
  fontFamily:'betűcsalád',fontSize:'betűméret',fontWeight:'betűvastagság',fontStyle:'betűstílus',fontVariantNumeric:'számjegystílus',fontKerning:'betűpárok illesztése',fontOpticalSizing:'optikai betűméret',fontVariantCaps:'nagybetűstílus',fontVariantLigatures:'betűkapcsolatok',direction:'írásirány',textAlignLast:'utolsó sor igazítása',lineHeight:'sormagasság',letterSpacing:'betűköz',textAlign:'szövegigazítás',textTransform:'szöveg átalakítása',textDecoration:'szövegdíszítés',textDecorationStyle:'díszítés stílusa',textDecorationColor:'díszítés színe',textDecorationThickness:'díszítés vastagsága',textUnderlineOffset:'aláhúzás távolsága',textWrap:'szövegtördelés',whiteSpace:'szóköz és sortörés',textOverflow:'sorvégi jelölés',lineClamp:'sorok száma',overflowWrap:'hosszú szó törése',wordBreak:'szótörés',hyphens:'elválasztás',wordSpacing:'szavak távolsága',textIndent:'első sor behúzása',textShadow:'szövegárnyék',
  color:'szövegszín',backgroundColor:'háttérszín',backgroundImage:'háttérátmenet',backgroundSize:'háttérméret',backgroundPosition:'háttérpozíció',backgroundRepeat:'háttérismétlés',backgroundBlendMode:'háttérszín-keverés',backgroundOrigin:'háttér kezdődoboz',backgroundClip:'háttér vágása',
  borderWidth:'szegélyvastagság',borderTopWidth:'felső szegély vastagsága',borderRightWidth:'jobb szegély vastagsága',borderBottomWidth:'alsó szegély vastagsága',borderLeftWidth:'bal szegély vastagsága',borderStyle:'szegélystílus',borderColor:'szegélyszín',borderTopStyle:'felső szegély stílusa',borderRightStyle:'jobb szegély stílusa',borderBottomStyle:'alsó szegély stílusa',borderLeftStyle:'bal szegély stílusa',borderTopColor:'felső szegély színe',borderRightColor:'jobb szegély színe',borderBottomColor:'alsó szegély színe',borderLeftColor:'bal szegély színe',borderRadius:'saroklekerekítés',borderTopLeftRadius:'bal felső sarok',borderTopRightRadius:'jobb felső sarok',borderBottomRightRadius:'jobb alsó sarok',borderBottomLeftRadius:'bal alsó sarok',boxShadow:'dobozárnyék',
  filter:'szűrő',backdropFilter:'háttérszűrő',mixBlendMode:'színkeverési mód',isolation:'színkeverési elkülönítés',transform:'transzformáció',transformOrigin:'transzformációs origó',rotate:'forgatás',scale:'méretezés',translate:'eltolás',writingMode:'írásmód',textOrientation:'szöveg tájolása',paintOrder:'kitöltés és körvonal sorrendje'
 };
 const registeredStyleLabels=new Map(listProperties().map(property=>[property.key,property.label]));
 const rows=[...result.canvasOnly.map(id=>({id,label:'Csak a vásznon jelenik meg'})),...result.publicOnly.map(id=>({id,label:'Csak a publikus oldalon jelenik meg'})),...result.geometry.map(item=>{const styleSummary=item.styleDiff.slice(0,5).map(diff=>`${styleLabels[diff.property]||registeredStyleLabels.get(diff.property)||diff.property}: ${diff.canvas} → ${diff.public}`).join('; '),moreStyles=item.styleDiff.length>5?` · további ${item.styleDiff.length-5} stíluseltérés`:'',geometryChanged=Object.values(item.delta).some(value=>Math.abs(value)>1);return{id:item.id,label:[geometryChanged?`Eltérő geometria · bal ${item.delta.left}px · fent ${item.delta.top}px · szélesség ${item.delta.width}px · magasság ${item.delta.height}px`:'',styleSummary?`Eltérő elrendezés/stílus · ${styleSummary}${moreStyles}`:''].filter(Boolean).join(' · ')}})].slice(0,40);
 for(const row of rows){const item=document.createElement('li'),button=document.createElement('button');button.type='button';button.className='public-parity-result';button.dataset.nodeId=row.id;button.textContent=`${row.label} · ${current.nodes?.[row.id]?.name||current.nodes?.[row.id]?.type||row.id}`;button.disabled=!current.nodes?.[row.id];button.onclick=()=>{if(!isCurrentPublicParitySession(pending)||!page()?.nodes?.[row.id]){list.replaceChildren();status.textContent='Az összevetés elavult. Töltsd újra az összevetést.';return}$('#publicParityDialog')?.close();selectNodeInteraction(row.id,null)};item.append(button);list.append(item)}
 if(!total){const item=document.createElement('li');item.className='public-parity-empty';item.textContent='A jelenlegi képernyőméreten egyezik a mért geometria, elrendezés és támogatott szerzői megjelenés.';list.append(item)}
 if(total>rows.length){const more=document.createElement('li');more.className='public-parity-empty';more.textContent=`További ${total-rows.length} eltérés nincs felsorolva; az eredmény legfeljebb 40 sort mutat.`;list.append(more)}
}
let publicParityPending=null;
function closePublicParityChannel(){publicParityPending?.comparisonCanvas?.remove();publicParityChannel?.close();publicParityChannel=null;clearTimeout(publicParityTimer);publicParityTimer=null;publicParityPending=null}
function isCurrentPublicParitySession(expected){
 const current=page();return Boolean(expected&&state===expected.editorState&&!state.persistence.accountChanged&&!state.persistence.dirty&&!state.persistence.saving&&!state.persistence.conflict&&!state.persistence.recovery&&!inlineEditingId&&!pendingEditorInput()&&current?.id===expected.pageId&&current.rootId===expected.rootId&&current.slug===expected.slug&&state.persistence.lastSavedRevision===expected.savedRevision&&state.viewport.device===expected.device&&sizes[expected.device]===expected.width&&canvasViewportView(expected.device).height===expected.height);
}
function openPublicParity(){
 const current=page(),dialog=$('#publicParityDialog'),status=$('#publicParityStatus');if(!current||!dialog||!status)return;
 closePublicParityChannel();
 $('#publicParityResults')?.replaceChildren();
 if(!dialog.open)dialog.showModal();
 if(state.persistence.dirty||state.persistence.saving||state.persistence.conflict||state.persistence.recovery||pendingEditorInput()){
  status.textContent='Az összevetés csak tiszta, elmentett vászonnal indítható. Mentsd el vagy vond vissza a módosításokat, majd próbáld újra.';
  return;
 }
 if(inlineEditingId){status.textContent='Zárd be a közvetlen szövegszerkesztést (jelölj ki másik réteget), majd indítsd újra az összevetést.';return;}
 const device=state?.viewport?.device||'desktop',width=sizes[device],height=canvasViewportView(device).height;
 let bytes;try{bytes=globalThis.crypto.getRandomValues(new Uint8Array(32))}catch{bytes=null}
 if(!bytes||typeof BroadcastChannel!=='function'){status.textContent='A biztonságos laponkénti adatcsatorna nem érhető el ebben a böngészőben. A publikus előnézetet külön is megnyithatod, automatikus összevetés nélkül.';return}
 const channelName='sanci9517-editor-parity-'+Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
 try{publicParityChannel=new BroadcastChannel(channelName)}catch{status.textContent='Az ideiglenes összevetési csatorna nem nyitható meg. Frissítsd az oldalt, majd próbáld újra.';return}
 publicParityPending={editorState:state,savedRevision:state.persistence.lastSavedRevision,pageId:current.id,rootId:current.rootId,slug:current.slug,device,width,height,publicNodes:null};
 publicParityChannel.onmessage=async event=>{const data=event?.data,expected=publicParityPending;if(!expected)return;if(!isCurrentPublicParitySession(expected)){status.textContent='Az oldal, a fiók, a mentési állapot vagy a képernyőméret közben megváltozott; nyisd meg az összevetést újra.';$('#publicParityResults')?.replaceChildren();closePublicParityChannel();return}if(data?.type!=='sanci-public-parity'||data.pageId!==expected.pageId||data.slug!==expected.slug||data.rootId!==expected.rootId||data.device!==expected.device||data.width!==expected.width||data.height!==expected.height||!validParityContentWidth(data.width,data.contentWidth)||!Array.isArray(data.nodes)||data.nodes.length>500)return;if(expected.publicNodes)return;expected.publicNodes=data.nodes;expected.contentWidth=data.contentWidth;expected.schedules=data.schedules;await renderPublicParityResult();if(publicParityPending===expected)closePublicParityChannel()};
 publicParityTimer=setTimeout(()=>{if(!publicParityPending)return;status.textContent='A biztonságos összevetési válasz 30 másodpercen belül nem érkezett meg. Ellenőrizd, hogy a publikus előnézeti lap betöltött-e, majd próbáld újra.';closePublicParityChannel()},30000);
 status.textContent=state.persistence.dirty||pendingEditorInput()?'A vászon nem mentett módosításokat tartalmaz. Az összevetés a szerveren mentett piszkozatot mutatja; a két nézet eltérhet.':'A szerveren mentett piszkozat publikus renderelése töltődik.';
 openSavedPreview({compare:true,inspectChannel:channelName});
}
function closePublicParity(){closePublicParityChannel()}

function setDevice(device,{width=sizes[device],fit=false,height,fold,resetHeight=false}={}){
 if(!state||!Object.hasOwn(sizes,device)||normalizePreviewWidth(width)!==width||deviceForViewportWidth(width)!==device)return false;
 const session=canvasViewportSession(state);if(!session)return false;
 const previousView=session[device];
 const nextView=resetHeight?{height:PREVIEW_HEIGHTS[device],fold:false,custom:false}:{height:height??previousView.height,fold:fold??previousView.fold,custom:height!==undefined||previousView.custom};
 if(normalizePreviewWidth(nextView.height)!==nextView.height||typeof nextView.fold!=='boolean')return false;
 cancelCanvasGeometryInteraction();
 if(state.viewport.device===device&&sizes[device]===width&&previousView.height===nextView.height&&previousView.fold===nextView.fold&&previousView.custom===nextView.custom)return true;
 if(!flushLayerRename()||!commitActiveInspectorControl()||
    inspectorValidationError({visibleOnly:true})||
    flushRichTextDraft?.()===false){
   setStatus('Javítsd a hibás mezőt a nézetváltás előtt.');
   return false;
 }
 const previousDevice=state.viewport.device,previousZoom=zoom,previousWidth=sizes[device];
 const widthChanged=state.viewport.device!==device||previousWidth!==width;
 sizes[device]=width;session[device]=nextView;state.viewport.device=device;
 if(widthChanged)zoom=device==='desktop'&&!fit?1:Math.max(.35,Math.min(1,(canvas.clientWidth-48)/width));
 if(render()===false){
   state.viewport.device=previousDevice;zoom=previousZoom;sizes[device]=previousWidth;session[device]=previousView;
   setStatus('A nézetváltás nem sikerült. A módosítások megmaradtak.');
   return false;
 }
 if(widthChanged)window.sanciEditor?.setViewportPreference?.({device,zoom});
 if(previousWidth!==width)queueAccountWorkspaceWrite();
 if(widthChanged)canvas.scrollTo({left:0,top:0,behavior:'instant'});
 return true;
}
document.addEventListener('DOMContentLoaded',()=>{
 mountLocalCrashRecovery();
 mountCommandPalette();
 mountBulkRename();
 mountDesignAudit();
 diagnostics.init();
 window.__sanciEditorDiagnostics=diagnostics;
 window.__sanciEditorBoot?.started();
 $('#elementSearch').oninput=e=>renderPalette(e.target.value);
 const categoryControl=$('#elementCategory');for(const [group]of groups){const option=document.createElement('option');option.value=group;option.textContent=group;categoryControl.append(option)}
 categoryControl.onchange=()=>renderPalette($('#elementSearch').value);$('#elementHidePlanned').onchange=()=>renderPalette($('#elementSearch').value);
 $('#clearElementFilters').onclick=()=>{$('#elementSearch').value='';categoryControl.value='all';$('#elementHidePlanned').checked=false;renderPalette('');$('#elementSearch').focus()};
 $('#scheduleSelectNode').onclick=()=>focusScheduleNode();
 initializePageStartDialog();initializeSaveTemplateDialog();$('#newPage').onclick=()=>createNew().catch(showError);$('#newPagePanel').onclick=()=>createNew().catch(showError);
 $('#pageFilterQuery')?.addEventListener('input',renderPageList);$('#pageFilterStatus')?.addEventListener('change',renderPageList);
 $('#pageFilterClear')?.addEventListener('click',()=>{$('#pageFilterQuery').value='';$('#pageFilterStatus').value='all';renderPageList();$('#pageFilterQuery').focus()});
 let pageSelectIntent=0;
 $('#pageSelect').onchange=event=>{
  const select=event.currentTarget,requested=select.value,intent=++pageSelectIntent;
  // Native select commits can unwind after the synchronous confirm dialog.
  // Reassert the retained document after that task, but never override a newer
  // picker choice, sidebar load, or changed active document.
  const restoreRetainedSelection=()=>{
   const retained=page()?.id,sequence=pageLoadRequestSequence;
   if(!retained)return;
   const restore=()=>{if(intent===pageSelectIntent&&sequence===pageLoadRequestSequence&&page()?.id===retained&&select.isConnected)select.value=retained};
   setTimeout(()=>{restore();requestAnimationFrame(restore)},0);
  };
  loadPage(requested).then(loaded=>{if(!loaded)restoreRetainedSelection()}).catch(error=>{renderPageList();render();showError(error);restoreRetainedSelection()});
 };
 $('#exportConflictDraft').onclick=()=>exportConflictDraft();$('#saveConflictDraftCopy')?.addEventListener('click',saveConflictDraftCopy);$('#reloadConflictPage').onclick=()=>reloadLatestAfterConflict();if($('#retrySaveRecovery'))$('#retrySaveRecovery').onclick=()=>retrySaveRecovery();
 $('#save').onclick=()=>save(false);$('#publish').onclick=()=>save(true);$('#unpublish').onclick=()=>unpublishPage().catch(showError);$('#mobilePublish').onclick=()=>save(true);$('#mobileUnpublish').onclick=()=>unpublishPage().catch(showError);
 $('#preview').onclick=()=>openSavedPreview();
 $('#openPublicParity')?.addEventListener('click',()=>{sizeMenu.open=false;alignmentMenu.open=false;openPublicParity()});
 $('#closePublicParity')?.addEventListener('click',()=>$('#publicParityDialog')?.close());
 $('#refreshPublicParity')?.addEventListener('click',openPublicParity);
 $('#publicParityDialog')?.addEventListener('close',closePublicParity);
 $('#undo').onclick=()=>{if(state&&flushLayerRename()&&commitActiveInspectorControl()&&flushRichTextDraft?.()!==false){try{execute(state,{type:'history.undo'});render()}catch(e){showError(e)}}};$('#redo').onclick=()=>{if(state&&flushLayerRename()&&commitActiveInspectorControl()&&flushRichTextDraft?.()!==false){try{execute(state,{type:'history.redo'});render()}catch(e){showError(e)}}};
 $('#copyNodes').onclick=copySelectedNodes;$('#pasteNodes').onclick=()=>pasteSelectedNodes();$('#mobileCopyNodes').onclick=copySelectedNodes;$('#mobilePasteNodes').onclick=()=>pasteSelectedNodes();if($('#pasteInsideNodes'))$('#pasteInsideNodes').onclick=()=>pasteSelectedNodes(true);if($('#duplicateSelection'))$('#duplicateSelection').onclick=duplicateSelectedNodes;
 $('#zoomIn').onclick=()=>changeCanvasZoom(Math.min(1.5,zoom+.1));$('#zoomOut').onclick=()=>changeCanvasZoom(Math.max(.35,zoom-.1));$('#fitCanvas').onclick=fitCanvasToViewport;$('#fitSelection').onclick=fitCanvasToSelection;$('#fitSelectionMenu').onclick=fitCanvasToSelection;
 $('#structureModeToggle').addEventListener('click',event=>{const button=event.currentTarget,active=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(active));if(active){canvas.dataset.structureMode='xray';scheduleStructureDiagnostics()}else{delete canvas.dataset.structureMode;clearStructureDiagnostics()}});
 $('#canvasGridToggle').onclick=()=>updateCanvasAlignmentPreferences({gridVisible:!canvasAlignmentPreferences.gridVisible});$('#canvasSnapToggle').onclick=()=>updateCanvasAlignmentPreferences({snapEnabled:!canvasAlignmentPreferences.snapEnabled});$('#canvasGuidesToggle').onclick=()=>updateCanvasAlignmentPreferences({guidesVisible:!canvasAlignmentPreferences.guidesVisible});$('#canvasAspectLockToggle').onclick=()=>{canvasAspectRatioLocked=!canvasAspectRatioLocked;syncCanvasAlignmentControls()};$('#resetCanvasAlignment').onclick=()=>{canvasAspectRatioLocked=false;updateCanvasAlignmentPreferences({},{reset:true})};syncCanvasAlignmentControls();
 const gridSpacingInput=$('#canvasGridSpacingInput'),gridSpacingError=$('#canvasGridSpacingError');
 const clearGridSpacingError=()=>{gridSpacingInput.removeAttribute('aria-invalid');gridSpacingError.hidden=true;gridSpacingError.textContent='';};
 const applyGridSpacing=()=>{
  if(canvasAlignmentAccount.disabled)return false;
  const spacing=parseCanvasGridSpacing(gridSpacingInput.value);
  if(spacing===null){gridSpacingInput.setAttribute('aria-invalid','true');gridSpacingError.hidden=false;gridSpacingError.textContent='A rácsköz 4 és 64 közötti egész képpontérték legyen.';gridSpacingInput.focus();requestAnimationFrame(positionCanvasAlignmentPopover);return false;}
  clearGridSpacingError();gridSpacingInput.value=String(spacing);
  if(spacing!==canvasAlignmentPreferences.gridSpacing)updateCanvasAlignmentPreferences({gridSpacing:spacing});
  requestAnimationFrame(positionCanvasAlignmentPopover);return true;
 };
 $('#applyCanvasGridSpacing').onclick=applyGridSpacing;
 gridSpacingInput.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();event.stopPropagation();applyGridSpacing()}});
 gridSpacingInput.addEventListener('input',()=>{clearGridSpacingError();requestAnimationFrame(positionCanvasAlignmentPopover)});

 const alignmentMenu=$('.canvas-alignment-menu');alignmentMenu?.addEventListener('toggle',()=>{if(alignmentMenu.open){const sizeMenu=$('#canvasViewportMenu');if(sizeMenu)sizeMenu.open=false;requestAnimationFrame(positionCanvasAlignmentPopover)}else resetCanvasAlignmentPopoverPosition()});window.addEventListener('resize',()=>{if(alignmentMenu?.open)positionCanvasAlignmentPopover()},{passive:true});window.addEventListener('scroll',()=>{if(alignmentMenu?.open)positionCanvasAlignmentPopover()},{capture:true,passive:true});
 $('#selectTool').onclick=()=>syncCanvasToolButtons('select');$('#groupSelection').onclick=()=>{if(!$('#groupSelection').disabled)command('hierarchy.group')};$('#wrapSelection').onclick=()=>{if(!$('#wrapSelection').disabled)command('hierarchy.wrap')};$('#ungroupSelection').onclick=()=>{if(!$('#ungroupSelection').disabled)command('hierarchy.ungroup')};$('#moveLayerUp').onclick=()=>{if(!$('#moveLayerUp').disabled)moveSelectedLayer('up')};$('#moveLayerDown').onclick=()=>{if(!$('#moveLayerDown').disabled)moveSelectedLayer('down')};$('#indentLayer').onclick=()=>{if(!$('#indentLayer').disabled)moveSelectedLayer('indent')};$('#outdentLayer').onclick=()=>{if(!$('#outdentLayer').disabled)moveSelectedLayer('outdent')};$('#mobileGroup').onclick=()=>{if(!$('#mobileGroup').disabled)command('hierarchy.group')};$('#mobileWrap').onclick=()=>{if(!$('#mobileWrap').disabled)command('hierarchy.wrap')};$('#mobileUngroup').onclick=()=>{if(!$('#mobileUngroup').disabled)command('hierarchy.ungroup')};$('#mobileMultiDone').onclick=()=>finishMobileMultiSelect();$('#mobileMultiCancel').onclick=()=>cancelMobileMultiSelect();$('#panTool').onclick=()=>syncCanvasToolButtons('pan');
 document.querySelectorAll('.canvas-devices button[data-device],.top-center button[data-device]').forEach(b=>b.onclick=()=>setDevice(b.dataset.device));

 const sizeInput=$('#canvasWidth'),heightInput=$('#canvasHeight'),foldInput=$('#canvasFoldToggle'),sizeMenu=$('#canvasViewportMenu'),sizeError=$('#canvasSizeError'),sizeRange=$('#canvasWidthRange'),sizePreset=$('#canvasDevicePreset');
 for(const field of [sizeInput,heightInput,sizeRange]){field.min=String(MIN_PREVIEW_WIDTH);field.max=String(MAX_PREVIEW_WIDTH)}
 renderCanvasDevicePresetOptions();
 const clearSizeError=()=>{sizeError.textContent='';sizeInput.removeAttribute('aria-invalid');heightInput.removeAttribute('aria-invalid')};
 const applyCanvasWidth=({rotate=false}={})=>{
  const focusedResizeAxis=document.activeElement?.matches?.('.canvas-viewport-resize')?'width':document.activeElement?.matches?.('.canvas-viewport-height-resize')?'height':null;
  const size=previewDimensions(sizeInput.value,heightInput.value);
  if(!size){sizeError.textContent='Mindkét méret 240–2560 közötti egész képpont legyen.';for(const field of [sizeInput,heightInput]){if(normalizePreviewWidth(field.value)===null)field.setAttribute('aria-invalid','true');else field.removeAttribute('aria-invalid')}requestAnimationFrame(()=>positionCanvasToolbarPopover(sizeMenu,'.canvas-viewport-controls'));(normalizePreviewWidth(sizeInput.value)===null?sizeInput:heightInput).focus();return false;}
  const width=rotate?size.height:size.width,height=rotate?size.width:size.height;
  if(!setDevice(deviceForViewportWidth(width),{width,height,fold:foldInput.checked,fit:true})){sizeError.textContent='A nézet nem módosítható. Ellenőrizd a szerkesztett mezőket.';return false;}
  clearSizeError();syncCanvasViewportFields(width,{force:true});sizeMenu.open=false;
  const focusTarget=focusedResizeAxis?canvasResizeHandle(focusedResizeAxis):sizeMenu.querySelector('summary');focusCanvasViewportResize(focusTarget);return true;
 };
 const canvasResizeHandle=(axis='width')=>canvas.querySelector(axis==='width'?'.canvas-viewport-resize':'.canvas-viewport-height-resize');
 const focusCanvasViewportResize=target=>{if(!target)return;target.focus({preventScroll:true});target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})};
 const syncResizePreview=(handle,drag,value)=>{
  handle.setAttribute('aria-valuenow',String(value));handle.setAttribute('aria-valuetext',`${value} képpont`);
  sizePreset.value='';
  if(drag.axis==='width'){sizeInput.value=String(value);sizeRange.value=String(value);drag.pc.style.width=`${value}px`;drag.pc.style.marginLeft='0';drag.pc.style.marginRight='0';drag.frame.style.width=`${value*zoom}px`}
  else{heightInput.value=String(value);updateCanvasExtent(drag.pc,{height:value,fold:drag.fold,custom:true})}
  positionCanvasViewportResizeHandles(drag.frame,drag.pc,drag.widthHandle,drag.heightHandle);
 };
 const finishCanvasResize=(handle,drag,{cancelled=false}={})=>{
  if(!drag||drag.handle!==handle)return;
  handle.removeEventListener('pointermove',moveCanvasResize);handle.removeEventListener('pointerup',endCanvasResize);handle.removeEventListener('pointercancel',cancelCanvasResize);handle.removeEventListener('lostpointercapture',cancelCanvasResize);
  try{if(handle.hasPointerCapture(drag.pointerId))handle.releasePointerCapture(drag.pointerId)}catch{}
  canvasResizeDrag=null;
  if(cancelled||state!==drag.editor||page()?.id!==drag.pageId){renderCanvas();return}
  const width=drag.width,height=drag.height,fold=drag.fold;
  if(!setDevice(deviceForViewportWidth(width),{width,height,fold,fit:true})){renderCanvas();sizeError.textContent='A nézet nem módosítható. Ellenőrizd a szerkesztett mezőket.';return}
  clearSizeError();syncCanvasViewportFields(width,{force:true});
  requestAnimationFrame(()=>focusCanvasViewportResize(canvasResizeHandle(drag.axis)));
 };
 let canvasResizeDrag=null;
 const moveCanvasResize=event=>{
  const drag=canvasResizeDrag,handle=event.currentTarget;if(!drag||event.pointerId!==drag.pointerId)return;
  const width=drag.axis==='width',value=Math.max(MIN_PREVIEW_WIDTH,Math.min(MAX_PREVIEW_WIDTH,Math.round((width?drag.startWidth:drag.startHeight)+((width?event.clientX-drag.startX:event.clientY-drag.startY)/zoom))));
  if(width)drag.width=value;else drag.height=value;syncResizePreview(handle,drag,value);event.preventDefault();
 };
 const endCanvasResize=event=>finishCanvasResize(event.currentTarget,canvasResizeDrag);
 const cancelCanvasResize=event=>finishCanvasResize(event.currentTarget,canvasResizeDrag,{cancelled:true});
 canvas.addEventListener('pointerdown',event=>{
  const handle=event.target.closest?.('.canvas-viewport-resize,.canvas-viewport-height-resize');if(!handle)return;
   if(event.button!==0||event.isPrimary===false||canvasResizeDrag)return;
   const frame=handle.closest('.page-canvas-frame'),pc=frame?.querySelector('.page-canvas'),width=Number(pc?.offsetWidth),view=canvasViewportView();
   if(!pc||!frame||!Number.isInteger(width))return;
   const axis=handle.classList.contains('canvas-viewport-height-resize')?'height':'width';
   canvasResizeDrag={handle,axis,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,startWidth:width,startHeight:view.height,width,height:view.height,fold:view.fold,editor:state,pageId:page()?.id,pc,frame,widthHandle:frame.querySelector('.canvas-viewport-resize'),heightHandle:frame.querySelector('.canvas-viewport-height-resize')};
   try{handle.setPointerCapture(event.pointerId)}catch{canvasResizeDrag=null;return}
   handle.addEventListener('pointermove',moveCanvasResize);handle.addEventListener('pointerup',endCanvasResize);handle.addEventListener('pointercancel',cancelCanvasResize);handle.addEventListener('lostpointercapture',cancelCanvasResize);
   event.preventDefault();event.stopPropagation();
 });
 canvas.addEventListener('click',event=>{if(event.target.closest?.('.canvas-viewport-resize,.canvas-viewport-height-resize')){event.preventDefault();event.stopImmediatePropagation()}});
 canvas.addEventListener('keydown',event=>{
   const handle=event.target.closest?.('.canvas-viewport-resize,.canvas-viewport-height-resize');if(!handle)return;
   if(event.key==='Escape'&&canvasResizeDrag?.handle===handle){event.preventDefault();event.stopPropagation();finishCanvasResize(handle,canvasResizeDrag,{cancelled:true});return}
   const axis=handle.classList.contains('canvas-viewport-height-resize')?'height':'width',positive=axis==='width'?['ArrowRight','PageUp'].includes(event.key):['ArrowDown','PageDown'].includes(event.key);
   const validKeys=axis==='width'?['ArrowLeft','ArrowRight','Home','End','PageDown','PageUp']:['ArrowUp','ArrowDown','Home','End','PageDown','PageUp'];if(!validKeys.includes(event.key))return;
   event.preventDefault();event.stopPropagation();
   const current=Number(handle.getAttribute('aria-valuenow'))||(axis==='width'?sizes[state?.viewport?.device||'desktop']:canvasViewportView().height),step=event.shiftKey?100:10,value=event.key==='Home'?MIN_PREVIEW_WIDTH:event.key==='End'?MAX_PREVIEW_WIDTH:Math.max(MIN_PREVIEW_WIDTH,Math.min(MAX_PREVIEW_WIDTH,current+(positive?step:-step)));
   if(axis==='width'){sizeInput.value=String(value);heightInput.value=String(canvasViewportView().height);sizeRange.value=String(value)}else{sizeInput.value=String(sizes[state?.viewport?.device||'desktop']);heightInput.value=String(value);sizeRange.value=sizeInput.value}applyCanvasWidth();
 });
 $('#applyCanvasWidth').onclick=()=>applyCanvasWidth();
 $('#rotateCanvasViewport').onclick=()=>applyCanvasWidth({rotate:true});
 for(const field of [sizeInput,heightInput])field.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();applyCanvasWidth()}});
 const syncPendingSize=()=>{clearSizeError();const width=normalizePreviewWidth(sizeInput.value),height=normalizePreviewWidth(heightInput.value);if(width!==null)sizeRange.value=String(width);sizePreset.value=[...PREVIEW_DEVICE_PRESETS,...customDevicePresets].find(item=>item.width===width&&item.height===height)?.id||''};
 sizeInput.addEventListener('input',syncPendingSize);heightInput.addEventListener('input',syncPendingSize);
 sizeRange.addEventListener('input',()=>{sizeInput.value=sizeRange.value;syncPendingSize()});
 sizePreset.addEventListener('change',()=>{const preset=[...PREVIEW_DEVICE_PRESETS,...customDevicePresets].find(item=>item.id===sizePreset.value);if(preset){sizeInput.value=String(preset.width);heightInput.value=String(preset.height);sizeRange.value=String(preset.width);applyCanvasWidth()}});
 $('#saveCanvasDevicePreset')?.addEventListener('click',saveCurrentCanvasDevicePreset);
 $('#deleteCanvasDevicePreset')?.addEventListener('click',deleteSelectedCanvasDevicePreset);
 $('#compareCanvasViews').onclick=()=>{sizeMenu.open=false;openSavedPreview({compare:true})};$('#localCanvasCompare').onclick=()=>{sizeMenu.open=false;openLocalDraftCompare()};
 $('#resetCanvasWidth').onclick=()=>{const device=state?.viewport?.device||'desktop';if(setDevice(device,{width:VIEWPORT_WIDTHS[device],resetHeight:true,fit:true})){syncCanvasViewportFields(VIEWPORT_WIDTHS[device],{force:true});clearSizeError()}};
 const sizePopover=sizeMenu.querySelector('.canvas-viewport-controls'),positionSizeMenu=()=>positionCanvasToolbarPopover(sizeMenu,'.canvas-viewport-controls');
 sizeMenu.querySelector('summary').addEventListener('click',()=>{if(!sizeMenu.open){syncCanvasViewportFields(sizes[state?.viewport?.device||'desktop'],{force:true});clearSizeError()}});
 sizeMenu.addEventListener('toggle',()=>{if(sizeMenu.open){if(alignmentMenu)alignmentMenu.open=false;requestAnimationFrame(positionSizeMenu);}else sizePopover.removeAttribute('style')});
 window.addEventListener('resize',()=>{if(sizeMenu.open)positionSizeMenu()},{passive:true});
 window.addEventListener('scroll',()=>{if(sizeMenu.open)positionSizeMenu()},{capture:true,passive:true});
 sizeMenu.addEventListener('keydown',event=>{if(event.key==='Escape'&&sizeMenu.open){event.preventDefault();event.stopPropagation();sizeMenu.open=false;sizeMenu.querySelector('summary')?.focus()}});
 document.addEventListener('pointerdown',event=>{if(sizeMenu.open&&!sizeMenu.contains(event.target))sizeMenu.open=false});
 const canvasMarquee=createCanvasMarqueeController({canvas,getPage:()=>page(),getScope:()=>state?.document?.siteId||null,getSelection:()=>state?.selection,setSelection:(ids,primaryId)=>{if(state)setSelection(state,ids,primaryId)},render,enabled:()=>Boolean(state&&canvasTool==='select'&&!inlineEditingId)});
 canvas.addEventListener('click',event=>{
   if(canvasMarquee.consumeClick()){event.preventDefault();event.stopImmediatePropagation();return}
   if(event.target.closest('.node')) return;
   if(state) { command('selection.clear'); }
 });
 const inspectorTablist=$('.inspector-tabs');
 window.sanciEditor?.on?.('workspace:preferences-change',queueAccountWorkspaceWrite);
 if(reducedMotionQuery){const updateCanvasVideoPlayback=()=>applyReducedMotionVideoPlayback(canvas,{reducedMotion:prefersReducedMotion(),editor:true});if(typeof reducedMotionQuery.addEventListener==='function')reducedMotionQuery.addEventListener('change',updateCanvasVideoPlayback);else reducedMotionQuery.addListener?.(updateCanvasVideoPlayback)}
 if(reducedMotionQuery){const updateMotionPreview=()=>{if(prefersReducedMotion())stopMotionPreview(false);syncMotionPreviewControls();sharedMotionTimeline?.refresh()};if(typeof reducedMotionQuery.addEventListener==='function')reducedMotionQuery.addEventListener('change',updateMotionPreview);else reducedMotionQuery.addListener?.(updateMotionPreview)}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopMotionPreview()});
 window.sanciEditor?.on?.('panel:inspector-tab',({tab}={})=>activateInspectorTab(tab,{persist:false}));
 inspectorTablist?.addEventListener('click',event=>{
   const button=event.target.closest('[role="tab"]');
   if(!button||!inspectorTablist.contains(button))return;
   const index=[...inspectorTablist.querySelectorAll('[role="tab"]')].indexOf(button);
   activateInspectorTab(INSPECTOR_TABS[index]);
 });
 inspectorTablist?.addEventListener('keydown',event=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
   const tabs=[...inspectorTablist.querySelectorAll('[role="tab"]')];
   const currentIndex=tabs.indexOf(document.activeElement);
   if(currentIndex<0||!tabs.length)return;
   const direction=document.documentElement.dir==='rtl'?-1:1;
   const nextIndex=event.key==='Home'?0:event.key==='End'?tabs.length-1:
     (currentIndex+(event.key==='ArrowRight'?direction:-direction)+tabs.length)%tabs.length;
   event.preventDefault();
   activateInspectorTab(INSPECTOR_TABS[nextIndex],{focus:true});
 });
 document.addEventListener('keydown',e=>{
   if($('#localRecoveryDialog')?.open||$('#designAuditDialog')?.open)return;
   // IME composition owns its keyboard events (including Ctrl/Cmd+Z). Do not
   // let Editor-wide shortcuts mutate the Page Model before composition ends.
   if(e.isComposing||e.keyCode===229)return;
   if(state?.persistence?.accountChanged){
     const key=e.key.toLowerCase();
     if(isCanvasDeleteShortcut(e)||(e.ctrlKey||e.metaKey)&&!e.altKey&&(['c','v','x','d','s','z','y'].includes(key))){e.preventDefault();e.stopPropagation()}
     return;
   }
   if(e.key==='Escape'&&mobileTouch.active){e.preventDefault();cancelMobileMultiSelect();return}
   if(e.key==='Escape'&&!e.defaultPrevented&&(canvasDrag||canvasResize)){
     e.preventDefault();e.stopPropagation();
     if(canvasDrag){const drag=canvasDrag;finishCanvasDrag(drag.nodeId,{pointerId:drag.pointerId},true)}
     else if(canvasResize){const resize=canvasResize;finishCanvasResize(resize.nodeId,{pointerId:resize.pointerId},true)}
     return;
   }
   if(e.key==='Escape'&&!e.defaultPrevented&&state?.selection?.ids?.length){
     const target=e.target instanceof Element?e.target:null;
     if(!target?.closest('button,[role="button"],input,textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"],[role="dialog"],dialog,[role="menu"],details[open],[data-escape-scope]')){
       e.preventDefault();command('selection.clear');return;
     }
   }
   if(isCanvasDeleteShortcut(e)){e.preventDefault();deleteSelectedNodes();return}
   if((e.ctrlKey||e.metaKey)&&['c','v','d'].includes(e.key.toLowerCase())&&!e.shiftKey&&!e.altKey&&isCanvasClipboardShortcut(e)){
     e.preventDefault();if(e.key.toLowerCase()==='c')copySelectedNodes();else if(e.key.toLowerCase()==='d')duplicateSelectedNodes();else pasteSelectedNodes();return;
   }
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();save(false)}
   if((e.ctrlKey||e.metaKey)&&!e.altKey){
     const key=e.key.toLowerCase();
     if(key==='z'||key==='y'){
       e.preventDefault();if(state&&flushLayerRename()&&commitActiveInspectorControl()&&flushRichTextDraft?.()!==false){execute(state,{type:key==='y'||e.shiftKey?'history.redo':'history.undo'});render()}
     }
   }
 });
 renderPalette();editorBootReady=Promise.all([loadPages(),loadPaletteFavorites()]).then(()=>{if(pendingAccountViewport)applyAccountViewport(pendingAccountViewport);return accountPreferenceWrite}).then(()=>{window.__sanciEditorBoot?.ready();if(state?.persistence?.authoredFrozen)setStatus(persistenceStatus());return true}).catch(error=>{showError(error);return false});
});

loadEditorTokens();window.addEventListener('focus',()=>loadEditorTokens());
