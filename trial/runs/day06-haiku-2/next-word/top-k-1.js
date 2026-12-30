function method(example, settings, record, random) {
  // Rank all words by chance, most likely first (chances are distinct).
  const ranked = example.words.slice().sort((a, b) => b.chance - a.chance);

  // Keep the k most likely words, or all of them if there are fewer.
  const n = Math.min(settings.k, ranked.length);
  const kept = ranked.slice(0, n);

  // Record each kept word with the running total of kept chances.
  let total = 0;
  for (let i = 0; i < n; i++) {
    total += kept[i].chance;
    record("look", { word: kept[i].word, chance: kept[i].chance, total: total }, i + 1);
  }

  // Scale the kept chances so they add up to 1 again.
  const chances = kept.map(w => (total > 0 ? w.chance / total : 0));

  // Draw once; pick the first kept word whose running sum exceeds the random number.
  const r = random();
  let cum = 0;
  let picked = n > 0 ? kept[n - 1].word : undefined;
  for (let i = 0; i < n; i++) {
    cum += chances[i];
    if (cum > r) {
      picked = kept[i].word;
      break;
    }
  }

  const facts = {
    kept: kept.map(w => w.word),
    chances: chances,
    picked: picked
  };
  record("finish", facts, n);
  return facts;
}
