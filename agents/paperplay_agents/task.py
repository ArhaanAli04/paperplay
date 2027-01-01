"""What an approach has to do, before anybody writes code for it. The Builder and the Checker both get exactly this."""

from dataclasses import dataclass
from typing import Any

from paperplay_agents.formats import Named


@dataclass(frozen=True)
class Task:
    """One approach to one problem. Both words and limits come from whoever plans the concept, never from the code."""

    approach: str
    name: str
    problem: str
    one_step: str
    # How the example, the settings, the steps and the result look. It's the same for all approaches
    form: str
    # What's special for this approach, if anything is
    facts: str
    # The example and the settings that people see
    example: Named
    settings: Named
    # How large an example may be, and between which values a setting may lie. All other settings never change
    limits: tuple[Named, ...]
    ranges: tuple[Named, ...]

    @property
    def fixed(self) -> Named:
        moving = {one["setting"] for one in self.ranges}
        return {name: value for name, value in self.settings.items() if name not in moving}

    def describe(self) -> str:
        return f"The problem: {self.problem}\n{self.one_step}\n\n{self.form}\n{self.facts}".strip()

    @classmethod
    def read(cls, approach: Named, plan: Named, shown: Named) -> "Task":
        """From the files of a known concept: its approach, its task.json, and a record with the example."""
        words: dict[str, Any] = {"approach": approach["id"], "name": approach["name"], "problem": plan["problem"]}
        return cls(
            **words,
            one_step=plan["oneStep"],
            form=plan["form"],
            facts=plan["facts"][approach["id"]],
            example=shown["example"],
            settings=shown["settings"],
            limits=tuple(plan["limits"]),
            ranges=tuple(plan["settings"]),
        )
