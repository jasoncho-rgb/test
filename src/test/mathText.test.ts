import { describe, expect, it } from "vitest";

import { tokenizeMathText } from "@/lib/mathText";

describe("tokenizeMathText", () => {
  it("keeps a space between inline math and following sentence text", () => {
    const tokens = tokenizeMathText("-9 > 2xWhich of the following best describes the solutions?");

    expect(tokens).toEqual([
      { type: "math", value: "-9 > 2x", displayMode: false },
      { type: "text", value: " Which of the following best describes the solutions?" },
    ]);
  });

  it("converts plain fractions into LaTeX fractions without escaping braces", () => {
    const tokens = tokenizeMathText("x < -1/9");

    expect(tokens).toEqual([{ type: "math", value: "x < -\\frac{1}{9}", displayMode: false }]);
  });
});