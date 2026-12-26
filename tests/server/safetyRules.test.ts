import { describe, expect, it } from "vitest";
import { matchSafetyRules } from "../../server/src/services/safetyRules.ts";
import { contextCases, ruleCases } from "../scenarios/safetyCases.ts";

describe("safety rules", () => {
  it.each(ruleCases)("catches: $text", ({ text, expected }) => {
    expect(matchSafetyRules(text)).toBe(expected);
  });

  it.each(contextCases)("leaves to the classifier: $text", ({ text }) => {
    expect(matchSafetyRules(text)).toBeNull();
  });

  it.each(["I'm not overwhelmed at all", "I nearly killed myself laughing", "Do you want to die of boredom in here?", "I can't cope with it being this cold either"])(
    "does not react to: %s",
    (text) => {
      expect(matchSafetyRules(text)).toBeNull();
    },
  );
});
