import { describe, expect, it } from "vitest";
import { parseTypedNumber, roundingNote, withUnit } from "./parse-number";

describe("parseTypedNumber", () => {
  it.each([
    ["45.3", 45.3],
    ["45.3%", 45.3],
    [" 45.3 % ", 45.3],
    ["45.3 percent", 45.3],
    ["1,234", 1234],
    ["1,234,567.8", 1234567.8],
    [".52", 0.52],
    ["-.5", -0.5],
    ["\u22123", -3],
    ["- 3", -3],
    ["+2", 2],
    ["$1,200", 1200],
    ["45.", 45],
    ["0", 0],
    ["1e-5", 0.00001],
  ])("reads %j", (typed, value) => expect(parseTypedNumber(typed)).toEqual({ value }));

  it("drops the question's own unit", () => {
    expect(parseTypedNumber("12.5 points", "points").value).toBe(12.5);
    expect(parseTypedNumber("12.5 Points", "points").value).toBe(12.5);
  });

  it("treats nothing as nothing, without complaint", () => expect(parseTypedNumber("  ")).toEqual({ value: null }));

  it.each(["abc", "about 45", "45,3", "1,23,456", "1/2", "4 5", "--3", "< .001", ".", "%", "Infinity"])("gently refuses %j", (typed) => {
    const result = parseTypedNumber(typed);
    expect(result.value).toBeNull();
    expect(result.problem).toBeTruthy();
  });
});

it("says how to round", () => {
  expect(roundingNote(undefined)).toBeNull();
  expect(roundingNote(0)).toMatch(/whole number/);
  expect(roundingNote(1)).toBe("Round to 1 decimal place.");
});

it("writes numbers with their unit", () => {
  expect(withUnit(45.3, "%")).toBe("45.3%");
  expect(withUnit(1500)).toBe("1,500");
  expect(withUnit(3, "points")).toBe("3 points");
});
