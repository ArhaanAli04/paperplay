/** The papers: as they are now, and as a sheet of Apple's that you pull down to close. */
import { html, part, partOf } from "../night/app.ts";
import type { Visual } from "../night/scene.ts";
import { CROSS, OUT } from "./icons.ts";
import { CALM, less, pull, SOFT } from "./spring.ts";
import { apple } from "./state.ts";

export function papers(main: HTMLElement, visual: Visual, closed: () => void): void {
  const names = visual.shown.map(({ name }) => name);
  const all = visual.papers.length > 0 ? visual.papers : [{ year: "By hand", authors: "Made for this design", title: "The app will show its paper here." }];
  if (!apple()) {
    main.append(html(`<dialog class="sheetup" autofocus><button type="button" class="shut" aria-label="Close"></button><ol>${all.map(({ year, authors, title }, i) => `<li><strong>${year}</strong><div><b>${names[i] ?? ""}</b><p>${title}</p><small>${authors}</small></div></li>`).join("")}</ol></dialog>`));
    const sheet = partOf(main, "dialog", HTMLDialogElement);
    sheet.showModal();
    sheet.addEventListener("click", (event) => {
      if (event.target === sheet || (event.target instanceof Element && event.target.closest(".shut"))) sheet.close();
    });
    sheet.addEventListener("close", () => {
      sheet.remove();
      closed();
    });
    return;
  }
  main.append(html(`<dialog class="half" aria-label="Papers"><div class="veil"></div><div class="body" autofocus tabindex="-1"><i class="grab"></i><header><span></span><b>Papers</b><button type="button" class="icon shut" aria-label="Close">${CROSS}</button></header>
    <ol>${all.map(({ year, authors, title }, i) => `<li><button type="button"><span class="top"><b>${names[i] ?? ""}</b><span>${year}</span></span><span class="title">${title}</span><small>${authors}</small><u>${OUT}</u></button></li>`).join("")}</ol></div></dialog>`));
  const sheet = partOf(main, "dialog", HTMLDialogElement);
  const [body, veil] = [part(sheet, ".body"), part(sheet, ".veil")];
  sheet.showModal();
  const time = less() ? 0 : 520;
  const wide = matchMedia("(min-width: 1000px)").matches;
  const out: Keyframe = wide ? { transform: "translate(0, -14px) scale(0.92)", opacity: 0 } : { transform: "translateY(110%)", opacity: 1 };
  body.animate([out, { transform: "none", opacity: 1 }], { duration: time, easing: SOFT });
  veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: time, easing: CALM });
  let ends = false;
  const close = () => {
    if (ends) return;
    ends = true;
    veil.animate([{ opacity: getComputedStyle(veil).opacity }, { opacity: 0 }], { duration: time * 0.7, easing: CALM, fill: "forwards" });
    const now = { transform: body.style.transform || "none", opacity: 1 };
    body.animate([now, out], { duration: time * 0.7, easing: CALM, fill: "forwards" }).addEventListener("finish", () => {
      sheet.remove();
      closed();
    });
  };
  part(sheet, ".shut").addEventListener("click", close);
  veil.addEventListener("click", close);
  sheet.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  pull({
    what: body,
    from: body,
    not: ".shut",
    look: (down) => {
      veil.style.opacity = String(1 - Math.min(0.8, Math.max(0, down) / 420));
      return { transform: down === 0 ? "none" : `translateY(${down}px)` };
    },
    gone: close,
  });
}
