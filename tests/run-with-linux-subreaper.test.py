from __future__ import annotations

import os
import importlib.util
import json
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path
import shlex


ROOT = Path(__file__).resolve().parents[1]
RUNNER = ROOT / "scripts" / "run-with-linux-subreaper.py"
SHARD_RUNNER = ROOT / "scripts" / "run-editor-layout-shard.py"
SPLIT_SHARD_RUNNER = ROOT / ".github" / "workflows" / "scripts" / "run-editor-layout-shard-part.py"


class BrowserSuiteRunnerTest(unittest.TestCase):
    def test_editor_layout_manifest_only_names_existing_tests_and_keeps_motion_lifecycle_coverage(self):
        package = json.loads((ROOT / "package.json").read_text())
        command = shlex.split(package["scripts"]["test:editor:layout"])
        browser_files = [Path(item) for item in command if item.startswith("tests/browser/") and item.endswith(".test.js")]
        self.assertGreater(len(browser_files), 0)
        self.assertEqual(len(browser_files), len(set(browser_files)), "layout manifest must not repeat browser suites")
        missing = [str(path) for path in browser_files if not (ROOT / path).is_file()]
        self.assertEqual(missing, [], "every layout manifest entry must resolve to a checked-in browser test")
        self.assertIn(Path("tests/browser/editor-motion.test.js"), browser_files)
        self.assertIn(Path("tests/browser/editor-page-interactions.test.js"), browser_files)
        interactions = (ROOT / "tests/browser/editor-page-interactions.test.js").read_text()
        self.assertIn("EDT-040 motion save as draft, preview safely, and publish separately", interactions)

    def test_editor_layout_shards_cover_package_manifests_exactly_once(self):
        spec = importlib.util.spec_from_file_location("editor_layout_shards", SHARD_RUNNER)
        runner = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(runner)

        shards = runner.load_and_validate_shards()
        self.assertEqual(set(shards), {"0", "1", "2", "3"})
        layout_counts = [len(shard["layout"]) for shard in shards.values()]
        package = json.loads((ROOT / "package.json").read_text())
        expected_layout = runner.browser_test_paths(package["scripts"]["test:editor:layout"].split("&&", 1)[0])
        self.assertEqual(sum(layout_counts), len(expected_layout) - 1, "every ordinary layout suite remains assigned once")
        self.assertLessEqual(max(layout_counts) - min(layout_counts), 3, "historically weighted layout suites remain balanced by file count")
        self.assertEqual(sum(len(shard["preview"]) for shard in shards.values()), 2)
        self.assertTrue(all(runner.PARTIAL_TYPES_TEST not in shard["layout"] for shard in shards.values()))

        for shard_id in shards:
            result = subprocess.run(
                [sys.executable, str(SHARD_RUNNER), "--shard", shard_id, "--dry-run"],
                check=False,
                capture_output=True,
                text=True,
                timeout=5,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(f"Editor layout shard {shard_id}/3", result.stdout)
            self.assertIn(f"EDITOR_PARTIAL_TYPE_SHARD={shard_id}", result.stdout)
            self.assertIn(runner.PARTIAL_TYPES_TEST, result.stdout)

    def test_editor_layout_split_shards_cover_every_browser_suite_and_partial_batch_once(self):
        spec = importlib.util.spec_from_file_location("editor_layout_split", SPLIT_SHARD_RUNNER)
        split = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = split
        spec.loader.exec_module(split)
        base_spec = importlib.util.spec_from_file_location("editor_layout_base", SHARD_RUNNER)
        base = importlib.util.module_from_spec(base_spec)
        sys.modules[base_spec.name] = base
        base_spec.loader.exec_module(base)

        shards = base.load_and_validate_shards()
        split.validate_plan(shards)
        self.assertEqual(set(split.SHARD_IDS), {str(index) for index in range(16)})
        layout_counts = [len(split.files_for(shards, shard_id)[1]) for shard_id in split.PLAN]
        isolated_count = sum(len(files) for files in split.ISOLATED_LAYOUT_SHARDS.values())
        self.assertEqual(sum(layout_counts) + isolated_count + len(split.SPLIT_LAYOUT_FILES), sum(len(value["layout"]) for value in shards.values()))
        # A few long files are deliberately moved by hosted-time weight, so
        # the file-count balance is secondary to observed elapsed time.
        self.assertLessEqual(max(layout_counts) - min(layout_counts), 6)
        isolated = {path for paths in split.ISOLATED_LAYOUT_SHARDS.values() for path in paths}
        self.assertEqual(isolated, split.REMOVED_FROM_PLAN - set(split.TRANSFERRED_LAYOUT_FILES) - split.SPLIT_LAYOUT_FILES)
        self.assertTrue(all(path not in split.files_for(shards, shard_id)[1] for shard_id in split.PLAN for path in isolated))
        for shard_id, files in split.ISOLATED_LAYOUT_SHARDS.items():
            self.assertEqual(split.SHARD_IDS[int(shard_id)], shard_id)
            self.assertEqual(len(files), 2 if shard_id == "14" else 1)
        self.assertEqual(set(split.SPLIT_SUITE_SHARDS), {"8", "9", "11", "13"})
        self.assertEqual(set(split.SPLIT_SUITE_SHARDS.values()), {0, 1, 2, 3})
        self.assertEqual(split.SPLIT_LAYOUT_FILES, {
            "tests/browser/editor-inspector-background-image-partial-types.test.js",
            "tests/browser/editor-workspace-appearance.test.js",
        })
        self.assertIn("tests/browser/editor-inspector-lifecycle.test.js", split.ISOLATED_LAYOUT_SHARDS["14"])
        self.assertIn("tests/browser/editor-inspector-breakpoint-lifecycle.test.js", split.ISOLATED_LAYOUT_SHARDS["14"])
        self.assertIn("tests/browser/editor-content-system.test.js", split.ISOLATED_LAYOUT_SHARDS["13"])
        self.assertIn("tests/browser/editor-inspector-opacity-shadow-reset.test.js", split.ISOLATED_LAYOUT_SHARDS["15"])
        self.assertIn("tests/browser/editor-richtext-table-operations.test.js", split.files_for(shards, "1")[1])
        self.assertNotIn("tests/browser/editor-richtext-table-operations.test.js", split.files_for(shards, "6")[1])
        self.assertNotIn("tests/browser/editor-inspector-lifecycle.test.js", split.files_for(shards, "1")[1])
        self.assertNotIn("tests/browser/editor-inspector-lifecycle.test.js", split.files_for(shards, "0")[1])
        self.assertIn("tests/browser/editor-page-interactions.test.js", split.files_for(shards, "10")[1])
        self.assertNotIn("tests/browser/editor-page-interactions.test.js", split.files_for(shards, "3")[1])
        self.assertIn("tests/browser/editor-structured-content.test.js", split.files_for(shards, "11")[1])
        self.assertNotIn("tests/browser/editor-structured-content.test.js", split.files_for(shards, "6")[1])
        self.assertEqual(set(split.PARTIAL_EFFECTS_SHARDS.values()), {"0", "1", "2", "3"})
        self.assertEqual(set(split.PARTIAL_EFFECTS_SHARDS), {"12", "13", "14", "15"})
        self.assertEqual(split.MEDIA_STORAGE_SHARD, "12")
        self.assertEqual(split.MEDIA_STORAGE_TEST, "tests/browser/media-worker-storage.test.mjs")
        self.assertTrue((ROOT / split.MEDIA_STORAGE_TEST).is_file())

        for shard_id in split.SHARD_IDS:
            result = subprocess.run(
                [sys.executable, str(SPLIT_SHARD_RUNNER), "--shard", shard_id, "--dry-run"],
                check=False, capture_output=True, text=True, timeout=5,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn(f"Editor layout shard {shard_id}/15", result.stdout)
            if shard_id in split.PARTIAL_EFFECTS_SHARDS:
                self.assertIn("EDITOR_PARTIAL_EFFECTS_SHARD=" + split.PARTIAL_EFFECTS_SHARDS[shard_id], result.stdout)
                self.assertIn(split.PARTIAL_EFFECTS_TEST, result.stdout)
                if shard_id == split.MEDIA_STORAGE_SHARD:
                    self.assertEqual(result.stdout.count(split.PARTIAL_EFFECTS_TEST), 1)
            if shard_id in split.SPLIT_SUITE_SHARDS:
                self.assertIn(split.BACKGROUND_IMAGE_TEST, result.stdout)
                self.assertIn(split.WORKSPACE_APPEARANCE_TEST, result.stdout)
                suite_part = str(split.SPLIT_SUITE_SHARDS[shard_id])
                self.assertIn("EDITOR_BACKGROUND_IMAGE_TYPE_SHARD_INDEX=" + suite_part, result.stdout)
                self.assertIn("EDITOR_WORKSPACE_TEST_SHARD_INDEX=" + suite_part, result.stdout)

    def test_split_test_files_keeps_node_options_and_each_file(self):
        spec = importlib.util.spec_from_file_location("runner", RUNNER)
        runner = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(runner)

        parsed = runner.split_test_files(
            ["--test-files", "node", "--test", "--test-concurrency=1", "a.test.js", "b.test.js"]
        )
        self.assertEqual(
            parsed,
            (["node", "--test", "--test-concurrency=1"], ["a.test.js", "b.test.js"], []),
        )

    @unittest.skipUnless(sys.platform.startswith("linux"), "Linux child reaping contract")
    def test_runner_reaps_a_chromium_like_orphan_before_returning(self):
        with tempfile.TemporaryDirectory() as temporary:
            child_script = Path(temporary) / "leave-child.py"
            child_script.write_text(
                textwrap.dedent(
                    """
                    import os, sys, time
                    pid = os.fork()
                    if pid == 0:
                        time.sleep(0.12)
                        os._exit(0)
                    print(pid, flush=True)
                    """
                )
            )
            result = subprocess.run(
                [sys.executable, str(RUNNER), sys.executable, str(child_script)],
                check=False,
                capture_output=True,
                text=True,
                timeout=5,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("reaped 1 orphaned test descendant", result.stderr)
            child_pid = int(result.stdout.strip().splitlines()[-1])
            with self.assertRaises(ProcessLookupError):
                os.kill(child_pid, 0)

    def test_file_boundary_continues_after_failure_and_preserves_order(self):
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary)
            fake_node = folder / "fake-node"
            order_file = folder / "order.txt"
            fake_node.write_text(
                "#!/usr/bin/env python3\n"
                "import os, pathlib, sys\n"
                "pathlib.Path(os.environ['ORDER_FILE']).open('a').write(pathlib.Path(sys.argv[-1]).name + '\\n')\n"
                "raise SystemExit(7 if pathlib.Path(sys.argv[-1]).name.startswith('fail') else 0)\n"
            )
            fake_node.chmod(0o755)
            first = folder / "fail-first.test.js"
            second = folder / "pass-second.test.js"
            first.write_text("// fake browser test\n")
            second.write_text("// fake browser test\n")
            environment = dict(os.environ, ORDER_FILE=str(order_file))
            result = subprocess.run(
                [
                    sys.executable,
                    str(RUNNER),
                    "--test-files",
                    str(fake_node),
                    "--test",
                    "--test-concurrency=1",
                    str(first),
                    str(second),
                ],
                check=False,
                capture_output=True,
                text=True,
                env=environment,
                timeout=5,
            )
            self.assertEqual(result.returncode, 7, result.stderr)
            self.assertEqual(order_file.read_text().splitlines(), [first.name, second.name])
            self.assertIn("1/2", result.stdout)
            self.assertIn("2/2", result.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
