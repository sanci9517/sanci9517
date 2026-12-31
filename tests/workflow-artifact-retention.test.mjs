import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getElementCapability } from "../public/editor-v2/core/capability-matrix.js";
import { NODE_TYPES } from "../public/editor-v2/core/schema.js";
import { EDITOR_PARTIAL_TYPE_SHARD_COUNT, editorPartialTypesForShard } from "./helpers/editor-partial-type-shards.mjs";

const editorWorkflow = readFileSync(new URL("../.github/workflows/editor-core-test.yml", import.meta.url), "utf8");
const planAuditWorkflow = readFileSync(new URL("../.github/workflows/active-plan-audit.yml", import.meta.url), "utf8");

test("Editor screenshots are retained only to diagnose a failed check", () => {
  const uploadStep = editorWorkflow.match(/      - name: Upload Editor layout screenshots([\s\S]*?)(?=\n      - name: |$)/)?.[1];

  assert.ok(uploadStep, "the Editor diagnostic screenshot upload remains explicit");
  assert.ok(editorWorkflow.indexOf("- name: Run Brand Kit storage and access regression") < editorWorkflow.indexOf("- name: Upload Editor layout screenshots"),
    "the Editor Core diagnostic upload runs after its final core check");
  assert.match(uploadStep, /\n        if: failure\(\)/, "successful CI runs must not store screenshots");
  assert.match(uploadStep, /retention-days: 7/, "diagnostic screenshots use the shortest supported retention window");
  assert.doesNotMatch(uploadStep, /\.apk|\.aab|\.aar|node_modules|dist\//i, "generated build output is never uploaded");
});

test("Editor layout browser coverage runs in sixteen coverage-checked parallel shards", () => {
  const matrixJob = editorWorkflow.match(/  editor-layout:\n([\s\S]*?)(?=\n  [a-z0-9_-]+:\n|$)/)?.[1];

  assert.ok(matrixJob, "the layout regressions have a dedicated matrix job");
  assert.match(matrixJob, /matrix:\n\s+shard: \[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15\]/, "all sixteen balanced shards run concurrently");
  assert.match(matrixJob, /fail-fast: false/, "a failing shard does not cancel diagnostics from other shards");
  assert.match(matrixJob, /run-editor-layout-shard-part\.py --shard \$\{\{ matrix\.shard \}\}/);

  const uploadStep = matrixJob.match(/      - name: Upload Editor layout screenshots([\s\S]*?)(?=\n      - name: |$)/)?.[1];
  assert.ok(uploadStep, "each matrix runner can upload its failure diagnostics");
  assert.match(uploadStep, /if: failure\(\)/);
  assert.match(uploadStep, /name: editor-layout-screenshots-shard-\$\{\{ matrix\.shard \}\}/);
  assert.match(uploadStep, /retention-days: 7/);
  assert.doesNotMatch(matrixJob, /Test native and provider interaction states with isolated Creator accounts/,
    "the long independent Creator suite no longer serializes behind a layout shard");
});

test("the isolated Creator interaction suite runs in its own bounded parallel job", () => {
  const job = editorWorkflow.match(/  creator-interaction-regressions:\n([\s\S]*?)(?=\n  [a-z0-9_-]+:\n|$)/)?.[1];

  assert.ok(job, "the isolated Creator browser suite has an independent runner");
  assert.match(job, /timeout-minutes: 25/);
  assert.match(job, /- name: Test native and provider interaction states with isolated Creator accounts/);
  assert.match(job, /timeout-minutes: 18/);
  assert.match(job, /tests\/browser\/creator-native-interaction-states\.test\.mjs/);
  assert.match(job, /tests\/browser\/rive-vector-runtime\.test\.mjs/);
  assert.match(job, /tests\/browser\/preview-performance-runtime\.test\.js/);
  assert.match(job, /if: failure\(\)/);
  assert.match(job, /name: creator-interaction-screenshots/);
  assert.match(job, /retention-days: 7/);
});

test("the exhaustive PARTIAL Inspector matrix partitions every eligible type exactly once", () => {
  const allTypes = Object.values(NODE_TYPES).filter(type => type !== NODE_TYPES.ROOT && getElementCapability(type).status === "PARTIAL");
  const shards = Array.from({ length: EDITOR_PARTIAL_TYPE_SHARD_COUNT }, (_, index) => editorPartialTypesForShard(allTypes, index));
  const covered = shards.flat();

  assert.deepEqual([...covered].sort(), [...allTypes].sort(), "all eligible types remain in the browser matrix");
  assert.equal(new Set(covered).size, allTypes.length, "no eligible type is omitted or repeated");
  assert.ok(Math.max(...shards.map(shard => shard.length)) - Math.min(...shards.map(shard => shard.length)) <= 1,
    "type counts remain balanced across the eight runners");
  assert.throws(() => editorPartialTypesForShard(allTypes, EDITOR_PARTIAL_TYPE_SHARD_COUNT), RangeError);
});

test("Editor CI caches npm packages and the lockfile-matched Playwright Chromium", () => {
  for (const jobName of ["editor-core", "editor-layout", "creator-interaction-regressions"]) {
    const job = editorWorkflow.match(new RegExp(`  ${jobName}:\\n([\\s\\S]*?)(?=\\n  [a-z0-9_-]+:\\n|$)`))?.[1];
    assert.ok(job, `${jobName} remains a workflow job`);

    const setupNode = job.match(/      - name: Setup Node\.js([\s\S]*?)(?=\n      - name: |$)/)?.[1];
    assert.ok(setupNode, `${jobName} configures Node.js`);
    assert.match(setupNode, /cache: npm/);
    assert.match(setupNode, /cache-dependency-path: package-lock\.json/);

    const browserCache = job.match(/      - name: Cache Playwright Chromium([\s\S]*?)(?=\n      - name: |$)/)?.[1];
    const browserInstall = job.indexOf("- name: Install Chromium for browser regressions");
    assert.ok(browserCache, `${jobName} caches Playwright's browser`);
    assert.match(browserCache, /uses: actions\/cache@v4/);
    assert.match(browserCache, /path: ~\/\.cache\/ms-playwright/);
    assert.match(browserCache, /hashFiles\('package-lock\.json'\)/, "browser cache follows the pinned browser dependency version");
    assert.ok(job.indexOf("- name: Cache Playwright Chromium") < browserInstall, "browser cache restores before install");
  }
});

test("Editor Core installs Playwright Chromium before integrations run browser regressions", () => {
  const chromiumInstall = editorWorkflow.indexOf("- name: Install Chromium for browser regressions");
  const integrations = editorWorkflow.indexOf("- name: Run Forms schema and route regressions");

  assert.notEqual(chromiumInstall, -1, "the workflow explicitly installs its Playwright browser");
  assert.notEqual(integrations, -1, "the workflow runs the integration regressions");
  assert.ok(chromiumInstall < integrations, "the Twitch/Admin browser tests must not start before Chromium is installed");
});

test("active-plan audit retains only its small text artifact for thirty days", () => {
  const uploadStep = planAuditWorkflow.match(/      - uses: actions\/upload-artifact@v4([\s\S]*?)(?=\n      - |$)/)?.[1];

  assert.ok(uploadStep, "the plan audit has one explicit artifact upload");
  assert.match(uploadStep, /name: canonical-active-point-source/);
  assert.match(uploadStep, /path: active-plan-audit\.txt/);
  assert.match(uploadStep, /retention-days: 30/);
  assert.doesNotMatch(uploadStep, /\.apk|\.aab|\.aar|node_modules|dist\//i, "plan evidence never contains build output");
});

test("native Firefox/WebKit acceptance is independently bounded and uses the exact official lockfile image", () => {
  const job = editorWorkflow.match(/  editor-motion-native:\n([\s\S]*?)(?=\n  [a-z0-9_-]+:\n|$)/)?.[1];
  assert.ok(job, "native acceptance remains an independent required workflow job");
  const version = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8")).packages["node_modules/playwright"].version;
  assert.ok(job.includes("mcr.microsoft.com/playwright:v"+version+"-noble@sha256:"));
  assert.match(job,/timeout-minutes: 20/);
  assert.match(job,/PLAYWRIGHT_BROWSERS_PATH: \/ms-playwright/);
  assert.match(job,/Verify lockfile-matched preinstalled Firefox and WebKit/);
  assert.equal((job.match(/export HOME=\/root/g)||[]).length,2,"smoke and actual browser tests use the container-owned HOME");
  for(const engine of ["firefox","webkit"]) {
    assert.ok(job.includes("MOTION_TEST_BROWSER="+engine+" node --test --test-concurrency=1 tests/browser/editor-sticky-motion-release.test.js tests/browser/lottie-vector-runtime.test.js tests/browser/rive-vector-runtime.test.mjs"));
    assert.ok(job.includes("MOTION_TEST_BROWSER="+engine+' node --test --test-name-pattern="causal native chain" tests/browser/editor-native-motion-budget.test.js'));
    assert.ok(job.includes("MOTION_TEST_BROWSER="+engine+' node --test --test-name-pattern="native perspective tilt|native hover feedback|native decorative filter|native gradient drift|native color pulse|native animation pivot|native horizontal progress" tests/browser/editor-native-motion-budget.test.js'));
  }
  assert.doesNotMatch(job,/continue-on-error|install --with-deps|if: matrix\.shard/);
});
