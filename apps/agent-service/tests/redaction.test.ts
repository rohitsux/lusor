import { describe, expect, test } from "bun:test";
import { createRedaction } from "../src/extensions/mobile-use/redaction.js";
import type { MobileSession } from "../src/extensions/mobile-use/session.js";

function redactWith(secrets: Array<[value: string, id: string]>) {
  const mobile = { typedSecretValues: new Map(secrets), console, egress: {} };
  return createRedaction(mobile as unknown as MobileSession).redactSecretsFromString;
}

describe("redactSecretsFromString", () => {
  test("a value that appears in its own id is replaced once and the id stays readable", () => {
    const redact = redactWith([["pass", "pass.password"]]);
    expect(redact("field: pass")).toBe("field: [REDACTED:pass.password]");
  });

  test("a value that appears once in its own id is replaced once", () => {
    const redact = redactWith([["password", "bank.password"]]);
    expect(redact("field: password")).toBe("field: [REDACTED:bank.password]");
  });

  test("a value that is not in any id is replaced everywhere it appears", () => {
    const redact = redactWith([["hunter2", "bank.password"]]);
    expect(redact("hunter2 and hunter2")).toBe("[REDACTED:bank.password] and [REDACTED:bank.password]");
  });

  test("a value inside the id of another secret's marker is left alone", () => {
    const redact = redactWith([["secret", "other.pass"], ["pass", "id"]]);
    expect(redact("secret")).toBe("[REDACTED:other.pass]");
  });

  test("the longer value wins when a shorter one is its prefix or sits inside it", () => {
    const redact = redactWith([["pass", "short"], ["password", "long"], ["sswo", "inner"]]);
    expect(redact("password pass")).toBe("[REDACTED:long] [REDACTED:short]");
  });

  test("the longer value wins a partial overlap even when the shorter one starts first", () => {
    const redact = redactWith([["ab", "i"], ["bcde", "j"]]);
    expect(redact("abcde")).toBe("a[REDACTED:j]");
  });

  test("values of the same length keep the order in which they were registered", () => {
    expect(redactWith([["ab", "i"], ["bc", "j"]])("abc")).toBe("[REDACTED:i]c");
    expect(redactWith([["bc", "j"], ["ab", "i"]])("abc")).toBe("a[REDACTED:j]");
  });

  test("a marker of a registered id already in the text is left untouched", () => {
    const redact = redactWith([["pass", "pass.password"]]);
    expect(redact("[REDACTED:pass.password] pass")).toBe("[REDACTED:pass.password] [REDACTED:pass.password]");
  });

  test("a value that crosses the edge of an existing marker does not break the marker", () => {
    const redact = redactWith([["x[", "long"], ["x", "short"], ["tee", "t"]]);
    expect(redact("x[REDACTED:t]")).toBe("[REDACTED:short][REDACTED:t]");
  });

  test("a value wrapped in a marker of an unregistered id is still replaced", () => {
    const redact = redactWith([["hunter2", "bank.password"]]);
    expect(redact("[REDACTED:hunter2]")).toBe("[REDACTED:[REDACTED:bank.password]]");
  });

  test("an unfinished marker is ordinary text", () => {
    const redact = redactWith([["pass", "pass.password"]]);
    expect(redact("[REDACTED:pass")).toBe("[REDACTED:[REDACTED:pass.password]");
  });

  test("an empty value is ignored", () => {
    expect(redactWith([["", "empty"]])("abc")).toBe("abc");
    expect(redactWith([["", "empty"], ["b", "id"]])("abc")).toBe("a[REDACTED:id]c");
  });

  test("regex characters in a value and dollar patterns in an id are taken literally", () => {
    const redact = redactWith([["a.*(x)|$", "$&"]]);
    expect(redact("abc a.*(x)|$")).toBe("abc [REDACTED:$&]");
  });

  test("matching is case sensitive", () => {
    const redact = redactWith([["pass", "id"]]);
    expect(redact("Pass PASS pass")).toBe("Pass PASS [REDACTED:id]");
  });

  test("redacting an already redacted text changes nothing", () => {
    const redact = redactWith([["pass", "pass.password"], ["password", "bank.password"], ["D:b", "x"]]);
    const once = redact("pass, password and D:b");
    expect(once).toBe("[REDACTED:pass.password], [REDACTED:bank.password] and [REDACTED:x]");
    expect(redact(once)).toBe(once);
  });

  test("text with no registered value comes back unchanged", () => {
    expect(redactWith([["hunter2", "id"]])("hello")).toBe("hello");
    expect(redactWith([])("hello")).toBe("hello");
    expect(redactWith([["hunter2", "id"]])("")).toBe("");
  });
});
