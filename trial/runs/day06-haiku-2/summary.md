# day06-haiku-2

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
| Shortest route | read | 2 | 19585 | 6957 | 33 | $0.0054 |
| Shortest route | write | 2 | 4534 | 3730 | 15 | $0.0023 |
| Shortest route | draw | 1 | 1659 | 2024 | 10 | $0.0012 |
| How a chatbot picks its next word | read | 2 | 34973 | 4556 | 21 | $0.0058 |
| How a chatbot picks its next word | write | 2 | 3632 | 3118 | 14 | $0.0019 |
| How a chatbot picks its next word | draw | 1 | 1551 | 1243 | 6 | $0.0008 |
| How birds flock | read | 2 | 29831 | 5871 | 27 | $0.0059 |
| How birds flock | write | 2 | 6772 | 11909 | 48 | $0.0066 |
| How birds flock | draw | 2 | 26948 | 4790 | 23 | $0.0051 |

Drawing plan for Shortest route: usable

Drawing plan for How a chatbot picks its next word: usable

Drawing plan for How birds flock: usable
