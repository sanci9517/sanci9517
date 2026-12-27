-- Review-only virtual point-drop runtime. Requires exact 0089 draft schema,
-- managed command activation and canonical loyalty ledger. No cash, wagering,
-- Twitch Channel Points, live chat or provider mutation.
CREATE TABLE IF NOT EXISTS community_point_drop_sessions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
 session_id TEXT NOT NULL CHECK(length(session_id)=36 AND session_id NOT GLOB '*[^a-f0-9-]*'),
 draft_id TEXT NOT NULL,
 draft_revision INTEGER NOT NULL CHECK(typeof(draft_revision)='integer' AND draft_revision>=1),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision IN (1,2)),
 state TEXT NOT NULL CHECK(state IN ('open','stopped')),
 channel_connection_id TEXT NOT NULL,
 broadcaster_id TEXT NOT NULL CHECK(length(broadcaster_id) BETWEEN 1 AND 32 AND broadcaster_id NOT GLOB '*[^0-9]*'),
 bot_user_id TEXT NOT NULL CHECK(length(bot_user_id) BETWEEN 1 AND 32 AND bot_user_id NOT GLOB '*[^0-9]*' AND bot_user_id<>broadcaster_id),
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 registration_version INTEGER NOT NULL CHECK(typeof(registration_version)='integer' AND registration_version>=1),
 activation_version INTEGER NOT NULL CHECK(typeof(activation_version)='integer' AND activation_version>=1),
 activation_draft_revision INTEGER NOT NULL CHECK(typeof(activation_draft_revision)='integer' AND activation_draft_revision>=1),
 channel_generation TEXT NOT NULL,operator_generation TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 64),
 prefix TEXT NOT NULL CHECK(length(prefix)=1 AND instr('!?.#$%&*+:-',prefix)>0),
 claim_trigger TEXT NOT NULL CHECK(length(claim_trigger) BETWEEN 2 AND 24 AND claim_trigger NOT GLOB '*[^a-z0-9_-]*'),
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 100),
 duration_seconds INTEGER NOT NULL CHECK(typeof(duration_seconds)='integer' AND duration_seconds BETWEEN 60 AND 600),
 max_claims INTEGER NOT NULL CHECK(typeof(max_claims)='integer' AND max_claims BETWEEN 1 AND 100),
 audience TEXT NOT NULL CHECK(audience IN ('viewer','subscriber')),
 daily_cap INTEGER NOT NULL CHECK(typeof(daily_cap)='integer' AND daily_cap BETWEEN amount AND 1000),
 starts_at_ms INTEGER NOT NULL CHECK(typeof(starts_at_ms)='integer' AND starts_at_ms>=0),
 ends_at_ms INTEGER NOT NULL CHECK(typeof(ends_at_ms)='integer' AND ends_at_ms=starts_at_ms+duration_seconds*1000),
 launched_at_ms INTEGER NOT NULL CHECK(typeof(launched_at_ms)='integer' AND launched_at_ms>=0 AND starts_at_ms>=launched_at_ms-30000 AND starts_at_ms<=launched_at_ms+604800000),
 stopped_at_ms INTEGER CHECK(stopped_at_ms IS NULL OR (typeof(stopped_at_ms)='integer' AND stopped_at_ms>=launched_at_ms)),
 launch_actor_id TEXT NOT NULL CHECK(length(launch_actor_id) BETWEEN 1 AND 128),
 launch_request_id TEXT NOT NULL CHECK(length(launch_request_id)=36 AND launch_request_id NOT GLOB '*[^a-f0-9-]*'),
 stop_actor_id TEXT,stop_request_id TEXT,
 PRIMARY KEY(site_id,session_id), UNIQUE(site_id,launch_request_id), UNIQUE(site_id,stop_request_id),
 FOREIGN KEY(site_id,draft_id) REFERENCES community_point_drop_drafts(site_id,drop_id) ON DELETE RESTRICT,
 CHECK((state='open' AND revision=1 AND stopped_at_ms IS NULL AND stop_actor_id IS NULL AND stop_request_id IS NULL) OR
       (state='stopped' AND revision=2 AND stopped_at_ms IS NOT NULL AND stop_actor_id IS NOT NULL AND length(stop_actor_id) BETWEEN 1 AND 128 AND stop_request_id IS NOT NULL AND length(stop_request_id)=36 AND stop_request_id NOT GLOB '*[^a-f0-9-]*'))
);
CREATE INDEX IF NOT EXISTS community_point_drop_sessions_current ON community_point_drop_sessions(site_id,state,ends_at_ms);
CREATE INDEX IF NOT EXISTS community_point_drop_sessions_global_day ON community_point_drop_sessions(launched_at_ms);
CREATE INDEX IF NOT EXISTS community_point_drop_sessions_site_day ON community_point_drop_sessions(site_id,launched_at_ms);
CREATE TABLE IF NOT EXISTS community_point_drop_claims (
 site_id TEXT NOT NULL,session_id TEXT NOT NULL,user_id TEXT NOT NULL CHECK(length(user_id) BETWEEN 1 AND 32 AND user_id NOT GLOB '*[^0-9]*'),
 message_id TEXT NOT NULL CHECK(length(message_id) BETWEEN 1 AND 128 AND message_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 delivery_hash TEXT NOT NULL CHECK(length(delivery_hash)=64 AND delivery_hash NOT GLOB '*[^a-f0-9]*'),
 subscriber INTEGER NOT NULL CHECK(subscriber IN (0,1)),
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 100),
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms>=0),
 received_at_ms INTEGER NOT NULL CHECK(typeof(received_at_ms)='integer' AND received_at_ms BETWEEN occurred_at_ms AND occurred_at_ms+60000),
 PRIMARY KEY(site_id,session_id,user_id), UNIQUE(site_id,message_id),UNIQUE(site_id,delivery_hash),
 FOREIGN KEY(site_id,session_id) REFERENCES community_point_drop_sessions(site_id,session_id) ON DELETE RESTRICT
);
CREATE TRIGGER IF NOT EXISTS community_point_drop_session_launch_guard
BEFORE INSERT ON community_point_drop_sessions
WHEN NEW.state<>'open' OR NEW.revision<>1 OR NEW.ends_at_ms<=NEW.launched_at_ms
 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_point_drop_sessions WHERE site_id=NEW.site_id)>=200
 OR (SELECT count(*) FROM community_point_drop_sessions WHERE site_id=NEW.site_id AND launched_at_ms>=NEW.launched_at_ms/86400000*86400000)>=10
 OR (SELECT count(*) FROM community_point_drop_sessions WHERE launched_at_ms>=NEW.launched_at_ms/86400000*86400000)>=1000
 OR EXISTS(SELECT 1 FROM community_point_drop_sessions WHERE site_id=NEW.site_id AND state='open' AND ends_at_ms>NEW.launched_at_ms)
 OR NOT EXISTS(SELECT 1 FROM community_point_drop_drafts d JOIN site_twitch_connections t ON t.site_id=d.site_id AND t.id=d.channel_connection_id AND t.status='connected' AND t.broadcaster_id=d.broadcaster_id
 WHERE d.site_id=NEW.site_id AND d.drop_id=NEW.draft_id AND d.revision=NEW.draft_revision AND d.state='draft'
 AND d.channel_connection_id=NEW.channel_connection_id AND d.broadcaster_id=NEW.broadcaster_id
 AND d.title=NEW.title AND d.claim_trigger=NEW.claim_trigger AND d.amount=NEW.amount AND d.duration_seconds=NEW.duration_seconds AND d.max_claims=NEW.max_claims AND d.audience=NEW.audience
 AND COALESCE(d.scheduled_at_ms,NEW.launched_at_ms)=NEW.starts_at_ms)
 OR NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_activations a JOIN twitch_managed_bot_registrations r ON r.site_id=a.site_id AND r.attempt_id=a.attempt_id AND r.state='verified'
 WHERE a.site_id=NEW.site_id AND a.paused=0 AND a.activation_version=NEW.activation_version AND a.draft_revision=NEW.activation_draft_revision AND a.attempt_id=NEW.attempt_id AND a.registration_version=NEW.registration_version
 AND a.channel_connection_id=NEW.channel_connection_id AND a.channel_user_id=NEW.broadcaster_id AND a.bot_user_id=NEW.bot_user_id AND a.channel_generation=NEW.channel_generation AND a.operator_generation=NEW.operator_generation
 AND r.version=a.registration_version AND r.channel_generation=a.channel_generation AND r.operator_generation=a.operator_generation
 AND json_extract(a.compiled_commands_json,'$.prefix')=NEW.prefix AND json_extract(a.compiled_commands_json,'$.managedLoyaltyV1.enabled')=1 AND json_extract(a.compiled_commands_json,'$.managedLoyaltyV1.dailyCap')=NEW.daily_cap)
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_launch'); END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_session_stop_guard
BEFORE UPDATE ON community_point_drop_sessions
WHEN NEW.site_id<>OLD.site_id OR NEW.session_id<>OLD.session_id OR NEW.draft_id<>OLD.draft_id OR NEW.draft_revision<>OLD.draft_revision
 OR NEW.channel_connection_id<>OLD.channel_connection_id OR NEW.broadcaster_id<>OLD.broadcaster_id OR NEW.bot_user_id<>OLD.bot_user_id
 OR NEW.attempt_id<>OLD.attempt_id OR NEW.registration_version<>OLD.registration_version OR NEW.activation_version<>OLD.activation_version OR NEW.activation_draft_revision<>OLD.activation_draft_revision OR NEW.channel_generation<>OLD.channel_generation OR NEW.operator_generation<>OLD.operator_generation
 OR NEW.title<>OLD.title OR NEW.prefix<>OLD.prefix OR NEW.claim_trigger<>OLD.claim_trigger OR NEW.amount<>OLD.amount OR NEW.duration_seconds<>OLD.duration_seconds OR NEW.max_claims<>OLD.max_claims OR NEW.audience<>OLD.audience OR NEW.daily_cap<>OLD.daily_cap
 OR NEW.starts_at_ms<>OLD.starts_at_ms OR NEW.ends_at_ms<>OLD.ends_at_ms OR NEW.launched_at_ms<>OLD.launched_at_ms OR NEW.launch_actor_id<>OLD.launch_actor_id OR NEW.launch_request_id<>OLD.launch_request_id
 OR OLD.state<>'open' OR NEW.state<>'stopped' OR NEW.revision<>2 OR NEW.stopped_at_ms IS NULL
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_stop'); END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_claim_guard
BEFORE INSERT ON community_point_drop_claims
WHEN NOT EXISTS(SELECT 1 FROM community_point_drop_sessions s JOIN sites z ON z.id=s.site_id AND z.status='active'
 JOIN site_twitch_connections t ON t.site_id=s.site_id AND t.id=s.channel_connection_id AND t.status='connected' AND t.broadcaster_id=s.broadcaster_id
 JOIN twitch_managed_chatbot_command_activations a ON a.site_id=s.site_id AND a.attempt_id=s.attempt_id AND a.activation_version=s.activation_version AND a.draft_revision=s.activation_draft_revision AND a.paused=0
 JOIN twitch_managed_bot_registrations r ON r.site_id=s.site_id AND r.attempt_id=s.attempt_id AND r.state='verified' AND r.version=s.registration_version
 WHERE s.site_id=NEW.site_id AND s.session_id=NEW.session_id AND s.state='open' AND NEW.occurred_at_ms>=max(s.starts_at_ms,s.launched_at_ms) AND NEW.received_at_ms<s.ends_at_ms
 AND NEW.amount=s.amount AND NEW.user_id<>s.broadcaster_id AND NEW.user_id<>s.bot_user_id AND (s.audience='viewer' OR NEW.subscriber=1)
 AND a.registration_version=s.registration_version AND a.channel_generation=s.channel_generation AND a.operator_generation=s.operator_generation
 AND a.channel_connection_id=s.channel_connection_id AND a.channel_user_id=s.broadcaster_id AND a.bot_user_id=s.bot_user_id
 AND json_extract(a.compiled_commands_json,'$.managedLoyaltyV1.enabled')=1 AND json_extract(a.compiled_commands_json,'$.managedLoyaltyV1.dailyCap')=s.daily_cap
 AND (SELECT count(*) FROM community_point_drop_claims c WHERE c.site_id=s.site_id AND c.session_id=s.session_id)<s.max_claims
 AND COALESCE((SELECT sum(e.delta) FROM chatbot_loyalty_ledger e WHERE e.site_id=s.site_id AND e.platform='twitch' AND e.user_id=NEW.user_id AND e.kind='earn' AND e.earn_day=NEW.received_at_ms/86400000),0)+NEW.amount<=s.daily_cap
 AND COALESCE((SELECT b.balance FROM chatbot_loyalty_balances b WHERE b.site_id=s.site_id AND b.platform='twitch' AND b.user_id=NEW.user_id),0)+NEW.amount<=1000000)
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_claim'); END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_claim_award
AFTER INSERT ON community_point_drop_claims
BEGIN
 INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,earn_day)
 VALUES(NEW.site_id,'twitch',NEW.user_id,'point-drop:'||NEW.session_id,'earn',NEW.amount,
 COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=NEW.site_id AND platform='twitch' AND user_id=NEW.user_id),0)+NEW.amount,NEW.received_at_ms,NEW.received_at_ms/86400000);
END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_claim_immutable
BEFORE UPDATE ON community_point_drop_claims BEGIN SELECT RAISE(ABORT,'immutable_point_drop_claim'); END;
