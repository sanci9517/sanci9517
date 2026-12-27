-- Review only. Isolated managed Creator event registration correlation.
-- Does not install a provider subscription or change the legacy subscription,
-- chatbot activation, subathon clock or any real event effect.
CREATE TABLE IF NOT EXISTS twitch_managed_provider_source_attempts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN ('channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer')),
 attempt_id TEXT NOT NULL CHECK(length(attempt_id)=36 AND attempt_id NOT GLOB '*[^a-f0-9-]*'),
 source_scope TEXT NOT NULL CHECK(source_scope=CASE event_type WHEN 'channel.follow' THEN 'moderator:read:followers' WHEN 'channel.cheer' THEN 'bits:read' ELSE 'channel:read:subscriptions' END),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*' AND substr(channel_id,1,1)<>'0'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^a-f0-9]*'),
 operator_generation INTEGER NOT NULL CHECK(typeof(operator_generation)='integer' AND operator_generation BETWEEN 1 AND 9007199254740991),
 managed_attempt_id TEXT NOT NULL CHECK(length(managed_attempt_id) BETWEEN 32 AND 128),
 managed_version INTEGER NOT NULL CHECK(typeof(managed_version)='integer' AND managed_version BETWEEN 1 AND 1000000),
 managed_subscription_id TEXT NOT NULL CHECK(length(managed_subscription_id) BETWEEN 1 AND 128),
 bot_id TEXT NOT NULL CHECK(length(bot_id) BETWEEN 1 AND 32 AND bot_id NOT GLOB '*[^0-9]*' AND bot_id<>channel_id),
 client_id TEXT NOT NULL CHECK(length(client_id) BETWEEN 1 AND 128),
 callback TEXT NOT NULL CHECK(length(callback) BETWEEN 9 AND 2048),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 actor_session_hash TEXT NOT NULL CHECK(length(actor_session_hash) BETWEEN 1 AND 128),
 actor_origin TEXT NOT NULL CHECK(length(actor_origin) BETWEEN 9 AND 300 AND substr(actor_origin,1,8)='https://' AND callback=actor_origin||'/api/integrations/twitch/chatbot/managed-events/webhook?generation='||attempt_id),
 source_secret_tag TEXT NOT NULL CHECK(length(source_secret_tag)=64 AND source_secret_tag NOT GLOB '*[^a-f0-9]*'),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms BETWEEN 0 AND 9007199254620991),
 lease_until_ms INTEGER NOT NULL CHECK(typeof(lease_until_ms)='integer' AND lease_until_ms=created_at_ms+120000),
 updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms>=created_at_ms AND updated_at_ms<=9007199254740991),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 100),
 state TEXT NOT NULL CHECK(state IN ('submitted','matched','uncertain','blocked','revoked','delete_pending','deleted','absent')),
 create_id TEXT CHECK(create_id IS NULL OR (length(create_id) BETWEEN 1 AND 128 AND create_id NOT GLOB '*[^a-zA-Z0-9_-]*')),
 challenge_id TEXT CHECK(challenge_id IS NULL OR (length(challenge_id) BETWEEN 1 AND 128 AND challenge_id NOT GLOB '*[^a-zA-Z0-9_-]*')),
 challenge_delivery_id TEXT CHECK(challenge_delivery_id IS NULL OR (length(challenge_delivery_id) BETWEEN 1 AND 128 AND challenge_delivery_id NOT GLOB '*[^a-zA-Z0-9_-]*')),
 PRIMARY KEY(site_id,event_type,attempt_id),UNIQUE(attempt_id),UNIQUE(callback),UNIQUE(create_id),UNIQUE(challenge_id),UNIQUE(challenge_delivery_id),
 CHECK((challenge_id IS NULL)=(challenge_delivery_id IS NULL)),
 CHECK((state='matched' AND create_id IS NOT NULL AND challenge_id IS NOT NULL AND create_id=challenge_id)
 OR (state IN ('submitted','uncertain') AND (create_id IS NULL OR challenge_id IS NULL))
 OR (state IN ('revoked','delete_pending','deleted') AND (create_id IS NOT NULL OR challenge_id IS NOT NULL) AND (create_id IS NULL OR challenge_id IS NULL OR create_id=challenge_id))
 OR (state='absent' AND create_id IS NULL AND challenge_id IS NULL) OR state='blocked')
);
CREATE UNIQUE INDEX IF NOT EXISTS twitch_managed_provider_source_current ON twitch_managed_provider_source_attempts(site_id,event_type) WHERE state NOT IN ('revoked','deleted','absent');
CREATE INDEX IF NOT EXISTS twitch_managed_provider_source_site_time ON twitch_managed_provider_source_attempts(site_id,created_at_ms DESC);
CREATE INDEX IF NOT EXISTS twitch_managed_provider_source_global_time ON twitch_managed_provider_source_attempts(created_at_ms);
CREATE TRIGGER IF NOT EXISTS twitch_managed_provider_source_insert_guard
BEFORE INSERT ON twitch_managed_provider_source_attempts BEGIN
 SELECT CASE WHEN NEW.version<>1 OR NEW.state<>'submitted' OR NEW.created_at_ms<>NEW.updated_at_ms OR NEW.create_id IS NOT NULL OR NEW.challenge_id IS NOT NULL OR NEW.challenge_delivery_id IS NOT NULL
 OR (SELECT count(*) FROM twitch_managed_provider_source_attempts WHERE site_id=NEW.site_id)>=500
 OR (SELECT count(*) FROM twitch_managed_provider_source_attempts WHERE site_id=NEW.site_id AND created_at_ms>=NEW.created_at_ms-60000)>=4
 OR (SELECT count(*) FROM twitch_managed_provider_source_attempts WHERE site_id=NEW.site_id AND created_at_ms>=NEW.created_at_ms-86400000)>=20
 OR (SELECT count(*) FROM twitch_managed_provider_source_attempts WHERE created_at_ms>=NEW.created_at_ms-86400000)>=1000
 OR EXISTS(SELECT 1 FROM chatbot_provider_event_subscriptions p WHERE p.site_id=NEW.site_id AND p.event_type=NEW.event_type)
 OR EXISTS(SELECT 1 FROM chatbot_provider_aggregate_subscriptions p WHERE p.site_id=NEW.site_id AND p.event_type=NEW.event_type)
 THEN RAISE(ABORT,'managed_provider_source_initial') END;
 SELECT CASE WHEN NOT (
EXISTS(SELECT 1 FROM sites s JOIN site_twitch_connections c ON c.site_id=s.id JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id
 JOIN twitch_managed_bot_registrations r ON r.site_id=c.site_id AND r.channel_user_id=c.broadcaster_id
 JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id
 WHERE s.id=NEW.site_id AND s.status='active' AND c.id=NEW.connection_id AND c.broadcaster_id=NEW.channel_id AND k.generation=NEW.channel_generation AND r.attempt_id=NEW.managed_attempt_id AND r.version=NEW.managed_version AND r.subscription_id=NEW.managed_subscription_id AND r.state='verified' AND r.client_id=NEW.client_id AND r.bot_user_id=NEW.bot_id
 AND o.generation=NEW.operator_generation AND o.generation>=CAST(r.operator_generation AS INTEGER) AND o.status='ready' AND o.verified_at<=NEW.updated_at_ms AND o.next_validation_due_at>NEW.updated_at_ms AND o.expires_at>NEW.updated_at_ms+60000
 AND c.status='connected' AND c.refresh_lock_token IS NULL AND length(c.access_token_ciphertext)>0 AND length(c.access_token_iv)>0 AND CAST(strftime('%s',c.access_token_expires_at) AS INTEGER)>(NEW.updated_at_ms+60000)/1000
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value=NEW.source_scope)
 AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=c.site_id AND b.status<>'revoked')
 AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions z WHERE z.site_id=c.site_id)
 AND ((c.id=r.channel_connection_id AND o.generation=CAST(r.operator_generation AS INTEGER) AND (k.generation=r.channel_generation OR EXISTS(SELECT 1 FROM twitch_managed_registration_recovery_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id AND p.current_generation=k.generation AND p.verified_at_ms<=NEW.updated_at_ms)))
 OR (c.id=r.channel_connection_id AND o.generation>CAST(r.operator_generation AS INTEGER) AND EXISTS(SELECT 1 FROM twitch_managed_registration_paired_recovery_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id AND p.current_channel_generation=k.generation AND p.current_operator_generation=o.generation AND p.verified_at_ms<=NEW.updated_at_ms))
 OR (c.id<>r.channel_connection_id AND EXISTS(SELECT 1 FROM twitch_managed_registration_reconnect_recovery_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version AND p.subscription_id=r.subscription_id AND p.original_channel_connection_id=r.channel_connection_id AND p.current_channel_connection_id=c.id AND p.current_channel_generation=k.generation AND p.current_operator_generation=o.generation AND p.verified_at_ms<=NEW.updated_at_ms)))
 AND EXISTS(SELECT 1 FROM site_memberships m JOIN users u ON u.id=m.user_id AND u.is_active=1 JOIN sessions se ON se.user_id=u.id WHERE m.site_id=s.id AND m.user_id=NEW.actor_id AND m.role='admin' AND m.status='active' AND se.token_hash=NEW.actor_session_hash AND julianday(se.expires_at)>julianday(NEW.updated_at_ms/1000.0,'unixepoch')))
 ) THEN RAISE(ABORT,'managed_provider_source_current_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_provider_source_update_guard
BEFORE UPDATE ON twitch_managed_provider_source_attempts BEGIN
 SELECT CASE WHEN NEW.site_id<>OLD.site_id OR NEW.event_type<>OLD.event_type OR NEW.attempt_id<>OLD.attempt_id OR NEW.source_scope<>OLD.source_scope OR NEW.connection_id<>OLD.connection_id OR NEW.channel_id<>OLD.channel_id OR NEW.channel_generation<>OLD.channel_generation OR NEW.operator_generation<>OLD.operator_generation OR NEW.managed_attempt_id<>OLD.managed_attempt_id OR NEW.managed_version<>OLD.managed_version OR NEW.managed_subscription_id<>OLD.managed_subscription_id OR NEW.bot_id<>OLD.bot_id OR NEW.client_id<>OLD.client_id OR NEW.callback<>OLD.callback OR NEW.actor_id<>OLD.actor_id OR NEW.actor_session_hash<>OLD.actor_session_hash OR NEW.actor_origin<>OLD.actor_origin OR NEW.source_secret_tag<>OLD.source_secret_tag OR NEW.created_at_ms<>OLD.created_at_ms OR NEW.lease_until_ms<>OLD.lease_until_ms OR NEW.version<>OLD.version+1 OR NEW.updated_at_ms<OLD.updated_at_ms
 OR (OLD.create_id IS NOT NULL AND NEW.create_id IS NOT OLD.create_id) OR (OLD.challenge_id IS NOT NULL AND NEW.challenge_id IS NOT OLD.challenge_id) OR (OLD.challenge_delivery_id IS NOT NULL AND NEW.challenge_delivery_id IS NOT OLD.challenge_delivery_id)
 THEN RAISE(ABORT,'managed_provider_source_immutable') END;
 SELECT CASE WHEN NOT (
 (OLD.state IN ('submitted','uncertain') AND NEW.state IN ('submitted','uncertain','matched','blocked','revoked') AND NOT (OLD.state='uncertain' AND NEW.state='submitted'))
 OR (OLD.state IN ('submitted','uncertain','revoked') AND NEW.state='delete_pending' AND NEW.updated_at_ms>=OLD.lease_until_ms AND (OLD.create_id IS NOT NULL OR OLD.challenge_id IS NOT NULL))
 OR (OLD.state='matched' AND NEW.state IN ('blocked','revoked','delete_pending'))
 OR (OLD.state='delete_pending' AND NEW.state IN ('delete_pending','deleted','revoked'))
 OR (OLD.state IN ('submitted','uncertain') AND NEW.state='absent' AND NEW.updated_at_ms>=OLD.lease_until_ms AND OLD.create_id IS NULL AND OLD.challenge_id IS NULL)
 ) THEN RAISE(ABORT,'managed_provider_source_transition') END;
 -- Only the first proof of each kind may be appended, and a challenge
 -- cannot first appear outside the short submitted attempt lease. A later
 -- create-id observation must be an explicit exact inventory reconciliation
 -- (the application distinguishes a provider response from that GET).
 SELECT CASE WHEN (OLD.challenge_id IS NULL AND NEW.challenge_id IS NOT NULL AND NEW.updated_at_ms>=NEW.lease_until_ms)
 OR (OLD.create_id IS NULL AND NEW.create_id IS NOT NULL AND NEW.challenge_id IS NOT NULL AND OLD.challenge_id IS NULL)
 OR (NEW.state IN ('blocked','revoked','delete_pending','deleted') AND (NEW.create_id IS NOT OLD.create_id OR NEW.challenge_id IS NOT OLD.challenge_id))
 OR (NEW.state='submitted' AND NEW.create_id IS OLD.create_id AND NEW.challenge_id IS OLD.challenge_id)
 THEN RAISE(ABORT,'managed_provider_source_proof_transition') END;
 -- A positive registration proof or explicit delete-start is valid only
 -- while the original authorized actor and exact current grants remain.
 SELECT CASE WHEN NEW.state IN ('matched','submitted') AND NOT (
EXISTS(SELECT 1 FROM sites s JOIN site_twitch_connections c ON c.site_id=s.id JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id
 JOIN twitch_managed_bot_registrations r ON r.site_id=c.site_id AND r.channel_user_id=c.broadcaster_id
 JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id
 WHERE s.id=NEW.site_id AND s.status='active' AND c.id=NEW.connection_id AND c.broadcaster_id=NEW.channel_id AND k.generation=NEW.channel_generation AND r.attempt_id=NEW.managed_attempt_id AND r.version=NEW.managed_version AND r.subscription_id=NEW.managed_subscription_id AND r.state='verified' AND r.client_id=NEW.client_id AND r.bot_user_id=NEW.bot_id
 AND o.generation=NEW.operator_generation AND o.generation>=CAST(r.operator_generation AS INTEGER) AND o.status='ready' AND o.verified_at<=NEW.updated_at_ms AND o.next_validation_due_at>NEW.updated_at_ms AND o.expires_at>NEW.updated_at_ms+60000
 AND c.status='connected' AND c.refresh_lock_token IS NULL AND length(c.access_token_ciphertext)>0 AND length(c.access_token_iv)>0 AND CAST(strftime('%s',c.access_token_expires_at) AS INTEGER)>(NEW.updated_at_ms+60000)/1000
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value=NEW.source_scope)
 AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=c.site_id AND b.status<>'revoked')
 AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions z WHERE z.site_id=c.site_id)
 AND ((c.id=r.channel_connection_id AND o.generation=CAST(r.operator_generation AS INTEGER) AND (k.generation=r.channel_generation OR EXISTS(SELECT 1 FROM twitch_managed_registration_recovery_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id AND p.current_generation=k.generation AND p.verified_at_ms<=NEW.updated_at_ms)))
 OR (c.id=r.channel_connection_id AND o.generation>CAST(r.operator_generation AS INTEGER) AND EXISTS(SELECT 1 FROM twitch_managed_registration_paired_recovery_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id AND p.current_channel_generation=k.generation AND p.current_operator_generation=o.generation AND p.verified_at_ms<=NEW.updated_at_ms))
 OR (c.id<>r.channel_connection_id AND EXISTS(SELECT 1 FROM twitch_managed_registration_reconnect_recovery_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version AND p.subscription_id=r.subscription_id AND p.original_channel_connection_id=r.channel_connection_id AND p.current_channel_connection_id=c.id AND p.current_channel_generation=k.generation AND p.current_operator_generation=o.generation AND p.verified_at_ms<=NEW.updated_at_ms)))
 AND EXISTS(SELECT 1 FROM site_memberships m JOIN users u ON u.id=m.user_id AND u.is_active=1 JOIN sessions se ON se.user_id=u.id WHERE m.site_id=s.id AND m.user_id=NEW.actor_id AND m.role='admin' AND m.status='active' AND se.token_hash=NEW.actor_session_hash AND julianday(se.expires_at)>julianday(NEW.updated_at_ms/1000.0,'unixepoch')))
 ) THEN RAISE(ABORT,'managed_provider_source_current_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_provider_source_immutable_delete BEFORE DELETE ON twitch_managed_provider_source_attempts WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'managed_provider_source_immutable'); END;

-- The dedicated managed callback path is a durable source discriminator.
-- Only the atomic matched create/challenge transition may publish the exact
-- provider projection. Any pre-existing legacy slot aborts the transition.
CREATE TRIGGER IF NOT EXISTS twitch_managed_provider_source_publish
AFTER UPDATE ON twitch_managed_provider_source_attempts WHEN NEW.state='matched' AND OLD.state<>'matched' BEGIN
 INSERT INTO chatbot_provider_event_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at)
 SELECT NEW.site_id,NEW.event_type,NEW.create_id,NEW.connection_id,NEW.channel_id,NEW.callback,NEW.attempt_id,'enabled',NEW.updated_at_ms,NEW.updated_at_ms
 WHERE NEW.event_type<>'channel.subscription.gift';
 INSERT INTO chatbot_provider_aggregate_subscriptions(site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at)
 SELECT NEW.site_id,NEW.event_type,NEW.create_id,NEW.connection_id,NEW.channel_id,NEW.callback,NEW.attempt_id,'enabled',NEW.updated_at_ms,NEW.updated_at_ms
 WHERE NEW.event_type='channel.subscription.gift';
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_provider_source_disable
AFTER UPDATE ON twitch_managed_provider_source_attempts WHEN NEW.state IN ('blocked','revoked','delete_pending','deleted') BEGIN
 UPDATE chatbot_provider_event_subscriptions SET status=CASE WHEN NEW.state='delete_pending' THEN 'deleting' ELSE 'revoked' END,updated_at=NEW.updated_at_ms
 WHERE site_id=NEW.site_id AND event_type=NEW.event_type AND generation=NEW.attempt_id AND callback=NEW.callback AND provider_subscription_id=NEW.create_id;
 UPDATE chatbot_provider_aggregate_subscriptions SET status=CASE WHEN NEW.state='delete_pending' THEN 'deleting' ELSE 'revoked' END,updated_at=NEW.updated_at_ms
 WHERE site_id=NEW.site_id AND event_type=NEW.event_type AND generation=NEW.attempt_id AND callback=NEW.callback AND provider_subscription_id=NEW.create_id;
 DELETE FROM chatbot_provider_event_subscriptions WHERE NEW.state='deleted' AND site_id=NEW.site_id AND event_type=NEW.event_type AND generation=NEW.attempt_id AND callback=NEW.callback AND provider_subscription_id=NEW.create_id;
 DELETE FROM chatbot_provider_aggregate_subscriptions WHERE NEW.state='deleted' AND site_id=NEW.site_id AND event_type=NEW.event_type AND generation=NEW.attempt_id AND callback=NEW.callback AND provider_subscription_id=NEW.create_id;
END;
