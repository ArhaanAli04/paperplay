/** Known mistakes, planted in the correct methods. The checks have to catch every one, or they can't be trusted. */
export interface Mistake {
  concept: string;
  approach: string;
  what: string;
  from: string;
  to: string;
}

export const mistakes: Mistake[] = [
  {
    concept: "route",
    approach: "dijkstra",
    what: "keeps the first way it finds to a place, even if a shorter one turns up",
    from: "(!best.has(other) || distance < best.get(other))",
    to: "!best.has(other)",
  },
  {
    concept: "route",
    approach: "dijkstra",
    what: "uses roads in one direction only",
    from: "roads.get(b).push([a, length]);",
    to: "",
  },
  {
    concept: "route",
    approach: "dijkstra",
    what: "checks a place again each time a road leads to it",
    from: "if (!checked.has(other) && (!best.has(other) || distance < best.get(other))) {",
    to: `if (checked.has(other)) record("check", { place: other, distance: best.get(other) }, checked.size);
      else if (!best.has(other) || distance < best.get(other)) {`,
  },
  {
    concept: "route",
    approach: "a-star",
    what: "trusts its estimate twice as much, so it can miss the shortest route",
    from: "const total = distance + straight(place);",
    to: "const total = distance + 2 * straight(place);",
  },
  {
    concept: "route",
    approach: "a-star",
    what: "leaves the estimate out, so it's Dijkstra under another name",
    from: "const total = distance + straight(place);",
    to: "const total = distance;",
  },
  {
    concept: "next-word",
    approach: "top-k",
    what: "keeps one word too many",
    from: "if (kept.length === settings.k) break;",
    to: "if (kept.length === settings.k + 1) break;",
  },
  {
    concept: "next-word",
    approach: "top-k",
    what: "takes the list as it comes, without sorting it",
    from: "[...example.words].sort((a, b) => b.chance - a.chance)",
    to: "[...example.words]",
  },
  {
    concept: "next-word",
    approach: "nucleus",
    what: "leaves out the word that reaches the target",
    from: "kept.push({ word, chance });",
    to: "if (kept.length > 0 && total + chance >= settings.p) break;\n    kept.push({ word, chance });",
  },
  {
    concept: "next-word",
    approach: "nucleus",
    what: "doesn't scale the chances up again",
    from: "kept.map((item) => item.chance / total)",
    to: "kept.map((item) => item.chance)",
  },
  {
    concept: "next-word",
    approach: "nucleus",
    what: "always picks the most likely word",
    from: "if (sum > point) {",
    to: "if (sum > 0) {",
  },
  {
    concept: "birds",
    approach: "vicsek",
    what: "a bird forgets to count itself",
    from: "if (Math.hypot(apart",
    to: "if (other.id === me.id && birds.length > 1) continue;\n        if (Math.hypot(apart",
  },
  {
    concept: "birds",
    approach: "vicsek",
    what: "averages the angles as plain numbers, so 179 and -179 degrees give 0",
    from: "angle: Math.atan2(y, x) +",
    to: `angle: birds.filter((o) => Math.hypot(apart(me.x, o.x), apart(me.y, o.y)) <= settings.near)
          .reduce((sum, o, i, all) => sum + o.angle / all.length, 0) +`,
  },
  {
    concept: "birds",
    approach: "vicsek",
    what: "birds decide one after the other instead of at the same time",
    from: "birds = birds.map((me) => {",
    to: "birds = birds.map((bird) => ({ ...bird }));\n    birds.forEach((me, index) => {\n      birds[index] = ((me) => {",
  },
  {
    concept: "birds",
    approach: "reynolds",
    what: "doesn't see neighbours across the edge of the area",
    from: "wrap(to - from + size / 2) - size / 2",
    to: "to - from",
  },
  {
    concept: "birds",
    approach: "reynolds",
    what: "flies away from the middle of the flock instead of towards it",
    from: "centre[axis] *= 0.05 / near;",
    to: "centre[axis] *= -0.05 / near;",
  },
];

/** Some mistakes need a second change to stay valid code. */
const seconds: Record<string, [string, string]> = {
  "birds decide one after the other instead of at the same time": [
    `+ (random() - 0.5) * settings.noise,
      };
    });`,
    `+ (random() - 0.5) * settings.noise,
      };
      })(me);
    });`,
  ],
};

export function plant(code: string, mistake: Mistake): string {
  let changed = replaceOnce(code, mistake.from, mistake.to);
  const second = seconds[mistake.what];
  if (second) changed = replaceOnce(changed, ...second);
  return changed;
}

function replaceOnce(code: string, from: string, to: string): string {
  if (code.split(from).length !== 2) throw new Error(`the place for this mistake isn't in the code once: ${from}`);
  return code.replace(from, () => to);
}
