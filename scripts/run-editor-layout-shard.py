#!/usr/bin/env python3
"""Run one coverage-checked Editor browser-test shard under Linux subreaping."""

from __future__ import annotations

import argparse
import json
import os
import shlex
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SHARDS_FILE = ROOT / "scripts" / "editor-layout-shards.json"
SUBREAPER = ROOT / "scripts" / "run-with-linux-subreaper.py"
NODE_LOADER = "./tests/ts-extension-loader.mjs"
PARTIAL_TYPES_TEST = "tests/browser/editor-inspector-partial-types.test.js"


def browser_test_paths(script: str) -> list[str]:
    return [
        value
        for value in shlex.split(script)
        if value.startswith("tests/browser/")
        and value.endswith((".test.js", ".test.mjs"))
    ]


def load_and_validate_shards() -> dict[str, dict[str, list[str]]]:
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    scripts = package["scripts"]
    expected_layout = browser_test_paths(scripts["test:editor:layout"].split("&&", 1)[0])
    expected_preview = browser_test_paths(scripts["test:editor:preview-browser"])
    if expected_layout.count(PARTIAL_TYPES_TEST) != 1:
        raise ValueError(f"Editor PARTIAL type browser test must appear exactly once in the package manifest: {PARTIAL_TYPES_TEST}")
    shards = json.loads(SHARDS_FILE.read_text(encoding="utf-8"))
    expected_keys = {"0", "1", "2", "3"}
    if set(shards) != expected_keys:
        raise ValueError(f"Editor layout shards must be exactly {sorted(expected_keys)}")

    all_files: list[str] = []
    for shard_id in sorted(shards):
        shard = shards[shard_id]
        if set(shard) != {"layout", "preview"}:
            raise ValueError(f"Shard {shard_id} must declare layout and preview files")
        for key in ("layout", "preview"):
            files = shard[key]
            if not isinstance(files, list) or not all(isinstance(item, str) for item in files):
                raise ValueError(f"Shard {shard_id} {key} files must be a string array")
            if key == "layout" and any(not item.endswith(".test.js") for item in files):
                raise ValueError(f"Shard {shard_id} layout files must use .test.js for subreaper isolation")
            if key == "preview" and any(not item.endswith(".test.js") for item in files):
                raise ValueError(f"Shard {shard_id} preview files must use .test.js for subreaper isolation")
            missing = [item for item in files if not (ROOT / item).is_file()]
            if missing:
                raise ValueError(f"Shard {shard_id} contains missing test files: {missing}")
            all_files.extend(files)

    if PARTIAL_TYPES_TEST in all_files:
        raise ValueError("The exhaustive PARTIAL type browser test is dispatched separately by the coverage-checked split matrix")
    if len(all_files) != len(set(all_files)):
        raise ValueError("Editor layout shard manifest contains duplicate test files")
    expected = [item for item in expected_layout if item != PARTIAL_TYPES_TEST] + expected_preview
    if len(expected) != len(set(expected)):
        raise ValueError("The package browser-test manifests contain duplicate test files")
    if set(all_files) != set(expected):
        missing = sorted(set(expected) - set(all_files))
        extra = sorted(set(all_files) - set(expected))
        raise ValueError(f"Editor layout shard coverage mismatch; missing={missing}, extra={extra}")
    return shards


def invoke_subreaper(
    files: list[str], *, with_loader: bool = False, dry_run: bool = False,
    env_overrides: dict[str, str] | None = None,
) -> int:
    if not files:
        return 0
    command = [sys.executable, str(SUBREAPER), "--test-files", "node"]
    if with_loader:
        command.extend(["--experimental-loader", NODE_LOADER])
    command.extend(["--test", "--test-concurrency=1", *files])
    if dry_run:
        prefix = " ".join(f"{key}={shlex.quote(value)}" for key, value in (env_overrides or {}).items())
        print(f"{prefix} {shlex.join(command)}".strip())
        return 0
    environment = {**os.environ, **(env_overrides or {})}
    return subprocess.run(command, cwd=ROOT, env=environment, check=False).returncode


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shard", choices=("0", "1", "2", "3"), required=True)
    parser.add_argument("--dry-run", action="store_true", help="print commands without starting tests")
    args = parser.parse_args()
    try:
        shards = load_and_validate_shards()
    except (OSError, KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
        print(f"Editor layout shard configuration is invalid: {error}", file=sys.stderr)
        return 2

    shard = shards[args.shard]
    layout_files = shard["layout"]
    preview_files = shard["preview"]
    print(
        f"Editor layout shard {args.shard}/3: "
        f"{len(layout_files)} Editor files + 1 balanced PARTIAL-type batch + {len(preview_files)} preview files",
        flush=True,
    )
    result = invoke_subreaper(layout_files, dry_run=args.dry_run)
    if result != 0:
        return result
    result = invoke_subreaper([PARTIAL_TYPES_TEST], dry_run=args.dry_run,
                              env_overrides={"EDITOR_PARTIAL_TYPE_SHARD": args.shard})
    if result != 0:
        return result
    return invoke_subreaper(preview_files, with_loader=True, dry_run=args.dry_run)


if __name__ == "__main__":
    raise SystemExit(main())
