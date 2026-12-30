# day06-haiku-1

Model: `claude-haiku-5-5`. Three tries at most for each method.

| Concept | Method | Quotes found in the paper | Right? | Tries | What was wrong |
| --- | --- | --- | --- | --- | --- |
| Shortest route | Dijkstra | 2 of 2 | yes | 1 |  |
| Shortest route | A* | 2 of 2 | yes | 1 |  |
| How a chatbot picks its next word | Top-k | 2 of 2 | yes | 1 |  |
| How a chatbot picks its next word | Nucleus | 2 of 2 | yes | 1 |  |
| How birds flock | Three rules | 2 of 2 | yes | 1 |  |
| How birds flock | Copy the neighbours | 2 of 2 | yes | 1 |  |

| Concept | Job | Requests | Tokens in | Tokens out | Seconds | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| Shortest route | read | 2 | 19585 | 7926 | 36 | $0.0059 |
| Shortest route | write | 2 | 4533 | 3952 | 17 | $0.0024 |
| Shortest route | draw | 1 | 1659 | 2205 | 10 | $0.0013 |
| How a chatbot picks its next word | read | 2 | 34973 | 5123 | 24 | $0.0061 |
| How a chatbot picks its next word | write | 2 | 3774 | 2948 | 13 | $0.0019 |
| How a chatbot picks its next word | draw | 1 | 1551 | 2263 | 11 | $0.0013 |
| How birds flock | read | 2 | 29831 | 8336 | 36 | $0.0072 |
| How birds flock | write | 2 | 6934 | 10382 | 41 | $0.0059 |
| How birds flock | draw | 2 | 25652 | 2999 | 14 | $0.0041 |

Drawing plan for Shortest route: usable

Drawing plan for How a chatbot picks its next word: usable

Drawing plan for How birds flock: usable
