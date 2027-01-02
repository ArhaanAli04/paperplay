# day25-free-1

## Shortest route: ready, compare

- A*, try 1: right, with 202 examples
  - Left open by the paper: Tie-breaking among non-goal nodes with equal f: choose the one with smaller g (and if g equal, the one discovered earlier).
  - Left open by the paper: Closed nodes never reopened due to consistent heuristic (Euclidean distance) and problem statement 'won't look at it again'.
- Dijkstra, try 1: right, with 201 examples
  - Left open by the paper: The paper does not specify tie-breaking when multiple nodes in set B have the same minimum distance. I choose the one that was added to B first (insertion order).

## Cache clearing: ready, compare

- Knows the future, try 1: not tested yet
  - Left open by the paper: The paper doesn't specify tie-breaking when multiple cached pages have the same farthest next request; I choose the smallest page number.
- Oldest goes, try 1: right, with 202 examples
- Longest unused goes, try 1: wrong
  - On a load, the page is not in the previous held list and the new slot is the smallest free slot. Expected: 1. Got: 2. This was with the example {"requests": [3], "slots": [{"slot": 2}, {"slot": 1}]}, and random numbers from the seed 73. It went wrong in 93 of 202 examples.
  - Every step matches the correct LRU simulation (kind, facts, count). Expected: {"page": 3, "slot": 1, "held": [{"page": 3, "slot": 1}]}. Got: {"page": 3, "slot": 2, "held": [{"page": 3, "slot": 2}]}. This was with the example {"requests": [3], "slots": [{"slot": 2}, {"slot": 1}]}, and random numbers from the seed 73. It went wrong in 93 of 202 examples.
  - The held list is always sorted by slot number. Expected: held sorted by slot. Got: [{"page": 2, "slot": 2}, {"page": 10, "slot": 1}]. This was with the example {"requests": [2, 10], "slots": [{"slot": 2}, {"slot": 1}]}, and random numbers from the seed 174. It went wrong in 88 of 202 examples.
- Longest unused goes, try 2: right, with 202 examples
  - Left open by the paper: The paper doesn't specify tie-breaking for equal recency. I evict the page in the smallest slot number when ages tie.
- Knows the future is out. No model gave an answer that can be used.

20 requests so far for $0.0000, and 0 open questions.
