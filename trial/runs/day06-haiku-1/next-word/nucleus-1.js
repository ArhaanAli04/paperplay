function method(example, settings, record, random) {
  const p = settings.p;
  const sorted = example.words.slice().sort((a, b) => b.chance - a.chance);

  const kept = [];
  let total = 0;
  for (const w of sorted) {
    kept.push(w);
    total += w.chance;
    record("look", { word: w.word, chance: w.chance, total: total }, kept.length);
    if (total >= p) break;
  }

  const chances = kept.map(w => w.chance / total);

  const r = random();
  let cum = 0;
  let idx = kept.length - 1;
  for (let i = 0; i < kept.length; i++) {
    cum += chances[i];
    if (cum > r) {
      idx = i;
      break;
    }
  }
  const picked = kept[idx].word;

  const facts = {
    kept: kept.map(w => w.word),
    chances: chances,
    picked: picked
  };
  record("finish", facts, kept.length);
  return facts;
}
