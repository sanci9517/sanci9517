# INT-011 — Own Twitch application authorization diagnosis

The same explicit read-only diagnostic is now available in the connection
overview of both creator admin shells. It compares the app authorization
reported by Twitch against the exact currently verified site's stored user
grant: only local scope names are displayed as confirmed or unconfirmed.
Other app-wide scopes are never returned or inferred. An app authorization
does not by itself establish the site's user access token, role, or
eligibility for a specific provider write. The UI never initiates consent.

Official [Get Authorization By User](https://dev.twitch.tv/docs/api/reference/users#get-authorization-by-user)
uses an app access token and one or more user IDs. This creator route
allows only the server-derived currently connected owner ID, no target
parameter or batch, extra-read stage, current session/site/host and
credential epoch guard on every outbound hop. The server-only token
response and scoped authorization JSON are bounded; credentials and
unrelated app-wide user/name/scope details are not emitted. A tenant
receives only the intersection plus its own missing local scope names.
The primary legacy app authorization reader is bounded too. The UI uses
manual comparison, before/after connection checks and clears on scope,
workspace or page lifecycle changes. No polling, OAuth expansion, raw
production data writes, external provider action or account setting.

Disposable SQLite route and actual bundled Workerd D1 tests verify two
site-specific accounts, exact local scope intersection and denied
foreign/forged/oversized/revoked responses. Real mobile Chromium exercises
both admin shells, no automatic network request, app-only scope refusal,
foreign/changed account result clearing. All outbound requests are local
fixtures; no actual user credentials or authorization setting changes.

Exact final local gates: plan 22/22, trace 396, WEB013 169/169, typecheck,
migration safety and source-only Worker dry-run; foundation/backend 832/832,
expanded Helix 284/284, additional OAuth/ownership/transport/contracts 52/52,
actual bundled Workerd/D1 21/21, real Chromium 172/172 and additional
managed-admin subset 5/5, zero failures or skips. Preceding #33 live proof:
GitHub 255008648dd9b3f7c9c81e96f52d87642c464fdf, Cloudflare build
c30c7160-b9f6-4aca-b13e-ca57b202fbc1 success, deployment
5c3f1064-12a6-484d-b104-29126d9bdf16, version
d98049c7-8af8-484e-85f2-ce2a879cc6c6 at 100%; exact public assets and
health verified, production D1 883 reads / zero writes, mutation flag
absent. No real video was deleted and no account settings were changed.
