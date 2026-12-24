import { describe, expect, it } from "vitest";
import { clampLimit, readJson } from "./request";

const post = (body: string) => new Request("http://x/api", { method: "POST", body, headers: { "content-type": "application/json" } });

describe("readJson", () => {
  it("parses a JSON body", async () => {
    expect(await readJson(post('{"a":1}'))).toEqual({ a: 1 });
    expect(await readJson(post("null"))).toBeNull();
  });

  it("is undefined for a malformed or empty body", async () => {
    expect(await readJson(post("{nope"))).toBeUndefined();
    expect(await readJson(post(""))).toBeUndefined();
  });
});

describe("clampLimit", () => {
  it("uses the fallback when the parameter is missing or junk", () => {
    for (const raw of [null, "", " ", "abc", "20abc", "1.5", "NaN", "Infinity"]) {
      expect(clampLimit(raw, 20, 100)).toBe(20);
    }
  });

  it("never passes zero or a negative take through", () => {
    expect(clampLimit("0", 20, 100)).toBe(20);
    expect(clampLimit("-5", 20, 100)).toBe(20);
  });

  it("caps at max", () => {
    expect(clampLimit("5000", 20, 100)).toBe(100);
    expect(clampLimit(null, 500, 100)).toBe(100);
  });

  it("keeps a valid limit", () => {
    expect(clampLimit("1", 20, 100)).toBe(1);
    expect(clampLimit("100", 20, 100)).toBe(100);
  });
});
