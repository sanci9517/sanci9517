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

# Hosted timings showed four unusually long layout groups. Keep each isolated
# so its runtime cannot stack behind another slow suite, and balance the other
# files across the eight jobs that each also execute one PARTIAL type batch.
PLAN = {
    "0": ("0", 0, 0), "1": ("0", 1, 4),
    "2": ("1", 0, 1), "3": ("1", 1, 5),
    "4": ("2", 0, 2), "5": ("2", 1, 6),
    "6": ("3", 0, 3), "7": ("3", 1, 7),
}
ISOLATED_LAYOUT_SHARDS = {
    "8": ("tests/browser/editor-inspector-visual-effects-partial-types.test.js",),
    "9": ("tests/browser/editor-inspector-background-image-partial-types.test.js",),
    "10": ("tests/browser/editor-workspace-appearance.test.js",),
    "11": (
        "tests/browser/editor-inspector-opacity-shadow-reset.test.js",
        "tests/browser/editor-content-system.test.js",
        "tests/browser/editor-inspector-breakpoint-lifecycle.test.js",
    ),
}
TRANSFERRED_LAYOUT_FILES = {
    # This hosted test took 206s in shard 0; move it to one of the lightest
    # existing jobs without adding a runner or changing suite coverage.
    "tests/browser/editor-inspector-lifecycle.test.js": "1",
    "tests/browser/editor-page-interactions.test.js": "3",
    # Hosted timing put this suite at 95s in shard 4; move it to shard 7.
    "tests/browser/editor-structured-content.test.js": "7",
}
PARTIAL_EFFECTS_TEST = "tests/browser/editor-inspector-visual-effects-partial-types.test.js"
# Split the exhaustive visual-effects lifecycle test across existing runners.
# Every declared PARTIAL type still executes once, with the same assertions.
PARTIAL_EFFECTS_SHARDS = {"0": "0", "1": "1", "6": "2", "8": "3"}
SHARD_IDS = tuple([*PLAN, *ISOLATED_LAYOUT_SHARDS])
REMOVED_FROM_PLAN = {
    *(path for paths in ISOLATED_LAYOUT_SHARDS.values() for path in paths),
    *TRANSFERRED_LAYOUT_FILES,
}


def files_for(shards: dict[str, dict[str, list[str]]], shard_id: str) -> tuple[str, list[str], list[str], int | None]:
    base_id, part, partial_index = PLAN[shard_id]
    group = shards[base_id]
    split_at = (len(group["layout"]) + 1) // 2
    source = group["layout"][:split_at] if part == 0 else group["layout"][split_at:]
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
    actual_layout = [*layout, *(path for paths in ISOLATED_LAYOUT_SHARDS.values() for path in paths)]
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
    if PARTIAL_EFFECTS_TEST not in ISOLATED_LAYOUT_SHARDS.get("8", ()):
        raise ValueError("split visual-effects plan must retain the exhaustive suite in coverage accounting")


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
        print(f"Editor layout shard {args.shard}/11: {len(files)} isolated long-running suite(s)", flush=True)
        return runner.invoke_subreaper(files, dry_run=args.dry_run)

    if args.shard in ISOLATED_LAYOUT_SHARDS:
        print(f"Editor layout shard {args.shard}/11: distributed visual-effects PARTIAL batch={PARTIAL_EFFECTS_SHARDS[args.shard]}", flush=True)
        return runner.invoke_subreaper(
            [PARTIAL_EFFECTS_TEST], dry_run=args.dry_run,
            env_overrides={"EDITOR_PARTIAL_EFFECTS_SHARD": PARTIAL_EFFECTS_SHARDS[args.shard]},
        )

    base_id, layout, preview, partial_index = files_for(shards, args.shard)
    print(
        f"Editor layout shard {args.shard}/11: {len(layout)} layout files, "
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
    return runner.invoke_subreaper(preview, with_loader=True, dry_run=args.dry_run)


if __name__ == "__main__":
    raise SystemExit(main())
