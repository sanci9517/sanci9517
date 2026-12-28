// Fixed, versioned sets of separately verified private capabilities. Packing
// these text bindings keeps the deployment within Workers Free's binding
// limit; unknown values or any conflicting direct binding fail closed.
export const PRIVATE_ADMIN_READY_PACK_KEY = 'CREATOR_PRIVATE_ADMIN_READY_PACK';
export const PRIVATE_ADMIN_READY_PACK_VALUE = 'v1:named-counter,quote,point-drop-draft,quiz-draft,poll-draft,visual-choice,tts-draft';
export const PRIVATE_ADMIN_READY_PACK_V2_VALUE = 'v2:named-counter,quote,point-drop-draft,quiz-draft,poll-draft,visual-choice,tts-draft,obs-token-lifecycle,obs-settings,obs-test';
export const PRIVATE_ADMIN_READY_PACK_V3_VALUE = 'v3:named-counter,quote,point-drop-draft,quiz-draft,poll-draft,visual-choice,tts-draft,obs-token-lifecycle,obs-settings,obs-test,managed-provider-source,managed-provider-overlay';
export const PRIVATE_ADMIN_READY_PACK_V4_VALUE = 'v4:named-counter,quote,point-drop-draft,quiz-draft,poll-draft,visual-choice,tts-draft,obs-token-lifecycle,obs-settings,obs-test,managed-provider-source,managed-provider-overlay,managed-provider-raid';
export const PRIVATE_ADMIN_READY_PACK_V5_VALUE = 'v5:named-counter,quote,point-drop-draft,quiz-draft,poll-draft,visual-choice,tts-draft,obs-token-lifecycle,obs-settings,obs-test,managed-provider-source,managed-provider-overlay,managed-provider-raid,obs-visual-preset';
export const PRIVATE_ADMIN_READY_LOGICAL_FLAGS = Object.freeze([
  'TWITCH_MANAGED_BOT_NAMED_COUNTER_READY',
  'CREATOR_QUOTE_LIBRARY_READY',
  'CREATOR_POINT_DROP_DRAFT_READY',
  'CREATOR_QUIZ_DRAFT_READY',
  'CREATOR_POLL_DRAFT_READY',
  'CREATOR_VISUAL_CHOICE_READY',
  'CREATOR_TTS_DRAFT_READY'
]);
export const OBS_ADMIN_READY_FLAGS=Object.freeze([
  'TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY',
  'TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY',
  'TWITCH_MANAGED_BOT_OVERLAY_TEST_READY'
]);
export const PRIVATE_ADMIN_READY_V2_FLAGS=Object.freeze([...PRIVATE_ADMIN_READY_LOGICAL_FLAGS,...OBS_ADMIN_READY_FLAGS]);
export const MANAGED_PROVIDER_READY_FLAGS=Object.freeze([
  'TWITCH_MANAGED_PROVIDER_SOURCE_READY',
  'TWITCH_MANAGED_PROVIDER_OVERLAY_READY'
]);
export const PRIVATE_ADMIN_READY_V3_FLAGS=Object.freeze([...PRIVATE_ADMIN_READY_V2_FLAGS,...MANAGED_PROVIDER_READY_FLAGS]);
export const MANAGED_PROVIDER_RAID_READY_FLAGS=Object.freeze(["TWITCH_MANAGED_PROVIDER_RAID_READY"]);
export const PRIVATE_ADMIN_READY_V4_FLAGS=Object.freeze([...PRIVATE_ADMIN_READY_V3_FLAGS,...MANAGED_PROVIDER_RAID_READY_FLAGS]);
export const OBS_VISUAL_READY_FLAGS=Object.freeze(["TWITCH_MANAGED_BOT_OVERLAY_VISUAL_READY"]);
export const PRIVATE_ADMIN_READY_V5_FLAGS=Object.freeze([...PRIVATE_ADMIN_READY_V4_FLAGS,...OBS_VISUAL_READY_FLAGS]);
function logicalFlags(value){
  if(value===PRIVATE_ADMIN_READY_PACK_VALUE)return PRIVATE_ADMIN_READY_LOGICAL_FLAGS;
  if(value===PRIVATE_ADMIN_READY_PACK_V2_VALUE)return PRIVATE_ADMIN_READY_V2_FLAGS;
  if(value===PRIVATE_ADMIN_READY_PACK_V3_VALUE)return PRIVATE_ADMIN_READY_V3_FLAGS;
  if(value===PRIVATE_ADMIN_READY_PACK_V4_VALUE)return PRIVATE_ADMIN_READY_V4_FLAGS;
  if(value===PRIVATE_ADMIN_READY_PACK_V5_VALUE)return PRIVATE_ADMIN_READY_V5_FLAGS;
  return null;
}
export function validPrivateAdminReadyPack(env) {
  return !Object.hasOwn(env, PRIVATE_ADMIN_READY_PACK_KEY) ||
    (logicalFlags(env[PRIVATE_ADMIN_READY_PACK_KEY])!==null &&
      PRIVATE_ADMIN_READY_V5_FLAGS.every(key => !Object.hasOwn(env, key)));
}
export function expandPrivateAdminReadyPack(env) {
  // Isolated and older deployments keep their individual flags.
  if (!Object.hasOwn(env, PRIVATE_ADMIN_READY_PACK_KEY)) return env;
  const valid=validPrivateAdminReadyPack(env),flags=valid?logicalFlags(env[PRIVATE_ADMIN_READY_PACK_KEY]):null;
  const expanded={...env};
  delete expanded[PRIVATE_ADMIN_READY_PACK_KEY];
  for(const key of PRIVATE_ADMIN_READY_V5_FLAGS)delete expanded[key];
  if(flags)for(const key of flags)expanded[key]='enabled';
  return expanded;
}
