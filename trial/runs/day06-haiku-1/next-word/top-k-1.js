function method(example, settings, record, random) {
  const k = settings.k;
  // Sort by chance, most likely first, and keep the top k (or all if fewer).
  const sorted = example.words.slice().sort((a, b) => b.chance - a.chance);
  const kept = sorted.slice(0, Math.min(k, sorted.length));

  // Record each kept word with the running total of kept chances.
  let total = 0;
  for (let i = 0; i < kept.length; i++) {
    total += kept[i].chance;
    record("look", { word: kept[i].word, chance: kept[i].chance, total: total }, i + 1);
  }

  // Rescale the kept chances so they add up to 1.
  const words = kept.map(w => w.word);
  const chances = kept.map(w => w.chance / total);

  // Pick one word with a single random() call: first where running sum > r.
  const r = random();
  let acc = 0;
  let picked = words[words.length - 1];
  for (let i = 0; i < words.length; i++) {
    acc += chances[i];
    if (acc > r) {
      picked = words[i];
      break;
    }
  }

  const facts = { kept: words, chances: chances, picked: picked };
  record("finish", facts, kept.length);
  return facts;
}
