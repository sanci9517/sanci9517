-- Manual-only candidate: one short-lived operator OAuth attempt, not a grant.
CREATE TABLE IF NOT EXISTS twitch_managed_bot_operator_oauth (
  id INTEGER PRIMARY KEY CHECK(id=1),
  state_hash TEXT NOT NULL CHECK(length(state_hash)=43),
  actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
  redirect_uri TEXT NOT NULL CHECK(length(redirect_uri) BETWEEN 1 AND 2048),
  ciphertext TEXT NOT NULL CHECK(length(ciphertext) BETWEEN 1 AND 512),
  iv TEXT NOT NULL CHECK(length(iv)=16),
  issued_at INTEGER NOT NULL CHECK(issued_at>=0),
  expires_at INTEGER NOT NULL CHECK(expires_at=issued_at+600000),
  consumed_at INTEGER CHECK(consumed_at IS NULL OR (consumed_at>=issued_at AND consumed_at<expires_at))
);
