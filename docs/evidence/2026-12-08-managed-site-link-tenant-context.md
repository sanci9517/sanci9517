# INT-011 — tenant-specific managed chatbot site link

2026-12-08, `v2/foundation`, baseline `5a43b617f4cb64a6754ae74f198d65a8fcd61bfe`. Implemented the managed command `{{site.url}}` context for every tenant rather than assuming the central EventSub ingress hostname is the creator's public site.

- Resolve only the exact creator's active and verified D1 domain rows, intersected with currently deployed hostname-to-site bindings. Prefer its own verified callback hostname where applicable; otherwise choose the stable alphabetically first eligible hostname (32-domain bounded result, overflow fails closed). Do not use another tenant's webhook hostname as a public link.
- Recheck that exact selected link before the single Twitch chat provider effect, including domain removal or binding reassignment after webhook ACK. The final atomic receipt claim checks the same D1 hostname ownership and verification; the deployed binding is checked synchronously again before sending. Do not fetch a user-provided URL or introduce another provider request.
- Preserve the existing private-bot context path. No migration or external service.

Verification: `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/twitch-managed-bot-command-runtime.test.mjs`: 36/36 PASS. The independently populated two-tenant fixture uses one callback and bot, colliding message/delivery/command identifiers, different verified domains and channels; each actual projected send contains only its own domain and broadcaster. Binding drift cancels the pending send, absent eligible domain prevents admission, and archive prevents the subsequent send. Existing same-site revoked-domain and post-ACK status-drift cases remain passing. Provider operations in the test are simulated.

Overall INT-011 and live two-creator OAuth/production acceptance remain OPEN. Integrated release verification is recorded separately.
