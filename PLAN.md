# Concept visuals: the full plan

> This is the repository’s own copy, for anyone who works on the code. “The project notes” are private files that aren’t in this repository.

Dec 29, 2026

PaperPlay is the app in this plan. You type any concept, or upload a research paper, and it shows you how it works as a moving picture with very few words. When a problem has rival approaches, two to four of them run side by side on the same example, so you can see the difference instead of reading about it.

**The whole plan in seven lines**

- **Who it’s for:** you, for studying. You can use it on your phone and your laptop, and each has its own layout. A public home page may come later.
- **How it works:** six AI agents find papers, choose approaches, write each method as real code, test it, draw it and check the drawing.
- **Why you can trust it:** the method runs first and every step is recorded. The picture only shows recorded steps, so the AI never makes up the animation.
- **Your control:** the app pauses after choosing approaches, and you can remove or swap one.
- **Drawing:** AI arranges ready-made parts such as dots, boxes, lines and bars. One shared player plays every concept.
- **Cost:** hosting is free. The AI starts on free models, with Claude Haiku 5.5 as the paid backup.
- **Status:** building started on Dec 30, 2026. Each build starts with a message from you. `docs/progress.md` says how far it is. Your part is in part 12.

**How to read it**

Every part keeps three kinds of statement apart:

- **Decided:** the owner chose it or agreed to it, between Dec 27 and Dec 30, 2026.
- **Proposed, Estimate or Finding:** a suggested detail, a guess that nobody has measured, or something learned from a test. The AI building the app can improve these without asking, as long as nothing under Decided changes.
- **Open:** still needs your answer.

In this document “you” always means the owner of PaperPlay. “The build AI” means the AI that writes the app, and “I” means Claude, who wrote this plan.

**Where it’s kept**

This file is the plan that the code follows. The day-by-day build is in `TIMELINE.md`: 46 days in seven phases, with a table that matches every part of this plan to its days. The owner also keeps both as private documents. A change made here goes onto the list “Docs to refresh” in `docs/progress.md`, so that those can catch up.

## 1. The idea

PaperPlay answers one question: how does this actually work, and how is it different from the other way of doing it?

**Decided**

- You give it any concept, and agents find papers with different methods for it.
- The point is to compare different approaches to the same problem and draw them correctly, so that you understand them.
- The picture does the explaining. The shortest-route sample, one town map shown twice with a Play button, is the style to follow.
- It’s for your own use, and keeping it live has to be free or cost as little as possible.

**What good looks like**

The shortest-route sample sets the style for every visual. An earlier sample had too many terms on it, so these rules come from that:

- One picture per approach, side by side, playing in step on the same example.
- Almost no text: the approach’s name, one short plain sentence per step, and one number that shows the difference.
- No jargon on screen. If a word would need looking up, use a plain one.
- It has to be clear on a phone and on a laptop.

**How it differs from what exists (Finding)**

I looked for an app that does the full idea and found none. The search can’t prove that none exists. These come closest:

| Tool | What it does | What it doesn’t do |
| --- | --- | --- |
| [PaperVoyager](https://arxiv.org/abs/2603.22999) | Turns one paper into an interactive page | Start from a concept, or compare |
| [Manimator](https://arxiv.org/abs/2507.14306) | Turns one paper or prompt into an explainer video | Compare rivals on one example |
| [ALGOGEN](https://arxiv.org/abs/2605.12159) | Animates coding-problem algorithms from recorded steps | Find papers, or compare |
| [UNIPO](https://arxiv.org/abs/2605.11549) | Compares five AI training methods side by side | Anything outside that one topic |
| ChatGPT, Claude and Gemini visuals | Draw an interactive picture on request | Check it against a paper, as far as I could find |

The part that’s yours is the combination: any concept, real papers, rivals on the same example, and a drawing that is checked against what the code really did.

**Words used in this plan**

- **Approach:** one method for solving the problem, such as A\* for finding a route.
- **Example:** the small input that every approach runs on, such as one town map.
- **Step record:** the list of everything a method did, one step at a time, saved while its code ran.
- **Player:** the one piece of drawing code that turns any step record into a moving picture.
- **Sandbox:** a locked box where AI-written code runs with no internet, no files and no keys.

## 2. Features

**Decided**

| Feature | How it works |
| --- | --- |
| Type a concept | Any concept, in your own words |
| Upload a PDF | The paper you upload is where the search starts, instead of a typed concept |
| Explain or compare | The app picks the mode itself. It compares only when that makes sense and there are approaches to compare, and otherwise just explains the concept visually |
| Up to four approaches | Two to four side by side on the same example. If more exist, the app shows the four that differ most |
| Pause for your approval | After the approaches are chosen, the app stops so you can remove or swap one before anything is built |
| Try your own example | The example can be changed only once the normal visual is right |
| Honest failure | After a few failed tries the app tells you, instead of showing a wrong visual |
| No limit on concepts | You can create as many as you want, because it’s for your own use |
| Compare button | When you type the name of one method, such as “Merkle tree”, the app explains just that one and shows a Compare button for its rivals. When you type a problem, such as “shortest route”, it looks for rivals straight away |
| Settings that change the winner | The app says so in one line and lets you move that setting |
| Phone and laptop | Both are properly supported. The laptop gets its own layout, not a stretched phone screen |

**When to compare, and when not to**

Comparing makes sense when all three of these are true. The first comes from your rule, and the other two are the tests used to apply it.

1. There are real rival approaches, each with a source the app can read.
2. They solve the same problem.
3. They can all run on the same example.

If any of them fails, the app explains the concept with one visual. It never adds a weak rival to fill a second panel.

**The screens (Proposed)**

Since the Design day, each of them has a design that you said yes to. `docs/design.md` says how they look.

1. **Home:** your saved visuals as huge names, with the chosen one playing. A bar for a concept, with a button to upload a PDF.
2. **Working:** the six agents, one at a time, with what the busy one has done so far.
3. **Your check:** every approach that was found, one plain line on each, the paper behind it, and the example. A tap takes one in or out, up to four, and then you go ahead.
4. **Visual:** the panels, Play, step forward and back, a speed control, and links to the papers.
5. **Your example:** on the visual itself, once it has passed review. You change the input right there, and the same tested code runs again on your phone or laptop.
6. **Can’t draw this:** says why in one line and suggests a close concept that can be drawn.

**Two layouts, one app**

**Decided:** both sizes are designed properly. On the laptop, the approaches sit in one row with more room.

**Proposed:** everything else in this table.

| What | Phone | Laptop |
| --- | --- | --- |
| Two approaches | One above the other, each across the whole width | Side by side, with bigger pictures |
| Three or four | Three above each other, four in two rows of two | One row |
| One approach | Full width | A wide picture, with the words beside it |
| Play and steps | Large buttons under the pictures, within reach of your thumb. A new visual starts by itself | A bar under the row. The space bar plays, and the arrow keys step |
| Step sentence and papers | With each picture, and the papers behind a tap | The same |
| Saved visuals | Huge names. The one at the top plays | Huge names. The one you point at plays |
| Changing the example | Drag on the visual itself | The same, with the mouse |

The layout follows the window’s width, so a narrow laptop window gets the phone layout. The same saved visual opens on both, so a concept made on the laptop plays on the phone.

**When you change the example (Proposed)**

- No AI is used, so it’s instant and free. The approved code runs in the sandbox on your phone or laptop and makes a new step record.
- Each concept has limits on size, such as at most 12 places on a map, so the picture stays readable.
- Plain checks run again on the new record: the code finished, the result is valid, and everything fits the screen. If one fails, the app says that this example doesn’t work and keeps the last good one.

**When a concept can’t be drawn**

The app says so and suggests a close one. There are two reasons it can happen:

- **Nothing to run:** the papers have no step-by-step method. Imposter syndrome was like this when I tried it.
- **Too heavy to run:** the method needs a trained model or a lot of data. Machine translation was like this.

**When you tap Compare (Proposed)**

- The app keeps the approach you already have. Its code and its example are reused, so only the rivals have to be built.
- The Finder’s list of rivals was saved the first time, so there’s usually no new search.
- You still get the pause to remove or swap a rival.
- If no rival passes the three tests above, the app says so and keeps the single visual.

## 3. The six agents

```text
1 Finder  ->  2 Decider  ->  YOUR CHECK (remove or swap an approach)
                                 |
                                 v
3 Builders  ->  4 Checker  ->  5 Artist  ->  6 Reviewer  ->  YOUR VISUAL
(one per        (tests the     (draws the    (checks the     (ready to play)
 approach)       code)          steps)        visual)

Loops: the Checker sends mistakes in the code back to the Builder.
       The Reviewer sends a wrong or unclear picture back to the Artist.
```

Each agent has one job and hands a fixed kind of result to the next.

**Decided:** the six agents and their jobs, Builders working in parallel, the pause for your check, and telling you after a few failed tries.

**Proposed:** every retry count, limit and field name below. They’re starting values to tune during testing.

### 1. Finder

| Step | The Finder |
| --- | --- |
| Takes in | Your concept, or the text of your PDF |
| Does | Turns the concept into a few search phrases, searches arXiv and OpenAlex, and reads the summaries of the best matches. For a PDF, it works out the paper’s method and the problem that it solves, then looks for rivals. If you typed the name of one method, it finds that one and saves its rivals for the Compare button |
| Hands on | Up to eight candidates. Each has a name, the problem it solves, one plain sentence on how it works, its paper, and the passage that describes its steps |
| Tries again | Up to two more searches with different words |
| If it fails | Tells you it found no paper with a method it could read, and suggests a close concept |

One rule keeps it honest. A candidate counts only if the app can read a source that describes its steps. A name the AI merely remembers is never enough.

### 2. Decider

| Step | The Decider |
| --- | --- |
| Takes in | The Finder’s candidates |
| Does | Works out whether you typed one method or a problem. One method means explain, with a Compare button. For a problem, it applies the three tests in part 2, chooses explain or compare, keeps the two to four approaches that differ most, and picks one example that they can all run on |
| Hands on | The mode, the approaches with a plain line on each, the example with its size limits, what counts as one step, the one number that shows the difference, and any setting that could change the winner, with a few sensible values |
| Tries again | Once, if its answer breaks a rule, such as five approaches |
| If it fails | Falls back to explaining the single clearest approach. If none can be run, it says why and suggests a close concept |

**Then the app stops for you.** You see the approaches, their papers and the example. You can remove one, swap one for another candidate, or go ahead. The run is saved, so you can answer hours later.

### 3. Builders

| Step | Each Builder |
| --- | --- |
| Takes in | One approach, the passages that describe it, the example, and what counts as one step |
| Does | Writes the method as real JavaScript that runs from start to finish and records every step. One Builder works on each approach, all at the same time, and none sees another’s code |
| Hands on | The code, its step record, and a note of anything the paper left unclear |
| Tries again | Up to three tries in all, each with the Checker’s exact complaint |
| If it fails | That approach is dropped and you’re told. If one approach is left, the app switches to explaining it |

### 4. Checker

| Step | The Checker |
| --- | --- |
| Takes in | The code, the paper’s passages, and the example. It doesn’t see the Builder’s reasoning, so it can’t be talked into agreeing |
| Does | Writes its own tests from the paper, then runs the code in the sandbox against them. Once every approach passes, it runs them all at each sensible value of a setting and notes whether the winner changes |
| Hands on | Pass, or a list of mistakes with the input, the expected result and what came out |
| Tries again | It checks every new version from the Builder. Its own tests are written once, and rewritten only if a test turns out to contradict the paper |
| If it fails | After the third failed version, the approach is dropped, as above |

Its tests come from four places:

- **Worked examples:** any example in the paper with a known answer.
- **Rules that must always hold:** for instance, a route has to join the start to the end.
- **A slow, simple version:** on tiny inputs, try every possibility and compare the answers.
- **Many random inputs:** the code must finish within its limits every time.

This step matters because code that runs can still be wrong. In [one study of AI-written physics simulations](https://arxiv.org/abs/2605.09360), 39% to 56% of the ones that ran to the end still broke the expert’s reference.

### 5. Artist

| Step | The Artist |
| --- | --- |
| Takes in | The approved step records and the list of ready-made parts |
| Does | Decides how the recorded facts should look: which part stands for what, where it sits, and what changes colour, moves or grows. All approaches share one layout, so they can be compared at a glance |
| Hands on | A drawing plan, plus one short sentence for each kind of step |
| Tries again | Up to three tries in all, each with the Reviewer’s complaint |
| If it fails | The app tells you that it couldn’t draw this clearly. It never shows a visual that didn’t pass |

The Artist can’t change numbers or steps. It only says how to draw what’s already in the record.

### 6. Reviewer

These are the two parts you confirmed on Dec 28, word for word:

> The Reviewer works in two parts:
>
> - Plain code checks first: every number and move matches the recorded steps, and nothing overlaps or runs off the phone screen. This uses no AI requests.
> - Then an AI looks at pictures of it: the start, middle and end. It says what it thinks the visual shows, without being told, and we compare that with the paper. If it can’t tell, you probably couldn’t either, so it goes back to the Artist.

**Added on Dec 29:** the Reviewer checks every visual at laptop size as well as phone size. Both of its parts run for both sizes, and a visual passes only when both sizes pass.

| Step | The Reviewer |
| --- | --- |
| Takes in | The step records, the drawing plan, and pictures of the start, middle and end, at phone size and at laptop size |
| Does | The two parts above, in that order. The AI only looks once the plain checks pass at both sizes. All six pictures go in one request, so the second size adds no request |
| Hands on | Pass, or a complaint that names the size, the step and what’s wrong with it |
| Tries again | It reviews each new version, up to three |
| If it fails | The app tells you, and keeps the tested code so that you can try the drawing again later |

To keep the second part fair, the AI that looks at the pictures isn’t given the concept, the paper or the approach names. A separate request then compares its description with the paper’s.

### Rules for all six

- **Fixed answer shapes:** every agent answers in a set form that plain code checks. A broken answer is asked for once more, then the backup model takes over.
- **A ceiling:** at most 40 AI requests for one concept. At the ceiling the app stops and tells you.
- **Saved after every step:** if the server sleeps or restarts, the run carries on from the last finished step.
- **One AI request, one job:** plain code does everything it can, such as counting, comparing and running tests.

## 4. How visuals are made

**Decided**

You chose to combine two ideas:

1. **Ready-made parts:** the AI combines general parts that work for any concept: dots, boxes, lines, arrows, bars, grids and labels. They can move, grow, change colour or connect.
2. **Run first, then draw:** the method really runs, every step is recorded, and the record is what gets drawn. One shared player plays every concept.

There are no ready-made scenes, such as a map template, because a concept could be anything.

**Why this way (Finding)**

ALGOGEN’s researchers split the work the same way: a step record, a separate style, and a fixed drawing program. In [their tests on 200 coding problems](https://arxiv.org/abs/2605.12159), 99.8% of the step records were valid. When an AI wrote the animation code directly, 82.5% of the videos came out. The two figures measure different things, so read them as a good sign and not as a promise for this app.

**The four pieces (Proposed)**

| Piece | Who makes it | What’s in it |
| --- | --- | --- |
| Method code | Builder | The approach as JavaScript. It takes an example and records facts as it goes |
| Step record | The code, when it runs | What happened at each step, in the method’s own terms. Nothing about colours or positions |
| Drawing plan | Artist | Which parts stand for which facts, where they sit, and what each kind of step looks like |
| Player | Written once by the build AI | Takes a record and a plan and draws any step. The AI agents never write player code |

Keeping facts and looks in separate files is what makes the checks possible. The Reviewer’s plain code can compare every number on screen with the record. When you change the example, a new record goes through the same plan.

**Shape of a step record (Proposed)**

This small one is for finding a route through four places.

```json
{
  "version": 1,
  "approach": "dijkstra-1959",
  "example": {
    "places": ["A", "B", "C", "D"],
    "roads": [["A", "B", 1], ["A", "C", 4], ["B", "C", 2], ["C", "D", 1]],
    "from": "A",
    "to": "D"
  },
  "settings": {},
  "steps": [
    { "n": 1, "kind": "check", "facts": { "place": "A", "distance": 0 }, "count": 1 },
    { "n": 2, "kind": "check", "facts": { "place": "B", "distance": 1 }, "count": 2 },
    { "n": 3, "kind": "check", "facts": { "place": "C", "distance": 3 }, "count": 3 },
    { "n": 4, "kind": "check", "facts": { "place": "D", "distance": 4 }, "count": 4 },
    { "n": 5, "kind": "finish", "facts": { "route": ["A", "B", "C", "D"], "length": 4 }, "count": 4 }
  ],
  "result": { "route": ["A", "B", "C", "D"], "length": 4 }
}
```

- `kind` names the type of step. Each approach has a short list of kinds, at most six.
- `facts` holds what the method knew or did at that step.
- `count` is the running number that shows the difference between approaches.
- A record has at most 300 steps and stays under 1 MB. If it’s longer, the example is too big. `settings` has the values that the method ran with. If a number is a percentage, `units` says so, so that nobody can show it as an amount.

**Shape of a drawing plan (Proposed)**

```json
{
  "version": 1,
  "problem": "Find the shortest way from {from} to {to}.",
  "shapes": "Each dot is a place, and each line is a road.",
  "parts": [
    { "id": "place-{value}", "for": "example.places", "type": "dot", "label": "{value}" },
    { "id": "road-{0}-{1}", "for": "example.roads", "type": "line", "from": "place-{0}", "to": "place-{1}" }
  ],
  "layout": { "type": "network", "shared": true },
  "looks": {
    "check": [{ "part": "place-{place}", "colour": "active" }],
    "finish": [{ "path": "{route}", "colour": "result", "grow": true }]
  },
  "say": {
    "check": "Checks {place}.",
    "finish": "Found the way."
  },
  "number": { "from": "count", "one": "place checked", "many": "places checked" }
}
```

- `problem` and `shapes` are the two plain lines above the picture: what the problem is, and what the shapes stand for.
- An arrow can point the way it moves, with `"heading": "movement"`. So you see where each bird flies.
- `number` has a word for one and a word for many. When the count is a percentage, it says what it’s a percentage of, such as “95% lined up”.
- `active` lasts for one step. Then the part becomes `seen`, or goes back to `rejected` or `result` if it was that before.
- In a grid, `x` and `y` can name the column and the row, for tables and boards. A box can hold other parts with `inside`.
- The exact definition is `player/formats/definitions.json` in the repository.

**The parts the player can draw (Proposed)**

| Part | Good for | It can |
| --- | --- | --- |
| Dot | Places, items, birds, people | Move, change colour, grow, fade |
| Box | Groups, storage, blocks of data | Fill, open, change colour, hold other parts |
| Line | Roads, links | Appear, change colour, get thicker |
| Arrow | Direction, messages, cause | Travel along its path, change colour |
| Bar | Amounts, chances, scores | Grow, shrink, reorder |
| Grid | Tables, boards, pictures | Colour single cells, show a value |
| Label | Names and numbers | Count up or down, follow another part |

- **Layouts:** free positions, row, column, grid, tree, circle and network. Plain code works out exact positions from the drawing plan, once for the phone and once for the laptop. So the AI never guesses coordinates, and one plan serves both sizes.
- **Colours:** by meaning, not by value: waiting, active, seen, result, rejected. The same meaning has the same colour in every concept. The app is always dark, so that the method is the light in it.
- **Drawing method:** SVG by default, because it stays sharp and its parts can be checked one by one. Canvas is for pictures with hundreds of moving dots, such as bird flocks.

**Playing side by side (Proposed)**

What counts as one step has to be fair, or the picture misleads. In my first sample, a poor choice of step made two methods look as if they disagreed when they didn’t. So the Decider names one finished unit of work per step, such as one place checked, and every approach uses it. If one approach finishes sooner, its panel stays on the result while the others go on.

**Settings can change the winner**

This is a Finding. I tried traffic-light methods by hand, using quick, simplified versions. Changing one setting, the shortest green light, from 5 to 10 seconds moved “longest queue first” from worst, with an average wait of 38 seconds, to about 14 seconds. A single run can therefore show the wrong winner.

**Decided:** when a setting changes the winner, the app says so in one line and lets you move that setting.

**Proposed:** how it works.

- The Decider picks at most two settings to try, with three to five sensible values each. The Checker runs every approach at each value.
- If the winner changes, the visual shows one line, such as “With a longer green light, the other one wins”, and a slider for that setting.
- Moving the slider runs the same tested code again on your phone or laptop, with no AI. It only offers values that the Checker has tried.
- If the winner never changes, the app shows no line and no slider, which keeps the screen simple.

## 5. Tech stack

**Decided: all 13 areas**

| # | Area | Choice | Why |
| --- | --- | --- | --- |
| 1 | App | React, Vite and TypeScript, hosted on Cloudflare | One app that works on a phone and a laptop, with a layout for each. It installs to the phone’s Home Screen. Always on, for free |
| 2 | Agents | Python, FastAPI and LangGraph | LangGraph runs Builders in parallel and can pause for your approval. |
| 3 | Agent server | Render, free | Good enough to start with. If it turns out too slow, another host can replace it |
| 4 | Database | Neon Postgres | Its free plan doesn’t end. Supabase’s free plan allows only two active projects and pauses after a week unused |
| 5 | AI models | OpenRouter’s free models, with Claude Haiku 5.5 as the paid backup | Free first, and cheap when free isn’t enough. The model can be swapped in one setting |
| 6 | Running AI-written code | QuickJS, a small locked JavaScript engine | No internet and no keys, and the same code can run on your phone and laptop |
| 7 | Tracking | Langfuse | Shows every AI request, its cost and where a run went wrong |
| 8 | Finding papers | arXiv and OpenAlex | Free, and between them they cover new and old papers |
| 9 | Reading PDFs | PyMuPDF, with no vector database | Models can read a whole paper at once, so there’s nothing to search through |
| 10 | Login | Neon Auth with Google | Only your email can get in |
| 11 | Saved visuals | Cloudflare KV, a simple store | Saved visuals open even while Render is asleep |
| 12 | Tests and releases | pytest and Playwright on GitHub Actions | Every change is tested before it goes live |
| 13 | Drawing | SVG and Canvas | Built into every browser |

**Free limits, checked on Dec 28, 2026**

| Service | What’s free | What happens at the limit |
| --- | --- | --- |
| [Render](https://render.com/docs/free) | 750 hours a month, 512 MB of memory and a tenth of a processor | It sleeps after 15 quiet minutes and takes about a minute to wake |
| [Neon](https://neon.com/pricing) | 1 GB and 100 compute hours a month for each project, no card, sign-in included | It sleeps after 5 quiet minutes and wakes by itself |
| [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/pricing/) | 100,000 requests a day, and 1 GB of KV with 1,000 writes a day | Requests fail until the next day |
| [OpenRouter](https://openrouter.ai/pricing) | 50 requests a day, 20 a minute. Failed tries count | Switch to Haiku, or wait until the next day |
| [Langfuse](https://langfuse.com/pricing) | 50,000 units a month, kept for 30 days | Older records disappear, so keep your own summary in Neon |
| [arXiv](https://info.arxiv.org/help/api/tou.html) | Free | One request every 3 seconds, on one connection |
| [OpenAlex](https://help.openalex.org/access/example-costs/) | $1 of use a day with a free key, about 1,000 searches | Searches stop until the next day |
| [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Free for a public repository. $12 of use a month for a private one, about 2,000 minutes | Tests stop until the next month, unless you add a card |

Most of these came to me as copies saved on Dec 27 or 28, but OpenAlex’s was from November 19, 2026. Read each page again when its account is opened.

**How the pieces talk (Proposed)**

1. The app loads from Cloudflare, and you sign in with Google through Neon Auth.
2. To make a visual, the app calls the agent server on Render. If it’s asleep, the app shows “Waking up, about a minute”.
3. The agent server runs the six agents and saves progress in Neon after every step.
4. The app asks for progress every few seconds. This also keeps Render awake while you watch.
5. A finished visual is saved to Cloudflare KV. From then on it opens from there, with no agents, no AI and no Render.

If you close the app halfway, Render may fall asleep. The saved progress means that the run carries on when you open the app again.

**Calls the app makes (Proposed)**

| Call | Goes to | Does |
| --- | --- | --- |
| `POST /runs` | Render | Starts a run from a concept or a PDF |
| `GET /runs/{id}` | Render | Returns the stage, the busy agent and any message for you |
| `POST /runs/{id}/approve` | Render | Sends your choice of approaches after the pause |
| `POST /runs/{id}/cancel` | Render | Stops a run |
| `GET /visuals` | Cloudflare | Lists your saved visuals |
| `GET /visuals/{id}` | Cloudflare | Opens one |
| `DELETE /visuals/{id}` | Cloudflare | Deletes one, after asking you |
| `POST /runs/{id}/compare` | Render | Starts a comparison from a single visual, and keeps the approach you already have |
| `GET /runs` | Render | Lists unfinished runs, so that you can answer the pause hours later |
| `POST /runs/{id}/redraw` | Render | Tries the drawing again on a run whose code passed but whose drawing didn’t |

**Stages of a run (Proposed):** `finding`, `deciding`, `waiting_for_you`, `building`, `checking`, `drawing`, `reviewing`, `ready`, `stopped`. A stopped run always carries a plain reason.

**Tables in Neon (Proposed)**

| Table | Holds |
| --- | --- |
| `runs` | The concept, mode, stage, reason if stopped, and times |
| `papers` | Title, authors, year, link and where it was found. No PDFs |
| `approaches` | Name, plain line, paper, and whether you kept or removed it |
| `attempts` | Every version of code or drawing plan, with the complaint it got |
| `visuals` | Which saved visual belongs to which run |
| `ai_requests` | Agent, model, size, cost, time and whether it worked |

LangGraph adds its own tables for saved progress.

**One saved visual in KV (Proposed):** the name of the concept, the papers’ titles and links, each approach’s code and step record, the drawing plan, the limits for changing the example, any setting you can move, the rivals saved for the Compare button, and the player version. A KV value [can be up to 25 MB](https://developers.cloudflare.com/kv/api/write-key-value-pairs/), and the aim here is under 1 MB. A new save can take up to a minute to show everywhere, so the app shows it straight from the agent server the first time.

**Folders in the repository (Proposed)**

```text
PLAN.md      a copy of this plan
app/         the React app
player/      parts, layouts, drawing and plain checks, shared by app and server
sandbox/     runs method code in QuickJS, on the server, phone and laptop
worker/      the small Cloudflare service that reads saved visuals
agents/      FastAPI, LangGraph and the six agents
tests/       the concepts with known answers, and every other test
trial/       the early trial of three concepts, days 3 to 6
docs/        progress, decisions, later ideas and one brief for each day
scripts/     the safety scan that runs before every commit, and other small checks
reference/   the hand-made sample and scripts from before the build, to look at only
.claude/     the commands that every build day follows
CLAUDE.md    what every session reads first
TIMELINE.md  what each day builds
```

**Notes for the build AI (Proposed)**

- **The pause:** use LangGraph’s [interrupt](https://docs.langchain.com/oss/python/langgraph/interrupts) with progress saved in Postgres. When a run resumes, the paused step starts again from its beginning, so don’t put an AI request before the pause in the same step.
- **The sandbox:** [quickjs-emscripten](https://github.com/justjake/quickjs-emscripten) runs in both the browser and Node, and has memory and time limits. The Python server can call it through a small Node process, so both places use the same engine. Its makers say it hasn’t been security audited, which is why part 7 adds more layers.
- **Memory on Render (Finding, Dec 30):** Python, Node and PyMuPDF fit in 512 MB. In a container with Render’s limits, on GitHub, the server read a 20 MB PDF and drew six pictures with at most 257 MB. Real papers of 8 to 22 MB needed 233 to 243 MB. The later parts, such as LangGraph and the database, come on top. On Render itself, a 21 MB PDF and six pictures needed at most 239 MB and 17 seconds (Dec 31).
- **Login on the server:** Neon Auth gives the app a [signed token](https://neon.com/docs/auth/guides/plugins/jwt) that lasts 15 minutes. Both Render and Cloudflare must check its signature and your email on every call.
- **PyMuPDF’s licence:** it’s [AGPL or paid](https://pymupdf.readthedocs.io/en/latest/about.html). AGPL asks you to share your code if others use the app over the internet. That matters only if the app goes public with closed code.

**What the build AI can reach (Finding, Dec 29)**

The build AI works on Claude’s cloud computer. Its network settings decide which sites its code can call.

- **These answer today:** npm and PyPI for code packages, GitHub, and Claude’s API.
- **These are refused today:** OpenRouter, Render, Neon, Cloudflare’s API, arXiv, OpenAlex, Langfuse, and the web addresses that Cloudflare and Render give to apps.
- **What opens them:** you can allow sites under Network access in Settings. It’s in your part of the work, in part 12.
- **The other way:** live tests and releases can run on GitHub Actions, with the keys saved there as secrets. Code and tests with saved AI answers don’t need any of these sites.
- **A rule for the build AI:** if a site is refused, say so and stop there. Never look for a way around the settings.

## 6. Cost

**Decided:** keeping it live has to be free or cost as little as possible. Free models come first and Haiku is the backup. Hosting starts on free plans.

**What it costs to keep live:** ₹0 a month on the free plans in part 5. Opening saved visuals costs nothing either, since no AI is involved.

**What a new concept costs**

| Model | Price | Per concept |
| --- | --- | --- |
| OpenRouter’s free models | ₹0 | ₹0, within 50 requests a day |
| Claude Haiku 5.5 | [$0.10 for a million tokens in, $0.50 for a million out](https://platform.claude.com/docs/en/about-claude/pricing) | **Finding:** ₹1.10 for reading, coding and drawing two approaches. **Estimate:** ₹2 to ₹5 with all six agents |

A token is a small piece of a word, and AI models charge by the token.

The ₹1.10 was measured in the early trial on Dec 30, 2026: three concepts with two approaches each, twice, came to ₹6.60. One concept cost between ₹0.79 and ₹1.64. Four approaches would come to about ₹2, because each one is read and coded by itself. The Finder, the Decider and the Reviewer don’t exist yet, so the ₹2 to ₹5 is still a guess. My first guess was ₹10 to ₹20, which was too high. Measure it again once all six agents run.

**How far 50 free requests go (Estimate):** the design in part 3 needs about 12 requests for two approaches and about 18 for four, when nothing is retried. With retries, plan on one or two concepts a day.

**Three things to know about price**

- **Haiku’s price goes up five times for long prompts.** Above 100,000 tokens, it’s $0.50 in and $2.50 out. A long paper can cross that line by itself, so the plan is to send only the parts that describe the method.
- **The smallest Haiku top-up is $5,** about ₹465. Set a monthly spending limit in the Claude Console when you add it.
- **OpenRouter raises its free limit to 1,000 requests a day** once you’ve bought at least $10 of credit. It’s an option if 50 a day feels tight, and I’m not suggesting it for the start.

**When Haiku steps in (Proposed)**

1. A free model gives a broken answer twice in a row for the same job.
2. The day’s free requests have run out, and you’ve allowed paid use.
3. A test shows that free models do one agent’s job badly. Then that agent uses Haiku from the start.

The app shows when Haiku was used and what it cost. A switch in the app turns paid use off completely.

**If Render is too slow**

The agent server moves to Google Cloud Run. You agreed to decide this later. The move is small if the server is packaged as a container from the start, which is a sealed bundle that runs the same anywhere.

| What | Render, free | Google Cloud Run |
| --- | --- | --- |
| Processor | A tenth of one | A full one or more |
| Free use | 750 hours a month | [About 50 processor hours a month](https://cloud.google.com/run/pricing) |
| Waking up | About a minute | Seconds, in my estimate |
| Card needed | None asked for on its free page | Yes, and it bills you past the free amount |

**Proposed signs that it’s time to move:** a run takes over 10 minutes because of the server and not the AI, the server runs out of memory, or the one-minute wake-up bothers you.

## 7. Safety

You agreed to these three goals as part of this plan. How each one is done is proposed.

### AI-written code stays locked away

- It runs only inside QuickJS, with no internet, no files and no keys. All it can do is take an example and return a step record. Random numbers come from a fixed starting point, so the same example always gives the same record.
- Each run stops at 2 seconds or 64 MB of memory, whichever comes first.
- The process that holds the sandbox has no keys in its settings, so breaking out would still find nothing.
- The record that comes back is treated as untrusted. Plain code checks its shape and size before anything uses it.
- On your phone and laptop, the same code runs in the same engine, in a background worker that the page can stop. It may take longer there, 10 seconds, because a browser can’t measure how long the processor worked.
- The player shows text as text. It never treats words from the AI or a paper as web code.

### Papers can’t give the agents orders

A paper, or any text pretending to be one, could contain a line such as “ignore your instructions”. These rules make such a line harmless:

- The request that reads a paper has no tools. It can only fill in a fixed form about the method.
- Paper text is always marked as quoted material, and other agents see the filled form plus short passages, not the whole paper.
- Links come from arXiv’s and OpenAlex’s own records, never from the text of a paper.
- One test in part 8 uses a paper with planted orders, and the app has to ignore them.

### Your keys and data stay private

- Keys live only in the secret settings of Render, Cloudflare and GitHub Actions. They never go in the repository, the app, a log or a chat.
- Only your Google account gets in. The server checks this itself on every call, because hiding a button isn’t protection.
- An uploaded PDF is deleted as soon as its text is read, and the text is deleted when the run ends. The size limit is 20 MB.
- The key that saves visuals can write to that one Cloudflare store and nothing else. The agent server saves through PaperPlay’s own small Cloudflare service, so it never holds a Cloudflare account key.
- Before you upload a paper that isn’t public, check what the chosen free model’s provider does with your text. Haiku can be picked for that run instead.
- arXiv’s terms don’t allow serving its PDFs from your own server, so visuals link to the paper’s page.

## 8. Testing

**Decided:** a set of concepts with known answers that every change must pass. Free models and Haiku are both tried on the same concepts before one is chosen for each agent.

### The early trial

**Decided:** right after setup, and before the app is built, a trial answers the riskiest question. Can a free AI model get a concept right? It uses three concepts whose right answers are already known.

| Concept | How hard | What the code is checked against |
| --- | --- | --- |
| Shortest route | Easy | Both methods find a route of the same shortest length |
| How a chatbot picks its next word | Medium | Each method keeps exactly the words that its paper’s rule says |
| How birds flock | Harder, with many things moving at once | Every bird follows the paper’s rules at every step, and no approach is called the winner |

What happens for each concept:

1. A free model reads the papers, writes the code for each approach and says how to draw it.
2. The build AI checks the code against the known answer and turns it into a rough picture.
3. You look at the pictures and say whether they make sense.
4. Haiku does the same three concepts, and the two are compared, including the real cost.

What each result leads to:

- **Free models do well:** the build goes ahead as planned.
- **Only Haiku does well:** you see the real price for each concept before you decide.
- **Neither does well:** the design changes before weeks of work go into it.

The free half can start before the $5 Haiku top-up. It needs only the repository and an OpenRouter key.

**Proposed details**

- “Does well” means that the code for every approach is right within three tries, on at least two of the three concepts.
- Run each concept twice, because a model can be lucky once.
- Write down the number of requests, the tokens, the cost and every mistake. These become the first real figures for part 6.
- Keep the working code and step records. They’re the first test files for the player and the Checker.

**The known concepts (Proposed)**

| Concept | What a right answer looks like | Tried by hand? |
| --- | --- | --- |
| Shortest route | Compare. Dijkstra and A\* find routes of the same length, and A\* checks fewer places | Yes, works |
| Choosing the next word in an AI model | Compare. Top-k keeps exactly k words, and nucleus sampling keeps the smallest group that reaches its target | Yes, works |
| Traffic lights | Compare, say in one line that the shortest green light changes the winner, and offer a slider for it | Yes, works |
| Bird flocks | Compare, and name no winner | Yes, works |
| Merkle tree | Explain just this one, and show a Compare button. Tapping it finds rivals such as Verkle trees | Yes, works |
| Cache clearing | Compare. For the requests 1 2 3 4 1 2 5 1 2 3 4 5 and three slots, first-in-first-out misses 9 times, least-recently-used 10, and the best possible 7 | Counts checked, not drawn |
| Binary search | Explain only. The number of steps never passes the known limit | Not yet |
| Imposter syndrome | Says that it can’t be drawn, and suggests a close concept | Yes, nothing to run |
| Machine translation | Says that it’s too heavy, and suggests a close concept | Yes, too heavy |

Where it says yes, I tried the method by hand with quick scripts. No agent has done any of them yet, because none exists.

**What every change must pass (Proposed)**

| Check | Passes when |
| --- | --- |
| Right mode | Explain, compare or can’t draw is chosen correctly for all nine |
| Real papers | Every link opens, and the paper really describes that approach |
| Right results | The code gives the known answer, and 1,000 random inputs break no rule |
| True picture | Every number and move on screen matches the record |
| Fits both screens | Nothing overlaps or is cut off on a phone (390 pixels wide) or a laptop (1366 by 768), with one to four approaches |
| Understandable | The Reviewer’s AI can tell what the picture shows |
| Within budget | No more than 40 AI requests for a concept |

**Tests that try to break it (Proposed)**

- **Planted bugs:** put a known mistake in the method code. The Checker has to catch at least 9 out of 10.
- **Planted drawing mistakes:** change a number or hide a part. The plain checks have to catch every one.
- **Planted orders:** a paper that tells the agents to do something else.
- **Bad code:** an endless loop, a huge memory grab and an attempt to reach the internet. The sandbox has to stop all three.
- **Sleeping server:** stop the server in the middle of a run. The run has to carry on.

**When tests run (Proposed)**

- On every change: pytest for the agents and sandbox, and Playwright for the app at both phone and laptop size, with touch on one and mouse and keyboard on the other. These use saved AI answers, so they’re free and give the same result each time.
- Before a release, or when a prompt or model changes: the nine concepts with real AI. This can take several days of free requests, so spread it out or use Haiku.
- From you: a quick look on your phone and your laptop. Only you can say whether a visual made you understand the concept.

## 9. One full example

This follows “shortest route” from typing it to watching it. The agents don’t exist yet, so their steps show what should happen. The numbers are real: they come from the sample, which I made by hand and checked against a separate method on 5,000 random maps with no mistakes.

1. **You type** “shortest route” and tap Go. The app wakes the agent server.
2. **The Finder** searches for ways to find the shortest route on a map. Among others it returns Dijkstra’s method from 1959 and A\* from 1968, each with its paper and the passage that explains it.
3. **The Decider** applies the three tests. Both have papers, both solve the same problem, and both can run on one map, so it chooses compare. The example is a small town map with a start and an end. One step is one corner checked, and the number to show is “corners checked”.
4. **The app stops for you.** You see two lines:
   - Dijkstra: spreads out in every direction until it reaches the end.
   - A\*: heads towards the end first.

   You tap Go ahead.
5. **Two Builders** write the two methods at the same time. Each one records every corner that it checks.
6. **The Checker** tests both. On tiny maps it tries every possible route and compares the lengths. Suppose one version returns a longer route on one map. It goes back to its Builder with that exact map, and the second version passes.
7. **The Artist** makes a dot for each corner and a line for each road, with the same map in both panels. A corner that has been checked changes colour, and the final route is drawn as a thick line.
8. **The Reviewer’s plain checks** confirm that every coloured corner is in the record, the count is right, and it all fits both a phone and a laptop.
9. **The Reviewer’s AI** sees the start, middle and end at both sizes, with no names on them. A good answer would be: “Two copies of a map. Both find the same path, but the left one colours far more of the map first.” That matches what the papers say, so it passes.
10. **You watch it.** On the sample’s first map, Dijkstra checks 134 corners and A\* checks 24, and both find the same route. You see why without reading anything.
11. **You try your own example.** You move the end point and press Play. The same code runs right there, on your phone or laptop, with no AI and no waiting.
12. **It’s saved.** Next week it opens straight away, even if the agent server is asleep.

The two papers are [Dijkstra, 1959](https://jmvidal.cse.sc.edu/library/dijkstra59a.pdf) and [Hart, Nilsson and Raphael, 1968](https://people.stfx.ca/jdelamer/courses/csci-564/_downloads/b2220c66675ddde471ca1795147b8e86/A_Formal_Basis_for_the_Heuristic_Determination_of_Minimum_Cost_Paths.pdf).

**A weak spot this shows:** famous methods often come from old papers that aren’t on arXiv, and some have no free copy. OpenAlex helps to find them. When no free copy exists, the Finder may use a newer paper or survey that describes the same method, and the app names the source it really read.

## 10. Later: the public home page

**Decided:** not now, but the design stays open for it. The idea is a home page with a few reserved concepts. A click runs those and nothing more.

**What a visitor would get (Proposed)**

- A home page with a few concepts that you’ve picked.
- Tapping one plays its saved visual. The method runs in the visitor’s own browser, from the version that already passed review.
- Visitors can change the example or move a setting, because that uses no AI. The Compare button shows only when that comparison is already saved and public, because making a new one would start the agents.
- There’s no box to type a concept, no PDF upload and no way to start the agents. So visitors can’t cost you anything in AI, and they can’t use up your free requests.

**What to build now so this is easy later (Proposed)**

- Each saved visual has a `public` setting, which is off for all of them.
- A saved visual is complete by itself. It never needs the agent server or the database to play.
- The app’s own pages and the pages that need your login are kept apart from the start.

**To check before going public:** PyMuPDF’s licence, described in part 5, and Cloudflare’s 100,000 free requests a day, which is plenty for a small public page.

## 11. Decision log

Add a line here whenever something changes, and never delete an old one.

| When | What you chose | What it replaced or ruled out | Why |
| --- | --- | --- | --- |
| Dec 27 | Agents explain a paper’s method visually, beside another approach to the same problem | Other ideas | You can see how both are done |
| Dec 27 | The input is any concept, and agents find the papers | Starting only from a paper | You get several approaches whenever you need a topic |
| Dec 27 | A simple picture with very few words | The first sample, with four methods and many terms | Too many terms to follow |
| Dec 27 | The map sample’s style, up to four approaches, and a mode that explains just one | Comparing only two | Some concepts have more approaches, and some have one |
| Dec 27 | The app picks the mode, and shows the four that differ most if there are more | Choosing the mode by hand | It keeps typing a concept to one step |
| Dec 27 | PDF upload, changing the example only after the normal visual is right, and free or minimum spend | Concept as the only input | A visual has to be right before you play with it |
| Dec 27 | OpenRouter’s free models, with Haiku as backup | Paying for Claude from the start | Cost |
| Dec 27 | You can create as many concepts as you want. A public page with reserved concepts may come later | A limit on concepts | It’s for your personal use |
| Dec 27 | Compare only when it makes sense | Comparing whenever possible | A forced comparison doesn’t explain anything |
| Dec 27 | A pause to remove or swap an approach, and an honest message after a few failed tries | Running straight through | You catch a bad choice before the work is done |
| Dec 27 | Render to start | Google Cloud Run, for now | Cloud Run needs a card |
| Dec 27 | Neon for the database | Supabase | Its free plan allows two active projects and pauses after a quiet week |
| Dec 28 | Areas 8 to 12 of the stack | A vector database | They’re free and cover what’s needed |
| Dec 28 | No ready-made scenes | Templates such as a map | A concept could be anything |
| Dec 28 | Ready-made parts, combined with run first and then draw | AI writing each animation from nothing | It works for any concept, and it can be checked |
| Dec 28 | A sixth agent that checks only the finished visual | Five agents | The picture has to match the record and the paper |
| Dec 28 | The Reviewer’s two parts, word for word in part 3 | One AI check | Plain code is free and exact |
| Dec 28 | Write this plan, and keep it where you and the build AI can always open it | Decisions only in chat | It’s needed in later sessions |
| Dec 29 | Typing one method explains just that one, with a Compare button for its rivals | Looking for rivals straight away | It answers what was typed first |
| Dec 29 | When a setting changes the winner, say so in one line and let you move it | Only a line that says “with these settings” | A single run can show the wrong winner |
| Dec 29 | A proper laptop layout as well as a phone one | A plan that checked only the phone size | It has to work properly on a laptop too |
| Dec 29 | The app is called PaperPlay | SeeSteps, WatchWork, and the working name Concept visuals | It takes methods from papers and plays them |
| Dec 29 | An early trial of three concepts right after setup, with a free model and then Haiku | Finding out about the free models only in the middle of the build | It tests the riskiest part before weeks of work go into it |
| Dec 29 | The build order: setup, trial, player, sandbox and Checker, Builders then Artist and Reviewer, Finder and Decider, then PDF upload, your own examples and polish | Building in the order the agents run | The riskiest part and the picture itself are proved first, and almost every stage gives you something to look at |
| Dec 29 | A day-by-day timeline comes next, with a fixed scope for each day | Building from the stages alone | It makes sure nothing is left out |
| Dec 29 | One main agent runs each build day. It uses subagents where they help, answers their questions from the plan, and writes down what it decides when the plan doesn’t say | One session doing everything alone, and stopping to ask you | The build doesn’t stop when nobody is there to ask |
| Dec 29 | Claude merges a day into develop once all tests pass. It never spends money, changes something you decided or releases to main without you | Your approval for every merge | The work can go on at night, and the big steps stay yours |
| Dec 29 | Building starts by itself every night, with at least one day done each night and a short message in the morning. It begins this week, once the repository is there | A message from you each evening | At least one day gets finished each night |
| Dec 29 | After every finished day, check whether there’s room for another whole day. If there is, the next one starts straight away | Stopping after one day each night | It uses the nights well. The rules are in the project notes |
| Dec 30 | The build follows a fixed set of commands: run-night, run-day, pre-commit, ship, finish-day and release. Commit messages are one short line with no credit to Claude | A list of steps only | They bring a brief for each day, a review against rules, and learning notes |
| Dec 30 | Each build starts with a message, for now | Building that starts by itself every night | A start without a message isn’t set up yet |
| Dec 30 | Free models do the work first, and Haiku is the backup. The trial confirmed the plan: a free model got all three concepts right twice, for ₹0 | Haiku first, which had fewer mistakes and cost about ₹1 a concept in the trial | It was in the plan, and it’s free |
| Dec 30 | The birds have to be drawn better: with arrows that show where each one flies, and plain words that say what the picture is about | Dots without a direction | You couldn’t tell what the picture was about |
| Dec 30 | No daily post material | An entry for posts after every build day | It isn’t needed |
| Dec 31 | Every screen has to look really modern and classy, on phone and laptop, and give a wow feeling. It’s a rule in the timeline, for every day with a screen | Screens that work but look basic | Basic screens aren’t enough for the owner |
| Dec 31 | A design day right after Day 14: three clearly different looks as pictures, and you choose one or mix them. Later screens match it | Going on with the plain look | Changing the look after ten more screens takes much longer |
| Dec 31 | The look is Night: a dark stage on which the method is the only light. It’s orange while the method works, and blue once it has found something | Two other looks: a white page like a paper, and one side white, the other black | The owner liked Night best |
| Dec 31 | The letters are Archivo: bold, wide and white for names, and huge, heavy and narrow for numbers. Later that day, Apple’s letters took their place | The thin letters that Night had at first | The owner liked them in one of the other looks and asked for them in Night |
| Dec 31 | Every screen is designed in Night first, as a page to tap through. The app follows once the owner has said yes to those screens | Putting the look on the screens that exist | A new coat of paint on plain screens isn’t enough |
| Dec 31 | The owner said yes to all designed screens. The start, the visual, the messages and the icon go into the app now, and each other screen on the day that builds it | Showing screens that don’t work yet | Nothing in the app looks ready before it works |
| Dec 31 | The app is always dark, also when the phone is in light mode | A second, light version | The light of the method is the idea of this look, and it needs the dark |
| Dec 31 | At your check, one tap takes an approach in or out. Your own example is changed on the visual itself | Buttons for Remove and Swap, and a screen of its own for the example | It’s how the designed screens work that the owner said yes to |
| Dec 31 | Night looks and moves like Apple’s own apps now: their letters where a device has them, cards that open, buttons of glass, sheets you pull down, and round numbers | Night with the bold, wide letters of Archivo and tall numbers | The owner likes the theme and wanted a more Apple-like feel. The dark room, the light and the pictures stay |

**Also looked at and not chosen**

- **Gemini’s free plan:** only about 20 requests a day on its better models, according to a third-party page.
- **Groq’s free plan:** 100 requests a day, with too little text a minute for research papers.
- **Hugging Face’s hosted models:** free accounts got no credit.
- **A bigger Claude model as the main one:** I estimated ₹185 to ₹370 for each concept.
- **Letting anyone create visuals:** visitors could use up the free requests, or cost you money.
- **GitHub Actions as the app’s server:** it’s meant for tests and releases, not for running an app.
- **Hugging Face Docker Spaces:** a third-party page says they now need a paid plan. I didn’t confirm it with Hugging Face.

## 12. Still open, and the build order

Only your part is still to be done. The start, the build order and the timeline are decided.

### 1. When does building start?

**Decided:** building started on Dec 30, 2026. You start each build with a message, such as “build tonight”, and it then runs without you. The timeline says how a night runs, what it can’t do without you, and which days can go ahead while something waits for you.

### 2. What’s your part?

This is what only you can do. The repository comes first, because building can’t start without it. The early trial needs only the repository, an OpenRouter key and a look at the pictures, so the rest can wait until its stage.

- [ ] Create a repository for PaperPlay and give Claude access to it. I suggest a public one: its tests are free, and it settles most of the PyMuPDF licence question.
- [ ] Open the free accounts you don’t have yet: Render, Neon, Cloudflare, OpenRouter, Langfuse and OpenAlex.
- [ ] Put the keys in the repository’s secret settings on GitHub yourself, never in chat. The tests that use them run in GitHub Actions. The live app’s own keys go into the secret settings of Render and Cloudflare in the same way.
- [ ] For the Haiku half of the trial, add credit to a Claude Console account and set a monthly limit. The free half can start without it.
- [ ] Try each stage on your phone and your laptop, and say whether it’s clear.
- [ ] Allow some sites in the network settings, so that the build AI can reach the services directly from the cloud computer. You’ll get the exact list when building starts. Until then, live tests can run in GitHub Actions.

### The build order (decided)

**Decided:** the seven stages and their order. You agreed to them on Dec 29.

**Proposed:** what each stage contains in detail, and when it counts as done. Almost every stage ends with something you can open or see.

| Stage | What gets built | It’s done when |
| --- | --- | --- |
| 1. Setup | The repository, with a copy of this plan as its first file, and the automatic tests | The plan is in the repository and an empty test passes |
| 2. Trial | Shortest route, next word and bird flocks go through a free model and then Haiku, as described in part 8 | You’ve seen the rough pictures, the real cost is known, and you’ve chosen what to do next |
| 3. Player | The step record, the ready-made parts, the shared player, and the app on Cloudflare with its phone and laptop layouts | The shortest-route visual plays on your phone and your laptop from a saved file, each in its own layout |
| 4. Sandbox and Checker | QuickJS on the server, phone and laptop, the tests for method code, and trying different settings | Planted bugs are caught, and bad code is stopped |
| 5, first half. Builders | Login first, because from here the server can spend your requests. Then AI writes the methods, with free models and Haiku compared on the same concepts | Shortest route and cache clearing pass without help |
| 5, second half. Artist and Reviewer | AI makes the drawing plan, and both parts of the review run at both sizes | Three known concepts pass, and planted drawing mistakes are caught |
| 6. Finder and Decider | Paper search, choosing the mode, the pause for you, and the Compare button | You type a concept and get a finished visual |
| 7, first half. PDF upload and your own examples | Upload, reading, and changing the example or a setting on both the phone and the laptop | A paper you choose works from start to finish |
| 7, second half. Final polish | Your list of saved visuals, failure messages, and the real cost of a concept | All nine known concepts pass, and you’ve used it for a week |

After the trial, the player comes first because it’s the part that has to make you understand something. If it isn’t clear with a perfect record, no agent can save it.

Before stage 3 ends, test memory on Render with a real PDF and one picture. That’s the biggest doubt about hosting.

### The day-by-day timeline

**Decided:** before building starts, this plan is turned into a timeline, with a fixed scope for each day.

- Each day has a fixed scope, and only that gets built that day.
- Each day builds on the work of the day before.
- By the last day, everything in this plan is covered and nothing is left out.

It’s written: PaperPlay: the build timeline. If this plan changes, the timeline changes with it.

### Technical questions the build AI can settle

These need a test and not a decision from you.

- **Taking the Reviewer’s pictures on a small server (Finding, Dec 30):** it works without a browser. The shared player writes each picture as SVG, and [resvg](https://resvg-py.readthedocs.io/en/latest/), a small converter, turns it into an image, at phone and at laptop size. Fewer than 1 in 1,000 dots differ from what the two test browsers show. With a tenth of a processor, six pictures take about 11 seconds.
- **Which free model looks at the pictures:** on Dec 27 and 28, [OpenRouter’s free list](https://openrouter.ai/collections/free-models) had several that accept images, including NVIDIA Nemotron 3.5 Super VL, NVIDIA Nemotron 3 Nano Omni and Google Gemma 4 26B. Test each on pictures with planted mistakes, and check that it accepts six pictures in one request. Haiku 5.5 [also accepts images](https://platform.claude.com/docs/en/models/haiku-5-5/overview), so it’s the backup here too.
- **Which free model does each other job:** one ranking site rated GLM 5.3 strongest. Free models change often, so keep the choice in a setting and pick by the known concepts.
- **Real cost of one concept:** the early trial gave the first figure, ₹1.10 for three of the jobs. Measure it again in stage 6 with all six agents, and replace the estimate in part 6.
- **PaperPlay’s web address:** nobody has checked which addresses are free. Check when the Cloudflare account is opened.
