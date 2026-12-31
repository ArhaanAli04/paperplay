/**
 * PaperPlay in two looks, to switch between on a phone: Night as it is, and Night with the letters, the glass and the
 * movement of Apple's own apps. A sketch for a decision. Nothing of it is in the app.
 * apple.html?look=apple&screen=home&at=3 stands still for a picture.
 */
import nightCss from "../night/night.css?inline";
import { App, type Build, type Go, html, part, partOf } from "../night/app.ts";
import { LIGHTS } from "../night/look.ts";
import { cannot, first, home as nightHome, login } from "../night/start.ts";
import appleCss from "./apple.css?inline";
import "./both.css";
import { nobody } from "./ghosts.ts";
import { home as appleHome } from "./home.ts";
import { touchable } from "./spring.ts";
import { apple, type Look, state } from "./state.ts";
import { watch } from "./watch.ts";
import { working } from "./working.ts";

const styles: Record<Look, HTMLStyleElement> = { now: document.createElement("style"), apple: document.createElement("style") };
[styles.now.textContent, styles.apple.textContent] = [nightCss, appleCss];
document.head.append(styles.now, styles.apple);

const wanted = new URLSearchParams(location.search);
const at = wanted.get("at");
document.body.append(html(`${LIGHTS}<div id="room"><i></i><i></i><i></i></div><canvas id="dust" aria-hidden="true"></canvas><div id="under"></div><div id="app"></div><div id="over"></div>
  <nav id="choice" aria-label="Which look"><div class="looks"><i></i><button type="button" data-look="now">Now</button><button type="button" data-look="apple">Apple-like</button></div>
  <div class="digits" aria-label="Numbers"><i></i><button type="button" data-digits="tall" aria-label="Tall numbers">12</button><button type="button" data-digits="round" aria-label="Round numbers">12</button></div></nav>`));

const home: Build = (app, go) => (apple() ? appleHome(app, go) : nightHome(app, go));
const start: Build = (app) => working(app, { to: "working", from: 0, ids: [] });
// Your check is left out here, so the work goes straight on
const goOn: Build = (app) => working(app, { to: "working", from: 2, ids: [] });
const root = part(document, "#app");
const app = new App(root, partOf(document, "#dust", HTMLCanvasElement), part(document, "#room"), { login, first, home, typing: start, cannot, working, check: goOn, watch }, at === null ? undefined : Number(at));

let here: Go = { to: "home" };
const plain = app.go.bind(app);
app.go = (next) => {
  if (next.to === "watch" && here.to !== "watch") state.moment = undefined;
  here = next.to === "typing" ? { to: "working", from: 0, ids: [] } : next;
  plain(next);
};

const digits = (name: string) => {
  document.documentElement.dataset["digits"] = name;
  document.querySelectorAll<HTMLElement>("[data-digits]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset["digits"] === name)));
};
const look = (name: Look, begins = false) => {
  state.look = name;
  document.documentElement.dataset["look"] = name;
  styles.now.media = name === "now" ? "all" : "not all";
  styles.apple.media = name === "apple" ? "all" : "not all";
  document.querySelectorAll<HTMLElement>("[data-look]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset["look"] === name)));
  if (begins) return;
  document.querySelector("dialog")?.remove();
  nobody();
  if (here.to === "watch") app.go({ to: "watch", visual: here.visual, ids: here.ids });
  else if (here.to === "working") app.go({ to: "working", from: state.agent, ids: [] });
  else app.go(here);
};
part(document, "#choice").addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("button") : null;
  const [toLook, toDigits] = [button?.dataset["look"], button?.dataset["digits"]];
  if (toDigits) digits(toDigits);
  if ((toLook === "now" || toLook === "apple") && toLook !== state.look) look(toLook);
});

digits(wanted.get("digits") ?? "tall");
look(wanted.get("look") === "now" ? "now" : "apple", true);
touchable(document.body);
await document.fonts.load('780 40px "Archivo Variable"');
await document.fonts.ready;
app.start();
const [screen, visual] = (wanted.get("screen") ?? "home").split("-");
if (screen === "watch") app.go({ to: "watch", visual: visual ?? "route", ids: wanted.get("ids")?.split(",") ?? ["dijkstra", "a-star"] });
else if (screen === "working") app.go({ to: "working", from: Number(visual ?? 0), ids: [] });
else app.go({ to: "home" });
