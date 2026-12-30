# day04-free-2

Model: `nvidia/nemotron-3-ultra-550b-a55b:free`. Three tries at most for each method.

| Concept | Method | Quotes found in the paper | Right? | Tries | What was wrong |
| --- | --- | --- | --- | --- | --- |
| Shortest route | Dijkstra | 2 of 2 | yes | 1 |  |
| Shortest route | A* | 1 of 2 | yes | 1 |  |
| How a chatbot picks its next word | Top-k | 2 of 2 | yes | 1 |  |
| How a chatbot picks its next word | Nucleus | 1 of 2 | yes | 1 |  |
| How birds flock | Three rules | 1 of 2 | no | 3 | 1. Move 1, bird 0: its speed is [0.03432516970875457,-0.4695032634281855]. The old speed plus avoid, match and centre, held to the top speed, gives [-0.15756683709827468,-0.3676583901488524].<br>2. Move 11, bird 0: "match" is [0.8864449308291165,-0.4628340789174482], but it has to point towards the average speed and direction of the birds near it, or be [0, 0] if there are none.<br>3. Move 3, bird 1: "match" is [-0.8943467332790376,0.44737447476707254], but it has to point towards the average speed and direction of the birds near it, or be [0, 0] if there are none. |
| How birds flock | Copy the neighbours | 2 of 2 | yes | 1 |  |

Drawing plan for Shortest route: usable

Drawing plan for How a chatbot picks its next word: usable
