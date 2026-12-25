# D-06 / EDT-040 — native dialog entrance and exit motion

Status: SOURCE CANDIDATE / OPEN / NOT CERTIFIED (not released).

The existing native authored dialog now offers a centralized allowlisted motion choice (`none`, `fade`, `rise`) via the no-code Content Inspector. Default/legacy dialogs remain immediate. No arbitrary CSS input or separate JS modal implementation. The actual native `showModal()` top layer and `close()` remain in charge of opening, dismissing, focus trap and restoring focus; no timeouts delay the actual close or link navigation. Browsers supporting native `inert`, discrete `display` and `overlay` CSS transitions and not requesting reduced motion may visually fade/translate the dialog for 180 ms during entry and exit. Closed cosmetic residue is inert, aria-hidden and non-pointer-interactive. Escape and explicit close synchronously dismiss and restore focus; immediate reopening is safe because stale close callbacks ignore an already-open dialog. The regular non-native fallback remains instantaneous. The design Canvas retains the inert preview, while Safe Preview and visitor page exercise the same actual dialog. Malformed historic motion values render static; new typed writes validate the choice. No scope/permission, migration, production data or provider changes.

## Local verification

- Core modal unit tests 5/5, including typed choice, invalid CSS payload rejected, legacy static render, default unchanged and no live Canvas dialog.
- Real Chromium modal authoring + separate Save/Publish + actual native open and close CSS transitions, immediate native closed state, focus returned, inert/pointer/accessible query safety, mobile and reduced-motion behavior: 1/1 PASS. Initial test exposed a temporarily retained visual closed node matching accessibility queries; closed residue now explicitly aria-hidden after focus restoration, with clean reopening. Final focused test passed (9.56s), including actual CSS transitionrun events rather than timing-sensitive capture, closed background hit-testing, native close/focus, no exposed dialog role.
- Backend Save/Publish guard 61/61 including forged dialog motion property denied. Full Editor817/817 and auxiliary gates PASS; initial cache test path was wrong in test only, corrected and final exact cache25/25 PASS. Typecheck and pinned Wrangler dryrun/diff PASS. CSS compact marker yts=b, JS closure63/215, both public/Editor shells. Final cumulative actual isolated two-Creator Worker/D1/R2 combined fixture 3/3 PASS (284.46s), native 218.25s incl independent tenant modal rise/fade authored UI, actual public native close/focus, line/click and fresh button guards; Twitch23.30s, YouTube32.68s.

## Release gate

Dependent on exact preceding #21 closure: rebase verified source changes only, preserve existing evidence and plan <64000 bytes, actual full CI and current CF 100% rollout, live hashes, D1 SELECT pre/post only. D-06 remains OPEN/NOT CERTIFIED.

## Combined release gates (#19–22)
- One cumulative coherent runtime after prior exact #18 closure `a683375d3430e301263e21c5c1c76aab56da64ef`: line reveal, native click feedback, immediate typed palette button/link, native dialog motion. All four source evidence files retained; 77 affected runtime/test source files byte-identical across rebase. No intermediate deployment falsely counted as a separate success.
- Local cumulative Editor817/817 and auxiliary gates, native modal1/1, targeted prior palette/Page Action/motion31/31, link-focused1/1, modal core5/5, cache25/25, backend61/61, final combined actual Creator3/3. Plan22/22 (63956 bytes), mapping396/396, migration safety, typecheck, pinned Wrangler dryrun/diff PASS.
- Production preflight SELECT pages45/published40/media47/font1/0079marker1/submissions0, rows_read185, rows_written0, changes0. Exact hosted CI and live rollout pending; no production writes.
