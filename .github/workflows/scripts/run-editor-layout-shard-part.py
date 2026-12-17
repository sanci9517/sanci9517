#!/usr/bin/env python3
"""Split the three slow Editor layout shards while preserving exact coverage."""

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

# The 0, 2, and 3 groups were the three slowest in the exact run 50055616509.
# Split those lists evenly; retain groups 1 whole. Each original PARTIAL type
# batch and preview suite still runs exactly once in its corresponding group.
PLAN = {
    "0": ("0", 0), "1": ("0", 1), "2": ("1", None),
    "3": ("2", 0), "4": ("2", 1),
    "5": ("3", 0), "6": ("3", 1),
}


def files_for(shards: dict[str, dict[str, list[str]]], shard_id: str) -> tuple[str, list[str], list[str], bool]:
    base_id, part = PLAN[shard_id]
    group = shards[base_id]
    if part is None:
        return base_id, group["layout"], group["preview"], True
    split_at = (len(group["layout"]) + 1) // 2
    layout = group["layout"][:split_at] if part == 0 else group["layout"][split_at:]
    preview = group["preview"] if part == 0 else []
    return base_id, layout, preview, part == 0


def validate_plan(shards: dict[str, dict[str, list[str]]]) -> None:
    layout: list[str] = []
    preview: list[str] = []
    partial_groups: list[str] = []
    for shard_id in PLAN:
        base_id, current_layout, current_preview, run_partial = files_for(shards, shard_id)
        layout.extend(current_layout)
        preview.extend(current_preview)
        if run_partial:
            partial_groups.append(base_id)
    expected_layout = [path for group in shards.values() for path in group["layout"]]
    expected_preview = [path for group in shards.values() for path in group["preview"]]
    if len(layout) != len(set(layout)) or set(layout) != set(expected_layout):
        raise ValueError("split Editor layout plan must cover every original layout file exactly once")
    if len(preview) != len(set(preview)) or set(preview) != set(expected_preview):
        raise ValueError("split Editor layout plan must cover every preview file exactly once")
    if sorted(partial_groups) != sorted(shards):
        raise ValueError("split Editor layout plan must run each PARTIAL type batch exactly once")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shard", choices=tuple(PLAN), required=True)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    try:
        shards = runner.load_and_validate_shards()
        validate_plan(shards)
    except (OSError, KeyError, TypeError, ValueError) as error:
        print(f"Editor layout split plan is invalid: {error}", file=sys.stderr)
        return 2

    base_id, layout, preview, run_partial = files_for(shards, args.shard)
    print(
        f"Editor layout shard {args.shard}/6: {len(layout)} layout files, "
        f"{len(preview)} preview files, PARTIAL batch={'yes' if run_partial else 'no'}",
        flush=True,
    )
    result = runner.invoke_subreaper(layout, dry_run=args.dry_run)
    if result != 0:
        return result
    if run_partial:
        result = runner.invoke_subreaper(
            [runner.PARTIAL_TYPES_TEST], dry_run=args.dry_run,
            env_overrides={"EDITOR_PARTIAL_TYPE_SHARD": base_id},
        )
        if result != 0:
            return result
    return runner.invoke_subreaper(preview, with_loader=True, dry_run=args.dry_run)


if __name__ == "__main__":
    raise SystemExit(main())
