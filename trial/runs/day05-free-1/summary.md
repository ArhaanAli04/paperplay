# day05-free-1

Model: `nvidia/nemotron-3-ultra-550b-a55b:free`. Three tries at most for each method.

| Concept | Method | Quotes found in the paper | Right? | Tries | What was wrong |
| --- | --- | --- | --- | --- | --- |
| Shortest route | Dijkstra | 1 of 2 | yes | 1 |  |
| Shortest route | A* | 2 of 2 | yes | 1 |  |
| How a chatbot picks its next word | Top-k | 2 of 2 | yes | 1 |  |
| How a chatbot picks its next word | Nucleus | 2 of 2 | yes | 1 |  |
| How birds flock | Three rules | 1 of 2 | yes | 2 | 1. Move 1, bird 0: its speed is [-0.16705368595512016,-0.5164337899843816]. The old speed plus avoid, match and centre, held to the top speed, gives [-0.15756683709827468,-0.3676583901488524]. |
| How birds flock | Copy the neighbours | 2 of 2 | yes | 1 |  |

| Concept | Job | Requests | Tokens in | Tokens out | Seconds | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| Shortest route | read | 2 | 14024 | 3826 | 15 | $0.0000 |
| Shortest route | write | 2 | 3005 | 5416 | 24 | $0.0000 |
| Shortest route | draw | 1 | 1416 | 4387 | 78 | $0.0000 |
| How a chatbot picks its next word | read | 2 | 24776 | 2762 | 13 | $0.0000 |
| How a chatbot picks its next word | write | 2 | 2350 | 2740 | 12 | $0.0000 |
| How a chatbot picks its next word | draw | 1 | 1339 | 3726 | 16 | $0.0000 |
| How birds flock | read | 2 | 22275 | 3566 | 17 | $0.0000 |
| How birds flock | write | 3 | 12868 | 35862 | 129 | $0.0000 |
| How birds flock | draw | 2 | 38074 | 15177 | 66 | $0.0000 |

Drawing plan for Shortest route: usable

Drawing plan for How a chatbot picks its next word: usable

Drawing plan for How birds flock: not usable. "number" needs "from": "count" and a label.
