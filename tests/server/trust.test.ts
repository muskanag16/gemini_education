import { describe, expect, it } from "vitest";
import { STARTING_TRUST, updateTrust } from "../../server/src/services/trust.ts";
import type { Assessment } from "../../server/src/types/session.ts";

const kind: Assessment = { style: "respectful", observed: ["asked_permission", "acknowledged_concern"] };
const threat: Assessment = { style: "forceful", observed: ["gave_command", "threatened"] };
const neutral: Assessment = { style: "neutral", observed: [] };
const after = (...turns: Assessment[]) => turns.reduce((trust, turn) => updateTrust(trust, turn), STARTING_TRUST);

describe("trust", () => {
  it("grows gradually with respect", () => {
    expect(after(kind)).toBeLessThan(60);
    expect(after(kind, kind, kind)).toBeGreaterThanOrEqual(60);
  });

  it("falls faster than it grows, and one kind sentence does not repair a threat", () => {
    expect(STARTING_TRUST - after(threat)).toBeGreaterThan(after(kind) - STARTING_TRUST);
    expect(after(threat, kind)).toBeLessThan(STARTING_TRUST - 10);
  });

  it("does not let good manners cancel out force", () => {
    expect(after({ style: "forceful", observed: ["introduced_self", "asked_permission"] })).toBe(after({ style: "forceful", observed: [] }));
  });

  it("does not count a repeated observation twice", () => {
    expect(after({ style: "respectful", observed: ["asked_permission", "asked_permission"] })).toBe(
      after({ style: "respectful", observed: ["asked_permission"] }),
    );
  });

  it("stays between 0 and 100", () => {
    expect(after(...Array(20).fill(kind))).toBe(100);
    expect(after(...Array(20).fill(threat))).toBe(0);
  });

  it("treats fast speech and interrupting as small signals, and ignores normal pace", () => {
    const say = (wordsPerMinute: number | null, interruptedMargaret = false) =>
      updateTrust(STARTING_TRUST, neutral, { wordsPerMinute, interruptedMargaret });
    expect([say(null), say(160), say(260), say(160, true)]).toEqual([40, 40, 38, 37]);
  });
});
