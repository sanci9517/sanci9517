-- Additive, manual-only. The short-lived sealed projection is erased on claim,
-- cancellation or expiry; the receipt contains no plaintext chat or user ID.
CREATE TABLE IF NOT EXISTS chatbot_chat_inbox (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 message_id TEXT NOT NULL, delivery_id TEXT NOT NULL,
 subscription_id TEXT NOT NULL, broadcaster_id TEXT NOT NULL, bot_id TEXT NOT NULL,
 callback TEXT NOT NULL, bot_connection_id TEXT NOT NULL, channel_connection_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 accepted_at_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms=accepted_at_ms+90000),
 state TEXT NOT NULL CHECK(state IN ('queued','leased','processing','done','suppressed','cancelled','uncertain','expired')),
 lease_token TEXT, lease_until_ms INTEGER, finalized_at_ms INTEGER,
 sealed_text TEXT CHECK(sealed_text IS NULL OR length(sealed_text)<=12000),
 sealed_iv TEXT CHECK(sealed_iv IS NULL OR length(sealed_iv)=16),
 PRIMARY KEY(site_id,message_id), UNIQUE(site_id,delivery_id),
 CHECK((state IN ('queued','leased') AND sealed_text IS NOT NULL AND sealed_iv IS NOT NULL) OR
       (state NOT IN ('queued','leased') AND sealed_text IS NULL AND sealed_iv IS NULL)),
 CHECK((state IN ('leased','processing') AND lease_token IS NOT NULL AND lease_until_ms IS NOT NULL) OR
       (state NOT IN ('leased','processing') AND lease_token IS NULL AND lease_until_ms IS NULL)),
 CHECK((state IN ('queued','leased','processing') AND finalized_at_ms IS NULL) OR
       (state NOT IN ('queued','leased','processing') AND finalized_at_ms IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS chatbot_inbox_budget ON chatbot_chat_inbox(site_id,accepted_at_ms);
CREATE INDEX IF NOT EXISTS chatbot_inbox_recovery ON chatbot_chat_inbox(state,expires_at_ms,lease_until_ms);
CREATE INDEX IF NOT EXISTS chatbot_inbox_receipt_expiry ON chatbot_chat_inbox(accepted_at_ms);
