import { error, json, ok } from "../../core/response";
import { getAuthenticatedUser, hasRole, sessionLookupHash, type AuthUser } from "../../core/auth/require-auth";
import { getSessionToken } from "../../core/auth/session";
import { requireSiteGrant } from "../../core/auth/site-access";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { requestHostSiteBinding, resolveRequestSite } from "../../core/site-domain";
import type { Env } from "../../types/env";
import { isValidViewportWidths, normalizeViewportWidths, isValidCustomDevicePresets, normalizeCustomDevicePresets } from "../../../public/editor-v2/core/viewport-width.js";
import { isValidCanvasAlignmentAccountPreferences, type CanvasAlignmentAccountPreferences } from "../../../public/editor-v2/core/canvas-alignment-preferences-contract.js";

import {isValidNamedMotionPresets,normalizeNamedMotionPresets} from "../../../public/editor-v2/core/named-motion-presets.js";
import {getProperty,isAllowlistedDesignControlStyle} from "../../../public/editor-v2/core/property-registry.js";
import {MAX_INSPECTOR_FAVORITES,MAX_INSPECTOR_RECENTS,isValidInspectorPropertyIds,normalizeInspectorPropertyIds} from "../../../public/editor-v2/core/inspector-property-preferences.js";
const knownInspectorProperty=(id:string)=>Boolean(getProperty(id));
import {normalizeInspectorValue} from "../../../public/editor-v2/core/property-values.js";
import {isValidNamedPropertyGroupPresets,normalizeNamedPropertyGroupPresets,type PortablePropertyContract} from "../../../public/editor-v2/core/named-property-group-presets.js";
import {isValidNamedStylePresets,normalizeNamedStylePresets} from "../../../public/editor-v2/core/named-style-presets.js";
import {isValidNamedResponsiveStylePresets,normalizeNamedResponsiveStylePresets} from "../../../public/editor-v2/core/named-responsive-style-presets.js";
import {MAX_NAMED_PRESET_FAVORITES,MAX_NAMED_PRESET_RECENTS,isValidNamedPresetShortcutIds,normalizeNamedPresetShortcutIds} from "../../../public/editor-v2/core/named-preset-shortcuts.js";
import {isValidNamedLayoutPresets,normalizeNamedLayoutPresets} from "../../../public/editor-v2/core/named-layout-presets.js";
import {MAX_COMPONENT_FAVORITES,MAX_COMPONENT_RECENTS,isValidComponentShortcutRefs,normalizeComponentShortcutRefs} from "../../../public/editor-v2/core/component-library-shortcuts.js";
const propertyPresetContract:PortablePropertyContract={lookup:getProperty,normalize:(property,value)=>{const normalized=normalizeInspectorValue(property,value);if(!isAllowlistedDesignControlStyle(property.key??"",normalized))throw Error("Invalid portable style");return normalized}};


const MAX_BODY_BYTES = 8 * 1024;
const MAX_FAVORITES = 32;
const MAX_TEMPLATE_FAVORITES = 64;
const MAX_RECENT_TEMPLATES = 12;
const MAX_LAYER_TREE_PAGES = 24;
const MAX_COLLAPSED_LAYER_NODES = 96;
const VALID_ELEMENT_TYPE = /^[a-z][a-z0-9_-]{0,47}$/u;
const VALID_TEMPLATE_PREFERENCE_ID = /^(?:factory|saved):[A-Za-z0-9][A-Za-z0-9._:-]{0,191}$/u;
const VALID_LAYER_TREE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/u;
const LEFT_TABS = ["pages", "elements", "layers", "schedule", "navigation"] as const;
const INSPECTOR_TABS = ["design", "content", "advanced"] as const;
const DOCK_ORDERS = ["left-canvas-right", "canvas-left-right", "left-right-canvas", "right-left-canvas", "right-canvas-left", "canvas-right-left"] as const;
const LAYOUTS = ["balanced", "canvas", "inspector", "custom"] as const;
const THEMES = ["graphite", "aurora", "ocean", "sage", "cinder"] as const;
const COLOR_MODES = ["dark", "light", "system"] as const;
const PANEL_MODES = ["separate", "tabbed", "floating"] as const;
const HEX_COLOR = /^#[0-9a-f]{6}$/iu;
const DOCK_TREE_ID = /^[a-z][a-z\d-]{0,63}$/iu;

type WorkspacePreferences = { version: 1; appearance: Record<string, unknown>; dock: Record<string, unknown>; viewport: Record<string, unknown> };
const PREFERENCE_FIELDS = ["paletteFavoriteTypes", "templateFavoriteIds", "recentTemplateIds", "workspace", "layerTreeByPage", "canvasAlignment", "customDevicePresets", "namedMotionPresets", "inspectorFavoritePropertyIds", "inspectorRecentPropertyIds", "namedPropertyGroupPresets", "namedStylePresets", "namedResponsiveStylePresets", "namedPresetFavoriteIds", "namedPresetRecentIds", "namedLayoutPresets", "componentFavoriteRefs", "componentRecentRefs"] as const;
type PreferenceField = typeof PREFERENCE_FIELDS[number];
type StoredPreferences = {
  version: 1;
  paletteFavoriteTypes: string[];
  templateFavoriteIds: string[];
  recentTemplateIds: string[];
  workspace: WorkspacePreferences | null;
  layerTreeByPage: Record<string, string[]>;
  canvasAlignment: CanvasAlignmentAccountPreferences | null;
  customDevicePresets: ReturnType<typeof normalizeCustomDevicePresets>;
  namedMotionPresets: ReturnType<typeof normalizeNamedMotionPresets>;
  inspectorFavoritePropertyIds: string[];
  inspectorRecentPropertyIds: string[];
  namedPropertyGroupPresets: ReturnType<typeof normalizeNamedPropertyGroupPresets>;
  namedStylePresets: ReturnType<typeof normalizeNamedStylePresets>;
  namedResponsiveStylePresets: ReturnType<typeof normalizeNamedResponsiveStylePresets>;
  namedPresetFavoriteIds: string[];
  namedPresetRecentIds: string[];
  namedLayoutPresets: ReturnType<typeof normalizeNamedLayoutPresets>;
  componentFavoriteRefs: ReturnType<typeof normalizeComponentShortcutRefs>;
  componentRecentRefs: ReturnType<typeof normalizeComponentShortcutRefs>;
  revisions: Record<PreferenceField, number>;
};
type PreferenceRow = { preferences_json: string; updated_at: string };
type CreatorEditorPreferenceContext = {
  user: Pick<AuthUser,"id"|"role">;
  fence: {sql:string;args:unknown[]};
  denial: () => Promise<Response|null>;
};

function defaults(): StoredPreferences {
  return { version: 1, paletteFavoriteTypes: [], templateFavoriteIds: [], recentTemplateIds: [], workspace: null, layerTreeByPage: {}, canvasAlignment: null, customDevicePresets: [], namedMotionPresets: [], inspectorFavoritePropertyIds: [], inspectorRecentPropertyIds: [], namedPropertyGroupPresets: [], namedStylePresets: [], namedResponsiveStylePresets: [], namedPresetFavoriteIds: [], namedPresetRecentIds: [], namedLayoutPresets: [], componentFavoriteRefs: [], componentRecentRefs: [], revisions: { paletteFavoriteTypes: 0, templateFavoriteIds: 0, recentTemplateIds: 0, workspace: 0, layerTreeByPage: 0, canvasAlignment: 0, customDevicePresets: 0, namedMotionPresets: 0, inspectorFavoritePropertyIds: 0, inspectorRecentPropertyIds: 0, namedPropertyGroupPresets: 0, namedStylePresets: 0, namedResponsiveStylePresets: 0, namedPresetFavoriteIds: 0, namedPresetRecentIds: 0, namedLayoutPresets: 0, componentFavoriteRefs: 0, componentRecentRefs: 0 } };
}

function normalizeStored(value: unknown): StoredPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return defaults();
  const record = value as Record<string, unknown>;
  if (record.version !== 1) return defaults();
  const revisions = isRecord(record.revisions) ? record.revisions : {};
  const revision = (field: PreferenceField) => Number.isSafeInteger(revisions[field]) && Number(revisions[field]) >= 0
    ? Number(revisions[field]) : 0;
  return {
    version: 1,
    paletteFavoriteTypes: Array.isArray(record.paletteFavoriteTypes) ? normalizeFavoriteTypes(record.paletteFavoriteTypes) : [],
    templateFavoriteIds: Array.isArray(record.templateFavoriteIds) ? normalizeTemplatePreferenceIds(record.templateFavoriteIds, MAX_TEMPLATE_FAVORITES) : [],
    recentTemplateIds: Array.isArray(record.recentTemplateIds) ? normalizeTemplatePreferenceIds(record.recentTemplateIds, MAX_RECENT_TEMPLATES) : [],
    workspace: normalizeWorkspace(record.workspace),
    layerTreeByPage: normalizeLayerTreeByPage(record.layerTreeByPage),
    canvasAlignment: isValidCanvasAlignmentAccountPreferences(record.canvasAlignment) ? record.canvasAlignment : null,
    customDevicePresets: normalizeCustomDevicePresets(record.customDevicePresets),
    namedMotionPresets: normalizeNamedMotionPresets(record.namedMotionPresets),
    inspectorFavoritePropertyIds: normalizeInspectorPropertyIds(record.inspectorFavoritePropertyIds,MAX_INSPECTOR_FAVORITES,knownInspectorProperty),
    inspectorRecentPropertyIds: normalizeInspectorPropertyIds(record.inspectorRecentPropertyIds,MAX_INSPECTOR_RECENTS,knownInspectorProperty),
    namedPropertyGroupPresets: normalizeNamedPropertyGroupPresets(record.namedPropertyGroupPresets,propertyPresetContract),
    namedStylePresets: normalizeNamedStylePresets(record.namedStylePresets,propertyPresetContract),
    namedResponsiveStylePresets: normalizeNamedResponsiveStylePresets(record.namedResponsiveStylePresets,propertyPresetContract),
    namedPresetFavoriteIds: normalizeNamedPresetShortcutIds(record.namedPresetFavoriteIds,MAX_NAMED_PRESET_FAVORITES),
    namedPresetRecentIds: normalizeNamedPresetShortcutIds(record.namedPresetRecentIds,MAX_NAMED_PRESET_RECENTS),
    namedLayoutPresets: normalizeNamedLayoutPresets(record.namedLayoutPresets,propertyPresetContract),
    componentFavoriteRefs: normalizeComponentShortcutRefs(record.componentFavoriteRefs,MAX_COMPONENT_FAVORITES),
    componentRecentRefs: normalizeComponentShortcutRefs(record.componentRecentRefs,MAX_COMPONENT_RECENTS),
    revisions: { paletteFavoriteTypes: revision("paletteFavoriteTypes"), templateFavoriteIds: revision("templateFavoriteIds"), recentTemplateIds: revision("recentTemplateIds"), workspace: revision("workspace"), layerTreeByPage: revision("layerTreeByPage"), canvasAlignment: revision("canvasAlignment"), customDevicePresets: revision("customDevicePresets"), namedMotionPresets: revision("namedMotionPresets"), inspectorFavoritePropertyIds: revision("inspectorFavoritePropertyIds"), inspectorRecentPropertyIds: revision("inspectorRecentPropertyIds"), namedPropertyGroupPresets: revision("namedPropertyGroupPresets"), namedStylePresets: revision("namedStylePresets"), namedResponsiveStylePresets: revision("namedResponsiveStylePresets"), namedPresetFavoriteIds: revision("namedPresetFavoriteIds"), namedPresetRecentIds: revision("namedPresetRecentIds"), namedLayoutPresets: revision("namedLayoutPresets"), componentFavoriteRefs: revision("componentFavoriteRefs"), componentRecentRefs: revision("componentRecentRefs") }
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

function normalizeDockTree(value: unknown): Record<string, unknown> | null {
  const ids = new Set<string>();
  const leaves = new Set<string>();
  let count = 0;
  const visit = (input: unknown, depth: number, inTabs = false): Record<string, unknown> | null => {
    if (!isRecord(input) || depth > 8 || ++count > 31 || typeof input.id !== "string" || !DOCK_TREE_ID.test(input.id) || ids.has(input.id)) return null;
    ids.add(input.id);
    if (input.kind === "canvas") {
      if (inTabs || leaves.has("canvas")) return null;
      leaves.add("canvas");
      return { id: input.id, kind: "canvas" };
    }
    if (input.kind === "panel") {
      if ((input.side !== "left" && input.side !== "right") || leaves.has(input.side)) return null;
      leaves.add(input.side);
      return { id: input.id, kind: "panel", side: input.side };
    }
    if ((input.kind !== "split" && input.kind !== "tabs") || !Array.isArray(input.children)) return null;
    if (input.kind === "split") {
      if (input.children.length !== 2 || !["horizontal", "vertical"].includes(String(input.axis))) return null;
      const ratio = Number(input.ratio);
      if (!Number.isFinite(ratio) || ratio < 0.1 || ratio > 0.9) return null;
      const children = input.children.map(child => visit(child, depth + 1, inTabs));
      return children.every(Boolean) ? { id: input.id, kind: "split", axis: input.axis, ratio, children } : null;
    }
    if (input.children.length < 2 || input.children.length > 3) return null;
    const children = input.children.map(child => visit(child, depth + 1, true));
    if (!children.every(Boolean) || typeof input.activeId !== "string" || !children.some(child => child?.id === input.activeId)) return null;
    return { id: input.id, kind: "tabs", activeId: input.activeId, children };
  };
  const tree = visit(value, 0);
  return tree && leaves.size === 3 && ["canvas", "left", "right"].every(leaf => leaves.has(leaf)) ? tree : null;
}

function normalizeWorkspace(value: unknown): WorkspacePreferences | null {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.appearance) || !isRecord(value.dock) || !isRecord(value.viewport)) return null;
  const appearance = value.appearance;
  const dock = value.dock;
  const viewport = value.viewport;
  const layout = LAYOUTS.includes(appearance.layout as typeof LAYOUTS[number]) ? appearance.layout : "canvas";
  const theme = THEMES.includes(appearance.theme as typeof THEMES[number]) ? appearance.theme : "graphite";
  const colorMode = COLOR_MODES.includes(appearance.colorMode as typeof COLOR_MODES[number]) ? appearance.colorMode : "dark";
  const density = appearance.density === "compact" ? "compact" : "comfortable";
  const accent = typeof appearance.accent === "string" && HEX_COLOR.test(appearance.accent) ? appearance.accent.toLowerCase() : "#5b8cff";
  const dockOrder = DOCK_ORDERS.includes(appearance.dockOrder as typeof DOCK_ORDERS[number]) ? appearance.dockOrder : "left-canvas-right";
  const panelMode = PANEL_MODES.includes(appearance.panelMode as typeof PANEL_MODES[number]) ? appearance.panelMode : "separate";
  const panelSide = appearance.panelSide === "left" ? "left" : "right";
  const floating = isRecord(appearance.floatingPosition) ? appearance.floatingPosition : {};
  const floatingSide = (side: "left" | "right") => isRecord(floating[side]) ? floating[side] as Record<string, unknown> : {};
  const appearanceValue: Record<string, unknown> = {
    layout, theme, colorMode, density, accent, dockOrder, panelMode, panelSide,
    floatingPosition: {
      left: { x: Math.round(clampNumber(floatingSide("left").x, 0, 600, 0)), y: Math.round(clampNumber(floatingSide("left").y, 0, 600, 0)) },
      right: { x: Math.round(clampNumber(floatingSide("right").x, 0, 600, 0)), y: Math.round(clampNumber(floatingSide("right").y, 0, 600, 0)) }
    }
  };
  const dockTree = appearance.dockTree == null ? null : normalizeDockTree(appearance.dockTree);
  if (dockTree) appearanceValue.dockTree = dockTree;

  const leftTab = LEFT_TABS.includes(dock.leftTab as typeof LEFT_TABS[number]) ? dock.leftTab : "pages";
  const suppliedOrder = Array.isArray(dock.leftTabOrder) ? dock.leftTabOrder : [];
  const leftTabOrder = [...new Set(suppliedOrder.filter((item): item is typeof LEFT_TABS[number] => LEFT_TABS.includes(item as typeof LEFT_TABS[number])))];
  for (const tab of LEFT_TABS) if (!leftTabOrder.includes(tab)) leftTabOrder.push(tab);
  const inspectorTab = INSPECTOR_TABS.includes(dock.inspectorTab as typeof INSPECTOR_TABS[number]) ? dock.inspectorTab : "design";
  const panelActive = dock.panelActive === "right" ? "right" : "left";
  const device = ["desktop", "tablet", "mobile"].includes(String(viewport.device)) ? viewport.device : "desktop";
  const zoom = clampNumber(viewport.zoom, 0.35, 1.5, 1);
  return {
    version: 1,
    appearance: appearanceValue,
    dock: {
      leftOpen: dock.leftOpen === true,
      rightOpen: dock.rightOpen === true,
      leftTab,
      leftTabOrder,
      inspectorTab,
      panelActive,
      leftWidth: Math.round(clampNumber(dock.leftWidth, 250, 460, 310)),
      rightWidth: Math.round(clampNumber(dock.rightWidth, 260, 440, 352))
    },
    viewport: { device, zoom, ...(isValidViewportWidths(viewport.widths) ? { widths: normalizeViewportWidths(viewport.widths) } : {}) }
  };
}

function validWorkspaceInput(value: unknown): boolean {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.appearance) || !isRecord(value.dock) || !isRecord(value.viewport)) return false;
  if (Object.keys(value).some(key => !["version", "appearance", "dock", "viewport"].includes(key))) return false;
  if (Object.keys(value.appearance).some(key => !["version", "layout", "theme", "colorMode", "density", "accent", "dockOrder", "panelMode", "panelSide", "floatingPosition", "dockTree", "profiles"].includes(key))) return false;
  if (Object.keys(value.dock).some(key => !["leftOpen", "rightOpen", "leftTab", "leftTabOrder", "inspectorTab", "panelActive", "leftWidth", "rightWidth"].includes(key))) return false;
  if (Object.keys(value.viewport).some(key => !["device", "zoom", "widths"].includes(key))) return false;
  if (value.appearance.layout != null && !LAYOUTS.includes(value.appearance.layout as typeof LAYOUTS[number])) return false;
  if (value.appearance.theme != null && !THEMES.includes(value.appearance.theme as typeof THEMES[number])) return false;
  if (value.appearance.colorMode != null && !COLOR_MODES.includes(value.appearance.colorMode as typeof COLOR_MODES[number])) return false;
  if (value.appearance.density != null && !["comfortable", "compact"].includes(String(value.appearance.density))) return false;
  if (value.appearance.dockOrder != null && !DOCK_ORDERS.includes(value.appearance.dockOrder as typeof DOCK_ORDERS[number])) return false;
  if (value.appearance.panelMode != null && !PANEL_MODES.includes(value.appearance.panelMode as typeof PANEL_MODES[number])) return false;
  if (value.appearance.panelSide != null && !["left", "right"].includes(String(value.appearance.panelSide))) return false;
  if (value.appearance.accent != null && (typeof value.appearance.accent !== "string" || !HEX_COLOR.test(value.appearance.accent))) return false;
  if (value.appearance.floatingPosition != null) {
    if (!isRecord(value.appearance.floatingPosition) || Object.keys(value.appearance.floatingPosition).some(key => !["left", "right"].includes(key))) return false;
    for (const side of ["left", "right"] as const) {
      const point = value.appearance.floatingPosition[side];
      if (point != null && (!isRecord(point) || Object.keys(point).some(key => !["x", "y"].includes(key)) || [point.x, point.y].some(item => item != null && !Number.isFinite(Number(item))))) return false;
    }
  }
  if (value.appearance.dockTree != null && !normalizeDockTree(value.appearance.dockTree)) return false;
  if (value.dock.leftTab != null && !LEFT_TABS.includes(value.dock.leftTab as typeof LEFT_TABS[number])) return false;
  if (value.dock.inspectorTab != null && !INSPECTOR_TABS.includes(value.dock.inspectorTab as typeof INSPECTOR_TABS[number])) return false;
  if (value.dock.panelActive != null && !["left", "right"].includes(String(value.dock.panelActive))) return false;
  if (value.dock.leftTabOrder != null && (!Array.isArray(value.dock.leftTabOrder) || value.dock.leftTabOrder.length > LEFT_TABS.length || value.dock.leftTabOrder.some(item => !LEFT_TABS.includes(item as typeof LEFT_TABS[number])))) return false;
  for (const key of ["leftWidth", "rightWidth"] as const) if (value.dock[key] != null && !Number.isFinite(Number(value.dock[key]))) return false;
  if (value.viewport.device != null && !["desktop", "tablet", "mobile"].includes(String(value.viewport.device))) return false;
  if (Object.hasOwn(value.viewport, "widths") && !isValidViewportWidths(value.viewport.widths)) return false;
  if (value.viewport.zoom != null && (!Number.isFinite(Number(value.viewport.zoom)) || Number(value.viewport.zoom) < 0.35 || Number(value.viewport.zoom) > 1.5)) return false;
  return true;
}

function normalizeFavoriteTypes(value: unknown[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !VALID_ELEMENT_TYPE.test(item) || seen.has(item)) continue;
    seen.add(item);
    result.push(item);
    if (result.length === MAX_FAVORITES) break;
  }
  return result;
}

function normalizeTemplatePreferenceIds(value: unknown[], limit: number): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !VALID_TEMPLATE_PREFERENCE_ID.test(item) || seen.has(item)) continue;
    seen.add(item);
    result.push(item);
    if (result.length === limit) break;
  }
  return result;
}

function normalizeLayerTreeByPage(value: unknown): Record<string, string[]> {
  if (!isRecord(value)) return {};
  const result: Record<string, string[]> = {};
  let total = 0;
  for (const [pageId, rawIds] of Object.entries(value)) {
    if (Object.keys(result).length >= MAX_LAYER_TREE_PAGES || !VALID_LAYER_TREE_ID.test(pageId) || !Array.isArray(rawIds)) continue;
    const ids: string[] = [];
    for (const id of rawIds) {
      if (typeof id !== "string" || !VALID_LAYER_TREE_ID.test(id) || ids.includes(id)) continue;
      if (total >= MAX_COLLAPSED_LAYER_NODES) break;
      ids.push(id);
      total++;
    }
    result[pageId] = ids;
  }
  return result;
}

function validLayerTreeInput(value: unknown): boolean {
  if (!isRecord(value) || Object.keys(value).length > MAX_LAYER_TREE_PAGES) return false;
  let total = 0;
  for (const [pageId, ids] of Object.entries(value)) {
    if (!VALID_LAYER_TREE_ID.test(pageId) || !Array.isArray(ids)) return false;
    if (ids.length > MAX_COLLAPSED_LAYER_NODES || ids.some(id => typeof id !== "string" || !VALID_LAYER_TREE_ID.test(id))) return false;
    total += ids.length;
    if (total > MAX_COLLAPSED_LAYER_NODES) return false;
  }
  return true;
}

async function readBoundedJson(request: Request): Promise<unknown | Response> {
  const declaredLength = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return error("PREFERENCES_TOO_LARGE", 413);
  }
  if (!request.body) return error("INVALID_JSON", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY_BYTES) {
        await reader.cancel();
        return error("PREFERENCES_TOO_LARGE", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return error("INVALID_JSON", 400);
  }
}

async function resolveEditorUser(request: Request, env: Env, siteId: string): Promise<AuthUser | Response> {
  if (!siteId || !siteId.trim()) return error("SITE_CONTEXT_INVALID", 403);
  if (env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled") {
    const grant = await requireSiteGrant(request, env, siteId, "editor");
    return grant instanceof Response ? grant : grant.user;
  }
  if (siteId !== DEFAULT_SITE_ID) return error("SITE_ACCESS_DENIED", 403);
  const user = await getAuthenticatedUser(request, env);
  if (!user) return error("UNAUTHORIZED", 401, "Authentication required");
  if (!hasRole(user, "editor")) return error("FORBIDDEN", 403, "Editor role required");
  return user;
}

export async function editorPreferencesRoute(request: Request, env: Env, siteId = DEFAULT_SITE_ID, creator?: CreatorEditorPreferenceContext): Promise<Response> {
  if (request.method !== "GET" && request.method !== "PUT") return error("METHOD_NOT_ALLOWED", 405);
  if (creator && (siteId === DEFAULT_SITE_ID || !siteId.startsWith("creator_") || env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled" || creator.user.role !== "admin")) return error("SITE_ACCESS_DENIED",403);
  const user = creator?.user ?? await resolveEditorUser(request, env, siteId);
  if (user instanceof Response) return user;
  const token = creator ? null : getSessionToken(request);
  const tokenHash = token ? await sessionLookupHash(request, env, token, siteId) : null;
  if (!creator && !tokenHash) return error("UNAUTHORIZED", 401);
  // Bind the actual SQLite read/write to the current session, user and site
  // role, not just the authorization check before bounded body parsing.
  const strict = env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled";
  const strictHost = !creator && strict && env.SITE_TENANT_ADMIN_ENABLED === "enabled";
  const host = strictHost ? requestHostSiteBinding(request, env) : null;
  if (strictHost && (!host || host.siteId !== siteId)) return error("SITE_ACCESS_DENIED", 403);
  const domainFence = host?.requiresVerifiedDomain
    ? " AND EXISTS (SELECT 1 FROM site_domains d WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL)"
    : "";
  const actorFence = creator ? creator.fence.sql : (strict
    ? `EXISTS (SELECT 1 FROM sessions sess JOIN users u ON sess.user_id=u.id
      JOIN site_memberships m ON m.user_id=u.id JOIN sites s ON s.id=m.site_id
      WHERE sess.token_hash=? AND sess.expires_at>? AND u.id=? AND u.is_active=1
      AND s.id=? AND s.status='active' AND m.status='active' AND m.role IN ('editor','admin'))`
    : `EXISTS (SELECT 1 FROM sessions sess JOIN users u ON sess.user_id=u.id
      WHERE sess.token_hash=? AND sess.expires_at>? AND u.id=? AND u.is_active=1 AND u.role IN ('editor','admin'))`) + domainFence;
  const actorArgs = () => creator ? [...creator.fence.args] : [tokenHash, new Date().toISOString(), user.id, ...(strict ? [siteId] : []), ...(host?.requiresVerifiedDomain ? [host.hostname, siteId] : [])];
  const checkCurrentActor = async () => {
    if (creator) return creator.denial();
    if (strictHost && (await resolveRequestSite(request, env))?.siteId !== siteId) return error("SITE_ACCESS_DENIED", 403);
    const current = await resolveEditorUser(request, env, siteId);
    return current instanceof Response ? current : current.id === user.id ? null : error("PREFERENCES_OWNER_CHANGED", 409);
  };
  if (request.method === "GET") {
    try {
      const row = await env.DB.prepare(
        `SELECT preferences_json, updated_at FROM editor_preferences WHERE user_id = ? AND ${actorFence} LIMIT 1`
      ).bind(user.id, ...actorArgs()).first<PreferenceRow>();
      const denied = await checkCurrentActor();
      if (denied) return denied;
      let parsed: unknown = null;
      try { parsed = row ? JSON.parse(row.preferences_json) as unknown : null; } catch { /* recover to safe defaults */ }
      const preferences = normalizeStored(parsed);
      return ok({ ...preferences, ownerUserId: user.id, updatedAt: row?.updated_at ?? null });
    } catch {
      return error("PREFERENCES_UNAVAILABLE", 503, "A szerkesztői beállítások most nem tölthetők be.");
    }
  }

  const body = await readBoundedJson(request);
  if (body instanceof Response) return body;
  if (!body || typeof body !== "object" || Array.isArray(body)) return error("INVALID_PREFERENCES", 400);
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  if (!keys.length || keys.some(key => !PREFERENCE_FIELDS.includes(key as PreferenceField) && key !== "baseRevisions" && key !== "ownerUserId") ||
      ("paletteFavoriteTypes" in record && !Array.isArray(record.paletteFavoriteTypes))) {
    return error("INVALID_PREFERENCES", 400, "Csak a támogatott szerkesztői beállításokat lehet menteni.");
  }
  // A long-lived editor can outlive an account switch in another tab. Bind
  // preference writes to the identity the UI loaded so an old workspace is
  // never silently saved into the newly authenticated user's account.
  if (typeof record.ownerUserId !== "string" || record.ownerUserId !== user.id) {
    return error("PREFERENCES_OWNER_CHANGED", 409, "A bejelentkezett fiók megváltozott, vagy a megnyitott Editor már régi. Töltsd újra a szerkesztőt mentés előtt.");
  }
  if (Array.isArray(record.paletteFavoriteTypes) && (record.paletteFavoriteTypes.length > MAX_FAVORITES ||
      record.paletteFavoriteTypes.some(item => typeof item !== "string" || !VALID_ELEMENT_TYPE.test(item)))) {
    return error("INVALID_PREFERENCES", 400, "A kedvencek listája érvénytelen vagy túl hosszú.");
  }
  for (const [field, limit] of [["templateFavoriteIds", MAX_TEMPLATE_FAVORITES], ["recentTemplateIds", MAX_RECENT_TEMPLATES]] as const) {
    const values = record[field];
    if (values !== undefined && (!Array.isArray(values) || values.length > limit || values.some(item => typeof item !== "string" || !VALID_TEMPLATE_PREFERENCE_ID.test(item)))) {
      return error("INVALID_PREFERENCES", 400, "A sablonkedvencek vagy az előzmények listája érvénytelen vagy túl hosszú.");
    }
  }
  if ("workspace" in record && !validWorkspaceInput(record.workspace)) return error("INVALID_PREFERENCES", 400, "A munkaterület beállítása érvénytelen.");
  if ("layerTreeByPage" in record && !validLayerTreeInput(record.layerTreeByPage)) return error("INVALID_PREFERENCES", 400, "A rétegfa állapota érvénytelen vagy túl hosszú.");

  if ("canvasAlignment" in record && !isValidCanvasAlignmentAccountPreferences(record.canvasAlignment)) return error("INVALID_PREFERENCES", 400, "A vászon igazítási beállítása érvénytelen.");
  if ("customDevicePresets" in record && !isValidCustomDevicePresets(record.customDevicePresets)) return error("INVALID_PREFERENCES", 400, "Az egyéni képernyőminták érvénytelenek vagy túl hosszú a lista.");

  if ("namedMotionPresets" in record && !isValidNamedMotionPresets(record.namedMotionPresets)) return error("INVALID_PREFERENCES", 400, "A saját animációminták érvénytelenek vagy túl hosszú a lista.");

  if ("namedPropertyGroupPresets" in record && !isValidNamedPropertyGroupPresets(record.namedPropertyGroupPresets,propertyPresetContract)) return error("INVALID_PREFERENCES",400,"A hordozható tulajdonságminták listája érvénytelen vagy túl hosszú.");

  for(const [field,limit] of [["inspectorFavoritePropertyIds",MAX_INSPECTOR_FAVORITES],["inspectorRecentPropertyIds",MAX_INSPECTOR_RECENTS]] as const)if(field in record&&!isValidInspectorPropertyIds(record[field],limit,knownInspectorProperty))return error("INVALID_PREFERENCES",400,"Az Inspector tulajdonságlistája érvénytelen vagy túl hosszú.");

  if ("namedStylePresets" in record && !isValidNamedStylePresets(record.namedStylePresets,propertyPresetContract)) return error("INVALID_PREFERENCES",400,"A hordozható megjelenésminták listája érvénytelen vagy túl hosszú.");
  if ("namedResponsiveStylePresets" in record && !isValidNamedResponsiveStylePresets(record.namedResponsiveStylePresets,propertyPresetContract)) return error("INVALID_PREFERENCES",400,"A hordozható többnézetes megjelenésminták listája érvénytelen vagy túl hosszú.");
  if ("namedPresetFavoriteIds" in record && !isValidNamedPresetShortcutIds(record.namedPresetFavoriteIds,MAX_NAMED_PRESET_FAVORITES)) return error("INVALID_PREFERENCES",400,"Érvénytelen saját mintakedvencek.");
  if ("namedPresetRecentIds" in record && !isValidNamedPresetShortcutIds(record.namedPresetRecentIds,MAX_NAMED_PRESET_RECENTS)) return error("INVALID_PREFERENCES",400,"Érvénytelen legutóbbi saját minták.");
  if ("namedLayoutPresets" in record && !isValidNamedLayoutPresets(record.namedLayoutPresets,propertyPresetContract)) return error("INVALID_PREFERENCES",400,"A saját elrendezésminták listája érvénytelen vagy túl hosszú.");
  for(const [field,limit] of [["componentFavoriteRefs",MAX_COMPONENT_FAVORITES],["componentRecentRefs",MAX_COMPONENT_RECENTS]] as const)if(field in record&&!isValidComponentShortcutRefs(record[field],limit))return error("INVALID_PREFERENCES",400,"A komponenskönyvtár saját gyorslistája érvénytelen vagy túl hosszú.");
  const changedFields = PREFERENCE_FIELDS.filter(field => field in record);
  if (!changedFields.length || !isRecord(record.baseRevisions) ||
      Object.keys(record.baseRevisions).some(field => !changedFields.includes(field as PreferenceField)) ||
      changedFields.some(field => !Object.hasOwn(record.baseRevisions as object, field) ||
        !Number.isSafeInteger((record.baseRevisions as Record<string, unknown>)[field]) ||
        Number((record.baseRevisions as Record<string, unknown>)[field]) < 0 ||
        Number((record.baseRevisions as Record<string, unknown>)[field]) >= Number.MAX_SAFE_INTEGER)) {
    return error("PREFERENCES_REVISION_REQUIRED", 428, "A fiókbeállítás verziója hiányzik vagy érvénytelen. Frissítsd a szerkesztőt, majd próbáld újra.");
  }
  const baseRevisions = record.baseRevisions as Record<PreferenceField, number>;

  try {
    // Merge only fields in this request, but compare a per-field revision in
    // the same SQLite statement. Independent fields commute; a stale write to
    // the same field is rejected instead of silently replacing newer state.
    const patch: Partial<StoredPreferences> = { version: 1 };
    if (Array.isArray(record.paletteFavoriteTypes)) patch.paletteFavoriteTypes = normalizeFavoriteTypes(record.paletteFavoriteTypes);
    if (Array.isArray(record.templateFavoriteIds)) patch.templateFavoriteIds = normalizeTemplatePreferenceIds(record.templateFavoriteIds, MAX_TEMPLATE_FAVORITES);
    if (Array.isArray(record.recentTemplateIds)) patch.recentTemplateIds = normalizeTemplatePreferenceIds(record.recentTemplateIds, MAX_RECENT_TEMPLATES);
    if ("workspace" in record) patch.workspace = normalizeWorkspace(record.workspace);
    if ("layerTreeByPage" in record) patch.layerTreeByPage = normalizeLayerTreeByPage(record.layerTreeByPage);
    if (isValidCanvasAlignmentAccountPreferences(record.canvasAlignment)) patch.canvasAlignment = record.canvasAlignment;
    if (isValidCustomDevicePresets(record.customDevicePresets)) patch.customDevicePresets = normalizeCustomDevicePresets(record.customDevicePresets);
    if (isValidNamedMotionPresets(record.namedMotionPresets)) patch.namedMotionPresets = normalizeNamedMotionPresets(record.namedMotionPresets);
    if ("inspectorFavoritePropertyIds" in record) patch.inspectorFavoritePropertyIds=normalizeInspectorPropertyIds(record.inspectorFavoritePropertyIds,MAX_INSPECTOR_FAVORITES,knownInspectorProperty);
    if ("inspectorRecentPropertyIds" in record) patch.inspectorRecentPropertyIds=normalizeInspectorPropertyIds(record.inspectorRecentPropertyIds,MAX_INSPECTOR_RECENTS,knownInspectorProperty);
    if ("namedPropertyGroupPresets" in record) patch.namedPropertyGroupPresets=normalizeNamedPropertyGroupPresets(record.namedPropertyGroupPresets,propertyPresetContract);
    if ("namedStylePresets" in record) patch.namedStylePresets=normalizeNamedStylePresets(record.namedStylePresets,propertyPresetContract);
    if ("namedResponsiveStylePresets" in record) patch.namedResponsiveStylePresets=normalizeNamedResponsiveStylePresets(record.namedResponsiveStylePresets,propertyPresetContract);
    if ("namedPresetFavoriteIds" in record) patch.namedPresetFavoriteIds=normalizeNamedPresetShortcutIds(record.namedPresetFavoriteIds,MAX_NAMED_PRESET_FAVORITES);
    if ("namedPresetRecentIds" in record) patch.namedPresetRecentIds=normalizeNamedPresetShortcutIds(record.namedPresetRecentIds,MAX_NAMED_PRESET_RECENTS);
    if ("namedLayoutPresets" in record) patch.namedLayoutPresets=normalizeNamedLayoutPresets(record.namedLayoutPresets,propertyPresetContract);
    if ("componentFavoriteRefs" in record) patch.componentFavoriteRefs=normalizeComponentShortcutRefs(record.componentFavoriteRefs,MAX_COMPONENT_FAVORITES);
    if ("componentRecentRefs" in record) patch.componentRecentRefs=normalizeComponentShortcutRefs(record.componentRecentRefs,MAX_COMPONENT_RECENTS);
    const serializedPatch = JSON.stringify(patch);
    const serializedDefaults = JSON.stringify(defaults());
    if (new TextEncoder().encode(serializedPatch).byteLength > MAX_BODY_BYTES) return error("PREFERENCES_TOO_LARGE", 413);
    const revisionExpression = (field: PreferenceField) => `CASE
      WHEN json_valid(editor_preferences.preferences_json)
        AND json_extract(editor_preferences.preferences_json, '$.version') = 1
      THEN COALESCE(CAST(json_extract(editor_preferences.preferences_json, '$.revisions.${field}') AS INTEGER), 0)
      ELSE 0
    END`;
    const initial = defaults();
    for (const field of changedFields) initial.revisions[field] = baseRevisions[field] + 1;
    const setRevisionSql = changedFields.map(field => `'$.revisions.${field}', ${revisionExpression(field)} + 1`).join(", ");
    const whereRevisionSql = changedFields.map(field => `${revisionExpression(field)} = ?`).join(" AND ");
    const insertRevisionSql = changedFields.map(() => "? = 0").join(" AND ");
    const mergeSql = `json_patch(
          CASE
            WHEN json_valid(editor_preferences.preferences_json)
              AND json_extract(editor_preferences.preferences_json, '$.version') = 1
            THEN editor_preferences.preferences_json
            ELSE ?
          END,
          ?
        )`;
    // Replace complete map/value fields, rather than merging stale or unknown
    // object keys from older corrupted storage.
    const replacementFields = (["workspace", "layerTreeByPage", "canvasAlignment", "customDevicePresets", "namedMotionPresets"] as const).filter(field => changedFields.includes(field));
    const mergedPreferencesSql = replacementFields.length
      ? `json_set(${mergeSql}, ${replacementFields.map(field => `'$.${field}', json(?)`).join(", ")})`
      : mergeSql;
    const result = await env.DB.prepare(`
      INSERT INTO editor_preferences (user_id, preferences_json, updated_at)
      SELECT ?, ?, CURRENT_TIMESTAMP
      WHERE (${actorFence}) AND (EXISTS (SELECT 1 FROM editor_preferences WHERE user_id = ?)
        OR (${insertRevisionSql}))
      ON CONFLICT(user_id) DO UPDATE SET
        preferences_json = json_set(${mergedPreferencesSql}, ${setRevisionSql}),
        updated_at = CURRENT_TIMESTAMP
      WHERE ${whereRevisionSql}
    `).bind(user.id, JSON.stringify({ ...initial, ...patch, revisions: initial.revisions }), ...actorArgs(), user.id,
      ...changedFields.map(field => baseRevisions[field]), serializedDefaults, serializedPatch,
      ...replacementFields.map(field => JSON.stringify(patch[field])),
      ...changedFields.map(field => baseRevisions[field])).run();
    const row = await env.DB.prepare(`SELECT preferences_json, updated_at FROM editor_preferences WHERE user_id = ? AND ${actorFence} LIMIT 1`)
      .bind(user.id, ...actorArgs()).first<PreferenceRow>();
    const denied = await checkCurrentActor();
    if (denied) return denied;
    let saved: unknown = null;
    try { saved = row ? JSON.parse(row.preferences_json) as unknown : null; } catch { /* fail closed to safe defaults */ }
    const preferences = normalizeStored(saved);
    if (Number(result.meta?.changes ?? 0) === 0) {
      return json({ ok: false, error: { code: "PREFERENCES_CONFLICT", message: "Ezt a beállítást közben egy másik munkamenet módosította." },
        data: { ...preferences, ownerUserId: user.id, updatedAt: row?.updated_at ?? null } }, 409);
    }
    return ok({ ...preferences, ownerUserId: user.id, updatedAt: row?.updated_at ?? null });
  } catch {
    return error("PREFERENCES_UNAVAILABLE", 503, "A szerkesztői beállításokat most nem lehet menteni.");
  }
}
