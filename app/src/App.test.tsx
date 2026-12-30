import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { App } from "./App";

test("the page has one heading, the app's name", () => {
  const html = renderToStaticMarkup(<App />);
  expect(html.match(/<h1>[^<]*<\/h1>/g)).toEqual(["<h1>PaperPlay</h1>"]);
});
