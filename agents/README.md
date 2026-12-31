# agents

The agent server: Python, FastAPI and LangGraph, hosted on Render. It holds the six agents, which are the Finder, Decider, Builders, Checker, Artist and Reviewer, and the one shared function that talks to AI models.

| File | Does |
| --- | --- |
| `formats.py` | Checks step records, drawing plans and visuals, with the rules of `player/formats/` |
| `pictures.py` | Draws any steps as pictures, without a browser |
| `sandbox.py` | Runs AI-written code. Nothing else on the server may |
| `checks.py` | Tests an approach's code with a `TestSheet`, decides whether the code or the test is wrong, and writes the complaints for the Builder |
| `nodes.py` | Starts the small Node programs for all of them, one at a time and without keys |

`Dockerfile` packs it with Node, the player and the sandbox. `render.yaml` at the top of the repository has the settings for Render.

Starts on Day 2 with a single health call. The agents are in part 3 of `PLAN.md`.
