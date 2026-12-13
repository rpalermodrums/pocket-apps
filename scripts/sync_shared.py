#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Sync shared/pocket-ui.css into every micro-app folder so each app is standalone."""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHARED_CSS = ROOT / "shared" / "pocket-ui.css"
APPS_DIR = ROOT / "apps"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Exit non-zero if any app copy is out of sync")
    args = parser.parse_args(argv)

    source_bytes = SHARED_CSS.read_bytes()
    out_of_sync: list[str] = []
    for app in sorted(APPS_DIR.iterdir()):
        if not app.is_dir() or not (app / "index.html").is_file():
            continue
        target = app / "pocket-ui.css"
        if not target.is_file() or target.read_bytes() != source_bytes:
            out_of_sync.append(app.name)
            if not args.check:
                target.write_bytes(source_bytes)

    if args.check and out_of_sync:
        sys.stderr.write(f"Out of sync pocket-ui.css in: {', '.join(out_of_sync)}\n")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
