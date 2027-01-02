import "../../../app/src/look/look.css";
import "../../../app/src/pages.css";
import "../../../app/src/visual/visual.css";
import "../../../app/src/agents/agents.css";
import "./demo.css";
import { formOf } from "../../../app/src/agents/forms.ts";
import { Dust, type Formation, INK, chance } from "../../../app/src/look/dust.ts";
import { loose, parts, among } from "../../../app/src/look/formations.ts";
import { drawPanel } from "../../../player/draw/draw.ts";
import { GRADIENTS } from "../../../player/draw/light.ts";
import { toPage } from "../../../player/draw/page.ts";
import { amount, arrange } from "../../../player/layout/arrange.ts";
import { cutOf } from "../../../player/layout/cut.ts";
import { AGENTS, CACHE, CODE, type Fact, type Line, lines, MODEL, STOPPED_FACTS, STOPPED_LOG, TRIES, WORK_FACTS } from "./data.ts";
import { type Graph, graph } from "./graph.ts";

type Any = any;
const $ = <T extends HTMLElement = HTMLElement>(what: string, from: ParentNode = document) => from.querySelector<T>(what)!;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const safe = (text: string) => text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
const sign = (d: string) => `<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="${d}"/></svg>`;
const SHUT = sign("M6.5 6.5l11 11M17.5 6.5l-11 11");
const PROMPT = sign("m5 7.5 4.6 4.5L5 16.5M12.4 17h6.8");

/* ---------------------------------------------------------------- the demo's own controls, which aren't part of the app */

const IDEAS = ["Handoffs", "Work", "Code", "Facts"];
const now = { screen: location.hash === "#work" ? "work" : "stopped", on: [true, true, true, true], scene: 0, tab: "Log" };
const nav = $("#demo");
nav.innerHTML = `<div class="which"><button data-screen="stopped">Stopped</button><button data-screen="work">Agents at work</button></div><div class="ideas">${IDEAS.map((name, i) => `<button data-idea="${i}"><b>${i + 1}</b>${name}</button>`).join("")}</div><p></p>`;
const NOTES = {
  stopped: "Code and tests are real. The unclear drawings, the Reviewer’s words and times with a dot are made up.",
  work: "Code, tests and the handoff back are from a real run. Finder, Decider, Artist and Reviewer are made up.",
} as Record<string, string>;
function controls() {
  for (const one of nav.querySelectorAll<HTMLElement>("[data-screen]")) one.setAttribute("aria-pressed", String(one.dataset["screen"] === now.screen));
  for (const one of nav.querySelectorAll<HTMLElement>("[data-idea]")) one.setAttribute("aria-pressed", String(now.on[Number(one.dataset["idea"])]));
  $("p", nav).textContent = now.on.some(Boolean) ? NOTES[now.screen]! : "All four are off: this is how the app looks today.";
}
nav.addEventListener("click", ({ target }) => {
  const button = (target as HTMLElement).closest("button");
  if (!button) return;
  const { screen, idea } = button.dataset;
  if (screen) {
    now.screen = screen;
    now.scene = 0;
    try {
      history.replaceState(null, "", `#${screen}`);
    } catch {
      // Some frames don't let a page change its address
    }
  }
  let open = "";
  if (idea) {
    const i = Number(idea);
    now.on[i] = !now.on[i];
    if (now.on[i] && i === 2) open = "Log";
    if (now.on[i] && i === 3) open = "Facts";
  }
  controls();
  render();
  if (open) sheet(open);
});

/* ---------------------------------------------------------------- pictures, drawn by the app's own player */

document.body.insertAdjacentHTML("beforeend", `<svg class="lights" width="0" height="0" aria-hidden="true"><defs>${GRADIENTS.map(({ id, ink, stops }) => `<radialGradient id="${id}">${stops.map(([at, much]) => `<stop offset="${at}" stop-color="${ink}" stop-opacity="${much}"/>`).join("")}</radialGradient>`).join("")}</defs></svg>`);
function pictures(plan: Any, shown: Any, size: "phone" | "laptop" = "phone") {
  const arranged = arrange(plan, shown, size);
  if (!arranged.ok) throw new Error(arranged.problems.join(" "));
  const cut = cutOf(arranged);
  return { arranged, cut, steps: arranged.steps, at: (n: number, which = 0) => toPage(drawPanel(arranged.at(n), which, cut, "dark")) };
}
const tries = TRIES.map(({ plan, shown, at, says }) => {
  const all = pictures(plan, shown);
  const n = Math.max(1, Math.round(all.steps * at));
  const record = (shown[0] as Any).record;
  const count = record.steps[n - 1].count;
  return { picture: () => all.at(n), count: `${count} ${amount(plan as Any, record, count).replace(/^\d+\s*/, "")}`, says };
});
const cache = pictures(CACHE.plan, CACHE.shown);
const cacheLaptop = pictures(CACHE.plan, CACHE.shown, "laptop");

/* ---------------------------------------------------------------- code */

const KEYS = /\b(function|const|let|for|while|if|else|return|new|break|continue|of|in|null|true|false)\b/g;
function coloured(line: string): string {
  const at = line.search(/\/\/(?![^"]*")/);
  const [code, note] = at < 0 ? [line, ""] : [line.slice(0, at), line.slice(at)];
  return `${safe(code).replace(KEYS, "<b>$1</b>")}${note && `<i>${safe(note)}</i>`}`;
}
const row = (line: string, n: number | string, how = "") => `<span class="row ${how}"><u>${n}</u>${coloured(line) || " "}</span>`;
/** What the second version changed, with the lines around it. */
function changes(old: string, fresh: string): string {
  const [a, b] = [old.split("\n"), fresh.split("\n")];
  const long = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) long[i]![j] = a[i] === b[j] ? long[i + 1]![j + 1]! + 1 : Math.max(long[i + 1]![j]!, long[i]![j + 1]!);
  const all: { line: string; n: number; how: string }[] = [];
  for (let i = 0, j = 0; i < a.length || j < b.length; ) {
    if (i < a.length && j < b.length && a[i] === b[j]) all.push({ line: a[i++]!, n: ++j, how: "" });
    else if (i < a.length && (j >= b.length || long[i + 1]![j]! >= long[i]![j + 1]!)) all.push({ line: a[i++]!, n: j + 1, how: "old" });
    else all.push({ line: b[j++]!, n: j, how: "fresh" });
  }
  const near = all.map((_, i) => all.slice(Math.max(0, i - 1), i + 2).some(({ how }) => how));
  return all.flatMap(({ line, n, how }, i) => (near[i] ? [row(line, how === "old" ? "–" : how ? "+" : n, how)] : near[i - 1] ? [`<span class="row gap">…</span>`] : [])).join("");
}
const whole = (code: string) => code.split("\n").map((line, i) => row(line, i + 1)).join("");

/* ---------------------------------------------------------------- the sheet: log, code and facts */

const logOf = (log: Line[], live: boolean) => `<ol class="log">${log.map(({ who, what, end = "", how = "" }) => `<li class="${how}"><b>${who}</b><span>${safe(what)}</span><em>${safe(end)}</em></li>`).join("")}${live ? `<li class="live"><b></b><span><s></s></span></li>` : ""}</ol>`;
const factsOf = (facts: Fact[]) => {
  const asked = facts.reduce((sum, one) => sum + one.asked, 0);
  return `<dl class="sum"><div><dt>requests</dt><dd>${asked}</dd></div><div><dt>cost</dt><dd>₹0</dd></div><div><dt>agents</dt><dd>6</dd></div></dl><p class="model">${MODEL}</p><ol class="facts">${facts.map(({ agent, tries: many, took, asked: n, made }) => `<li><b>${agent}</b><span>${many}</span><span>${n} request${n === 1 ? "" : "s"}</span><em class="${made ? "made" : ""}">${took}</em></li>`).join("")}</ol>`;
};
let shownLog: Line[] = STOPPED_LOG;
let dialog: HTMLDialogElement | undefined;
let lastCode = 0;
function fill() {
  if (!dialog) return;
  const tabs = [...(now.on[2] ? ["Log", "Code"] : []), ...(now.on[3] ? ["Facts"] : [])];
  if (!tabs.includes(now.tab)) now.tab = tabs[0] ?? "Log";
  const head = $(".tabs", dialog);
  head.innerHTML = tabs.map((tab) => `<button type="button" aria-pressed="${tab === now.tab}">${tab}</button>`).join("");
  const stopped = now.screen === "stopped";
  const body = $(".inside", dialog);
  const was = body.scrollTop;
  if (now.tab === "Log") body.innerHTML = logOf(shownLog, !stopped && now.scene < SCENES.length - 1);
  else if (now.tab === "Facts") body.innerHTML = factsOf(stopped ? STOPPED_FACTS : WORK_FACTS);
  else {
    const files = stopped ? [["a-star.js", whole(CODE.aStar)], ["dijkstra.js", whole(CODE.dijkstra)]] : [["least-used.js", now.scene > 3 ? changes(CODE.unused1, CODE.unused2) : whole(CODE.unused1)], ["first-in.js", whole(CODE.oldest)]];
    body.innerHTML = `<div class="files">${files.map(([name], i) => `<button type="button" aria-pressed="${i === lastCode}">${name}</button>`).join("")}</div><pre class="code">${files[lastCode]![1]}</pre>`;
  }
  body.scrollTop = now.tab === "Log" ? body.scrollHeight : was;
}
function sheet(tab: string) {
  now.tab = tab;
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "papers-dialog tech";
    dialog.setAttribute("aria-label", "Log, code and facts");
    dialog.innerHTML = `<div class="veil"></div><div class="sheet" tabindex="-1"><header><div class="tabs"></div><button type="button" class="sign shut" aria-label="Close">${SHUT}</button></header><div class="inside"></div></div>`;
    document.body.append(dialog);
    const close = () => dialog!.close();
    $(".veil", dialog).addEventListener("click", close);
    $(".shut", dialog).addEventListener("click", close);
    $(".tabs", dialog).addEventListener("click", ({ target }) => {
      const button = (target as HTMLElement).closest("button");
      if (!button) return;
      now.tab = button.textContent!;
      $(".inside", dialog!).scrollTop = 0;
      fill();
    });
    $(".inside", dialog).addEventListener("click", ({ target }) => {
      const button = (target as HTMLElement).closest<HTMLElement>(".files button");
      if (!button) return;
      lastCode = [...button.parentElement!.children].indexOf(button);
      fill();
      $(".inside", dialog!).scrollTop = 0;
    });
  }
  fill();
  if (!dialog.open) dialog.showModal();
  $(".sheet", dialog).focus();
  if (!calm.matches) $(".sheet", dialog).animate([{ transform: "translateY(60px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 360, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" });
}

/* ---------------------------------------------------------------- what both screens share */

let turn = 0;
let frame = 0;
const app = $("#app");
function shell(concept: string, tone: string, inside: string, foot: string) {
  cancelAnimationFrame(frame);
  turn++;
  const more = now.on[2] || now.on[3];
  app.innerHTML = `<main class="working ${tone} ${now.screen} ${IDEAS.map((_, i) => (now.on[i] ? `with-${i + 1}` : "")).join(" ")}"><i class="light"></i><i class="light found"></i><canvas aria-hidden="true"></canvas><header><button type="button" class="sign glass" aria-label="Close">${SHUT}</button><b>${concept}</b>${more ? `<button type="button" class="sign glass tech-open" aria-label="Log, code and facts">${PROMPT}</button>` : ""}</header>${inside}<footer>${foot}</footer></main>`;
  app.querySelector(".tech-open")?.addEventListener("click", () => sheet(now.tab));
  const dust = new Dust($<HTMLCanvasElement>("canvas", app));
  const began = performance.now();
  const time = () => (performance.now() - began) / 1000;
  const loop = () => {
    dust.tick(time());
    dust.draw(time());
    frame = requestAnimationFrame(loop);
  };
  const place = (element: Element) => {
    const [a, b] = [$("main", app).getBoundingClientRect(), element.getBoundingClientRect()];
    return new DOMRect(b.x - a.x, b.y - a.y, b.width, b.height);
  };
  return { dust, time, place, start: () => (calm.matches ? (dust.tick(9), dust.draw(9)) : loop()) };
}
const nowhere: Formation = (i) => ({ x: 200 + chance(i) * 40, y: 200, a: 0 });

/* ---------------------------------------------------------------- Stopped */

async function stopped() {
  const [hands, work, , facts] = now.on;
  const words = hands || work ? `<em class="large">The Reviewer sent back all three drawings.</em><p class="right">The code is tested and right.</p>` : `<em class="large">The code is tested and right, but nobody found a picture that shows it clearly.</em>`;
  const { dust, place, start, time } = shell(
    "Shortest route",
    "low",
    `<div class="stage">${hands ? `<div class="hands"></div>` : ""}${work ? `<ol class="tries" tabindex="0" aria-label="The three drawings">${tries.map(({ count, says }, i) => `<li><div class="top"><span>Drawing ${i + 1}</span><span>${count}</span></div><div class="pic"></div><p>${sign("M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6zM12 9.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8z")}<q>${says}</q></p></li>`).join("")}</ol>` : ""}</div><section><h1>Stopped</h1>${words}${facts ? `<p class="tiny">18 requests<i></i>3 drawings<i></i>₹0</p>` : ""}</section>`,
    `<div class="waits"><button type="button" class="solid">Try the drawing again</button><button type="button">Start over</button></div>`,
  );
  const mine = turn;
  shownLog = STOPPED_LOG;
  fill();
  const stage = $(".stage", app);
  const quiet = loose(place(hands && !work ? stage : $("main", app)));
  dust.to(hands || work ? (i, t) => ({ ...quiet(i, t), a: (quiet(i, t).a ?? 0) * 0.55, glow: 0 }) : loose(place(stage)), time(), { during: 0 });
  start();
  const cards = [...app.querySelectorAll<HTMLElement>(".tries li")];
  cards.forEach((card, i) => $(".pic", card).append(tries[i]!.picture()));
  if (!hands) return;
  const points = graph($(".hands", app), { names: true, rise: work ? (innerWidth < 1000 ? 15 : 24) : innerWidth < 1000 ? 30 : 46, loops: [{ from: 5, to: 4 }, { from: 5, to: 4 }, { from: 5, to: 4 }] });
  const all = innerWidth >= 1000;
  const look = (lit: number | undefined, seen = 3) => points.show({ done: 4, over: [4, 5], lit, seen });
  if (calm.matches) return look(undefined);
  look(undefined, 0);
  await wait(350);
  for (let i = 0; i < 3; i++) {
    if (mine !== turn) return;
    await points.send(4, 5);
    if (mine !== turn) return;
    look(i, i + 1);
    await points.send(5, 4, i);
    await wait(120);
  }
  if (mine !== turn) return;
  let front = 0;
  const light = async (i: number) => {
    look(i);
    cards.forEach((card, k) => card.classList.toggle("lit", k === i));
    await points.send(5, 4, i);
  };
  if (!work) return look(undefined);
  if (all) {
    look(undefined);
    cards.forEach((card, i) => card.addEventListener("pointerenter", () => mine === turn && void light(i)));
    return;
  }
  void light(0);
  const list = $(".tries", app);
  list.addEventListener("scroll", () => {
    const at = Math.round(list.scrollLeft / (cards[1]!.offsetLeft - cards[0]!.offsetLeft));
    if (at === front || mine !== turn) return;
    front = at;
    void light(at);
  });
}

/* ---------------------------------------------------------------- the agents at work: one real run, told again */

const [OLD, LONG] = ["Oldest goes", "Longest unused goes"];
const one = (name: string, code: string, state: string, attempt = 1, tested = 0) => ({ name, code, state, attempt, tested, dropped: "" });
type Scene = { agent: number; stage: string; number: number; unit: string; says: string; fact: string; approaches: Any[]; log: Line[]; label?: string[]; back?: boolean };
const SCENES: Scene[] = [
  { agent: 0, stage: "finding", number: 2, unit: "papers", says: "Two ways to clear a full cache.", fact: "1969 and 1970", approaches: [], log: [{ who: "finder", what: "belady-1969", end: "paper 1" }, { who: "finder", what: "mattson-1970", end: "paper 2" }] },
  { agent: 1, stage: "deciding", number: 2, unit: "approaches", says: "Both can answer the same requests.", fact: "2 of at most 4", approaches: [one(OLD, "", "waiting"), one(LONG, "", "waiting")], log: [{ who: "decider", what: "compare, same requests", end: "2 of 2" }] },
  { agent: 2, stage: "building", number: lines(CODE.oldest) + lines(CODE.unused1), unit: "lines of code", says: "Each paper becomes a program.", fact: "nemotron-3-ultra", approaches: [one(OLD, CODE.oldest, "written"), one(LONG, CODE.unused1, "written")], log: [{ who: "builders", what: "first-in.js", end: `${lines(CODE.oldest)} lines` }, { who: "builders", what: "least-used.js", end: `${lines(CODE.unused1)} lines` }] },
  { agent: 3, stage: "checking", number: 404, unit: "examples tested", says: "Longest unused goes puts a page in the wrong place.", fact: "expected 1, got 2", label: ["202 of 202", "93 of 202 wrong"], approaches: [one(OLD, CODE.oldest, "passed", 1, 202), one(LONG, CODE.unused1, "failed", 1, 202)], log: [{ who: "checker", what: "first-in.js", end: "202 of 202", how: "ok" }, { who: "checker", what: "least-used.js", end: "93 wrong", how: "no" }, { who: "checker", what: "slot: expected 1, got 2", end: "sent back", how: "back" }] },
  { agent: 2, stage: "building", back: true, number: lines(CODE.unused2), unit: "lines of code", says: "Second try, now with the smallest free place.", fact: "9.9 s, 1,045 tokens", approaches: [one(OLD, CODE.oldest, "passed", 1, 202), one(LONG, CODE.unused2, "written", 2)], log: [{ who: "builders", what: "least-used.js, try 2", end: "9.9 s" }] },
  { agent: 3, stage: "checking", number: 404, unit: "examples tested", says: "Both are right now.", fact: "seed 73", label: ["202 of 202", "202 of 202"], approaches: [one(OLD, CODE.oldest, "passed", 1, 202), one(LONG, CODE.unused2, "passed", 2, 202)], log: [{ who: "checker", what: "least-used.js", end: "202 of 202", how: "ok" }] },
  { agent: 4, stage: "drawing", number: cache.steps, unit: "steps drawn", says: "One drawing for both approaches.", fact: "fits phone and laptop", approaches: [], log: [{ who: "artist", what: "drawing 1", end: "fits 2 screens" }] },
  { agent: 5, stage: "reviewing", number: 6, unit: "pictures looked at", says: "“Three places are full, so one number has to go.”", fact: "asked without names", approaches: [], log: [{ who: "reviewer", what: "6 pictures, no names", end: "clear", how: "ok" }] },
  { agent: 6, stage: "ready", number: 2, unit: "approaches", says: "Now watch how they work.", fact: "14 requests", approaches: [], log: [{ who: "run", what: "ready to watch", end: "done", how: "ok" }] },
];
const TRY = ["First try", "Second try", "Third try"];
let timer = 0;
function codePane({ name, attempt, state, code }: Any, scene: Scene): string {
  const passed = scene.back && state === "passed";
  const body = scene.back && !passed ? changes(CODE.unused1, CODE.unused2) : passed ? "" : whole(code);
  return `<li class="pane ${state} ${passed ? "small" : ""}"><p><b>${name}</b><span>${passed ? "Right" : TRY[attempt - 1]}</span></p>${body && `<pre class="code">${body}</pre>`}</li>`;
}
/** 202 examples, and as many of them wrong as in the real run. Which ones is made up. */
function tested(cells: DOMRect[], scene: Scene): Formation {
  return among(cells.map((cell, which) => {
    const failed = scene.approaches[which].state === "failed";
    const many = 202;
    const columns = Math.ceil(Math.sqrt((many * cell.width) / cell.height));
    const step = Math.min(cell.width / columns, cell.height / Math.ceil(many / columns));
    const order = Array.from({ length: many }, (_, i) => i).sort((a, b) => chance(a + 40) - chance(b + 40));
    const wrong = new Set(failed ? order.slice(0, 93) : []);
    const left = cell.x + (cell.width - step * columns) / 2;
    return (i: number, t: number) => {
      const at = { x: left + ((i % columns) + 0.5) * step, y: cell.y + cell.height - (Math.floor(i / columns) + 0.5) * step };
      if (i >= many) return { ...at, x: cell.x + cell.width / 2, a: 0 };
      const since = t - 0.5 - (i / many) * 1.6;
      const fresh = since > 0 && since < 0.25;
      if (since > 0 && wrong.has(i)) return { ...at, w: step * 0.56, h: step * 0.56, ink: INK.active, a: 1, glow: fresh ? 1 : 0, ring: true };
      return { ...at, w: step * (since > 0 ? 0.5 : 0.16), h: step * (since > 0 ? 0.5 : 0.16), ink: fresh ? INK.active : since > 0 ? INK.result : INK.dim, a: 1, glow: fresh ? 1 : 0 };
    };
  }));
}
let old: { dust: Dust; time: () => number } | undefined;
async function work(fromGraph = false) {
  clearTimeout(timer);
  const scene = SCENES[now.scene]!;
  const before = SCENES[now.scene - 1];
  const [hands, theirs, code, facts] = now.on;
  const found = scene.agent === 6;
  const panes = code && scene.stage === "building";
  const each = scene.approaches.length > 0 && ["building", "checking"].includes(scene.stage);
  const cells = panes
    ? `<ul class="panes ${scene.back ? "again" : ""}">${scene.approaches.map((a) => codePane(a, scene)).join("")}</ul>`
    : each
      ? `<ul class="each">${scene.approaches.map((a, i) => `<li class="${a.state}"><i data-cell></i><b>${a.name}</b><span>${code && scene.label ? scene.label[i] : a.state === "passed" ? "Right" : a.state === "failed" ? `${TRY[a.attempt - 1]} failed` : TRY[a.attempt - 1]}</span></li>`).join("")}</ul>`
      : theirs && scene.stage === "reviewing"
        ? `<ol class="six-pictures">${Array.from({ length: 6 }, () => "<li></li>").join("")}</ol>`
        : theirs && (scene.stage === "drawing" || found)
          ? `<div class="whole">${CACHE.shown.map(({ name }) => `<figure><div class="later"></div><figcaption>${name}</figcaption></figure>`).join("")}</div>`
          : "";
  const title = found ? "Done" : AGENTS[scene.agent];
  const foot = found
    ? `<button type="button" class="solid again-button">Play it again</button>`
    : hands
      ? `<div class="island glass hand-island"><span>Step ${scene.agent + 1} of 6</span><div class="hands"></div></div>`
      : `<div class="island glass"><button type="button" class="open"><span>Step ${scene.agent + 1} of 6</span>${sign("m6.2 14.6 5.8-5.8 5.8 5.8")}</button><ol>${AGENTS.map((_, i) => `<li class="${i < scene.agent ? "past" : i === scene.agent ? "on" : ""}"><i><u></u></i></li>`).join("")}</ol></div>`;
  const { dust, place, start, time } = shell("Cache clearing", found ? "found" : "search", `<div class="stage">${cells}</div><section><h1>${title}</h1><p class="count"><strong>${scene.number}</strong><span>${scene.unit}</span></p><em>${scene.says}</em>${facts ? `<p class="tiny">${scene.fact}</p>` : ""}</section>`, foot);
  const mine = turn;
  const stage = $(".stage", app);
  // The pictures are there from the start, so that the dust knows their place
  app.querySelectorAll<HTMLElement>(".whole figure > div").forEach((spot, i) => spot.append(cache.at(cache.steps, i)));
  const box = place(stage);
  const spots = [...app.querySelectorAll("[data-cell]")].map(place);
  const run = { stage: scene.stage, agent: null, number: scene.number, approaches: scene.approaches } as Any;

  let form: Formation = nowhere;
  let over: Any;
  if (panes) form = (i, t) => ({ ...loose(box)(i, t), a: 0.1, glow: 0 });
  else if (scene.stage === "checking") form = tested(spots, scene);
  else if (theirs && (scene.stage === "drawing" || scene.stage === "ready")) {
    const places = [...app.querySelectorAll(".whole figure > div")].map(place);
    const last = cache.arranged.at(cache.steps).panels;
    form = among(places.map((where, i) => parts(last[i]!.shapes, cache.cut, () => where, { grains: 260, hidden: 0 })));
  } else if (theirs && scene.stage === "reviewing") form = (i, t) => ({ ...loose(box)(i, t), a: 0.15, glow: 0 });
  else if (scene.stage !== "ready") {
    ({ form, over } = formOf(run, box, spots));
    if (theirs && scene.stage === "finding") {
      const named = formOf({ ...run, stage: "deciding", approaches: [{ name: "Belady, 1969" }, { name: "Mattson, 1970" }] } as Any, box);
      over = named.over;
    }
  } else form = loose(box);
  // From where the dust was on the screen before
  if (old && !fromGraph) (dust as Any).now = (old.dust as Any).now;
  dust.to(form, 0, calm.matches ? { during: 0 } : { during: 0.9, spread: 0.4, swing: 0.3 });
  dust.over = over;
  old = { dust, time };
  start();

  if (panes) {
    for (const pane of app.querySelectorAll<HTMLElement>(".pane .code")) {
      const rows = [...pane.children] as HTMLElement[];
      if (calm.matches || scene.back) continue;
      rows.forEach((one) => one.classList.add("later"));
      const began = performance.now();
      const write = () => {
        if (mine !== turn) return;
        const n = Math.min(rows.length, Math.floor(((performance.now() - began) / 4300) * rows.length) + 7);
        rows.forEach((one, i) => {
          one.classList.toggle("later", i >= n);
          one.classList.toggle("now", i === n - 1 && n < rows.length);
        });
        pane.scrollTop = rows[n - 1]!.offsetTop - pane.clientHeight + 30;
        if (n < rows.length) requestAnimationFrame(write);
      };
      write();
    }
  }
  const whole_ = [...app.querySelectorAll<HTMLElement>(".whole figure > div")];
  if (whole_.length > 0) {
    // The dust becomes the picture, and then the picture stands there
    const draw = (n: number) => whole_.forEach((spot, i) => spot.replaceChildren(cache.at(n, i)));
    whole_.forEach((spot) => spot.classList.add("later"));
    void (async () => {
      if (!calm.matches) await wait(1250);
      if (mine !== turn) return;
      draw(cache.steps);
      whole_.forEach((spot) => spot.classList.remove("later"));
      dust.to(nowhere, time(), { during: 0.3, spread: 0 });
      if (calm.matches) return;
      for (let n = 1; n <= cache.steps; n++) {
        await wait(260);
        if (mine !== turn) return;
        draw(n);
      }
    })();
  }
  app.querySelectorAll<HTMLElement>(".six-pictures li").forEach((spot, i) => {
    const size = i < 3 ? cache : cacheLaptop;
    spot.append(size.at([2, 4, size.steps][i % 3]!, i < 3 ? 0 : 1));
    spot.style.animationDelay = `${300 + i * 420}ms`;
  });

  shownLog = SCENES.slice(0, now.scene + 1).flatMap(({ log }) => log);
  fill();
  app.querySelector(".again-button")?.addEventListener("click", () => go(0));
  let points: Graph | undefined;
  if (hands && !found) {
    const twice = now.scene >= 3;
    points = graph($(".hands", app), { names: false, rise: 20, loops: [{ from: 3, to: 2 }], press: (agent) => go(SCENES.findIndex((one) => one.agent === agent), true) });
    const show = (on: number | undefined, done = scene.agent) => points!.show({ done, on, seen: twice ? 1 : 0, lit: scene.back || (now.scene === 3 && on === undefined) ? 0 : undefined, over: [] });
    if (before && !fromGraph && !calm.matches) {
      points.show({ done: scene.back ? 2 : before.agent + 1, on: undefined, seen: twice ? 1 : 0, lit: scene.back ? 0 : undefined });
      await points.send(before.agent, scene.agent, scene.back ? 0 : undefined);
      if (mine !== turn) return;
    }
    show(scene.agent);
  }
  if (found || frozen) return;
  timer = window.setTimeout(() => go(now.scene + 1), panes ? (scene.back ? 5200 : 5600) : 4600);
}
let frozen = false;
function go(scene: number, jumped = false) {
  now.scene = Math.max(0, Math.min(SCENES.length - 1, scene));
  void work(jumped);
}

function render() {
  clearTimeout(timer);
  old = undefined;
  void (now.screen === "stopped" ? stopped() : work(true));
}
/** For the pictures: stops at one scene. */
(window as Any).demo = { at: (screen: string, scene = 0, on = [1, 1, 1, 1], tab = "") => { frozen = true; Object.assign(now, { screen, scene, on: on.map(Boolean) }); controls(); render(); if (tab) sheet(tab); } };
let width = innerWidth;
addEventListener("resize", () => { if (Math.abs(innerWidth - width) > 2) { width = innerWidth; render(); } });
addEventListener("hashchange", () => { const to = location.hash.slice(1); if (["stopped", "work"].includes(to) && to !== now.screen) { now.screen = to; now.scene = 0; controls(); render(); } });
controls();
void document.fonts.ready.then(render);
