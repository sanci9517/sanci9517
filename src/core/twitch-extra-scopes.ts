// Scope additions for the implemented owner-facing Helix management tools.
// Shared by OAuth consent and the admin integration overview.
export const TWITCH_EXTRA_REQUESTED_SCOPES = [
  "moderator:manage:automod", "moderator:manage:shoutouts", "moderator:manage:suspicious_users",
  "user:read:moderated_channels", "user:read:emotes",
  "channel:read:charity", "channel:read:hype_train", "channel:read:editors",
  "user:read:follows", "user:manage:blocked_users", "user:manage:chat_color",
  "user:edit", "channel:manage:videos", "channel:manage:raids",
  "bits:read", "user:read:subscriptions", "channel:manage:guest_star",
  "channel:manage:extensions", "user:manage:whispers"
] as const;
