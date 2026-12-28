import test from "node:test";
import assert from "node:assert/strict";
import { codeAddress, codeProblem, digits } from "../src/signin.ts";

test("a code goes to one full address, and Gmail uses Google", () => {
  assert.deepEqual(codeAddress(" Ann@Example.com "), { email: "ann@example.com" });
  for (const text of ["", "ann", "ann@example.com bob@example.com", "a.nn@gmail.com", "Ann@GoogleMail.com"]) assert.ok("wrong" in codeAddress(text), text);
});

test("a code can be typed or pasted with spaces", () => {
  assert.equal(digits(" 123 456\n"), "123456");
  assert.equal(digits("1234-5678"), "12345678");
});

test("a refused code is explained", () => {
  assert.match(codeProblem({ code: "otp_expired", message: "Token has expired or is invalid" }), /isn’t right/);
  assert.match(codeProblem(new Error("no connection")), /no connection/);
});
