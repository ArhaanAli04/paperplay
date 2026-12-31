/**
 * One whole picture with all its words, as the agent server draws it for the Reviewer:
 * still.html?concept=route&step=5&size=phone&theme=light
 */
import "./font.css";
import { drawStep } from "../../player/draw/draw.ts";
import { toPage } from "../../player/draw/page.ts";
import { THEMES } from "../../player/draw/theme.ts";
import { known } from "./concepts.ts";

const wanted = new URLSearchParams(location.search);
const { plan, shown } = known(wanted.get("concept") ?? "route");
const [size, theme] = [wanted.get("size") === "laptop" ? "laptop" : "phone", wanted.get("theme") === "dark" ? "dark" : "light"] as const;
const drawn = drawStep(plan, shown, Number(wanted.get("step") ?? 1), size, theme);
document.body.style.background = THEMES[theme].page;
if (drawn.ok) document.body.append(toPage(drawn.picture));
else document.body.textContent = drawn.problems.join(" ");
