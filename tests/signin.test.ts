import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { codeAddress, codeProblem, digits } from "../src/signin.ts";

test("a code goes to one full address, Gmail included", () => {
  assert.deepEqual(codeAddress(" Ann@Example.com "), { email: "ann@example.com" });
  assert.deepEqual(codeAddress("A.nn@Gmail.com"), { email: "a.nn@gmail.com" }, "the dots stay, as the account may have them");
  for (const text of ["", "ann", "ann@example.com bob@example.com"]) assert.ok("wrong" in codeAddress(text), text);
});

test("a code can be typed or pasted with spaces", () => {
  assert.equal(digits(" 123 456\n"), "123456");
  assert.equal(digits("1234-5678"), "12345678");
});

test("a refused code is explained", () => {
  assert.match(codeProblem({ code: "otp_expired", message: "Token has expired or is invalid" }), /isn’t right/);
  assert.match(codeProblem(new Error("no connection")), /no connection/);
});

test("the email says plainly what the code is, so a phone can spot it", () => {
  const html = readFileSync(new URL("../supabase/templates/code.html", import.meta.url), "utf8");
  const text = html.replaceAll("{{ .Token }}", "123456").replace(/<[^>]*>/g, "").replace(/\s+/g, " ");
  assert.match(text, /Your Shelves code is 123456 /);
});
