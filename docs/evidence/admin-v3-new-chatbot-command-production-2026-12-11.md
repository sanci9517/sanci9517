# Chatbot v3 – Új parancs

- Runtime 7f332e37c4b3edb7d7fdd09baf7ed6d98003c433. Build `722571c7-f080-4d35-94c8-a854733fb9f3`: success, `npm run deploy:safe`; deployment `411683bd-dc4f-4b69-8171-5d711124ebcd`, Worker `409bc875-1dbe-44f5-b968-a2d4cbb887db`, 100%.
- Read-only D1 preflight zero writes; Wrangler dry run and migration gate passed. No backend, schema, public content or Visual Editor source change.
- Live SHA-256 matched `admin-chatbot.js?v=36` and `admin-chatbot.css?v=21`. Anonymous Admin 302; direct backing HTML 410; health 200.
- Authenticated SANCI browser: opened + Új parancs, entered a temporary name and text, got the expected server-side simulated reply while the modal remained centered, and closed it without saving or sending anything. The ready tab displays a blank form.
- 18 focused Chromium browser tests, including the real local draft compiler and synthetic evaluator, duplicate rejection, 320/390/1366 px modal layout, save/reload and focus restoration; 26 command/access contracts, 17 plan checks and 396 source mappings passed. Draft saves tested with isolated data, not saved to the owner's configuration.
- Scope is the routed SANCI first-workspace Chatbot. Other creation modals and secondary workspace parity remain open.
