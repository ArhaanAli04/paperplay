function method(example, settings, record, random) {
  const p = settings.p;

  // Sort all vocabulary words by chance, highest first.
  const sorted = example.words.slice().sort((a, b) => b.chance - a.chance);

  // Keep the smallest top set whose running sum of chances reaches p.
  const kept = [];
  let total = 0;
  for (const w of sorted) {
    kept.push(w);
    total += w.chance;
    record("look", { word: w.word, chance: w.chance, total: total }, kept.length);
    if (total >= p) {
      break;
    }
  }

  // p' is the sum of the kept chances; rescale so the kept chances add up to 1.
  const pPrime = total;
  const chances = kept.map((w) => (pPrime > 0 ? w.chance / pPrime : 0));
  const words = kept.map((w) => w.word);

  // Draw once: first kept word (most likely first) whose cumulative scaled chance exceeds the random number.
  let picked = kept.length > 0 ? kept[kept.length - 1].word : null;
  if (kept.length > 0) {
    const r = random();
    let cum = 0;
    for (let i = 0; i < kept.length; i++) {
      cum += chances[i];
      if (cum > r) {
        picked = kept[i].word;
        break;
      }
    }
  }

  const facts = {
    kept: words,
    chances: chances,
    picked: picked
  };
  record("finish", facts, kept.length);
  return facts;
}
