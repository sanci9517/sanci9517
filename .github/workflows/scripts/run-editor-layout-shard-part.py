#!/usr/bin/env python3
"""Split slow Editor layout and PARTIAL Inspector coverage with exact accounting."""

from __future__ import annotations

import argparse
import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
RUNNER_PATH = ROOT / "scripts" / "run-editor-layout-shard.py"
spec = importlib.util.spec_from_file_location("editor_layout_shards", RUNNER_PATH)
if spec is None or spec.loader is None:
    raise RuntimeError(f"cannot load Editor shard contract: {RUNNER_PATH}")
runner = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = runner
spec.loader.exec_module(runner)

# Hosted timings showed four unusually long layout groups. Balance them over
# three existing-file slices per base group. The first eight slices each also
# execute one PARTIAL type batch; remaining runners take isolated suites.
PLAN = {
    "0": ("0", 0, 0), "1": ("0", 1, 1), "2": ("0", 2, 2),
    "3": ("1", 0, 3), "4": ("1", 1, 4), "5": ("1", 2, 5),
    "6": ("2", 0, 6), "7": ("2", 1, 7), "8": ("2", 2, None),
    "9": ("3", 0, None), "10": ("3", 1, None), "11": ("3", 2, None),
}
ISOLATED_LAYOUT_SHARDS = {
    "12": ("tests/browser/editor-inspector-visual-effects-partial-types.test.js",),
    "13": ("tests/browser/editor-content-system.test.js",),
    "14": (
        "tests/browser/editor-inspector-lifecycle.test.js",
        "tests/browser/editor-inspector-breakpoint-lifecycle.test.js",
    ),
    "15": ("tests/browser/editor-inspector-opacity-shadow-reset.test.js",),
}
BACKGROUND_IMAGE_TEST = "tests/browser/editor-inspector-background-image-partial-types.test.js"
WORKSPACE_APPEARANCE_TEST = "tests/browser/editor-workspace-appearance.test.js"
SPLIT_LAYOUT_FILES = {BACKGROUND_IMAGE_TEST, WORKSPACE_APPEARANCE_TEST}
SPLIT_SUITE_SHARDS = {"8": 0, "9": 1, "11": 2, "13": 3}
TRANSFERRED_LAYOUT_FILES = {
    # This hosted test is about 206s; place it on a light slice, not shard 3.
    "tests/browser/editor-page-interactions.test.js": "10",
    # Hosted timing put this suite at 95s in shard 6; move it to a light slice.
    "tests/browser/editor-structured-content.test.js": "11",
    # Keep a heavy rich-text browser suite off the longest layout slice.
    "tests/browser/editor-richtext-table-operations.test.js": "1",
}
PARTIAL_EFFECTS_TEST = "tests/browser/editor-inspector-visual-effects-partial-types.test.js"
# Split the exhaustive visual-effects lifecycle test across existing runners.
# Every declared PARTIAL type still executes once, with the same assertions.
PARTIAL_EFFECTS_SHARDS = {"12": "0", "13": "1", "14": "2", "15": "3"}
MEDIA_STORAGE_TEST = "tests/browser/media-worker-storage.test.mjs"
MEDIA_STORAGE_SHARD = "12"
SHARD_IDS = tuple(str(index) for index in range(16))
REMOVED_FROM_PLAN = {
    *(path for paths in ISOLATED_LAYOUT_SHARDS.values() for path in paths),
    *TRANSFERRED_LAYOUT_FILES,
    *SPLIT_LAYOUT_FILES,
}


def files_for(shards: dict[str, dict[str, list[str]]], shard_id: str) -> tuple[str, list[str], list[str], int | None]:
    base_id, part, partial_index = PLAN[shard_id]
    group = shards[base_id]
    start = len(group["layout"]) * part // 3
    end = len(group["layout"]) * (part + 1) // 3
    source = group["layout"][start:end]
    layout = [path for path in source if path not in REMOVED_FROM_PLAN]
    layout.extend(path for path, target in TRANSFERRED_LAYOUT_FILES.items() if target == shard_id)
    preview = group["preview"] if part == 0 else []
    return base_id, layout, preview, partial_index


def validate_plan(shards: dict[str, dict[str, list[str]]]) -> None:
    layout: list[str] = []
    preview: list[str] = []
    partial_groups: list[int] = []
    for shard_id in PLAN:
        _, current_layout, current_preview, partial_index = files_for(shards, shard_id)
        layout.extend(current_layout)
        preview.extend(current_preview)
        if partial_index is not None:
            partial_groups.append(partial_index)
    expected_layout = [path for group in shards.values() for path in group["layout"]]
    actual_layout = [
        *layout,
        *(path for paths in ISOLATED_LAYOUT_SHARDS.values() for path in paths),
        *SPLIT_LAYOUT_FILES,
    ]
    expected_preview = [path for group in shards.values() for path in group["preview"]]
    if len(actual_layout) != len(set(actual_layout)) or set(actual_layout) != set(expected_layout):
        raise ValueError("split Editor layout plan must cover every original layout file exactly once")
    if len(preview) != len(set(preview)) or set(preview) != set(expected_preview):
        raise ValueError("split Editor layout plan must cover every preview file exactly once")
    expected_partial_groups = list(range(8))
    if sorted(partial_groups) != expected_partial_groups:
        raise ValueError("split Editor layout plan must run all eight PARTIAL type batches exactly once")
    if set(PARTIAL_EFFECTS_SHARDS.values()) != {"0", "1", "2", "3"}:
        raise ValueError("split visual-effects plan must run all four PARTIAL type batches exactly once")
    if PARTIAL_EFFECTS_TEST not in ISOLATED_LAYOUT_SHARDS.get(MEDIA_STORAGE_SHARD, ()):
        raise ValueError("split visual-effects plan must retain the exhaustive suite in coverage accounting")
    if MEDIA_STORAGE_SHARD not in PARTIAL_EFFECTS_SHARDS or not (ROOT / MEDIA_STORAGE_TEST).is_file():
        raise ValueError("isolated Worker media storage suite must be assigned to an existing visual-effects shard")


def run_split_suites(shard_id: str, dry_run: bool) -> int:
    suite_part = SPLIT_SUITE_SHARDS[shard_id]
    result = runner.invoke_subreaper(
        [BACKGROUND_IMAGE_TEST], dry_run=dry_run,
        env_overrides={
            "EDITOR_BACKGROUND_IMAGE_TYPE_SHARD_INDEX": str(suite_part),
            "EDITOR_BACKGROUND_IMAGE_TYPE_SHARD_COUNT": str(len(SPLIT_SUITE_SHARDS)),
        },
    )
    if result != 0:
        return result
    return runner.invoke_subreaper(
        [WORKSPACE_APPEARANCE_TEST], dry_run=dry_run,
        env_overrides={
            "EDITOR_WORKSPACE_TEST_SHARD_INDEX": str(suite_part),
            "EDITOR_WORKSPACE_TEST_SHARD_COUNT": str(len(SPLIT_SUITE_SHARDS)),
        },
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shard", choices=SHARD_IDS, required=True)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    try:
        shards = runner.load_and_validate_shards()
        validate_plan(shards)
    except (OSError, KeyError, TypeError, ValueError) as error:
        print(f"Editor layout split plan is invalid: {error}", file=sys.stderr)
        return 2

    if args.shard in ISOLATED_LAYOUT_SHARDS and args.shard not in PARTIAL_EFFECTS_SHARDS:
        files = list(ISOLATED_LAYOUT_SHARDS[args.shard])
        print(f"Editor layout shard {args.shard}/15: {len(files)} isolated long-running suite(s)", flush=True)
        return runner.invoke_subreaper(files, dry_run=args.dry_run)

    if args.shard in PARTIAL_EFFECTS_SHARDS and args.shard not in PLAN:
        print(f"Editor layout shard {args.shard}/15: distributed visual-effects PARTIAL batch={PARTIAL_EFFECTS_SHARDS[args.shard]}", flush=True)
        result = runner.invoke_subreaper(
            [PARTIAL_EFFECTS_TEST], dry_run=args.dry_run,
            env_overrides={"EDITOR_PARTIAL_EFFECTS_SHARD": PARTIAL_EFFECTS_SHARDS[args.shard]},
        )
        if result != 0:
            return result
        if args.shard == MEDIA_STORAGE_SHARD:
            return result
        if args.shard in SPLIT_SUITE_SHARDS:
            result = run_split_suites(args.shard, args.dry_run)
            if result != 0:
                return result
        if args.shard not in ISOLATED_LAYOUT_SHARDS:
            return result
        return runner.invoke_subreaper(list(ISOLATED_LAYOUT_SHARDS[args.shard]), dry_run=args.dry_run)

    base_id, layout, preview, partial_index = files_for(shards, args.shard)
    print(
        f"Editor layout shard {args.shard}/15: {len(layout)} layout files, "
        f"{len(preview)} preview files, PARTIAL batch={partial_index if partial_index is not None else 'no'}",
        flush=True,
    )
    result = runner.invoke_subreaper(layout, dry_run=args.dry_run)
    if result != 0:
        return result
    if args.shard in PARTIAL_EFFECTS_SHARDS:
        result = runner.invoke_subreaper(
            [PARTIAL_EFFECTS_TEST], dry_run=args.dry_run,
            env_overrides={"EDITOR_PARTIAL_EFFECTS_SHARD": PARTIAL_EFFECTS_SHARDS[args.shard]},
        )
        if result != 0:
            return result
    if partial_index is not None:
        result = runner.invoke_subreaper(
            [runner.PARTIAL_TYPES_TEST], dry_run=args.dry_run,
            env_overrides={"EDITOR_PARTIAL_TYPE_SHARD": str(partial_index)},
        )
        if result != 0:
            return result
    result = runner.invoke_subreaper(preview, with_loader=True, dry_run=args.dry_run)
    if result != 0 or args.shard not in SPLIT_SUITE_SHARDS:
        return result

    return run_split_suites(args.shard, args.dry_run)


if __name__ == "__main__":
    raise SystemExit(main())
