function method(example, settings, record, random) {
  const words = example.words.slice().sort((a, b) => b.chance - a.chance);
  const p = settings.p;

  let cumulative = 0;
  const kept = [];
  const originalChances = [];

  for (const w of words) {
    cumulative += w.chance;
    kept.push(w.word);
    originalChances.push(w.chance);
    record("look", { word: w.word, chance: w.chance, total: cumulative }, kept.length);
    if (cumulative >= p) break;
  }

  const pPrime = originalChances.reduce((sum, c) => sum + c, 0);
  const scaled = originalChances.map(c => c / pPrime);

  const r = random();
  let acc = 0;
  let picked = kept[kept.length - 1];
  for (let i = 0; i < kept.length; i++) {
    acc += scaled[i];
    if (acc > r) {
      picked = kept[i];
      break;
    }
  }

  record("finish", { kept, chances: scaled, picked }, kept.length);
  return { kept, chances: scaled, picked };
}
