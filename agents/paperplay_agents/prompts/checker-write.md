Write the tests for the method "<<name>>" from the paper. Other methods in the paper don't matter.

<<task>>

Where the paper and this description disagree, the description wins.

The program is a function method(example, settings, record, random). It calls record(kind, facts, count) for each step.
Your rules get what it left: a record { example, settings, steps, result }, and each step is { n, kind, facts, count }.

How large an example may be:
<<limits>>
<<ranges>>

One example, and its settings:
<<example>>
<<settings>>

Your tests have four parts:
1. "worked": one or two tiny examples whose answer you work out by hand, such as one from the paper. "result" may have only the names that you're sure of. Work through each one twice. If random numbers play a part, leave out what depends on them.
2. "rules": three to eight things that must hold for every correct program, each with its own function (record, random). These are two arguments: "random" isn't a part of the record. It gives the same numbers that the method got. The function gives back nothing if the rule holds, or differ(expected, got) if it doesn't: first the right value, then the value that is there. Cover the heart of the method, the order of its steps, the numbers in the steps, the count and the result. Check what the facts say against the example, not only against each other.
3. "slow": another way to the result, simple and slow, for small examples. It's a function with three arguments, (example, settings, random), that gives back the result or the part of it that is sure. Don't write the method itself a second time. Leave "slow" out if there's no other way.
4. make(sizes, random): gives a random { example, settings }. "sizes" says how many entries each list has to have, exactly, and the value of each setting that moves: <<sizes>>. Every example has to be allowed by the description. Put lists into a random order, so that code which relies on an order is caught.

These are ready to use: FIXED, which holds the settings that never change, <<fixed>>. differ(expected, got), which puts the two together. near(a, b), which is true if two numbers are the same but for rounding. same(a, b), which compares two values as JSON.

- Compare numbers with near, never with ===. When two numbers are close to equal, every order of them is right.
- Random examples shouldn't hang on rounding or on ties, unless a tie is what you test and every order passes.
- A rule can only read the facts that the description lists for that kind of step. Other kinds of steps don't have them.
- A rule must not fail because a list is empty or has one entry.
- Test nothing that neither the paper nor the description says.
- Each "says" is one plain sentence of at most 200 characters, for whoever wrote the program.

Answer with two blocks: the JSON, then the code with make and every function that the JSON names. Here are good tests for another problem, finding a number in a sorted list:

```json
{
  "worked": [
    {
      "says": "From 2 to 5 there are 4 numbers, and the middle one is looked at first.",
      "example": { "numbers": [2, 3, 4, 5], "wanted": 3 },
      "settings": {},
      "result": { "found": true }
    }
  ],
  "rules": [
    { "says": "The last step is \"finish\", and it says the same as the result.", "test": "endsWithTheResult" },
    { "says": "Each step leaves at most half of the numbers.", "test": "halvesEachTime" }
  ],
  "slow": { "says": "It looks at every number.", "test": "lookAtAll", "upTo": [{ "list": "numbers", "most": 30 }] }
}
```
```js
function make(sizes, random) {
  const numbers = Array.from({ length: sizes.numbers }, (_, i) => 3 * i + Math.floor(random() * 3));
  const wanted = random() < 0.7 ? numbers[Math.floor(random() * numbers.length)] : Math.floor(random() * 3 * numbers.length);
  return { example: { numbers, wanted }, settings: { ...FIXED } };
}
function endsWithTheResult(record, random) {
  const { steps, result } = record;
  const last = steps.at(-1);
  if (last.kind !== "finish") return differ('"finish" as the last step', last.kind);
  if (last.facts.found !== result.found) return differ(result, last.facts);
}
function halvesEachTime(record, random) {
  const { example, steps } = record;
  let before = example.numbers.length;
  for (const { n, facts } of steps.filter((step) => step.kind === "look")) {
    if (facts.left > before / 2) return differ(`at most ${before / 2} numbers left after step ${n}`, facts.left);
    before = facts.left;
  }
}
function lookAtAll(example, settings, random) {
  const { numbers, wanted } = example;
  return { found: numbers.some((one) => one === wanted) };
}
```
