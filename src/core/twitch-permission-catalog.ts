// 49.7.A: versioned catalog of existing requested scopes, not an authorization grant.
// Targeted OAuth binds selection and connection generation to one-time state.
export const TWITCH_PERMISSION_CATALOG_VERSION = 7;
export const TWITCH_PERMISSION_GROUPS = [
  {
    "id": "insights",
    "label": "Statisztika",
    "description": "Követő-, feliratkozói, cél- és támogatási statisztikák olvasása.",
    "module": "content",
    "scopes": [
      "moderator:read:followers",
      "channel:read:subscriptions",
      "channel:read:goals",
      "channel:read:charity",
      "channel:read:hype_train",
      "bits:read"
    ]
  },
  {
    "id": "stream",
    "label": "Adáskezelés",
    "description": "Adáscím, kategória, időpontok, raid és reklámok kezelése; egyes funkciók külön Twitch-feltételhez kötöttek.",
    "module": "stream",
    "scopes": [
      "channel:manage:schedule",
      "channel:manage:broadcast",
      "channel:edit:commercial",
      "channel:read:ads",
      "channel:manage:ads",
      "channel:manage:raids"
    ]
  },
  {
    "id": "chat",
    "label": "Kézi chat",
    "description": "Chatlista, üzenetküldés, kiemelés és bejelentés. Nem aktivál automatikus chatbotot.",
    "module": "chat",
    "scopes": [
      "moderator:read:chatters",
      "user:write:chat",
      "moderator:manage:chat_messages",
      "moderator:manage:announcements",
      "moderator:manage:shoutouts",
      "user:read:emotes"
    ]
  },
  {
    "id": "moderation",
    "label": "Moderáció",
    "description": "Tiltások, AutoMod, Shield Mode, szabályok és feloldási kérelmek kezelése; a Twitch a csatornaszerepkört külön ellenőrzi.",
    "module": "moderation",
    "scopes": [
      "moderation:read",
      "moderator:manage:banned_users",
      "moderator:read:automod_settings",
      "moderator:manage:automod_settings",
      "moderator:read:shield_mode",
      "moderator:manage:shield_mode",
      "moderator:manage:warnings",
      "moderator:read:blocked_terms",
      "moderator:manage:blocked_terms",
      "moderator:read:unban_requests",
      "moderator:manage:unban_requests",
      "moderator:read:chat_settings",
      "moderator:manage:chat_settings",
      "moderator:manage:automod",
      "moderator:manage:suspicious_users"
    ]
  },
  {
    "id": "roles",
    "label": "Csatornaszerepkörök",
    "description": "Moderátorok és VIP-ek kezelése, csatornaszerkesztők megtekintése. Az engedély nem ad automatikusan Twitch-szerepkört.",
    "module": "moderation",
    "scopes": [
      "channel:manage:moderators",
      "channel:read:vips",
      "channel:manage:vips",
      "channel:read:editors",
      "user:read:moderated_channels"
    ]
  },
  {
    "id": "interactions",
    "label": "Nézői interakciók",
    "description": "Szavazás, előrejelzés és natív csatornapont-jutalmak kezelése.",
    "module": "interactions",
    "scopes": [
      "channel:manage:polls",
      "channel:manage:predictions",
      "channel:manage:redemptions"
    ]
  },
  {
    "id": "content",
    "label": "Tartalom",
    "description": "Klipek létrehozása és videók kezelése.",
    "module": "content",
    "scopes": [
      "clips:edit",
      "channel:manage:clips",
      "channel:manage:videos"
    ]
  },
  {
    "id": "managed-bot",
    "label": "Kezelt chatbot",
    "description": "Külön választható csatornaengedély a központi bothoz; önmagában nem aktivál chatbotot és nem biztosít botfiók-jogosultságot.",
    "module": "chat",
    "scopes": ["channel:bot"]
  },
  {
    "id": "rewards-read",
    "label": "Csatornapont-jutalmak megtekintése",
    "description": "Csak olvasási jogosultság a natív Twitch-jutalmak és az alkalmazás által kezelhető beváltások megtekintésére. Nem enged teljesítést, visszatérítést vagy módosítást.",
    "module": "interactions",
    "scopes": ["channel:read:redemptions"]
  },
  {
    "id": "interactions-read",
    "label": "Szavazás és előrejelzés megtekintése",
    "description": "Csak olvasható Twitch-szavazások és előrejelzések, eredmények és előzmények; nem enged indítást vagy lezárást.",
    "module": "interactions",
    "scopes": ["channel:read:polls", "channel:read:predictions"]
  },
  {
    "id": "developer-analytics",
    "label": "Fejlesztői analitika",
    "description": "Csak a kapcsolt fejlesztői fiók tulajdonában levő játékok és Twitch Extensionök CSV-riportjai. Nem csatornaanalitika; külön választható.",
    "module": "advanced",
    "scopes": ["analytics:read:extensions", "analytics:read:games"]
  },
  {
    "id": "account",
    "label": "Haladó fiókműveletek",
    "description": "Személyes fiókbeállítások, követések, blokkolások, privát üzenetek, bővítmények és Guest Star; csak tudatos választásra.",
    "module": "advanced",
    "scopes": [
      "user:read:follows",
      "user:manage:blocked_users",
      "user:manage:chat_color",
      "user:edit",
      "user:read:subscriptions",
      "channel:manage:guest_star",
      "channel:manage:extensions",
      "user:manage:whispers"
    ]
  },
  {
    "id": "power-ups",
    "label": "Bits Power-upok kezelése (béta)",
    "description": "A saját csatornán az alkalmazással kezelhető Bits Power-upok létrehozása, módosítása és törlése; kizárólag jogosult monetizált csatornán, külön választással.",
    "module": "interactions",
    "scopes": ["channel:manage:power_ups"]
  },
  {
    "id": "read-tools",
    "label": "Haladó eszközök · csak olvasás",
    "description": "A rögzített chatüzenet, adásmarkerek és telepített Extensionök, blokkolt felhasználók, Guest Star adatai és a bejövő/kimenő Shoutout események. Nem enged üzenettörlést, blokkolást, adás- vagy Extension-módosítást, vendégstream-indítást. Egyenként választható.",
    "module": "advanced",
    "scopes": [
      "moderator:read:chat_messages",
      "user:read:broadcast",
      "user:read:blocked_users",
      "channel:read:guest_star",
      "moderator:read:shoutouts"
    ]
  }
] as const;
export type TwitchPermissionGroupId = typeof TWITCH_PERMISSION_GROUPS[number]["id"];
export const TWITCH_PERMISSION_PRESETS = {
  minimal: [],
  streamer: ["stream", "content", "chat", "interactions"],
  moderator: ["chat", "moderation"],
  insights: ["insights"]
} as const satisfies Record<string, readonly TwitchPermissionGroupId[]>;
export const TWITCH_PERMISSION_SCOPES = Object.freeze(TWITCH_PERMISSION_GROUPS.flatMap(group => [...group.scopes] as string[]));
const known = new Set(TWITCH_PERMISSION_SCOPES);
export function resolveTwitchPermissionSelection(input: unknown): string[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("TWITCH_PERMISSION_SELECTION_INVALID");
  const selection = input as Record<string, unknown>;
  if (Object.keys(selection).some(key => key !== "preset" && key !== "scopes")) throw new Error("TWITCH_PERMISSION_SELECTION_INVALID");
  if (selection.preset === "custom") {
    if (!Array.isArray(selection.scopes) || selection.scopes.length > known.size ||
      selection.scopes.some(scope => typeof scope !== "string" || !known.has(scope)) ||
      new Set(selection.scopes).size !== selection.scopes.length) throw new Error("TWITCH_PERMISSION_SELECTION_INVALID");
    return TWITCH_PERMISSION_SCOPES.filter(scope => (selection.scopes as string[]).includes(scope));
  }
  if (typeof selection.preset !== "string" || !Object.hasOwn(TWITCH_PERMISSION_PRESETS, selection.preset) ||
      Object.hasOwn(selection, "scopes")) throw new Error("TWITCH_PERMISSION_SELECTION_INVALID");
  const ids: readonly string[] = TWITCH_PERMISSION_PRESETS[selection.preset as keyof typeof TWITCH_PERMISSION_PRESETS];
  return TWITCH_PERMISSION_GROUPS.filter(group => ids.includes(group.id)).flatMap(group => [...group.scopes] as string[]);
}
export function describeTwitchPermissionCoverage(requested: readonly string[], granted: readonly string[]) {
  const validated = new Set(granted);
  const selected = new Set(requested);
  return {
    version: TWITCH_PERMISSION_CATALOG_VERSION,
    groups: TWITCH_PERMISSION_GROUPS.map(group => ({
      ...group,
      requested: group.scopes.filter(scope => selected.has(scope)),
      granted: group.scopes.filter(scope => validated.has(scope)),
      missing: group.scopes.filter(scope => selected.has(scope) && !validated.has(scope))
    }))
  };
}
