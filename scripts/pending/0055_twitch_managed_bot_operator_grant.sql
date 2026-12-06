-- Manual-only candidate. Empty operator-owned singleton, no tenant credential data or activation.
CREATE TABLE IF NOT EXISTS twitch_managed_bot_operator_grant (
  id INTEGER PRIMARY KEY CHECK(id=1),
  generation INTEGER NOT NULL CHECK(generation BETWEEN 1 AND 9007199254740991),
  revision INTEGER NOT NULL CHECK(revision BETWEEN generation AND 9007199254740991),
  status TEXT NOT NULL CHECK(status IN ('ready','refreshing','uncertain','reauthorization_required')),
  client_id TEXT NOT NULL CHECK(length(client_id) BETWEEN 1 AND 128),
  bot_user_id TEXT NOT NULL CHECK(length(bot_user_id) BETWEEN 1 AND 32),
  verified_at INTEGER NOT NULL CHECK(verified_at>=0),
  expires_at INTEGER NOT NULL CHECK(expires_at>verified_at+60000),
  next_validation_due_at INTEGER NOT NULL CHECK(next_validation_due_at>verified_at AND next_validation_due_at<=verified_at+3600000 AND next_validation_due_at<=expires_at-60000),
  ciphertext TEXT NOT NULL CHECK(length(ciphertext) BETWEEN 1 AND 16384),
  iv TEXT NOT NULL CHECK(length(iv)=16)
);
