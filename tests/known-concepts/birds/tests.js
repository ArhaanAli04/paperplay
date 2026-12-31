// Tests for the two flocks, written by hand from the two papers. They run only in the sandbox, like the methods.
const differ = (expected, got) => ({ expected, got });
const near = (a, b) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TINY = 1e-6;

function make(sizes, random) {
  const size = 20;
  const birds = Array.from({ length: sizes.birds }, (_, id) => ({ id, x: random() * size, y: random() * size, angle: (random() * 2 - 1) * Math.PI }));
  return { example: { size, birds }, settings: { near: 4, tooClose: 1.2, speed: 0.4, topSpeed: 0.6, noise: sizes.noise, moves: sizes.moves } };
}

const wrap = (value, size) => ((value % size) + size) % size;
/** The shortest way from one to the other, also across an edge. */
const apart = (from, to, size) => wrap(to - from + size / 2, size) - size / 2;
const plus = (vectors) => vectors.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
const short = (value) => Number(value.toFixed(4));

/** Every bird in every move: how it was before, how it is after, and the birds near it before the move. */
function* turns({ example: { size, birds }, settings, steps }) {
  const speed = ({ vx, vy, angle }) => (vx === undefined ? { vx: settings.speed * Math.cos(angle), vy: settings.speed * Math.sin(angle) } : { vx, vy });
  let before = birds.map((bird) => ({ ...bird, ...speed(bird) }));
  for (const { n, kind, facts } of steps) {
    if (kind !== "move") continue;
    const after = facts.birds.map((bird) => ({ ...bird, ...speed(bird) }));
    for (const [i, old] of before.entries()) {
      const near = [];
      for (const other of before) {
        const way = [apart(old.x, other.x, size), apart(old.y, other.y, size)];
        const distance = Math.hypot(...way);
        if (distance <= settings.near) near.push({ ...other, way, distance });
      }
      yield { where: `move ${n}, bird ${old.id}`, old, now: after[i], near };
    }
    before = after;
  }
}

function aligned(birds, speedOf) {
  const [x, y] = plus(birds.map(speedOf).map(([vx, vy]) => [vx / (Math.hypot(vx, vy) || 1), vy / (Math.hypot(vx, vy) || 1)]));
  return (100 * Math.hypot(x, y)) / birds.length;
}
const speedOf = ({ vx, vy, angle }) => (vx === undefined ? [Math.cos(angle), Math.sin(angle)] : [vx, vy]);

function movesAllBirds({ example: { size, birds }, settings: { moves }, steps, result }) {
  const kinds = steps.map(({ kind }) => kind);
  if (kinds.length !== moves + 1 || kinds.at(-1) !== "finish" || kinds.slice(0, -1).some((kind) => kind !== "move")) return differ(`${moves} times "move", then "finish"`, kinds);
  if (steps.at(-1).facts.aligned !== result.aligned) return differ(result, steps.at(-1).facts);
  for (const { n, facts } of steps.slice(0, -1)) {
    if (!same(facts.birds.map(({ id }) => id), birds.map(({ id }) => id))) return differ(`all ${birds.length} birds in their old order in move ${n}`, facts.birds.map(({ id }) => id));
    const out = facts.birds.find(({ x, y }) => !(x >= 0 && x < size && y >= 0 && y < size));
    if (out) return differ(`x and y from 0 up to ${size}`, `${out.x}, ${out.y} for bird ${out.id} in move ${n}`);
  }
}

function countsHowAligned({ steps, result }) {
  let last;
  for (const { n, kind, facts, count } of steps) {
    if (kind === "move") last = aligned(facts.birds, speedOf);
    if (Math.abs(count - last) > 0.51) return differ(`the count ${Math.round(last)} in step ${n}`, count);
  }
  if (Math.abs(result.aligned - last) > 0.51) return differ(Math.round(last), result.aligned);
}

/** The paper moves a bird with its speed from before the turn, and many programs with the one after. Both are fine, a mix isn't. */
function fliesAsFastAsItSays(record) {
  const { size } = record.example;
  let [first, second] = [true, true];
  for (const { where, old, now } of turns(record)) {
    const went = ({ vx, vy }) => Math.abs(apart(old.x + vx, now.x, size)) < TINY && Math.abs(apart(old.y + vy, now.y, size)) < TINY;
    first &&= went(old);
    second &&= went(now);
    if (!first && !second) return differ(`${short(wrap(old.x + now.vx, size))}, ${short(wrap(old.y + now.vy, size))} (${where})`, `${short(now.x)}, ${short(now.y)}`);
  }
}

// ---------------------------------------------------------------- copy the neighbours

const turnFrom = ({ now, near }) => {
  const [x, y] = plus(near.map(({ vx, vy }) => [vx, vy]));
  const mean = Math.atan2(y, x);
  return { mean, turn: apart(mean, Math.atan2(now.vy, now.vx), 2 * Math.PI) };
};

function turnsLikeItsNeighbours(record) {
  const { noise } = record.settings;
  for (const one of turns(record)) {
    const { mean, turn } = turnFrom(one);
    if (Math.abs(turn) > noise / 2 + TINY) return differ(`the angle ${short(mean)}, give or take ${noise / 2} (${one.where}, with ${one.near.length} birds near it, itself included)`, short(Math.atan2(one.now.vy, one.now.vx)));
  }
}

function hasNoise(record) {
  const { noise } = record.settings;
  const all = [...turns(record)].map((one) => turnFrom(one).turn);
  if (noise === 0 || all.length < 40) return;
  const spread = Math.max(...all) - Math.min(...all);
  if (spread < noise / 2) return differ(`random angles that lie up to ${noise} apart`, `at most ${short(spread)} apart in ${all.length} turns`);
}

// ---------------------------------------------------------------- three rules

/** Is this vector a sum of the others, each taken a positive number of times? The paper lets nearer birds count more. */
function between(push, all) {
  const slack = 1e-5 * Math.hypot(...push);
  const along = (one) => Math.abs(push[0] * one[1] - push[1] * one[0]) <= slack * Math.hypot(...one) && push[0] * one[0] + push[1] * one[1] > 0;
  if (all.some(along)) return true;
  return all.some((one, i) => all.slice(i + 1).some((two) => {
    const cross = one[0] * two[1] - one[1] * two[0];
    if (Math.abs(cross) < 1e-9 * Math.hypot(...one) * Math.hypot(...two)) return false;
    return ((push[0] * two[1] - push[1] * two[0]) / cross) * Math.hypot(...one) >= -slack && ((one[0] * push[1] - one[1] * push[0]) / cross) * Math.hypot(...two) >= -slack;
  }));
}

/** What each rule may react to: one vector for each bird that counts. */
const PULLS = {
  avoid: (old, others, { tooClose }) => others.filter(({ distance }) => distance < tooClose).map(({ way: [x, y] }) => [-x, -y]),
  match: (old, others) => others.map(({ vx, vy }) => [vx - old.vx, vy - old.vy]),
  centre: (old, others) => others.map(({ way }) => way),
};

function pulls(record, name, says) {
  let [could, did] = [0, 0];
  for (const { where, old, now, near } of turns(record)) {
    const others = near.filter(({ id }) => id !== old.id);
    const real = PULLS[name](old, others, record.settings).filter((one) => Math.hypot(...one) > TINY);
    const push = now[name];
    if (real.length > 0) could++;
    if (Math.hypot(...push) < TINY) continue;
    did++;
    if (!between(push, real)) return differ(real.length === 0 ? `[0, 0], because there's no bird to react to (${where})` : `a push ${says} (${where})`, push.map(short));
  }
  // The paper lets an earlier rule use up all the strength, so a later one may do nothing now and then
  if (could >= 60 && did < could / 20) return differ(`"${name}" at work, because ${could} times there was a bird to react to`, `it did something ${did} times`);
}

const avoids = (record) => pulls(record, "avoid", "away from the birds that are too close");
const matches = (record) => pulls(record, "match", "that brings its speed closer to the speed of the birds near it");
const staysClose = (record) => pulls(record, "centre", "towards the birds near it, by the shortest way, which may lead across an edge");

/** The paper lets an earlier rule use up all the strength. The first rule with something to do can't be left out, though. */
function seesItsNeighbour(record) {
  for (const { where, old, now, near } of turns(record)) {
    const others = near.filter(({ id }) => id !== old.id);
    for (const name of ["avoid", "match", "centre"]) {
      const real = PULLS[name](old, others, record.settings).filter((one) => Math.hypot(...one) > TINY);
      const push = Math.hypot(...now[name]);
      // Several birds can cancel each other out. A single one can't
      if (real.length === 1 && push < TINY) return differ(`"${name}" reacts to bird ${others.find(({ distance }) => name !== "avoid" || distance < record.settings.tooClose).id}, which is near it by the shortest way (${where})`, "[0, 0]");
      if (real.length > 0) break;
    }
  }
}

function addsUpTheRules(record) {
  const { topSpeed } = record.settings;
  for (const { where, old, now } of turns(record)) {
    const next = plus([[old.vx, old.vy], now.avoid, now.match, now.centre]);
    const held = Math.min(1, topSpeed / Math.hypot(...next));
    if (Math.hypot(now.vx - next[0] * held, now.vy - next[1] * held) > TINY) return differ(`${short(next[0] * held)}, ${short(next[1] * held)} (${where})`, `${short(now.vx)}, ${short(now.vy)}`);
  }
}
