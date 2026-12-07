import { test } from "node:test";
import assert from "node:assert/strict";
import { linksOf } from "../src/sources/page-preview.ts";

test("the links in a page are read as absolute web addresses, each once", () => {
  const markup = `<a href="/about">About</a> <A class="x" HREF='https://www.northwind.dev/?a=1&amp;b=2'>Northwind</A>
    <a href="mailto:hi@northwind.dev">Mail</a> <a href="javascript:void(0)">x</a> <a href="/about">Again</a>`;
  assert.deepEqual(linksOf(markup, "https://smallnews.com/2026/northwind-raises"), [
    "https://smallnews.com/about",
    "https://www.northwind.dev/?a=1&b=2",
  ]);
});
