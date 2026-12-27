-- Review only. Supports bounded self-only redemption status lookup.
CREATE INDEX IF NOT EXISTS chatbot_reward_self_status_recent
 ON chatbot_reward_redemptions(site_id,platform,user_id,created_at_ms DESC,redemption_id DESC);
