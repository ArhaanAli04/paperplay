function method(example, settings, record, random) {
  const words = [...example.words].sort((a, b) => b.chance - a.chance);
  const kept = [];
  let total = 0;
  for (const { word, chance } of words) {
    if (kept.length === settings.k) break;
    kept.push({ word, chance });
    total += chance;
    record("look", { word, chance, total }, kept.length);
  }
  const chances = kept.map((item) => item.chance / total);
  const point = random();
  let sum = 0;
  let picked = kept[kept.length - 1].word;
  for (let i = 0; i < kept.length; i++) {
    sum += chances[i];
    if (sum > point) {
      picked = kept[i].word;
      break;
    }
  }
  const result = { kept: kept.map((item) => item.word), chances, picked };
  record("finish", result, kept.length);
  return result;
}
