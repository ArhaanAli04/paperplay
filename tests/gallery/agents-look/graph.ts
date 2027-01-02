/** The six agents as connected points. A light runs along the line when one hands its work on, and back over an arc when it's sent back. */
import { AGENTS, SIGNS } from "./data.ts";

const SVG = "http://www.w3.org/2000/svg";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export interface Loop { from: number; to: number }
export interface Graph {
  /** How many are done, who works now, which ones had to do it over, and which way back is lit. */
  show: (state: { done: number; on?: number; over?: number[]; lit?: number; seen?: number }) => void;
  /** Sends the light from one agent to another. A way back needs the number of its arc. */
  send: (from: number, to: number, loop?: number) => Promise<void>;
  height: number;
}

function make(tag: string, attrs: Record<string, string | number>, ...children: SVGElement[]): SVGElement {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
  element.append(...children);
  return element;
}

export function graph(host: HTMLElement, { loops, names, rise = 19, press }: { loops: Loop[]; names: boolean; rise?: number; press?: (agent: number) => void }): Graph {
  const wide = host.clientWidth;
  const large = wide > 560;
  const r = large ? 25 : 19;
  const edge = names ? Math.max(r, large ? 40 : 29) : r + 1;
  const pitch = (wide - 2 * edge) / 5;
  const x = (i: number) => edge + i * pitch;
  const same = loops.map(({ from, to }, i) => loops.slice(0, i).filter((one) => one.from === from && one.to === to).length);
  const top = loops.length > 0 ? 12 + (Math.max(...same) + 1) * rise : 4;
  const y = top + r;
  const height = y + r + (names ? (large ? 34 : 27) : 4);
  const ways = Array.from({ length: 5 }, (_, i) => make("path", { class: "way", d: `M${x(i) + r + 3} ${y}H${x(i + 1) - r - 3}` }) as SVGPathElement);
  const arcs = loops.map(({ from, to }, i) => {
    const k = same[i] ?? 0;
    const high = ((k + 1) * rise + 6) * 1.34;
    const [a, b, out] = [x(from) + k * 3, x(to) - k * 3, 6 + k * 5];
    const lift = y - r - 3 + k * 1.4;
    return make("path", { class: "arc", d: `M${a} ${lift}C${a + out} ${lift - high} ${b - out} ${lift - high} ${b} ${lift}` }) as SVGPathElement;
  });
  const nodes = AGENTS.map((name, i) => {
    const sign = large ? 24 : 19;
    const node = make(
      "g",
      { class: "node", transform: `translate(${x(i)} ${y})`, ...(press && { role: "button", tabindex: 0, "aria-label": name }) },
      make("circle", { class: "glow", r: r * 2.5 }),
      make("circle", { class: "ring", r }),
      make("path", { class: "sign-of", d: SIGNS[i] ?? "", transform: `translate(${-sign / 2} ${-sign / 2}) scale(${sign / 24})` }),
      ...(press ? [make("rect", { x: -pitch / 2, y: -r - 8, width: pitch, height: 2 * r + 16, fill: "transparent" })] : []),
    );
    if (names) {
      const word = make("text", { class: "name", y: r + (large ? 25 : 19), "text-anchor": "middle" });
      word.textContent = name;
      node.append(word);
    }
    if (press) {
      node.addEventListener("click", () => press(i));
      node.addEventListener("keydown", (event) => ["Enter", " "].includes((event as KeyboardEvent).key) && press(i));
    }
    return node;
  });
  const light = make("g", { class: "packet" });
  const svg = make("svg", { class: "graph", viewBox: `0 0 ${wide} ${height}`, width: wide, height, role: "group", "aria-label": "The six agents" });
  svg.append(
    make("defs", {}, ...(["active", "result"] as const).map((name) => make("radialGradient", { id: `g-${name}` }, ...([[0, 0.55], [0.35, 0.2], [0.7, 0.05], [1, 0]] as const).map(([at, much]) => make("stop", { offset: at, "stop-color": name === "active" ? "#ff8f52" : "#9db8ff", "stop-opacity": much }))))),
    ...ways, ...arcs, ...nodes, light,
  );
  host.replaceChildren(svg);
  let gone = false;
  new MutationObserver((_, me) => { if (!svg.isConnected) { gone = true; me.disconnect(); } }).observe(document.body, { childList: true, subtree: true });

  return {
    height,
    show: ({ done, on, over = [], lit, seen = loops.length }) => {
      nodes.forEach((node, i) => {
        node.classList.toggle("past", i < done);
        node.classList.toggle("on", i === on);
        node.classList.toggle("over", over.includes(i));
        if (press) node.setAttribute("aria-current", i === on ? "step" : "false");
      });
      ways.forEach((way, i) => way.classList.toggle("past", i + 1 < done || i + 1 === on || (i < done && over.includes(i + 1))));
      arcs.forEach((arc, i) => {
        arc.classList.toggle("there", i < seen);
        arc.classList.toggle("lit", i === lit);
      });
    },
    send: (from, to, loop) =>
      new Promise((done) => {
        const back = loop !== undefined;
        const path = back ? arcs[loop] : ways[from];
        const end = nodes[to];
        if (!path || !end || still()) return done();
        const far = path.getTotalLength();
        const many = 16;
        const grains = Array.from({ length: many }, (_, i) => make("circle", { r: Math.max(0.8, 3.4 - i * 0.18), class: back ? "back" : "on-way", opacity: 0 }));
        const halo = make("circle", { r: 15, fill: `url(#g-${back ? "active" : "result"})` });
        light.append(halo, ...grains);
        const long = back ? 900 : 480;
        const began = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - began) / long);
          const at = (1 - Math.cos(Math.PI * t)) / 2;
          const head = path.getPointAtLength(at * far);
          halo.setAttribute("cx", String(head.x));
          halo.setAttribute("cy", String(head.y));
          grains.forEach((grain, i) => {
            const spot = path.getPointAtLength(Math.max(0, at * far - i * 2.6));
            grain.setAttribute("cx", String(spot.x));
            grain.setAttribute("cy", String(spot.y));
            grain.setAttribute("opacity", String(at * far < i * 2.6 ? 0 : 1 - i / many));
          });
          if (t < 1 && !gone) return requestAnimationFrame(tick);
          halo.remove();
          for (const grain of grains) grain.remove();
          end.querySelector(".ring")?.animate([{ transform: "scale(1)" }, { transform: "scale(1.16)" }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" });
          done();
        };
        requestAnimationFrame(tick);
      }),
  };
}
