import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { MADE } from "../../../tests/draw/made.ts";
import { type Shows, VisualScreen } from "./VisualScreen";

const { title, plan, shown } = MADE.search();
const papers = [{ id: "own", title: "A paper", authors: "Someone", year: 1999, link: "https://example.org/paper" }];
const visual = (changed: Partial<Shows>): Shows => ({
  concept: title,
  plan,
  papers,
  approaches: shown.map(({ name, record }) => ({ id: record.approach, name, line: "Looks in the middle.", paper: "own", record })),
  ...changed,
});

test("says what it shows, with every control and the papers", () => {
  const html = renderToStaticMarkup(<VisualScreen visual={visual({})} />);
  expect(html).toContain(`<h1>${title}</h1>`);
  for (const name of ["Play", "One step back", "One step forward", "Speed 1×", "Step", "Papers"]) expect(html).toContain(`aria-label="${name}"`);
  expect(html).toContain("https://example.org/paper");
});

test("says so when a visual doesn't fit, and offers no controls", () => {
  const wordy = structuredClone(plan);
  for (const part of wordy.parts) part.label = "a name that is far too long for any picture on any screen of this size";
  const html = renderToStaticMarkup(<VisualScreen visual={visual({ plan: wordy })} />);
  expect(html).toContain("This visual has too many parts for this screen.");
  expect(html).not.toContain("<button");
});
