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
- Knows the future is out. Nobody found tests for it that hold, so nobody can say if it's right.

## The Checker with the right programs

- route-dijkstra: the right code passed, tests written 1 times
- route-a-star: the right code passed, tests written 1 times
- next-word-top-k: the right code passed, tests written 3 times
  - the tests
  - all tests together
- next-word-nucleus: the right code passed, tests written 1 times
- birds-reynolds: the right code failed, tests written 2 times
  - initialVelocity
  - simultaneousUpdate
  - The result has to be the same as from a slow and simple way. A straightforward simulation of the three rules for small examples. Expected: {"aligned": 60}. Got: {"aligned": 99}. This was with the example {"size": 21.642527647782117, "birds": [{"id": 0, "x": 6.640392473128681, "y": 5.174936929253621, "angle": 4.459508569140524}, {"id": 1, "x": 6.790632506670912, "y": 8.668904550557295, "angle": 5.460188377551178}]} and the settings {"near": 4, "tooClose": 1.2, "speed": 0.4, "topSpeed": 0.6, "moves": 4, "noise": 0.1661}, and random numbers from the seed 76. It went wrong in 9 of 202 examples.
- birds-vicsek: the right code passed, tests written 1 times

30 requests so far for $0.0000, and 0 open questions.
