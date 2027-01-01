Write the method "<<name>>" as the paper describes it. Other methods in the paper don't matter.

<<task>>

The program is one function:

function method(example, settings, record, random) { ... }

- Call record(kind, facts, count) for each step, in the order in which the steps happen. It keeps a copy of the facts.
- random() gives a number from 0 up to, but not including, 1. Use no other source of random numbers.
- It has to finish within 2 seconds and 300 steps, with every example that is allowed.
- Helpers go inside of the function. Don't change the example or the settings that you get.

Every example that is allowed has to work:
<<limits>>
<<ranges>>

Where the paper and this description of the example, the steps and the result disagree, the description wins.

One example, and its settings:
<<example>>
<<settings>>

Papers often leave something open: a number, an order, what happens in a tie, or how it begins. Then choose what fits the paper best. If it's a number, think through what it does to the example above, and take one with which the example shows what the paper describes. Write each of these choices into "unclear", in one plain sentence of at most 200 characters, with what you chose. If nothing is open, the list stays empty.

Answer with two blocks and nothing else: first the JSON, then the code.

```json
{ "unclear": ["The paper doesn't say which of two equal places comes first. I take the one that was found first."] }
```
```js
function method(example, settings, record, random) {
}
```
