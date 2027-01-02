/** The six agents as connected points. A light runs along the line when one hands its work on, and back over an arc when it's sent back. */
import { lessMotion } from "../look/spring.ts";
import { AGENTS } from "./server.ts";
import { NAMES } from "./words.ts";

const SVG = "http://www.w3.org/2000/svg";
/** Drawn on a field of 24 by 24, as the signs in Icon.tsx: a magnifier, a fork, code, a tick, a pencil and an eye. */
export const SIGNS = {
  finder: "M10.6 4.6a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l4.6 4.6",
  decider: "M12 20v-6.4M12 13.6 6 8M12 13.6 18 8M6 12.4V8h4.4M18 12.4V8h-4.4",
  builders: "m8.4 7.4-4.6 4.6 4.6 4.6M15.6 7.4l4.6 4.6-4.6 4.6",
  checker: "m5.6 12.6 4.3 4.3 8.5-9.3",
  artist: "M4.6 19.4l1-4.2L15.9 4.9a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.8 18.4z",
  reviewer: "M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6zM12 9.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8z",
};

/** A way back, from one agent to another. */
export interface Loop {
  from: number;
  to: number;
}
export interface Look {
  /** How many are done. */
  done: number;
  /** Who works now. */
  on?: number | undefined;
  /** Who had to do it over. */
  over?: number[];
  /** Which ways back can be seen, and which one is lit. */
  seen: number[];
  lit?: number | undefined;
}
export interface Graph {
  show: (look: Look) => void;
  /** Sends the light from one agent to the next one, or over a way back. It's done once the light has arrived. */
  send: (from: number, loop?: number) => Promise<void>;
  /** Nobody waits for its light any more. */
  end: () => void;
}

/** Milliseconds that the light needs to the next agent, and back. It has a tail of so many grains. */
const [ON, BACK, TAIL] = [480, 900, 16];

function make(tag: string, attrs: Record<string, string | number>, ...children: SVGElement[]): SVGElement {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}
const way = (name: string, d: string): SVGPathElement => {
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("class", name);
  path.setAttribute("d", d);
  return path;
};

/** "rise" is how much higher each further way back between the same two agents goes. */
export function graph(host: HTMLElement, { loops, names, rise }: { loops: Loop[]; names: boolean; rise: number }): Graph {
  const wide = host.clientWidth;
  const large = wide > 560;
  const r = large ? 25 : 19;
  const edge = names ? Math.max(r, large ? 40 : 29) : r + 1;
  const pitch = (wide - 2 * edge) / (AGENTS.length - 1);
  const x = (i: number) => edge + i * pitch;
  const same = loops.map(({ from }, i) => loops.slice(0, i).filter((one) => one.from === from).length);
  const y = 12 + (Math.max(0, ...same) + 1) * rise + r;
  const height = y + r + (names ? (large ? 34 : 27) : 4);
  const ways = AGENTS.slice(1).map((_, i) => way("way", `M${x(i) + r + 3} ${y}H${x(i + 1) - r - 3}`));
  const arcs = loops.map(({ from, to }, i) => {
    const k = same[i] ?? 0;
    const high = ((k + 1) * rise + 6) * 1.34;
    const [a, b, out] = [x(from) + k * 3, x(to) - k * 3, 6 + k * 5];
    const lift = y - r - 3 + k * 1.4;
    return way("arc", `M${a} ${lift}C${a + out} ${lift - high} ${b - out} ${lift - high} ${b} ${lift}`);
  });
  const sign = large ? 24 : 19;
  const nodes = AGENTS.map((agent, i) => {
    const node = make(
      "g",
      { class: "node", transform: `translate(${x(i)} ${y})` },
      make("circle", { class: "glow", r: r * 2.5 }),
      make("circle", { class: "ring", r }),
      make("path", { class: "sign-of", d: SIGNS[agent], transform: `translate(${-sign / 2} ${-sign / 2}) scale(${sign / 24})` }),
    );
    if (names) {
      const word = make("text", { class: "name", y: r + (large ? 25 : 19), "text-anchor": "middle" });
      word.textContent = NAMES[agent];
      node.append(word);
    }
    return node;
  });
  const light = make("g", {});
  const glow = (id: string, ink: string) => make("radialGradient", { id }, ...([[0, 0.55], [0.35, 0.2], [0.7, 0.05], [1, 0]] as const).map(([at, much]) => make("stop", { offset: at, "stop-color": ink, "stop-opacity": much })));
  // What it shows is said in words too, in the list of the agents and in the log
  const svg = make("svg", { class: "graph", viewBox: `0 0 ${wide} ${height}`, width: wide, height, "aria-hidden": "true" });
  svg.append(make("defs", {}, glow("hands-search", "#ff8f52"), glow("hands-found", "#9db8ff")), ...ways, ...arcs, ...nodes, light);
  host.replaceChildren(svg);
  let gone = false;

  function runs(path: SVGPathElement, back: boolean, done: () => void): void {
    const far = path.getTotalLength();
    const grains = Array.from({ length: TAIL }, (_, i) => make("circle", { class: back ? "back" : "forth", r: Math.max(0.8, 3.4 - i * 0.18), opacity: 0 }));
    const halo = make("circle", { r: 15, fill: `url(#hands-${back ? "search" : "found"})` });
    light.append(halo, ...grains);
    const began = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - began) / (back ? BACK : ON));
      const at = ((1 - Math.cos(Math.PI * t)) / 2) * far;
      for (const [i, grain] of [halo, ...grains].entries()) {
        const behind = Math.max(0, i - 1) * 2.6;
        const spot = path.getPointAtLength(Math.max(0, at - behind));
        grain.setAttribute("cx", String(spot.x));
        grain.setAttribute("cy", String(spot.y));
        if (i > 0) grain.setAttribute("opacity", String(at < behind ? 0 : 1 - (i - 1) / TAIL));
      }
      if (t < 1 && !gone) {
        requestAnimationFrame(tick);
        return;
      }
      for (const grain of [halo, ...grains]) grain.remove();
      done();
    };
    requestAnimationFrame(tick);
  }
  return {
    show: ({ done, on, over = [], seen, lit }) => {
      for (const [i, node] of nodes.entries()) {
        node.classList.toggle("past", i < done);
        node.classList.toggle("on", i === on);
        node.classList.toggle("over", over.includes(i));
      }
      for (const [i, line] of ways.entries()) line.classList.toggle("past", i + 1 < done || i + 1 === on || (i < done && over.includes(i + 1)));
      for (const [i, arc] of arcs.entries()) {
        arc.classList.toggle("there", seen.includes(i));
        arc.classList.toggle("lit", i === lit);
      }
    },
    send: (from, loop) =>
      new Promise((done) => {
        const path = loop === undefined ? ways[from] : arcs[loop];
        const end = nodes[loop === undefined ? from + 1 : (loops[loop]?.to ?? 0)];
        if (!path || gone || lessMotion()) {
          done();
          return;
        }
        runs(path, loop !== undefined, () => {
          if (!gone) end?.querySelector(".ring")?.animate([{ transform: "scale(1)" }, { transform: "scale(1.16)" }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" });
          done();
        });
      }),
    end: () => {
      gone = true;
    },
  };
}
