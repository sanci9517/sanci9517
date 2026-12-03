/* A write deadline limits waiting, not the server's ability to commit.
 * Inspired by the explicit store/error lifecycle of GrapesJS (BSD-3-Clause);
 * this editor keeps its own server CAS contract and never auto-retries writes. */
export const PERSISTENCE_TIMEOUT_MS = 20000;

export function persistenceError(message, code) {
  return Object.assign(new Error(message), {code});
}

export function editorSnapshotVersion(snapshot) {
  if (!snapshot?.page || !Array.isArray(snapshot.revisions)) {
    throw persistenceError('Hiányos szerverválasz: az oldal verziója nem ellenőrizhető.', 'INVALID_SNAPSHOT');
  }
  const revision = Object.hasOwn(snapshot.page, 'version') ? snapshot.page.version
    : snapshot.revisions.length ? snapshot.revisions[0]?.version : 0;
  if (!Number.isSafeInteger(revision) || revision < 0 ||
      (snapshot.revisions.length && snapshot.revisions[0]?.version !== revision)) {
    throw persistenceError('Hibás revision-válasz: a szerver revision-száma nem érvényes.', 'INVALID_SNAPSHOT');
  }
  return revision;
}

export function verifySaveResponse(result, pageId, expectedVersion, publish) {
  const {data} = result || {};
  if (data?.pageId !== pageId || !Number.isSafeInteger(data.version) ||
      data.version !== expectedVersion + 1 ||
      typeof data.revisionId !== 'string' || !data.revisionId.trim() ||
      (Object.hasOwn(data, 'published') && data.published !== publish)) {
    throw persistenceError('A mentés válasza hiányos vagy hibás revision-adatot tartalmaz; a helyi módosításokat nem jelöltük mentettnek.', 'AMBIGUOUS_WRITE');
  }
  return data.version;
}

export function failedWriteKind(error) {
  if (error?.status === 409 && error?.code === 'REVISION_CONFLICT') return 'conflict';
  if (error?.code === 'OFFLINE_BEFORE_WRITE') return 'offline';
  if (!Number.isInteger(error?.status) || error.status >= 500 || error.status === 408 || error.status === 429) return 'unknown';
  return 'rejected';
}

/** Keep the original callback's AbortSignal live through body decoding. */
export async function withPersistenceDeadline(callback, timeoutMs = PERSISTENCE_TIMEOUT_MS) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    return await callback(controller.signal);
  } catch (error) {
    if (timedOut) throw persistenceError('A szerver nem válaszolt időben; a művelet eredménye nem biztos.', 'PERSISTENCE_TIMEOUT');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
