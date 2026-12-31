/**
 * What the app doesn't have yet, in its look: the bar on the start page, and the agents at work.
 * apple.html?screen=working-3&at=3.4 opens the fourth agent and stands still at 3.4 seconds.
 */
import { App, type Build, html, part, partOf } from "../night/app.ts";
import { LIGHTS } from "../night/look.ts";
import "./apple.css";
import { home } from "./home.ts";
import { touchable } from "./spring.ts";
import { working } from "./working.ts";

const wanted = new URLSearchParams(location.search);
const at = wanted.get("at");
document.body.append(html(`${LIGHTS}<div id="room"><i></i><i></i><i></i></div><canvas id="dust" aria-hidden="true"></canvas><div id="app"></div>`));
// Your check isn't in here, so the work goes straight on
const goOn: Build = (app) => working(app, { to: "working", from: 2, ids: [] });
const start: Build = (app) => working(app, { to: "working", from: 0, ids: [] });
const app = new App(part(document, "#app"), partOf(document, "#dust", HTMLCanvasElement), part(document, "#room"), { login: home, first: home, home, typing: start, cannot: home, working, check: goOn, watch: home }, at === null ? undefined : Number(at));
touchable(document.body);
await document.fonts.ready;
app.start();
const [screen, agent] = (wanted.get("screen") ?? "home").split("-");
app.go(screen === "working" ? { to: "working", from: Number(agent ?? 0), ids: [] } : { to: "home" });
