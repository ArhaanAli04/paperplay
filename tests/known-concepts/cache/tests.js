// Tests for cache clearing, written by hand from the three papers. They run only in the sandbox, like the methods.
const differ = (expected, got) => ({ expected, got });
const near = (a, b) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function make(sizes, random) {
  // With more pages, nearly every request would miss
  const pages = sizes.slots + 1 + Math.floor(random() * 4);
  const requests = Array.from({ length: sizes.requests }, () => 1 + Math.floor(random() * pages));
  return { example: { requests, slots: Array.from({ length: sizes.slots }, (_, i) => ({ slot: i + 1 })) }, settings: {} };
}

const pagesOf = (held) => held.map(({ page }) => page);

function answersEveryRequest({ example: { requests }, steps }) {
  const pages = steps.map(({ facts }) => facts.page);
  if (!same(pages, requests)) return differ(`one step for each request: ${requests.join(" ")}`, pages.join(" "));
}

function loadsOnlyWhatIsMissing({ example: { slots }, steps }) {
  let before = [];
  for (const { n, kind, facts } of steps) {
    const right = pagesOf(before).includes(facts.page) ? "hit" : before.length < slots.length ? "load" : "swap";
    if (kind !== right) return differ(`"${right}" in step ${n}, because the memory holds ${pagesOf(before).join(" ") || "nothing"} and page ${facts.page} is wanted`, kind);
    before = facts.held;
  }
}

function changesOnePlace({ steps }) {
  let before = [];
  for (const { n, kind, facts } of steps) {
    const slot = facts.slot;
    const right = kind === "hit" ? before : [...before.filter((one) => one.slot !== slot), { page: facts.page, slot }].toSorted((a, b) => a.slot - b.slot);
    const text = (held) => held.map((one) => `${one.page} in ${one.slot}`).join(", ");
    if (text(right) !== text(facts.held)) return differ(`${text(right)} after step ${n}`, text(facts.held));
    if (kind === "swap" && before.find((one) => one.slot === slot)?.page !== facts.old) return differ(`page ${before.find((one) => one.slot === slot)?.page} as the one that leaves place ${slot} in step ${n}`, facts.old);
    before = facts.held;
  }
}

function countsWhatItLoads({ steps, result }) {
  let loaded = 0;
  for (const { n, kind, count } of steps) {
    if (kind !== "hit") loaded++;
    if (count !== loaded) return differ(`the count ${loaded} in step ${n}`, count);
  }
  if (result.missing !== loaded) return differ(loaded, result.missing);
}

/** The page that goes has to have the smallest value of all that were there. */
function goesFirst({ example: { requests }, steps }, valueOf, says) {
  let before = [];
  for (const [i, { n, kind, facts }] of steps.entries()) {
    if (kind === "swap") {
      const value = (page) => valueOf(page, { i, requests, steps });
      const best = pagesOf(before).toSorted((a, b) => value(a) - value(b))[0];
      if (value(facts.old) > value(best)) return differ(`page ${best} leaves in step ${n}, because it ${says}`, `page ${facts.old}`);
    }
    before = facts.held;
  }
}

const oldestGoes = (record) => goesFirst(record, (page, { i, steps }) => steps.slice(0, i).findLastIndex((step) => step.kind !== "hit" && step.facts.page === page), "was loaded the longest ago");
const longestUnusedGoes = (record) => goesFirst(record, (page, { i, requests }) => requests.slice(0, i).lastIndexOf(page), "wasn't used for the longest time");
const latestNeededGoes = (record) => goesFirst(record, (page, { i, requests }) => {
  const next = requests.indexOf(page, i + 1);
  return next < 0 ? -Infinity : -next;
}, "is needed again the latest, or never");

/** A line of pages: a new one stands at the end, and the first one goes. */
function lineOfPages({ requests, slots }) {
  let [line, missing] = [[], 0];
  for (const page of requests) {
    if (line.includes(page)) continue;
    line = [...line, page].slice(-slots.length);
    missing++;
  }
  return { missing };
}

/** Without any memory: a page is there if it's one of the last few different pages that were wanted. */
function lastFewPages({ requests, slots }) {
  const missing = requests.filter((page, i) => ![...new Set(requests.slice(0, i).toReversed())].slice(0, slots.length).includes(page)).length;
  return { missing };
}

/** Tries every choice at every swap. */
function everyChoice({ requests, slots }) {
  const from = (i, held) => {
    if (i === requests.length) return 0;
    const page = requests[i];
    if (held.includes(page)) return from(i + 1, held);
    if (held.length < slots.length) return 1 + from(i + 1, [...held, page]);
    return 1 + Math.min(...held.map((old) => from(i + 1, held.map((one) => (one === old ? page : one)))));
  };
  return { missing: from(0, []) };
}
