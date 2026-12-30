function method(example, settings, record, random) {
  const words = [...example.words].sort((a, b) => b.chance - a.chance);
  const k = settings.k;
  const kept = words.slice(0, k);
  let total = 0;
  let count = 0;
  for (const w of kept) {
    count++;
    total += w.chance;
    record("look", { word: w.word, chance: w.chance, total }, count);
  }
  const sum = total;
  const scaled = kept.map(w => ({ word: w.word, chance: w.chance / sum }));
  const r = random();
  let cum = 0;
  let picked = null;
  for (const w of scaled) {
    cum += w.chance;
    if (cum > r) {
      picked = w.word;
      break;
    }
  }
  if (picked === null) {
    picked = scaled[scaled.length - 1].word;
  }
  const keptWords = kept.map(w => w.word);
  const chances = scaled.map(w => w.chance);
  record("finish", { kept: keptWords, chances, picked }, count);
  return { kept: keptWords, chances, picked };
}
