# agents

The agent server: Python, FastAPI and LangGraph, hosted on Render. It holds the six agents, which are the Finder, Decider, Builders, Checker, Artist and Reviewer, and the one shared function that talks to AI models.

| File | Does |
| --- | --- |
| `formats.py` | Checks step records, drawing plans and visuals, with the rules of `player/formats/` |
| `pictures.py` | Draws any steps as pictures, without a browser, tries a drawing plan at every step on both sizes, and compares every picture with the record |
| `sandbox.py` | Runs AI-written code. Nothing else on the server may |
| `checks.py` | Tests an approach's code with a `TestSheet`, decides whether the code or the test is wrong, and writes the complaints for the Builder |
| `models.py` | The only place that talks to AI models: which model does which job, the second try, the backup, and the three ceilings |
| `providers.py` | One request to OpenRouter or to Claude Haiku. Only `models.py` uses it |
| `quoted.py` | Marks text from outside as quoted, and cuts long papers to the parts that are needed |
| `answers.py` | Finds the JSON or the code in what a model wrote |
| `request_log.py` | What is written down about every request, without its text and without keys |
| `costs.py` | The switch for paid use, the monthly limit, and what a run has cost. Also the calls `/costs` for the Settings screen |
| `tracking.py` | Shows each run with all of its AI requests in Langfuse, and hides keys and addresses before. A run never waits for it |
| `login.py` | Lets only the owner in: checks the token of every call |
| `database.py` | The only way to the database: builds the tables, asks again after a pause, and holds the request log |
| `migrations/` | The tables, as numbered steps. One that has run is never changed |
| `engine.py` | The run: which agent comes after which, and how a run goes on after the server was gone |
| `runs.py` | The runs in the database. Only the server that has a run may write to it |
| `problem.py` | A plain reason for whoever calls, in the form that the app shows |
| `run_calls.py` | The calls about runs: start, look, cancel, and the unfinished ones |
| `stand_ins.py` | Simple stand-ins for the six agents, until each real one is in the live run. Their tests are real |
| `task.py` | What an approach has to do: the same words and limits for its Builder and its Checker |
| `builder.py` | The Builder agent: writes one approach as a program from its paper, and again with the exact complaints |
| `artist.py` | The Artist agent: plans one drawing for all approaches from what their code recorded, and again with the exact complaints |
| `crew.py` | The real agents that are built so far, in the places of their stand-ins |
| `checker.py` | The Checker agent: writes tests from the paper, runs them on the code, and looks again at who is wrong |
| `mutants.py` | Puts small mistakes into right code and says which ones the tests don't notice |
| `settings.py` | Runs every approach at each value of a setting, and says where the winner changes |
| `prompts/` | The long instructions for the models, one file for each request |
| `nodes.py` | Starts the small Node programs for all of them, one at a time and without keys |

An agent asks a model like this. `read` gives back the value or raises `NotRight` with what's wrong, and the model hears that:

```python
answered = await models.ask(Question("test", SYSTEM, prompt, (Source(paper.id, paper.text, words),)), read)
```

If there's no answer that can be used, it raises `Stopped`, with a short reason in `why` and a sentence for people in `says`.

`Dockerfile` packs it with Node, the player and the sandbox. `render.yaml` at the top of the repository has the settings for Render.

Starts on Day 2 with a single health call. The agents are in part 3 of `PLAN.md`.
