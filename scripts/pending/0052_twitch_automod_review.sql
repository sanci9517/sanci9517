-- Manual-only additive owner AutoMod review. Depends on site registry / 0036 ownership.
-- No data backfill. Enable TWITCH_AUTOMOD_REVIEW_ENABLED only after schema verification.
CREATE TABLE IF NOT EXISTS twitch_automod_review_subscriptions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN ('automod.message.hold','automod.message.update')),
 connection_id TEXT NOT NULL,
 broadcaster_id TEXT NOT NULL,
 provider_subscription_id TEXT UNIQUE,
 generation TEXT NOT NULL UNIQUE,
 callback TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('registering','webhook_callback_verification_pending','enabled','revoked','deleting','uncertain')),
 updated_at_ms INTEGER NOT NULL,
 enabled_at_ms INTEGER,
 blocked_until_ms INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(site_id,event_type)
);
CREATE TABLE IF NOT EXISTS twitch_automod_review_inbox (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 review_id TEXT NOT NULL,
 connection_id TEXT NOT NULL,
 broadcaster_id TEXT NOT NULL,
 provider_message_id TEXT NOT NULL,
 hold_generation TEXT NOT NULL,
 update_generation TEXT NOT NULL,
 hold_delivery_id TEXT,
 last_update_delivery_id TEXT,
 held_at_ms INTEGER NOT NULL,
 created_at_ms INTEGER NOT NULL,
 review_expires_at_ms INTEGER NOT NULL,
 retain_until_ms INTEGER NOT NULL,
 reason TEXT NOT NULL CHECK(reason IN ('automod','blocked_term','blocked_link','unknown')),
 category TEXT,
 level INTEGER CHECK(level BETWEEN 0 AND 4),
 sealed_text TEXT CHECK(length(sealed_text)<=4096),
 sealed_iv TEXT CHECK(length(sealed_iv)<=32),
 state TEXT NOT NULL CHECK(state IN ('pending','dispatching','approved','denied','rejected','uncertain','expired')),
 provider_updated_at_ms INTEGER,
 decision_action TEXT CHECK(decision_action IN ('ALLOW','DENY')),
 decision_actor_id TEXT,
 decision_started_at_ms INTEGER,
 decision_nonce TEXT,
 decided_at_ms INTEGER,
 PRIMARY KEY(site_id,review_id),
 UNIQUE(site_id,provider_message_id),
 UNIQUE(site_id,hold_delivery_id),
 UNIQUE(site_id,last_update_delivery_id),
 CHECK((sealed_text IS NULL)=(sealed_iv IS NULL)),
 CHECK((state='pending')=(sealed_text IS NOT NULL)),
 CHECK((decision_action IS NULL)=(decision_nonce IS NULL))
);
CREATE INDEX IF NOT EXISTS twitch_automod_review_created ON twitch_automod_review_inbox(site_id,created_at_ms DESC);
CREATE INDEX IF NOT EXISTS twitch_automod_review_pending ON twitch_automod_review_inbox(site_id,state,review_expires_at_ms);
CREATE INDEX IF NOT EXISTS twitch_automod_review_expiry ON twitch_automod_review_inbox(review_expires_at_ms) WHERE state='pending';
CREATE INDEX IF NOT EXISTS twitch_automod_review_retention ON twitch_automod_review_inbox(retain_until_ms);
CREATE INDEX IF NOT EXISTS twitch_automod_review_dispatch ON twitch_automod_review_inbox(decision_started_at_ms) WHERE state='dispatching';
