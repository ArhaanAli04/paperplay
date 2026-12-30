# What the trial showed

The question: can a free model get a concept right? "Right" means that the code for both methods passes every test within three tries. The bar is two of the three concepts.

## In one look

| | Free, Day 4 | Free, Day 5 | Haiku, first | Haiku, second |
| --- | --- | --- | --- | --- |
| Concepts right within three tries | 3 of 3 | 3 of 3 | 3 of 3 | 3 of 3 |
| Methods right on the first try | 5 of 6 | 5 of 6 | 6 of 6 | 6 of 6 |
| Drawing plans that make sense | 1 of 3 | 2 of 3 | 2 of 3 | 2 of 3 |
| Requests | 21 | 19 | 16 | 16 |
| Cost for all three concepts | ₹0 | ₹0 | ₹3.34 | ₹3.26 |

`comparison.md` has the numbers for each concept and each job.

**A free model can get a concept right.** Nemotron 3 Ultra did it twice in a row, and Claude Haiku 5.5 did it with fewer mistakes, for about one rupee a concept. Both plan a good drawing when the question is clear. Both still fail when everything moves.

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

## Day 5, second run: the same model

Reading and coding were asked exactly as before. Only the question about drawing was changed, as planned after Day 4.

| Concept | Method | Right? | Tries | Where |
| --- | --- | --- | --- | --- |
| Shortest route | Dijkstra | yes | 1 | [code](runs/day05-free-1/route/dijkstra-1.js), [tests](runs/day05-free-1/route/dijkstra-1.test.json), [answer](runs/day05-free-1/requests/route-dijkstra-write-1.json) |
| Shortest route | A* | yes | 1 | [code](runs/day05-free-1/route/a-star-1.js), [tests](runs/day05-free-1/route/a-star-1.test.json), [answer](runs/day05-free-1/requests/route-a-star-write-1.json) |
| Next word | Top-k | yes | 1 | [code](runs/day05-free-1/next-word/top-k-1.js), [tests](runs/day05-free-1/next-word/top-k-1.test.json), [answer](runs/day05-free-1/requests/next-word-top-k-write-1.json) |
| Next word | Nucleus | yes | 1 | [code](runs/day05-free-1/next-word/nucleus-1.js), [tests](runs/day05-free-1/next-word/nucleus-1.test.json), [answer](runs/day05-free-1/requests/next-word-nucleus-write-1.json) |
| Birds | Copy the neighbours | yes | 1 | [code](runs/day05-free-1/birds/vicsek-1.js), [tests](runs/day05-free-1/birds/vicsek-1.test.json), [answer](runs/day05-free-1/requests/birds-vicsek-write-1.json) |
| Birds | Three rules | yes | 2 | [code](runs/day05-free-1/birds/reynolds-2.js), [tests](runs/day05-free-1/birds/reynolds-2.test.json), [answer](runs/day05-free-1/requests/birds-reynolds-write-2.json) |

**The one mistake was the same as on Day 4:** the first version of the three bird rules added a random push that no rule asks for. The settings contain "noise", and the text says to use only the settings that this method needs. The complaint led it straight to the cause, and the second version only took that part out.

### The drawings

| Concept | Picture | Read by hand |
| --- | --- | --- |
| Shortest route | [sheet](runs/day05-free-1/pictures/route.png) | Clear. Only the route that was found lights up, and one side checked 9 places, the other 5 |
| Next word | [sheet](runs/day05-free-1/pictures/next-word.png) | Clear. The picked word is blue, and the kept ones stay orange: 3 on one side, 6 on the other |
| Birds | [sheet](runs/day05-free-2/pictures/birds.png) | Weak. The model chose dots, so nobody sees which way a bird flies, and that is the whole point |

For comparison, [the sheet from Day 4's plan](runs/day04-free-2/pictures/route.png) turns the whole map blue at the end.

**What was wrong with our question on Day 4:** it didn't say that a route can be marked, although `PLAN.md` has that. Its sample ended with everything lit up. It also didn't say how to draw things that move. All three are in the question now, and plain code checks that every name in a drawing plan really exists for both methods.

**The birds' plan took four requests.** Two answers were turned down for real mistakes. Then the check learned to name every mistake at once, because there's only one repair. The third and fourth answers were turned down only for using the step's own number, which every step has, so the check was too strict once more. The fourth one was judged again without a new request.

### What the owner said

- **Shortest route:** understood.
- **Next word and birds:** no verdict of the owner's own. The first question was what these two pictures are, and what they're for. After that was explained, next word was noted as clear and the birds as not clear, and the owner didn't object. That isn't the same as understanding them.

So a sheet doesn't explain itself. Somebody who sees "How a chatbot picks its next word" with nine grey bars doesn't know what the problem is, what the bars stand for, or why it matters. A map needs no such words, because everybody knows what a map is for.

### What each concept needed

| Concept | Requests | Tokens in | Tokens out | Time with the model |
| --- | --- | --- | --- | --- |
| Shortest route | 5 | 18,445 | 13,629 | 116 seconds |
| Next word | 5 | 28,465 | 9,228 | 42 seconds |
| Birds | 7 | 73,217 | 54,605 | 211 seconds |
| Birds, the drawing plan again | 2 | 38,081 | 8,577 | 40 seconds |

OpenRouter's count for the day ended at 41, with Days 3, 4 and 5 together.

### What this means for the app

- **Builders:** free models are good enough for the code. Three tries are enough.
- **Artist:** give it good samples, show it which names exist, and check its plan with plain code before anything is drawn.
- **Moving things:** the player has to make it easy to show a direction. Day 7 has to put that into the drawing plan.
- **A few words first:** before anything moves, one plain line has to say what the problem is and what the shapes stand for.

## Day 6: `claude-haiku-5-5`, twice

Reading and coding were asked exactly as on Days 4 and 5. Drawing was asked with the improved question.

**All twelve methods were right on the first try.** Each program was also read by hand, and each one really is the method that it claims to be. The code is in [the first run](runs/day06-haiku-1) and [the second run](runs/day06-haiku-2).

### By job, against the free model

- **Reading: better.** All 24 quotes are word for word in the papers. With the free model it was 19 of 24.
- **Coding: a little better.** 12 of 12 on the first try, against 10 of 12. It didn't fall for the random push in the three bird rules, which the free model added both times.
- **Drawing: the same.** The [shortest route](runs/day06-haiku-2/pictures/route.png) and the [next word](runs/day06-haiku-2/pictures/next-word.png) are clear, and [the birds](runs/day06-haiku-2/pictures/birds.png) aren't. Here too, each bird is a dot, so nobody sees which way it flies.
- **Time: mixed.** Both runs together, coding took 148 seconds against 389, and drawing 73 against 265. Reading took longer, 177 seconds against 101.

### What went wrong

- **A false sentence under the birds, both times.** The record says that 95 percent fly the same way. The caption says "95 birds fly as one" in one run and "Flock aligned: 95 birds" in the other, and there are only 24 birds. Every number in it is really in the record, so a plain check of numbers lets it pass.
- **Right, and still not a good picture.** Papers leave the strength of the three bird rules open. With Haiku's choices, 61 percent of the birds fly the same way at the end of the first run, and only 21 percent at the end of the second. Both follow the paper, but a viewer of the second one would think that the famous method doesn't work.
- **The birds' drawing plan needed its one repair in both runs.** The check named every mistake at once, and the second answer was usable.

### What it cost

| | Reading | Coding | Drawing | Together |
| --- | --- | --- | --- | --- |
| All three concepts, both runs | ₹3.37 | ₹1.96 | ₹1.27 | ₹6.60 |
| One concept with two methods, on average | ₹0.56 | ₹0.33 | ₹0.21 | ₹1.10 |

Shortest route and next word cost about ₹0.85 each, and the birds about ₹1.60. The finished app also has a Finder, a Decider and a Reviewer. They don't exist yet, so nobody has measured them.

### What this means for the app

- **Builders:** both models are good enough. Three tries are enough.
- **Reviewer:** its AI part has to read the words under the picture too, and ask what a number stands for. A percentage isn't a number of birds.
- **Free choices:** when a paper leaves a number open, a method can be right and still look broken. Try a few values, and keep one that shows what the paper describes.

## `z-ai/glm-5.3:free`

Not measured. It was the first choice, and turned away every request on Day 3 and Day 4 because its provider was busy. Day 5 didn't need a second model, because the first one passed the bar twice.
