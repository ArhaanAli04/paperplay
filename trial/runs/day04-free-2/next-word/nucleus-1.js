function method(example, settings, record, random) {
  const words = example.words.slice();
  words.sort((a, b) => b.chance - a.chance);

  const kept = [];
  let total = 0;
  const p = settings.p;

  for (const w of words) {
    total += w.chance;
    kept.push({ word: w.word, chance: w.chance });
    record("look", { word: w.word, chance: w.chance, total: total }, kept.length);
    if (total >= p) break;
  }

  const pPrime = total;
  const scaledChances = kept.map(w => w.chance / pPrime);

  const r = random();
  let cum = 0;
  let picked = null;
  for (let i = 0; i < kept.length; i++) {
    cum += scaledChances[i];
    if (cum > r) {
      picked = kept[i].word;
      break;
    }
  }
  if (picked === null) picked = kept[kept.length - 1].word;

  const finishFacts = {
    kept: kept.map(w => w.word),
    chances: scaledChances,
    picked: picked
  };
  record("finish", finishFacts, kept.length);
  return finishFacts;
}
