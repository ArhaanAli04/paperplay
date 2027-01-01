The method is "<<name>>" from the paper.

<<task>>

Where the paper and this description disagree, the description wins.

The tests:

<<tests>>

The program:

```js
<<code>>
```

What the tests complain about:
<<complaints>>

Who's wrong in each? Answer with this JSON object:
{
  "judged": [
    {
      "complaint": 1,
      "why": "one or two plain sentences: what the right outcome is for this example, and who gets it wrong",
      "wrong": "code" or "test",
      "quote": "only if the test is wrong: the sentence from the paper or the description that it goes against, copied word for word"
    }
  ]
}
There has to be one entry for each complaint, in the same order.
