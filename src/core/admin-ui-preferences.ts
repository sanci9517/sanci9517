export const ADMIN_EXPERIENCE_LEVELS = ["beginner", "advanced", "pro"] as const;
export type AdminExperienceLevel = typeof ADMIN_EXPERIENCE_LEVELS[number];
export const ADMIN_THEMES = ["light", "dark"] as const;
export type AdminTheme = typeof ADMIN_THEMES[number];

/** Focus tiles are navigation shortcuts only; they never grant or revoke access. */
export const ADMIN_HOME_MODULES = [
  "website", "live", "integrations", "chatbot", "community", "media", "brand", "forms", "youtube", "public-site"
] as const;
export type AdminHomeModule = typeof ADMIN_HOME_MODULES[number];

export type AdminUiPreferences = {
  version: 1;
  theme: AdminTheme;
  experience: AdminExperienceLevel;
  focusModules: AdminHomeModule[];
  revision: number;
};

export const DEFAULT_ADMIN_UI_PREFERENCES: AdminUiPreferences = {
  version: 1,
  theme: "light",
  experience: "beginner",
  focusModules: ["website", "live", "integrations"],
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
  return {
    version: 1,
    theme,
    experience,
    focusModules: seen.size ? [...seen] : [...DEFAULT_ADMIN_UI_PREFERENCES.focusModules],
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
