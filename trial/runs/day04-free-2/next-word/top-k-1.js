function method(example, settings, record, random) {
  const words = example.words.slice(); // copy
  // sort by chance descending
  words.sort((a, b) => b.chance - a.chance);
  const k = settings.k;
  const keptWords = words.slice(0, k);
  let cumulative = 0;
  keptWords.forEach((w, i) => {
    cumulative += w.chance;
    record("look", { word: w.word, chance: w.chance, total: cumulative }, i + 1);
  });
  const sumKept = cumulative;
  const scaledChances = keptWords.map(w => w.chance / sumKept);
  const r = random();
  let acc = 0;
  let picked = null;
  for (let i = 0; i < keptWords.length; i++) {
    acc += scaledChances[i];
    if (acc > r) {
      picked = keptWords[i].word;
      break;
    }
  }
  // In case of floating point issues, fallback to last kept word
  if (picked === null) {
    picked = keptWords[keptWords.length - 1].word;
  }
  const finishFacts = {
    kept: keptWords.map(w => w.word),
    chances: scaledChances,
    picked: picked
  };
  record("finish", finishFacts, keptWords.length);
  return finishFacts;
}
