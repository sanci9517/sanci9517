# INT-011 — Explicit single personal Whisper for every Creator

Official [Send Whisper](https://dev.twitch.tv/docs/api/reference/whispers).
Both Creator shells now present the shared manual, exact-recipient UI.
The new `whisper-send` read/POST boundary needs independent extra-read and
chat-write stages, the current verified site owner connection and explicit
`user:manage:whispers` grant; the scope remains optional in tenant consent.
The primary legacy confirmed user-extras API remains backward compatible,
but its raw ID entry is no longer the active UI. The manual path looks up a
single exact login, binds the returned user ID and current connection to
the displayed preview, requires separate confirmation of exact single-line
NFC text (1–500 codepoints, no control/bidi), rechecks the exact recipient
and current authorization at provider dispatch. A single POST is allowed
within the operation; no automatic retry, recipient list, automation, bot
credential, private audit contents or message persistence. A 204 means only
Twitch accepted the request; delivery is never claimed. Phone verification,
recipient privacy and provider limits remain external prerequisites.
Message and confirmation clear on change, dispatch or lifecycle invalidation.
The actual user's consent, private messages and settings remain unchanged.

Focused SQLite and stage/consent 2/2, real mobile Chromium both shells 1/1,
actual bundled two-Creator Workerd/D1 1/1, typecheck and source dry-run PASS.
All provider endpoints and recipient data are isolated test fixtures.

Final exact local acceptance: backend 832/832, expanded Helix 287/287,
additional OAuth/ownership/transport/contracts 52/52, actual bundled
Workerd/D1 24/24, Chromium 173/173 plus managed-admin 5/5, WEB013 170/170,
typecheck, migration gate, safe source dry-run, canonical plan 22/22 and
396 mappings. Zero failures or skips.

Preceding #36 public Extension catalog exact live source verified: GitHub
2c2e3b91096ff7d1192b32de302eb6b5d24e11d6, Cloudflare build
faf04135-1103-4b21-95e0-c67d1198aa2a, deployment
948cf99c-bf0d-4655-b352-fde7e0916795, version
d4ed2b9b-c79e-4e2a-9b05-3feced6c70b3 at 100%; health, exact changed
tenant JavaScript SHA-256 and previous diagnostic assets verified.
Production D1 883 reads / zero writes and mutation flag absent.
