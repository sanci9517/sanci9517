export const ADMIN_EXPERIENCE_LEVELS = ["beginner", "advanced", "pro"] as const;
export type AdminExperienceLevel = typeof ADMIN_EXPERIENCE_LEVELS[number];
export const ADMIN_THEMES = ["light", "dark"] as const;
export type AdminTheme = typeof ADMIN_THEMES[number];

/** Focus tiles are navigation shortcuts only; they never grant or revoke access. */
export const ADMIN_HOME_MODULES = [
  "website", "live", "integrations", "chatbot", "community", "media", "brand", "forms", "youtube", "public-site"
] as const;
export type AdminHomeModule = typeof ADMIN_HOME_MODULES[number];

/** Navigation-only, same-site Admin routes; never accepts query strings or IDs. */
export const ADMIN_RECENT_ROUTE_PATHS = [
  "/admin", "/admin/design", "/admin/media", "/admin/forms", "/admin/schedule",
  "/admin/twitch", "/admin/chatbot", "/admin/community", "/admin/integrations", "/admin/youtube"
] as const;
export type AdminRecentRoutePath = typeof ADMIN_RECENT_ROUTE_PATHS[number];
export const ADMIN_RECENT_ROUTE_LIMIT = 5;

export const ADMIN_MEDIA_VIEW_LIMIT = 5;
export type AdminMediaView = {
  name: string;
  query: string;
  state: "active" | "archived";
  folderId: string;
  tagId: string;
  collectionId: string;
};

export function validateAdminMediaViews(value: unknown): AdminMediaView[] | null {
  if (!Array.isArray(value) || value.length > ADMIN_MEDIA_VIEW_LIMIT) return null;
  const result: AdminMediaView[] = [];
  const names = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const item = raw as Record<string, unknown>;
    const {name, query, state, folderId, tagId, collectionId} = item;
    if (Object.keys(item).length !== 6 ||
        typeof name !== "string" || !name.trim() || name.trim().length > 36 ||
        typeof query !== "string" || query.trim().length > 80 ||
        /[\u0000-\u001f\u007f]/u.test(name + query) ||
        (state !== "active" && state !== "archived") ||
        typeof folderId !== "string" || !/^[a-zA-Z0-9_-]{0,64}$/u.test(folderId) ||
        typeof tagId !== "string" || !/^[a-zA-Z0-9_-]{0,64}$/u.test(tagId) ||
        typeof collectionId !== "string" || !/^[a-zA-Z0-9_-]{0,64}$/u.test(collectionId)) return null;
    const key = name.trim().normalize("NFC").toLocaleLowerCase("hu-HU");
    if (names.has(key)) return null;
    names.add(key);
    result.push({name: name.trim(), query: query.trim(), state, folderId, tagId, collectionId});
  }
  return result;
}

const ADMIN_FORM_VIEW_LIMIT = 5;
export type AdminFormView = { name: string; formId: string; status: "" | "new" | "reviewed" | "archived" };

export function validateAdminFormViews(value: unknown): AdminFormView[] | null {
  if (!Array.isArray(value) || value.length > ADMIN_FORM_VIEW_LIMIT) return null;
  const result: AdminFormView[] = [];
  const names = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const {name, formId, status} = raw as Record<string, unknown>;
    if (Object.keys(raw).length !== 3 ||
        typeof name !== "string" || !name.trim() || name.trim().length > 36 ||
        /[\u0000-\u001f\u007f]/u.test(name) ||
        typeof formId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/u.test(formId) ||
        (status !== "" && status !== "new" && status !== "reviewed" && status !== "archived")) return null;
    const key = name.trim().normalize("NFC").toLocaleLowerCase("hu-HU");
    if (names.has(key)) return null;
    names.add(key);
    result.push({name:name.trim(),formId,status});
  }
  return result;
}

const ADMIN_PAGE_VIEW_STATES = ["all", "published", "changed", "draft", "archive"] as const;
const ADMIN_PAGE_VIEW_SORTS = ["default", "title", "updated"] as const;
export type AdminPageView = {name:string;query:string;state:typeof ADMIN_PAGE_VIEW_STATES[number];sort:typeof ADMIN_PAGE_VIEW_SORTS[number];showPath:boolean;showUpdated:boolean};

export function validateAdminPageViews(value:unknown):AdminPageView[]|null {
  if(!Array.isArray(value)||value.length>5)return null;
  const names=new Set<string>(),result:AdminPageView[]=[];
  for(const item of value){
    if(!item||typeof item!=="object"||Array.isArray(item))return null;
    const {name,query,state,sort,showPath,showUpdated}=item as AdminPageView;
    if(Object.keys(item).length!==6||typeof name!=="string"||!name.trim()||name.trim().length>36||
      typeof query!=="string"||query.trim().length>80||/[\u0000-\u001f\u007f]/u.test(name+query)||
      !ADMIN_PAGE_VIEW_STATES.includes(state)||!ADMIN_PAGE_VIEW_SORTS.includes(sort)||
      typeof showPath!=="boolean"||typeof showUpdated!=="boolean")return null;
    const key=name.trim().normalize("NFC").toLocaleLowerCase("hu-HU");
    if(names.has(key))return null;
    names.add(key);result.push({name:name.trim(),query:query.trim(),state,sort,showPath,showUpdated});
  }
  return result;
}

export type AdminUiPreferences = {
  version: 1;
  theme: AdminTheme;
  experience: AdminExperienceLevel;
  focusModules: AdminHomeModule[];
  recentRoutes: AdminRecentRoutePath[];
  mediaViews?: AdminMediaView[];
  formViews?: AdminFormView[];
  pageViews?: AdminPageView[];
  revision: number;
};

export const DEFAULT_ADMIN_UI_PREFERENCES: AdminUiPreferences = {
  version: 1,
  theme: "light",
  experience: "beginner",
  focusModules: ["website", "live", "integrations"],
  recentRoutes: [],
  revision: 0
};

export function normalizeAdminUiPreferences(value: unknown): AdminUiPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return structuredClone(DEFAULT_ADMIN_UI_PREFERENCES);
  const record = value as Record<string, unknown>;
  const theme = ADMIN_THEMES.includes(record.theme as AdminTheme)
    ? record.theme as AdminTheme
    : DEFAULT_ADMIN_UI_PREFERENCES.theme;
  const experience = ADMIN_EXPERIENCE_LEVELS.includes(record.experience as AdminExperienceLevel)
    ? record.experience as AdminExperienceLevel
    : DEFAULT_ADMIN_UI_PREFERENCES.experience;
  const seen = new Set<AdminHomeModule>();
  if (Array.isArray(record.focusModules)) {
    for (const item of record.focusModules) {
      if (typeof item === "string" && ADMIN_HOME_MODULES.includes(item as AdminHomeModule)) seen.add(item as AdminHomeModule);
    }
  }
  const revision = Number.isSafeInteger(record.revision) && Number(record.revision) >= 0
    ? Number(record.revision)
    : 0;
  const recentRoutes: AdminRecentRoutePath[] = [];
  if (Array.isArray(record.recentRoutes)) {
    for (const item of record.recentRoutes) {
      if (typeof item === "string" && ADMIN_RECENT_ROUTE_PATHS.includes(item as AdminRecentRoutePath) && !recentRoutes.includes(item as AdminRecentRoutePath)) {
        recentRoutes.push(item as AdminRecentRoutePath);
      }
      if (recentRoutes.length >= ADMIN_RECENT_ROUTE_LIMIT) break;
    }
  }
  const mediaViews = validateAdminMediaViews(record.mediaViews);
  const formViews = validateAdminFormViews(record.formViews);
  const pageViews = validateAdminPageViews(record.pageViews);
  return {
    version: 1,
    theme,
    experience,
    focusModules: seen.size ? [...seen] : [...DEFAULT_ADMIN_UI_PREFERENCES.focusModules],
    recentRoutes,
    ...(mediaViews?.length ? { mediaViews } : {}),
    ...(formViews?.length ? { formViews } : {}),
    ...(pageViews?.length ? { pageViews } : {}),
    revision
  };
}

export function validateAdminUiPreferencePatch(value: unknown): { theme?: AdminTheme; experience: AdminExperienceLevel; focusModules: AdminHomeModule[] } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.theme !== undefined && !ADMIN_THEMES.includes(record.theme as AdminTheme)) return null;
  if (!ADMIN_EXPERIENCE_LEVELS.includes(record.experience as AdminExperienceLevel) ||
      !Array.isArray(record.focusModules) || record.focusModules.length < 1 || record.focusModules.length > ADMIN_HOME_MODULES.length ||
      record.focusModules.some(item => typeof item !== "string" || !ADMIN_HOME_MODULES.includes(item as AdminHomeModule))) return null;
  return {
    ...(record.theme === undefined ? {} : { theme: record.theme as AdminTheme }),
    experience: record.experience as AdminExperienceLevel,
    focusModules: [...new Set(record.focusModules as AdminHomeModule[])]
  };
}
