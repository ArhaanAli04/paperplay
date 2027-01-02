# Day 29: The Reviewer, part two: an AI looks

Date: 2027-01-02 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day29-reviewer-looks`

## Scope

1. Six pictures of a drawing, from the start, the middle and the end at both sizes, go to a model that can see. It isn't told the concept, the paper or the names of the approaches
2. Another request compares what it saw with what the papers say
3. If it couldn't tell, the Artist gets the complaint. After three tries the run stops, says so, and keeps the tested code
4. “Try the drawing again” on such a run, with `POST /runs/{id}/redraw`
5. The best free model for looking, found with good drawings and with ones that are unclear on purpose

**From earlier days:** pictures without a browser (Day 13), the one function that talks to models (Day 18), three tries for a drawing (Day 27), and the plain checks that come first (Day 28).

## Current behavior

Every number and every move in a drawing is compared with the record. Nobody asks if a person would understand it. A run without a clear drawing ends, and the only way on is a new run that writes and tests all the code again.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Somebody who isn't told anything | Whoever knows that it's about the shortest route sees the shortest route in any map |
| Two requests in place of one | A model that gets the pictures and the right answer together says yes, and finds reasons for it |
| Words copied from what was seen | “They understood it” is easily said. A sentence that shows it isn't |
| Keeping the tested code | Writing and testing it again would cost most of a concept's requests |

## The concept

**A blind test.** Show a drawing to somebody who knows nothing and ask what they see. Only their answer says if it's clear. Asking “is this clear?” doesn't, because most people, and most models, say yes to be kind.

**Separate the witness from the judge.** The first request sees and doesn't know. The second one knows and doesn't see. So the right answer can't lead the first one, and the second one can't excuse a bad picture that it likes.

**Evidence, not opinions.** For everything that the judge counts as understood, it has to copy the words that show it. Plain code looks if they're really there. If not, the answer isn't taken.

**Plain code has the last word.** The judge answers four small questions with yes or no: the problem, each approach, the difference, and each puzzle. The code puts them together. A judge that says “fine on the whole” while one approach wasn't understood doesn't get past that.

**Usual mistakes:** telling the model what to look for. Sending the names along in the picture itself. Testing such a check only with good pictures, so that one that always says yes looks perfect.

## Decisions

**1. What does the one who looks know?** That it's a short film with one or more sides, which picture comes when, and what the colours always mean. Nothing else. The approaches are called “First” and “Second” in the pictures, also where a sentence would give a name away.
- The colours are explained because six still pictures have less to go by than a film. Somebody who watches it sees orange move on and leave yellow behind.

**2. Six pictures or one?** Six, each behind a few words that say which one it is. For a model that takes fewer, all six go on one sheet, three rows of phone beside laptop.

**3. Is the judge one request or several?** One, for everything together. With a run's 40 requests in mind, a look costs two.

**4. What is a puzzle?** Whoever looks also lists what doesn't fit together, like “95 birds” for 95 percent. The judge, who knows better, says which of these are really wrong. Only those count, because models like to find something.

**5. What if no model can look?** The run stops and says that the drawing is finished but nobody could look at it. “Try the drawing again” then looks at the same drawing once more, and doesn't make a new one.

**6. What does “Try the drawing again” give?** Three more tries, and all 40 requests anew, because the owner asked for it. The Artist still sees what was wrong before. The day's limit holds.

**7. When can a drawing be tried again?** When a run has stopped and everybody who is still in it passed the tests. The database decides that in one place, `can_redraw`.

## UI integration

- A run that stopped at the drawing has two buttons now: “Try the drawing again” in front, and “Start over” below it. The reason stands above them, as before.
- After a press, the same page goes on with the Artist. A server that went to sleep meanwhile wakes up first, and the page says so.
- The Reviewer says “6 pictures to look at” and then “6 pictures looked at”. With the stand-ins it still only says how many pictures were compared, because nobody looks there.

## Live requests

About 30 to the free models, on January 3, when there are new ones. First, each candidate looks at the same few drawings, good and unclear. Then the best one looks at all 12, and the second request judges each. `"what": "reviewer"` in `.github/ask/live.json` starts it, and with 0 requests it only lists the free models that can see.

On January 2, OpenRouter had five of them, besides its own `openrouter/free`, which picks any: `nvidia/nemotron-3.5-super-vl:free`, `google/gemma-4-31b-it:free`, `google/gemma-4-26b-a4b-it:free`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` and `particle-ai/particle-1:free`.

1. Four of them (not the smaller Gemma) look at three drawings each: `birds-by-a-model`, `the-opposite` and `asleep`. That's 12 requests.
2. The best one looks at the other nine, and all 12 are judged. That's 21.
3. If one unclear drawing gets through, or a good one doesn't, mend the instructions once and ask again only for these.

## Outcome

- **Every way it can go works with made-up answers:** clear at once, unclear and then clear, unclear three times, tried again, no model that can look, and a server that goes away between the two requests. What somebody saw is kept then, and nobody is asked for it again.
- **Twelve drawings for the test:** six good ones, three by hand and three by the real Artist, and six that are unclear on purpose. All twelve pass every plain check, so numbers alone can't tell them apart.
- **One repair besides:** Render's deploy of Day 27 failed after 23 seconds, and nothing here noticed it. The same version went through at the second try, so the code wasn't the cause. `deploy.yml` now waits for the real result, and tries once more.
- **Not checked yet:** which model sees best, and if it tells these twelve apart. That's the live test.
