/**
 * The whole app in the look "Night", to tap through before it's built. It isn't the app: the agents only act.
 * night.html begins at the login. night.html?screen=working&at=3 stands still for a picture.
 */
import "./night.css";
import { App, type Go, html, part, partOf } from "./app.ts";
import { LIGHTS } from "./look.ts";
import { cannot, first, home, login, typing } from "./start.ts";
import { watch } from "./watch.ts";
import { check, working } from "./work.ts";

const two = ["dijkstra", "a-star"];
const SCREENS: { name: string; made: boolean; go: Go }[] = [
  { name: "Login", made: true, go: { to: "login" } },
  { name: "First start", made: false, go: { to: "first" } },
  { name: "Home", made: false, go: { to: "home" } },
  { name: "Typing", made: false, go: { to: "typing" } },
  { name: "The agents work", made: true, go: { to: "working", from: 0, ids: two } },
  { name: "Your check", made: true, go: { to: "check", ids: two } },
  { name: "Code to picture", made: true, go: { to: "working", from: 2, ids: two } },
  { name: "Two approaches", made: false, go: { to: "watch", visual: "route", ids: two } },
  { name: "Three", made: false, go: { to: "watch", visual: "route", ids: [...two, "both"] } },
  { name: "Four", made: false, go: { to: "watch", visual: "route", ids: [...two, "both", "ahead"] } },
  { name: "One alone", made: false, go: { to: "watch", visual: "words", ids: [] } },
  { name: "Your example", made: false, go: { to: "watch", visual: "route", ids: two, yours: true } },
  { name: "Nothing to draw", made: true, go: { to: "cannot" } },
];

const wanted = new URLSearchParams(location.search);
const [asked, at] = [wanted.get("screen"), wanted.get("at")];
document.body.append(html(`${LIGHTS}<div id="room"><i></i><i></i><i></i></div><canvas id="dust" aria-hidden="true"></canvas><div id="app"></div>`));
const app = new App(part(document, "#app"), partOf(document, "#dust", HTMLCanvasElement), part(document, "#room"), { login, first, home, typing, cannot, working, check, watch }, at === null ? undefined : Number(at));

const chosen = SCREENS[Number(asked ?? 0)] ?? SCREENS[0];
await document.fonts.load('750 40px "Archivo Variable"');
await document.fonts.ready;
app.start();
if (chosen) app.go(chosen.go);

if (at === null) {
  document.body.append(html(`<button type="button" id="open" aria-expanded="false">Screens</button><nav id="all" hidden><p>This list isn't part of the app.<br>Grey: the agents and their numbers are made up.<br>White: it really runs.</p><ol>${SCREENS.map(({ name, made }, i) => `<li><button type="button" class="${made ? "made" : ""}" data-i="${i}">${name}</button></li>`).join("")}</ol></nav>`));
  const [open, all] = [partOf(document, "#open", HTMLButtonElement), part(document, "#all")];
  const turn = (on: boolean) => {
    all.hidden = !on;
    open.textContent = on ? "Close" : "Screens";
    open.setAttribute("aria-expanded", String(on));
  };
  open.addEventListener("click", () => turn(all.hidden === true));
  all.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    const screen = SCREENS[Number(button?.dataset["i"])];
    if (!button || !screen) return;
    turn(false);
    app.go(screen.go);
  });
}
