# What the trial showed

The question: can a free model get a concept right? "Right" means that the code for both methods passes every test within three tries. The bar is two of the three concepts.

## Day 4, first run: `nvidia/nemotron-3-ultra-550b-a55b:free`

**All three concepts are right, and five of the six methods were right on the first try.** One run can be lucky, so Day 5 does it again.

| Concept | Method | Right? | Tries | Where |
| --- | --- | --- | --- | --- |
| Shortest route | Dijkstra | yes | 1 | [code](runs/day04-free-2/route/dijkstra-1.js), [tests](runs/day04-free-2/route/dijkstra-1.test.json), [answer](runs/day04-free-2/requests/route-dijkstra-write-1.json) |
| Shortest route | A* | yes | 1 | [code](runs/day04-free-2/route/a-star-1.js), [tests](runs/day04-free-2/route/a-star-1.test.json), [answer](runs/day04-free-2/requests/route-a-star-write-1.json) |
| Next word | Top-k | yes | 1 | [code](runs/day04-free-2/next-word/top-k-1.js), [tests](runs/day04-free-2/next-word/top-k-1.test.json), [answer](runs/day04-free-2/requests/next-word-top-k-write-1.json) |
| Next word | Nucleus | yes | 1 | [code](runs/day04-free-2/next-word/nucleus-1.js), [tests](runs/day04-free-2/next-word/nucleus-1.test.json), [answer](runs/day04-free-2/requests/next-word-nucleus-write-1.json) |
| Birds | Copy the neighbours | yes | 1 | [code](runs/day04-free-2/birds/vicsek-1.js), [tests](runs/day04-free-2/birds/vicsek-1.test.json), [answer](runs/day04-free-2/requests/birds-vicsek-write-1.json) |
| Birds | Three rules | yes, **by the corrected check** | 2 | [code](runs/day04-free-2/birds/reynolds-2.js), [tests before the correction](runs/day04-free-2/birds/reynolds-2.test.json), [answer](runs/day04-free-2/requests/birds-reynolds-write-2.json) |

Every program was also read by hand. Each one really is the method that it claims to be.

### The mistake in our check

`summary.md` of that run says that the three bird rules were wrong three times. That isn't the whole truth:

1. **Try 1 was wrong.** Birds that were too close flew towards each other, and a random push was added that no rule asks for.
2. **Try 2 was right, and our check turned it down.** The paper says that nearer birds count more. The check only accepted a plain average.
3. **Try 3 was wrong, and our complaint led it there.** It said that the push has to point "towards the average speed", when it has to point towards the *difference* to the bird's own speed.

The check and its wording are corrected in `concepts/birds.ts`. All 15 planted mistakes are still caught, and so are three mistakes like the ones this model made. Then the birds were asked for again from the start.

### Birds again, with the corrected check

| Concept | Method | Right? | Tries | Where |
| --- | --- | --- | --- | --- |
| Birds | Three rules | yes | 1 | [code](runs/day04-free-3/birds/reynolds-1.js), [tests](runs/day04-free-3/birds/reynolds-1.test.json), [answer](runs/day04-free-3/requests/birds-reynolds-write-1.json) |
| Birds | Copy the neighbours | yes | 1 | [code](runs/day04-free-3/birds/vicsek-1.js), [tests](runs/day04-free-3/birds/vicsek-1.test.json), [answer](runs/day04-free-3/requests/birds-vicsek-write-1.json) |

### What each concept needed

| Concept | Requests | Tokens in | Tokens out | Time with the model |
| --- | --- | --- | --- | --- |
| Shortest route | 5 | 18,387 | 13,301 | 53 seconds |
| Next word | 5 | 28,451 | 14,540 | 81 seconds |
| Birds, first time, no drawing plan | 6 | 40,890 | 62,576 | 221 seconds |
| Birds, again | 5 | 48,333 | 34,328 | 132 seconds |

21 requests, all free. OpenRouter's count for the day ended at 22, with the one from Day 3.

### By job

- **Reading: good.** The forms were good enough for every method to come out right, also from the two old scans, and they list what a paper leaves open. But for three of the six papers, one of the two quotes isn't word for word: shortened with dots, or put together from two places. A quote that isn't found word for word must never be shown as one.
- **Coding: very good.** See above.
- **Drawing: right in shape, weak in sense.** All three plans were accepted, because the check only looks at the shape. Read by hand:
  - *Next word:* clear. One bar for each word, and the picked one stands out.
  - *Shortest route:* at the end it lights up every place and every road, not only the route that was found. Our sample plan about sorting ends the same way, so it may have been led there.
  - *Birds:* takes each bird's direction from a fact that only one of the two methods records.
- **Right isn't the same as clear.** In the second birds run, the three rules are all followed, but the pushes are so strong that the flock is only 42 percent aligned after 40 moves. The other method reaches 95. A viewer would think that the famous method doesn't work.

## `z-ai/glm-5.3:free`

Not measured. It was the first choice, and turned away every request on Day 3 and Day 4 because its provider was busy.
