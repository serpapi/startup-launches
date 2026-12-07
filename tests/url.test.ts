import { test } from "node:test";
import assert from "node:assert/strict";
import { registrableHost } from "../src/lib/url.ts";

test("a site is reduced to its registrable host", () => {
  assert.equal(registrableHost("https://www.Acme.AI/about"), "acme.ai");
  assert.equal(registrableHost("HTTPS://WWW.ACME.COM/About?x=1#y"), "acme.com");
  assert.equal(registrableHost("acme.com:8080/path?q=1"), "acme.com");
  assert.equal(registrableHost("http://acme.com:443"), "acme.com");
  assert.equal(registrableHost("acme.io"), "acme.io");
});

test("subdomains collapse to the company", () => {
  assert.equal(registrableHost("https://blog.acme.com/post"), "acme.com");
  assert.equal(registrableHost("https://app.acme.io"), "acme.io");
});

test("two-part public suffixes keep the company's label", () => {
  assert.equal(registrableHost("https://www.shop.acme.co.uk/"), "acme.co.uk");
  assert.equal(registrableHost("https://app.acme.com.au"), "acme.com.au");
  assert.equal(registrableHost("https://acme.com.br"), "acme.com.br");
  assert.equal(registrableHost("acme.co"), "acme.co");
});

test("trailing dots are dropped and empty labels give nothing", () => {
  assert.equal(registrableHost("https://acme.com./"), "acme.com");
  assert.equal(registrableHost("https://acme.com../"), "acme.com");
  assert.equal(registrableHost("acme..com"), "");
});

test("IDN and punycode give the same host", () => {
  assert.equal(registrableHost("https://bücher.de"), registrableHost("https://xn--bcher-kva.de"));
});

test("IP addresses, single names, broken and non-string input give nothing", () => {
  for (const url of ["http://192.168.0.1/", "10.0.0.1:3000", "http://[::1]/", "http://[2001:db8::1]:8080", "http://0x7f.1", "", "   ", "http://", "not a url", "..", "localhost", "http://localhost:3000", "javascript:alert(1)"])
    assert.equal(registrableHost(url), "", JSON.stringify(url));
  for (const value of [null, 42, {}, ["acme.com"]]) assert.equal(registrableHost(value), "");
});

test("each site on a shared host is its own", () => {
  // Otherwise every startup on github.io would get the same domain.
  assert.notEqual(registrableHost("https://acme.github.io"), registrableHost("https://beta.github.io"));
});

test("credentials in a URL don't hide the real host", () => {
  assert.equal(registrableHost("https://acme.com@example.org/"), "example.org");
});
