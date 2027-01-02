# Third design day: the agents lead the screens

Date: 2027-01-02 · Phase 5: Builders, Artist and Reviewer · Branch: `feature/day29c-agents-look`

## Scope

The owner found that the screens say too little about the agents at work. A demo showed four ideas: the handoffs, the drawings that came back, the real code with a log, and exact values. The owner kept all four, on phone and laptop. This day builds them into the app, with what really happened in a run.

## Choices

| Question | Taken | Not taken, and why |
| --- | --- | --- |
| Where does the log come from? | From what the agents handed on, each time anew | A table of events: after a restart, a line could be there twice or be missing |
| When does the app ask for the code, the drawings and the facts? | In a call of their own, and only when something in the run has changed | With every question, each 2.5 seconds: that would send the same code hundreds of times |
| What are the drawings drawn from? | The step records, asked for once, and the app's own player | Pictures from the server: they'd cost it memory, and wouldn't move |
| What does the app get of a complaint? | One sentence, and what was expected and what came | The whole complaint: it's written for an agent, and can be a page long |
| What if a run asked no AI model? | Everything about requests, seconds and models is left out | A zero: it would look as if something had been measured |
| Code of an approach that is right, while another one is written again | Only its name | Its code: two columns would leave no room for what changed |

## What differs from the demo

- The closed capsule still opens into the list with names and Cancel. The demo had no list.
- The small line names the model only while the Builders write their first version, and only if a model was asked.
- The stand-ins that play a run today ask no model, and their drawing is right at once. So the drawings that came back show up with the real Artist and Reviewer, and until then in the tests.
