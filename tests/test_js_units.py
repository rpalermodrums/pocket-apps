# SPDX-License-Identifier: MIT
"""Run the headless Node unit tests (tests/js) under pytest."""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]


def test_node_unit_tests_pass():
    node_bin = shutil.which("node") or "/opt/homebrew/bin/node"
    if not Path(node_bin).is_file():
        pytest.skip("node is not installed")
    proc = subprocess.run(
        [node_bin, "--test", "tests/js/"], cwd=REPO_ROOT, capture_output=True, text=True, check=False
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr


def test_repo_hygiene_no_local_paths_in_apps_and_tests():
    forbidden = ("/Users/", "/home/", "C:\\Users")
    skip = {Path(__file__).name}
    for root in (REPO_ROOT / "apps", REPO_ROOT / "tests"):
        for path in root.rglob("*"):
            if not path.is_file() or path.name in skip or path.suffix not in {".js", ".mjs", ".html", ".css", ".json", ".py", ".md"}:
                continue
            text = path.read_text(encoding="utf-8", errors="ignore")
            for needle in forbidden:
                assert needle not in text, f"{needle!r} found in {path.relative_to(REPO_ROOT)}"
