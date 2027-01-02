# Day 28: The Reviewer, part one: plain checks

Date: 2027-01-02 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day28-reviewer-checks`

## Scope

1. Read the finished drawing back, and compare it with the record: every number, every move, and every colour that stands for a fact. No AI
2. Nothing overlaps or leaves the picture, on the phone and on the laptop, at every step
3. A complaint names the size, the step and what's wrong
4. The server's Reviewer uses it, and a drawing with a mistake goes back to the Artist
5. At least 20 planted mistakes, all of them caught, while good drawings pass

**From earlier days:** every drawn part carries its id and its values (Day 9). The Artist goes on until the newest plan has no complaint (Day 27).

## Current behavior

The Artist's plan is tried in the player, which says what doesn't fit. Nobody looks at what comes out. The Reviewer is a stand-in that lets everything through.

## Why it matters

| Deliverable | What goes wrong without it |
| --- | --- |
| Its own way from the record to the facts | The player counts one step too few, and a check that uses the player's own numbers agrees with it |
| Every step, not three of them | Step 1, 5 and 10 are right, and at step 7 a name lies on a road |
| The drawing itself, not only the list | The list says “result”, and the circle is painted grey |
| The size and the step in each complaint | “The label overlaps” helps nobody who has to mend it |

## The concept

**Work it out twice.** The player turns a record into a list of shapes, and the list into a drawing. The Reviewer goes from the record straight to what has to be there, with code of its own, and compares. Two programs rarely make the same mistake at the same place, so where they agree, both are most likely right. Only the smallest rules are shared, such as what a name in braces means.

**Measure, don't ask.** The check may not ask the player which scale it used for a map, or a wrong scale would be right. It measures the scale in the pictures: most parts agree on one, and the one that doesn't stands out. The same way finds a name that jumps, or a dot that is larger than the others.

**Code before AI.** Whether 4 is 5, or whether two boxes overlap, is a question with one answer. Code gives it at every step for nothing. An AI is for what has no such answer, like whether a person would understand the picture. That's Day 29.

**Who checks the checker?** Planted mistakes. A check that never finds anything looks the same as a picture without mistakes, until somebody puts one in.

**Usual mistakes:** a check that only looks at the list and never at the drawing. Limits so loose that they let everything through, or so tight that good drawings fail. Twenty complaints about one mistake.

## Decisions

**1. Where does it run?**
- A. In Python, beside the other agents.
- B. In TypeScript, beside the player, as a small program like the ones before.
- **Taken:** B. It has to see exactly what the app draws, and so there is only one player.

**2. What does it compare?** Three things, each with the one before: what the record says, the list of shapes, and the drawn forms with their paint.

**3. What about moves?** A map keeps one scale for all steps and all approaches. A row, a column and a table keep their order. What the record doesn't move may not move. An arrow points the way it goes, except when it leaves on one side and comes back on the other.

**4. May anything ever touch?** Only parts that the record itself moves through a free room, like two birds. A name may never lie on another name, on a part or on a line, and it has to be nearer to its own dot than to any other.

**5. How often is one mistake named?** Once, at the first step where it shows up, with the number of further steps. At most 20 in all.

**6. What happens with a drawing that has one?** Its complaint is written to that plan, and the run goes back to the Artist. The three tries count together, whoever found the mistake. This was planned on Day 27. Otherwise the run would stop here until tomorrow's work, or show a wrong picture.

## UI integration

The Reviewer's screen of Day 23 shows a real number now: how many pictures were compared, and that all of them are right. If not, it says that the Artist tries again.

## Live requests

None.

## Outcome

- **35 of 35 planted mistakes are caught,** each at one step and one size, with a complaint that names both and has nothing to say about the others. 27 of them are in the list, and 8 only in the drawing.
- **Good drawings pass:** nine concepts with one to four approaches, and more than 6,000 random ones.
- **About 15,000 random mistakes were planted too,** to look for holes. They showed eight, such as a dot that is half as large again, a name that jumps, and a crossed-out part without its cross. All are closed. What still passes can't be seen: a bird that is half a pixel late, and a box that is painted in another order without covering anything.
- **Found in the player, and mended:** a name could stand on a line when a better place was a little further around. Now it stands on one only if there is no other place at all. All saved pictures are the same as before.
- **Long visuals are laid out five times faster.** For a flock, every step looked through all the other steps again. With 300 steps and four approaches, comparing all 2,400 pictures went from 14 seconds to 3.
- **With Render's limits,** comparing the 164 pictures of the birds takes about 5 seconds and no more memory than drawing does.
- **A whole run uses it:** the complaint reaches the Artist word for word, three drawings with mistakes end the run with the tested code kept, and a server that goes away in between doesn't look at the same drawing twice.
- **Not checked:** a drawing by a real model. That comes with Day 27's live test.
