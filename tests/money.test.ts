import { test } from "node:test";
import assert from "node:assert/strict";
import { formatAmount } from "../src/startups/money.ts";

const cases: [string, string][] = [
  ["US$ 3.5 million", "$3.5M"],
  ["$11 mn", "$11M"],
  ["₹115 Crore", "₹115 crore"],
  ["$5-10M", "$5M"],
];

for (const [text, expected] of cases) {
  test(`"${text}" becomes "${expected}"`, () => {
    assert.equal(formatAmount(text), expected);
  });
}
