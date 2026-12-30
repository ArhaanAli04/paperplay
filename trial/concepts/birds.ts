import { randomFrom } from "../random.ts";
import type { Concept, Example, Json, StepRecord } from "../types.ts";
import { checkFrame, isFacts, isNumber, isPair, show } from "./common.ts";

type Bird = { id: number; x: number; y: number; vx: number; vy: number };
type Flock = { size: number; birds: { id: number; x: number; y: number; angle: number }[] };
type Settings = { near: number; tooClose: number; speed: number; topSpeed: number; noise: number; moves: number };
type Vector = [number, number];

const TINY = 1e-6;

function flock(seed: number, howMany: number, moves: number, noise: number): Example {
  const random = randomFrom(seed);
  const size = 20;
  const birds = Array.from({ length: howMany }, (_, id) => ({
    id,
    x: random() * size,
    y: random() * size,
    angle: (random() * 2 - 1) * Math.PI,
  }));
  return { input: { size, birds }, settings: { near: 4, tooClose: 1.2, speed: 0.4, topSpeed: 0.6, noise, moves }, seed };
}

const wrap = (value: number, size: number) => ((value % size) + size) % size;
const apart = (from: number, to: number, size: number) => wrap(to - from + size / 2, size) - size / 2;
const samePlace = (a: number, b: number, size: number) => Math.abs(apart(a, b, size)) < TINY;

function alignment(birds: { vx: number; vy: number }[]): number {
  let [x, y] = [0, 0];
  for (const { vx, vy } of birds) {
    const speed = Math.hypot(vx, vy);
    if (speed > 0) [x, y] = [x + vx / speed, y + vy / speed];
  }
  return (100 * Math.hypot(x, y)) / birds.length;
}

function check(approach: string, record: StepRecord): string[] {
  const problems = checkFrame(record, "move");
  if (problems.length > 0 || !isFacts(record.result)) return problems;
  const { size, birds } = record.example as unknown as Flock;
  const settings = record.settings as unknown as Settings;
  const moves = record.steps.slice(0, -1);
  if (moves.length !== settings.moves) return [`It recorded ${moves.length} moves, but the settings ask for ${settings.moves}.`];

  let before: Bird[] = birds.map(({ id, x, y, angle }) => ({
    id,
    x,
    y,
    vx: settings.speed * Math.cos(angle),
    vy: settings.speed * Math.sin(angle),
  }));
  const seen = approach === "vicsek" ? new VicsekRules(size, settings) : new ReynoldsRules(size, settings);
  for (const step of moves) {
    const list = step.facts.birds;
    if (!Array.isArray(list) || list.length !== birds.length) {
      return [`Move ${step.n} has to list all ${birds.length} birds.`];
    }
    const after: Bird[] = [];
    for (const [i, old] of before.entries()) {
      const now = seen.read(list[i], old.id);
      if (typeof now === "string") return [`Move ${step.n}: ${now}`];
      if (now.x < 0 || now.x >= size || now.y < 0 || now.y >= size) {
        return [`Move ${step.n}: bird ${old.id} is outside the area, at ${show(now.x)}, ${show(now.y)}.`];
      }
      after.push(now);
    }
    for (const [i, old] of before.entries()) {
      const now = after[i];
      if (!now) continue;
      const others = before.map((other) => {
        const offset: Vector = [apart(old.x, other.x, size), apart(old.y, other.y, size)];
        return { ...other, offset, distance: Math.hypot(...offset) };
      });
      const wrong = seen.follow(old, now, others, list[i]);
      if (wrong) return [`Move ${step.n}, bird ${old.id}: ${wrong}`];
    }
    if (!isNumber(step.count) || Math.abs(step.count - alignment(after)) > 0.51) {
      return [`Move ${step.n} has the count ${show(step.count)}, but the birds are ${show(alignment(after))} percent aligned.`];
    }
    before = after;
  }
  const { aligned } = record.result;
  if (!isNumber(aligned) || Math.abs(aligned - alignment(before)) > 0.51) {
    problems.push(`The result says ${show(aligned)} percent aligned, but it is ${show(alignment(before))}.`);
  }
  if (record.steps.at(-1)?.count !== moves.at(-1)?.count) problems.push("The last step has to repeat the count of the last move.");
  return [...problems, ...seen.overall()];
}

type Seen = Bird & { offset: Vector; distance: number };

/** The paper moves a bird with its speed before the turn. Many programs use the one after it. Both count, but not a mix. */
class Places {
  old = true;
  now = true;
  readonly size: number;
  constructor(size: number) {
    this.size = size;
  }
  follow(before: Bird, after: Bird): string | null {
    const went = (vx: number, vy: number) =>
      samePlace(before.x + vx, after.x, this.size) && samePlace(before.y + vy, after.y, this.size);
    this.old &&= went(before.vx, before.vy);
    this.now &&= went(after.vx, after.vy);
    if (this.old || this.now) return null;
    return `it is at ${show(after.x)}, ${show(after.y)}, which isn't where its speed takes it. The area wraps around at ${this.size}.`;
  }
}

class VicsekRules {
  readonly settings: Settings;
  readonly places: Places;
  turns: number[] = [];
  constructor(size: number, settings: Settings) {
    this.settings = settings;
    this.places = new Places(size);
  }
  read(value: Json | undefined, id: number): Bird | string {
    if (!isFacts(value) || value.id !== id) return `the birds have to stay in the same order, and bird ${id} is missing.`;
    const { x, y, angle } = value;
    if (!isNumber(x) || !isNumber(y) || !isNumber(angle)) return `bird ${id} needs the numbers x, y and angle.`;
    return { id, x, y, vx: this.settings.speed * Math.cos(angle), vy: this.settings.speed * Math.sin(angle) };
  }
  follow(before: Bird, after: Bird, others: Seen[]): string | null {
    const group = others.filter((other) => other.distance <= this.settings.near);
    const mean = Math.atan2(
      group.reduce((sum, one) => sum + one.vy, 0),
      group.reduce((sum, one) => sum + one.vx, 0),
    );
    const turn = apart(mean, Math.atan2(after.vy, after.vx), 2 * Math.PI);
    if (Math.abs(turn) > this.settings.noise / 2 + TINY) {
      return `it flies at the angle ${show(Math.atan2(after.vy, after.vx))}. The average direction of the birds near it, itself included, is ${show(mean)}, and the noise can only change that by ${show(this.settings.noise / 2)}.`;
    }
    this.turns.push(turn);
    return this.places.follow(before, after);
  }
  overall(): string[] {
    if (this.settings.noise === 0 || this.turns.length < 40) return [];
    const spread = Math.max(...this.turns) - Math.min(...this.turns);
    return spread < this.settings.noise / 2 ? [`The noise is missing or too small. Angles were changed by only ${show(spread)} in all.`] : [];
  }
}

class ReynoldsRules {
  readonly settings: Settings;
  readonly places: Places;
  could = { avoid: 0, match: 0, centre: 0 };
  did = { avoid: 0, match: 0, centre: 0 };
  constructor(size: number, settings: Settings) {
    this.settings = settings;
    this.places = new Places(size);
  }
  read(value: Json | undefined, id: number): Bird | string {
    if (!isFacts(value) || value.id !== id) return `the birds have to stay in the same order, and bird ${id} is missing.`;
    const { x, y, vx, vy, avoid, match, centre } = value;
    if (!isNumber(x) || !isNumber(y) || !isNumber(vx) || !isNumber(vy)) return `bird ${id} needs the numbers x, y, vx and vy.`;
    if (![avoid, match, centre].every(isPair)) return `bird ${id} needs avoid, match and centre, each as two numbers.`;
    return { id, x, y, vx, vy };
  }
  follow(before: Bird, after: Bird, others: Seen[], value?: Json): string | null {
    const { avoid, match, centre } = value as unknown as { avoid: Vector; match: Vector; centre: Vector };
    const group = others.filter((other) => other.id !== before.id && other.distance <= this.settings.near);
    const close = group.filter((other) => other.distance < this.settings.tooClose);
    // The paper lets nearer birds count more, without one fixed formula. So any average is fine, as long as each bird
    // that counts pulls the right way.
    const away = close.map(({ offset: [x, y] }): Vector => [-x, -y]);
    const pace = group.map((other): Vector => [other.vx - before.vx, other.vy - before.vy]);
    const middle = group.map((other) => other.offset);

    const rules = [
      { name: "avoid" as const, push: avoid, towards: away, says: "away from the birds that are too close" },
      { name: "match" as const, push: match, towards: pace, says: "the way that brings its speed closer to the average of the birds near it, so it depends on the difference to its own speed" },
      { name: "centre" as const, push: centre, towards: middle, says: "towards the middle of the birds near it" },
    ];
    // In the paper, an earlier rule may use up all the strength, so a later one may add nothing. The first one can't.
    let first = true;
    for (const { name, push, towards, says } of rules) {
      const real = towards.filter((one) => Math.hypot(...one) > TINY);
      if (real.length > 0) this.could[name]++;
      if (Math.hypot(...push) < TINY) {
        // Several birds can cancel each other out. A single one can't
        if (first && real.length === 1) return `"${name}" is [0, 0], but there is a bird that it has to react to. The way to it may lead across an edge.`;
        first &&= real.length === 0;
        continue;
      }
      first = false;
      this.did[name]++;
      if (!between(push, real)) return `"${name}" is ${show(push)}, but it has to point ${says}, or be [0, 0] if there are none.`;
    }

    const next: Vector = [before.vx + avoid[0] + match[0] + centre[0], before.vy + avoid[1] + match[1] + centre[1]];
    const speed = Math.hypot(...next);
    const scale = speed > this.settings.topSpeed ? this.settings.topSpeed / speed : 1;
    if (Math.hypot(after.vx - next[0] * scale, after.vy - next[1] * scale) > TINY) {
      return `its speed is ${show([after.vx, after.vy])}. The old speed plus avoid, match and centre, held to the top speed, gives ${show([next[0] * scale, next[1] * scale])}.`;
    }
    return this.places.follow(before, after);
  }
  overall(): string[] {
    return (["avoid", "match", "centre"] as const)
      .filter((name) => this.could[name] >= 10 && this.did[name] < this.could[name] / 4)
      .map((name) => `The rule "${name}" hardly ever does anything: ${this.did[name]} times out of ${this.could[name]}.`);
  }
}

/** Is this vector a sum of the others, each taken a positive number of times? In two dimensions, two of them are enough. */
function between(push: Vector, towards: Vector[]): boolean {
  const slack = 1e-5 * Math.hypot(...push);
  return towards.some((one, i) =>
    towards.slice(i).some((two) => {
      const cross = one[0] * two[1] - one[1] * two[0];
      if (Math.abs(cross) < 1e-9 * Math.hypot(...one) * Math.hypot(...two)) {
        return [one, two].some((line) => {
          const length = Math.hypot(...line);
          const off = Math.abs(push[0] * line[1] - push[1] * line[0]) / length;
          return off <= slack && push[0] * line[0] + push[1] * line[1] > 0;
        });
      }
      const a = (push[0] * two[1] - push[1] * two[0]) / cross;
      const b = (one[0] * push[1] - one[1] * push[0]) / cross;
      return a * Math.hypot(...one) >= -slack && b * Math.hypot(...two) >= -slack;
    }),
  );
}

export const birds: Concept = {
  id: "birds",
  title: "How birds flock",
  problem: "Many birds fly as one flock although no bird leads. Find the rule that each single bird follows.",
  oneStep: "One step is one move of all birds at the same time.",
  contract: `The example is { size, birds: [{ id, x, y, angle }] }. The area is a square with sides of the length "size", and it wraps around: a bird that leaves on one side comes back on the other. So x and y always stay from 0 up to, but not including, size. The way between two birds is always the shortest one, also across an edge.
The settings are { near, tooClose, speed, topSpeed, noise, moves }. Use only the ones that this method needs.
- "near": a bird sees the birds at most this far away, in every direction.
- "speed": at the start, every bird flies this far in one move, in the direction of its angle (in radians).

In each move, all birds decide at the same time, from where everyone was before the move.

Record these steps:
- "move", exactly "moves" times, with the facts { birds }: the list of all birds after the move, in the same order as in the example.
- "finish", once, as the last step, with the facts { aligned }.

"aligned" says how much the birds fly the same way, from 0 to 100: add up the directions of all birds as arrows of length 1, take the length of the sum, divide by the number of birds, times 100, rounded to a whole number.
"count" is that number after the move. The last step repeats it.
Don't round anything else. Return the same object as the facts of "finish".`,
  kinds: ["move", "finish"],
  countMeans: "percent flying the same way",
  approaches: [
    {
      id: "reynolds",
      name: "Three rules",
      paper: "reynolds-1987",
      facts: `In "move", each bird is { id, x, y, vx, vy, avoid, match, centre }.
- vx and vy are how far it flies in this move.
- avoid, match and centre are what each of the paper's three rules adds to the bird's speed in this move, as [x, y], in exactly the size in which you add them. A rule that adds nothing is [0, 0].
- "tooClose": birds closer than this are to be avoided.
- "topSpeed": if a bird would fly farther than this in one move, shorten vx and vy to it, and keep the direction.`,
    },
    {
      id: "vicsek",
      name: "Copy the neighbours",
      paper: "vicsek-1995",
      facts: `In "move", each bird is { id, x, y, angle }.
- Every bird always flies at "speed".
- "noise" is the full width of the random part: a random angle from minus half of it to plus half of it. Call random() for it.`,
    },
  ],
  show: flock(30, 24, 40, 0.2),
  examples: (howMany) => Array.from({ length: howMany }, (_, i) => flock(3000 + i, 1 + ((i * 5) % 23), 12, i % 2 ? 0 : 0.4)),
  check,
};
