import { test } from "node:test";
import assert from "node:assert/strict";
import { readHeadline } from "../src/startups/headline.ts";

test("a headline about an unnamed startup is dropped", () => {
  assert.equal(readHeadline("This Startup Raised $1 Billion to Build AI Faster and With Fewer Humans").company, "");
});

test("the description before the name is removed", () => {
  const round = readHeadline("YC-backed elbic raises €2.7 million to keep European customer calls off US servers with sovereign voice AI");
  assert.equal(round.company, "elbic");
  assert.equal(round.amount, "€2.7M");
});

test("an investor raising a fund is dropped", () => {
  assert.equal(readHeadline("Kaszek raises $650M fund to back Latin America's AI startups").company, "");
});

test("the stage is read from the headline", () => {
  const round = readHeadline("Matters.AI Raises $12M Pre-Series A Led by Tanglin Venture Partners");
  assert.equal(round.company, "Matters.AI");
  assert.equal(round.stage, "Pre-Series A");
});

test("a valuation isn't taken for the amount raised", () => {
  const round = readHeadline("Acme, valued at $1 billion, raises $100M");
  assert.equal(round.company, "Acme");
  assert.equal(round.amount, "$100M");
});
