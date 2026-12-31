# agents

The agent server: Python, FastAPI and LangGraph, hosted on Render. It holds the six agents, which are the Finder, Decider, Builders, Checker, Artist and Reviewer, and the one shared function that talks to AI models.

`Dockerfile` packs it with Node and the player, because the server draws pictures too. `render.yaml` at the top of the repository has the settings for Render.

Starts on Day 2 with a single health call. The agents are in part 3 of `PLAN.md`.
