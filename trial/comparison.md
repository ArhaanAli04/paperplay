# Free or paid: the comparison

This page is written by `trial/compare.ts` from the saved runs. Don't change it by hand. What the runs mean is in `results.md`.

**The question:** can a free model get a concept right? The bar is that both methods are right within three tries, for at least two of the three concepts.

**The answer:** yes. Nemotron 3 Ultra passed it twice, with all three concepts, for ₹0. Claude Haiku passed it twice too, with fewer mistakes, for about one rupee a concept. Which one does the work is the owner's choice.

## By concept

| Concept | Model |  | Both methods right? | Tries | Drawing clear? | Requests | Time | Tokens in | Tokens out | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Shortest route | Nemotron 3 Ultra, free | first time | yes | 1 and 1 | no | 5 | 53 s | 18,387 | 13,301 | ₹0 |
| Shortest route | Nemotron 3 Ultra, free | second time | yes | 1 and 1 | yes | 5 | 116 s | 18,445 | 13,629 | ₹0 |
| Shortest route | Claude Haiku 5.5, paid | first time | yes | 1 and 1 | yes | 5 | 63 s | 25,777 | 14,083 | ₹0.89 |
| Shortest route | Claude Haiku 5.5, paid | second time | yes | 1 and 1 | yes | 5 | 58 s | 25,778 | 12,711 | ₹0.83 |
| How a chatbot picks its next word | Nemotron 3 Ultra, free | first time | yes | 1 and 1 | yes | 5 | 81 s | 28,451 | 14,540 | ₹0 |
| How a chatbot picks its next word | Nemotron 3 Ultra, free | second time | yes | 1 and 1 | yes | 5 | 42 s | 28,465 | 9,228 | ₹0 |
| How a chatbot picks its next word | Claude Haiku 5.5, paid | first time | yes | 1 and 1 | yes | 5 | 47 s | 40,298 | 10,334 | ₹0.86 |
| How a chatbot picks its next word | Claude Haiku 5.5, paid | second time | yes | 1 and 1 | yes | 5 | 40 s | 40,156 | 8,917 | ₹0.79 |
| How birds flock | Nemotron 3 Ultra, free | first time | yes | 2 and 1 | no | 7 | 279 s | 60,628 | 75,862 | ₹0 |
| How birds flock | Nemotron 3 Ultra, free | second time | yes | 2 and 1 | no | 7 | 186 s | 73,224 | 48,005 | ₹0 |
| How birds flock | Claude Haiku 5.5, paid | first time | yes | 1 and 1 | no | 6 | 91 s | 62,417 | 21,717 | ₹1.59 |
| How birds flock | Claude Haiku 5.5, paid | second time | yes | 1 and 1 | no | 6 | 98 s | 63,551 | 22,570 | ₹1.64 |

## By job

A free model may be good at one job and bad at another. Then each job gets the cheapest model that does it well.

| Job | Model | How good | Requests | Time | Tokens in | Tokens out | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Reading a paper | Nemotron 3 Ultra, free | 19 of 24 quotes are word for word | 12 | 101 s | 122,150 | 24,650 | ₹0 |
| Reading a paper | Claude Haiku 5.5, paid | 24 of 24 quotes are word for word | 12 | 177 s | 168,778 | 38,769 | ₹3.37 |
| Writing a method | Nemotron 3 Ultra, free | 10 of 12 right on the first try, 12 within three | 15 | 389 s | 42,373 | 108,250 | ₹0 |
| Writing a method | Claude Haiku 5.5, paid | 12 of 12 right on the first try, 12 within three | 12 | 148 s | 30,179 | 36,039 | ₹1.96 |
| Planning a drawing | Nemotron 3 Ultra, free | 3 of 6 clear | 7 | 265 s | 63,077 | 41,665 | ₹0 |
| Planning a drawing | Claude Haiku 5.5, paid | 4 of 6 clear | 8 | 73 s | 59,020 | 15,524 | ₹1.27 |

## How to read this

- **Tries** are for the two methods of a concept, in this order: Dijkstra and A*; Top-k and Nucleus; Three rules and Copy the neighbours.
- **Drawing clear?** was judged by eye. Haiku's were judged by the session that built this. Of the free model's, the owner understood the shortest route from the second time. For the other two there's no verdict of the owner's own: next word is noted as clear and the birds as not clear by the session that built this, and the owner didn't object.
- **Birds, first time:** the second try of the three rules is counted as right, by the check that was corrected afterwards. Its third try is still in the numbers. When the birds were asked for again that day, both methods were right on the first try. That isn't counted here, apart from the drawing plan.
- **Birds, second time:** the drawing plan is from the second time of asking. `results.md` has both stories.
- **The drawing question was improved** between the first and the second time. Haiku gets the improved one, so compare its drawings with the second time only.
- **Cost** covers only the three jobs that the trial has: reading, coding and drawing, for two methods. The finished app has more jobs. It's in rupees, at ₹93 for a dollar, as in `PLAN.md`.
