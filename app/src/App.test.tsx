import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { App } from "./App";

test("whoever isn't signed in gets the app's name, one sentence, one button, and nothing else", () => {
  const html = renderToStaticMarkup(<App />);
  expect(html.match(/<h1>[^<]*<\/h1>/g)).toEqual(["<h1>PaperPlay</h1>"]);
  expect(html.match(/<button[^>]*>[^<]*/g)).toEqual(['<button type="button" class="solid">Continue with Google']);
  expect(html.replaceAll(/<[^>]*>/g, "|").split("|").filter(Boolean)).toEqual(["PaperPlay", "See how any idea works.", "Continue with Google"]);
});
