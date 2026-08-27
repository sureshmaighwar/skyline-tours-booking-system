"""
Run git without embedding the repo path in the shell (helps when the path contains `'`).

Usage (Command Prompt), from any directory:

    python path\\to\\skyline_booking\\git_helper.py status -sb
    python path\\to\\skyline_booking\\git_helper.py add -A
    python path\\to\\skyline_booking\\git_helper.py commit -F docs\\COMMIT_BODY_OTA_2026.txt
    python path\\to\\skyline_booking\\git_helper.py push origin main
"""
from __future__ import annotations

import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))


def main() -> int:
    args = sys.argv[1:]
    cmd = ["git", "-C", ROOT, *args]
    print(">", " ".join(cmd))
    return subprocess.call(cmd)


if __name__ == "__main__":
    raise SystemExit(main())
