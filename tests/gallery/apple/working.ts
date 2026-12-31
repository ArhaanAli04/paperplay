/** The agents at work, in both looks. In Apple's, the six of them are one piece of glass that opens into a list. */
import { type App, type Build, html, part, write } from "../night/app.ts";
import { working as night } from "../night/work.ts";
import { nobody } from "./ghosts.ts";
import { CROSS, DOWN, TICK } from "./icons.ts";
import { less, SOFT } from "./spring.ts";
import { apple, state } from "./state.ts";

export const working: Build = (app: App, go) => {
  nobody();
  const from = go.to === "working" ? go.from : 0;
  const screen = night(app, { to: "working", from, ids: ["dijkstra", "a-star"] });
  app.root.dataset["screen"] = "working";
  const main = part(app.root, "main");
  const bars = [...main.querySelectorAll(".six li")];
  const follow = () => {
    state.agent = Math.max(0, bars.findIndex((bar) => bar.classList.contains("on")));
  };
  if (!apple()) return { ...screen, tick: (time) => { screen.tick?.(time); follow(); } };

  const back = part(main, ".back");
  back.classList.add("glass");
  back.innerHTML = CROSS;
  const [foot, six] = [part(main, "footer"), part(main, ".six")];
  six.remove();
  foot.replaceChildren(html(`<div class="island glass"><button type="button" class="open" aria-expanded="false" aria-label="All six agents"><span class="where"></span><i class="up">${DOWN}</i></button><p>You can close this. It goes on without you.</p></div>`));
  const [island, open, where] = [part(foot, ".island"), part(foot, ".open"), part(foot, ".where")];
  open.after(six);
  for (const bar of six.querySelectorAll("button")) bar.append(html(`<b class="state">${TICK}</b>`));
  let agent = -1;
  open.addEventListener("click", () => {
    const old = island.getBoundingClientRect().height;
    const on = island.classList.toggle("all");
    open.setAttribute("aria-expanded", String(on));
    if (!less()) island.animate([{ height: `${old}px` }, { height: `${island.getBoundingClientRect().height}px` }], { duration: 520, easing: SOFT });
  });
  return {
    ...screen,
    tick: (time) => {
      screen.tick?.(time);
      follow();
      if (state.agent === agent) return;
      agent = state.agent;
      write(where, `Step ${agent + 1} of 6`);
      bars.forEach((bar, i) => bar.classList.toggle("past", i < agent));
    },
  };
};
