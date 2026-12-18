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

# Recent hosted timings showed severe head/tail skew inside every test group:
# several first-half browser suites took 2.5–7 minutes each while their paired
# shards finished in 1–3 minutes. Move those measured outliers to the paired
# shard and run all eight PARTIAL type batches alongside one layout shard.
PLAN = {
    "0": ("0", 0, 0), "1": ("0", 1, 4),
    "2": ("1", 0, 1), "3": ("1", 1, 5),
    "4": ("2", 0, 2), "5": ("2", 1, 6),
    "6": ("3", 0, 3), "7": ("3", 1, 7),
}
SHARD_IDS = tuple(PLAN)
HEAVY_LAYOUT_FILES = {
    "0": frozenset({"tests/browser/editor-inspector-visual-effects-partial-types.test.js"}),
    "1": frozenset({"tests/browser/editor-inspector-background-image-partial-types.test.js"}),
    "2": frozenset({"tests/browser/editor-workspace-appearance.test.js"}),
    "3": frozenset({
        "tests/browser/editor-inspector-lifecycle.test.js",
        "tests/browser/editor-page-interactions.test.js",
    }),
}


def files_for(shards: dict[str, dict[str, list[str]]], shard_id: str) -> tuple[str, list[str], list[str], int | None]:
    base_id, part, partial_index = PLAN[shard_id]
    group = shards[base_id]
    split_at = (len(group["layout"]) + 1) // 2
    first, second = group["layout"][:split_at], group["layout"][split_at:]
    heavy = HEAVY_LAYOUT_FILES[base_id]
    if not heavy.issubset(first):
        raise ValueError(f"Measured heavy suites for group {base_id} must remain in its first half")
    if part == 0:
        layout = [path for path in first if path not in heavy]
        preview = group["preview"]
    else:
        layout = [*second, *(path for path in first if path in heavy)]
        preview = []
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
    expected_preview = [path for group in shards.values() for path in group["preview"]]
    if len(layout) != len(set(layout)) or set(layout) != set(expected_layout):
        raise ValueError("split Editor layout plan must cover every original layout file exactly once")
    if len(preview) != len(set(preview)) or set(preview) != set(expected_preview):
        raise ValueError("split Editor layout plan must cover every preview file exactly once")
    expected_partial_groups = list(range(8))
    if sorted(partial_groups) != expected_partial_groups:
        raise ValueError("split Editor layout plan must run all eight PARTIAL type batches exactly once")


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

    base_id, layout, preview, partial_index = files_for(shards, args.shard)
    print(
        f"Editor layout shard {args.shard}/7: {len(layout)} layout files, "
        f"{len(preview)} preview files, PARTIAL batch={partial_index if partial_index is not None else 'no'}",
        flush=True,
    )
    result = runner.invoke_subreaper(layout, dry_run=args.dry_run)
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
