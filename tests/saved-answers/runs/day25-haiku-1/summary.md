# day25-haiku-1

## Shortest route: ready, compare

- A*, try 1: right, with 201 examples
  - Left open by the paper: The paper leaves tie order open. Among equal values I settle the end place first, as the paper's goal-tie rule says, and otherwise the place that was found first.
- Dijkstra, try 1: right, with 202 examples
  - Left open by the paper: The paper doesn't say which of two places with equal distance is settled first. I take the one that was discovered earlier.

## Cache clearing: ready, compare

- Knows the future, try 1: right, with 202 examples
- Oldest goes, try 1: right, with 202 examples
- Longest unused goes, try 1: right, with 202 examples
  - Left open by the paper: Two pages never have the same last-use time, so no tie can occur. Places are kept in ascending slot-number order, and a free place is the lowest-numbered empty one.

## The Checker with the right programs

- route-dijkstra: the right code passed, tests written 1 times
- route-a-star: the right code passed, tests written 1 times
- next-word-top-k: the right code passed, tests written 3 times
  - the tests
  - all tests together
- next-word-nucleus: the right code passed, tests written 1 times
- birds-reynolds: the right code failed, tests written 3 times
  - initialVelocity
  - simultaneousUpdate
  - all tests together
  - centre is zero when no bird is within near; otherwise it points toward the centroid of the neighbours within near, measured on the shortest wrapped paths. Expected: [2.0575329242274165, 0.08286613156087697]. Got: [0, 0]. This was with the example {"size": 15.79068704880774, "birds": [{"id": 1, "x": 13.3052361777495, "y": 10.511479206682917, "angle": 5.83185414829379}, {"id": 0, "x": 15.362769101976916, "y": 10.594345338243794, "angle": 1.62078638951595}]} and the settings {"near": 4, "tooClose": 1.2, "speed": 0.4, "topSpeed": 0.6, "moves": 7, "noise": 0.491}, and random numbers from the seed 28. It went wrong in 170 of 202 examples.
  - match is zero when no bird is within near; otherwise it points toward the neighbours' mean velocity minus the bird's previous velocity. Expected: [-0.30214545289294686, -0.17642928454895715]. Got: [-0.15343058840090806, -0.09412255066109897]. This was with the example {"size": 11.78477343544364, "birds": [{"id": 2, "x": 10.427991132982573, "y": 5.736205575451873, "angle": 1.618120579731415}, {"id": 0, "x": 6.607394160457396, "y": 6.612066519838244, "angle": 2.321550511268708}, {"id": 1, "x": 1.4161278222195186, "y": 7.166486164999854, "angle": 2.746991709630872}]} and the settings {"near": 4, "tooClose": 1.2, "speed": 0.4, "topSpeed": 0.6, "moves": 1, "noise": 0.5}, and random numbers from the seed 90. It went wrong in 150 of 202 examples.
- birds-vicsek: the right code passed, tests written 1 times

17 requests so far for $0.2108, and 0 open questions.
