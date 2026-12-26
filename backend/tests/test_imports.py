"""The shared core stays domain-free (C20): nothing in core/ imports from crm/ or any other domain."""

import re
from pathlib import Path

APP = Path(__file__).parents[1] / "app"


def test_core_imports_no_domain():
    offenders = []
    for path in (APP / "core").glob("*.py"):
        for line in path.read_text().splitlines():
            match = re.match(r"\s*(?:from|import)\s+backend\.app\.(\w+)", line)
            if match and match.group(1) not in ("core",):
                offenders.append(f"{path.name}: {line.strip()}")
    assert offenders == []
