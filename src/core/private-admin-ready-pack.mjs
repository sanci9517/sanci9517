// Fixed, versioned set of previously verified private capabilities. Packing
// these text bindings keeps the deployment within Workers Free's binding
// limit; it does not admit any additional runtime or public capability.
export const PRIVATE_ADMIN_READY_PACK_KEY = 'CREATOR_PRIVATE_ADMIN_READY_PACK';
export const PRIVATE_ADMIN_READY_PACK_VALUE = 'v1:named-counter,quote,point-drop-draft,quiz-draft,poll-draft,visual-choice,tts-draft';
export const PRIVATE_ADMIN_READY_LOGICAL_FLAGS = Object.freeze([
  'TWITCH_MANAGED_BOT_NAMED_COUNTER_READY',
  'CREATOR_QUOTE_LIBRARY_READY',
  'CREATOR_POINT_DROP_DRAFT_READY',
  'CREATOR_QUIZ_DRAFT_READY',
  'CREATOR_POLL_DRAFT_READY',
  'CREATOR_VISUAL_CHOICE_READY',
  'CREATOR_TTS_DRAFT_READY'
]);

export function validPrivateAdminReadyPack(env) {
  return !Object.hasOwn(env, PRIVATE_ADMIN_READY_PACK_KEY) ||
    (env[PRIVATE_ADMIN_READY_PACK_KEY] === PRIVATE_ADMIN_READY_PACK_VALUE &&
      PRIVATE_ADMIN_READY_LOGICAL_FLAGS.every(key => !Object.hasOwn(env, key)));
}

export function expandPrivateAdminReadyPack(env) {
  // Isolated and older deployments keep their individual flags.
  if (!Object.hasOwn(env, PRIVATE_ADMIN_READY_PACK_KEY)) return env;
  const valid = validPrivateAdminReadyPack(env);
  const expanded = { ...env };
  delete expanded[PRIVATE_ADMIN_READY_PACK_KEY];
  // An unknown version or conflicting individual binding fails closed.
  for (const key of PRIVATE_ADMIN_READY_LOGICAL_FLAGS) {
    delete expanded[key];
    if (valid) expanded[key] = 'enabled';
  }
  return expanded;
}
