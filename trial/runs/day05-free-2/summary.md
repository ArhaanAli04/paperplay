# day05-free-2

Model: `nvidia/nemotron-3-ultra-550b-a55b:free`. Three tries at most for each method.

| Concept | Method | Quotes found in the paper | Right? | Tries | What was wrong |
| --- | --- | --- | --- | --- | --- |
| How birds flock | Three rules | 1 of 2 | yes | 2 | 1. Move 1, bird 0: its speed is [-0.16705368595512016,-0.5164337899843816]. The old speed plus avoid, match and centre, held to the top speed, gives [-0.15756683709827468,-0.3676583901488524]. |
| How birds flock | Copy the neighbours | 2 of 2 | yes | 1 |  |

| Concept | Job | Requests | Tokens in | Tokens out | Seconds | Cost |
| --- | --- | --- | --- | --- | --- | --- |
| How birds flock | draw | 2 | 38081 | 8577 | 40 | $0.0000 |

Drawing plan for How birds flock: not usable. The sentence for "move" uses {n}, but that step has no such fact.
