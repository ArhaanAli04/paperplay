// Tests for the next word, written by hand from the two papers. They run only in the sandbox, like the methods.
const differ = (expected, got) => ({ expected, got });
const near = (a, b) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const LIST = ["park", "school", "shop", "bed", "work", "Paris", "moon", "jail", "cheese", "friend", "sea", "sleep"];

/** Chances are whole thousandths that all differ, and p lies between two of them, so nothing hangs on rounding. */
function make(sizes, random) {
  let parts;
  do {
    parts = Array.from({ length: sizes.words }, () => 1 + Math.floor(random() ** 3 * 400));
    const sum = parts.reduce((a, b) => a + b, 0);
    parts = parts.map((part) => Math.max(1, Math.floor((part * 1000) / sum)));
    parts[parts.indexOf(Math.max(...parts))] += 1000 - parts.reduce((a, b) => a + b, 0);
  } while (new Set(parts).size < parts.length || Math.min(...parts) < 1);
  const words = parts.map((part, i) => ({ word: LIST[i], chance: part / 1000 }));
  return { example: { words }, settings: { k: sizes.k, p: (Math.floor(sizes.p * 1000) + 0.5) / 1000 } };
}

const likeliest = ({ words }) => words.toSorted((a, b) => b.chance - a.chance);
const looks = ({ steps }) => steps.filter(({ kind }) => kind === "look");
const chanceOf = ({ words }, word) => words.find((one) => one.word === word).chance;

function endsWithTheResult({ steps, result }) {
  const last = steps.at(-1);
  if (last.kind !== "finish") return differ('"finish" as the last step', last.kind);
  if (steps.slice(0, -1).some(({ kind }) => kind !== "look")) return differ('only "look" before the last step', steps.map(({ kind }) => kind));
  for (const name of ["kept", "chances", "picked"]) if (!same(last.facts[name], result[name])) return differ(result, last.facts);
}

function keepsKWords({ example, settings: { k }, result }) {
  const right = likeliest(example).slice(0, k).map(({ word }) => word);
  if (!same(right, result.kept)) return differ(right, result.kept);
}

function keepsUntilP({ example, settings: { p }, result }) {
  const right = [];
  let total = 0;
  for (const { word, chance } of likeliest(example)) {
    right.push(word);
    total += chance;
    if (total >= p) break;
  }
  if (!same(right, result.kept)) return differ(right, result.kept);
}

function chancesAddUpToOne({ example, result: { kept, chances } }) {
  const total = kept.reduce((sum, word) => sum + chanceOf(example, word), 0);
  const right = kept.map((word) => chanceOf(example, word) / total);
  if (chances.length !== right.length || !right.every((one, i) => near(one, chances[i]))) return differ(right, chances);
}

function picksByTheDice({ example, result: { kept, picked } }, random) {
  const dice = random();
  const total = kept.reduce((sum, word) => sum + chanceOf(example, word), 0);
  let sum = 0;
  const right = kept.find((word) => (sum += chanceOf(example, word) / total) > dice) ?? kept.at(-1);
  if (right !== picked) return differ(`${right}, because the random number is ${dice}`, picked);
}

function looksAtWhatItKeeps(record) {
  const { example, result, steps } = record;
  const seen = looks(record);
  const words = seen.map(({ facts }) => facts.word);
  if (!same(words, result.kept)) return differ(`one step for each word it keeps: ${result.kept.join(", ")}`, words);
  let total = 0;
  for (const [i, { facts, count }] of seen.entries()) {
    total += chanceOf(example, facts.word);
    if (!near(facts.chance, chanceOf(example, facts.word))) return differ(`${facts.word} with the chance ${chanceOf(example, facts.word)}`, facts.chance);
    if (!near(facts.total, total)) return differ(`the total ${total} after ${facts.word}`, facts.total);
    if (count !== i + 1) return differ(`the count ${i + 1} at ${facts.word}`, count);
  }
  if (steps.at(-1).count !== seen.length) return differ(`the count ${seen.length} at the end`, steps.at(-1).count);
}

const inOrder = (words) => words.toSorted((a, b) => b.chance - a.chance).map(({ word }) => word);

/** A word stays if fewer than k words are likelier. */
const fewerThanK = ({ words }, { k }) => ({ kept: inOrder(words.filter(({ chance }) => words.filter((other) => other.chance > chance).length < k)) });

/** Tries every group of words. The right one reaches p with as few words as possible, and is the likeliest of those. */
function everyGroup({ words }, { p }) {
  let best;
  for (let group = 1; group < 2 ** words.length; group++) {
    const kept = words.filter((_, i) => group & (1 << i));
    const total = kept.reduce((sum, { chance }) => sum + chance, 0);
    if (total < p) continue;
    if (!best || kept.length < best.kept.length || (kept.length === best.kept.length && total > best.total)) best = { kept, total };
  }
  return { kept: inOrder(best.kept) };
}
