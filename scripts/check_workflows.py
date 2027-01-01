#!/usr/bin/env python3
"""Checks every GitHub workflow against PaperPlay's rules.

- Each Action is pinned to an exact commit, with its version behind it.
- Each job says what it may do, and how long it may take.
- A job that is a whole workflow is one of ours, in this same commit.
- No workflow runs on pull_request_target, which would give strangers' code our access.
- A job that may write to the repository installs no packages and gets no key.
- A job that runs AI-written code gets no key.
"""

import re
import sys
from pathlib import Path
from typing import Any

import yaml

PINNED = re.compile(r"^([\w.-]+/[\w./-]+@[0-9a-f]{40}|\./\.github/actions/[\w-]+)$")
OURS = re.compile(r"^\./\.github/workflows/[\w-]+\.yml$")
INSTALLS = re.compile(r"\b(npm (ci|install|i)|npx|install-browsers|uv (sync|run|pip)|pip install)\b")
KEY = re.compile(r"secrets(\.(?!GITHUB_TOKEN\b)|\[)")


def runs_ai_code(steps: list[dict[str, Any]]) -> bool:
    """The test step of a trial runs what a model wrote, and so does the Checker before its next question."""
    return any(
        step.get("with", {}).get("command") == "test"
        or re.search(r"cli\.ts test|live_(checker|run)\.py questions", str(step.get("run", "")))
        for step in steps
    )


def look_at_action(path: Path) -> list[str]:
    """Our own small actions: everything that they use is pinned too."""
    action: dict[str, Any] = yaml.safe_load(path.read_text(encoding="utf-8"))
    return [
        f"uses {step['uses']} without an exact commit"
        for step in action["runs"]["steps"]
        if "uses" in step and not PINNED.match(step["uses"])
    ]


def look(path: Path) -> list[str]:
    text = path.read_text(encoding="utf-8")
    flow: dict[Any, Any] = yaml.safe_load(text)
    problems = [
        f"no version behind the pin: {line.strip()}"
        for line in text.splitlines()
        if re.search(r"^\s*(- )?uses: (?!\./)", line) and not re.search(r"# v\d+", line)
    ]
    # YAML reads the word on as True
    if "pull_request_target" in str(flow.get("on", flow.get(True))):
        problems.append("runs on pull_request_target")
    if "permissions" not in flow:
        problems.append("the workflow has no permissions line")
    for name, job in flow["jobs"].items():
        # A job that is another workflow: GitHub takes no time limit there, and that workflow's jobs have their own
        needed = ("permissions",) if "uses" in job else ("permissions", "timeout-minutes")
        problems += [f"job {name} has no {part}" for part in needed if part not in job]
        if "uses" in job and not OURS.match(job["uses"]):
            problems.append(f"job {name} is {job['uses']}, which isn't one of our workflows")
        steps = job.get("steps", [])
        problems += [
            f"job {name} uses {step['uses']} without an exact commit"
            for step in steps
            if "uses" in step and not PINNED.match(step["uses"])
        ]
        if runs_ai_code(steps) and KEY.search(str(job)):
            problems.append(f"job {name} runs AI-written code and gets a key")
        if "write" in str(job.get("permissions")):
            if any(INSTALLS.search(str(step.get("run", ""))) for step in steps):
                problems.append(f"job {name} may write and installs packages")
            if KEY.search(str(job)):
                problems.append(f"job {name} may write and gets a key")
    return problems


def main() -> int:
    folder = Path(__file__).resolve().parent.parent / ".github" / "workflows"
    files = sorted([*folder.glob("*.yml"), *folder.glob("*.yaml")])
    actions = sorted(folder.parent.glob("actions/*/action.yml"))
    problems = [f"{path.name}: {problem}" for path in files for problem in look(path)]
    problems += [f"{path.parent.name}: {problem}" for path in actions for problem in look_at_action(path)]
    print("\n".join(problems) if problems else f"{len(files)} workflows follow the rules")
    return 1 if problems or not files else 0


if __name__ == "__main__":
    sys.exit(main())
