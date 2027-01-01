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

11 requests so far for $0.1185, and 0 open questions.
