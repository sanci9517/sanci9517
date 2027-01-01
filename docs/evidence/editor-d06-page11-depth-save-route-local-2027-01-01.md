# PAGE-11 Page Model depth Save boundary — local route regression

**Base:** `1254f0dde868dac743a3803459c703b12726c7ea` (`v2/foundation`, read-only isolated worktree)

The focused test `draft Save and Create enforce the Page Model depth boundary without partial writes` exercises the production route handlers against the repository's in-memory SQLite fixture. It accepts a draft at the supported depth 128, confirms draft Save leaves the public response unchanged, then rejects the 129th nested node on draft Save (`400`), Publish (`409`) and Create (`400`). The complete fixture-state snapshot and public response remain equal after the rejected requests.

**Result:** targeted Node test 1/1 PASS; `git diff --check` PASS. The first targeted invocation could not load because this fresh worktree had no `entities` dependency; reusing the already-present local dependency tree allowed the test to run, with no package or lockfile change. One initial assertion exposed that the generated “at limit” fixture was actually depth 129; the fixture was corrected and the final run passed.

**Limits:** synthetic in-memory SQLite route coverage only. No deployed Worker, production D1, owner Save, or live public page was touched. PAGE-11 and D-06 remain BLOCKED / OPEN / NOT CERTIFIED. No runtime change or release was made; cost $0.
