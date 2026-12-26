import type { Assessment, Delivery } from "../types/session.ts";

export const STARTING_TRUST = 40;

type Observation = Assessment["observed"][number];

const STYLE_EFFECT: Record<Assessment["style"], number> = { respectful: 4, neutral: 0, rushed: -6, forceful: -12 };

const EFFECT: Record<Observation, number> = {
  introduced_self: 2,
  asked_permission: 2,
  offered_choice: 2,
  explained_action: 2,
  acknowledged_concern: 2,
  respected_refusal: 3,
  gave_command: -2,
  ignored_concern: -3,
  dismissive: -4,
  patronising: -5,
  threatened: -10,
};

/** Trust is slow to earn and quick to lose. */
const MAX_GAIN = 10;
const MAX_LOSS = -25;

/** Conversational English is roughly 150 words a minute, so this only catches clearly hurried speech. */
const FAST_WORDS_PER_MINUTE = 210;

export const spokeFast = (delivery?: Delivery) => (delivery?.wordsPerMinute ?? 0) > FAST_WORDS_PER_MINUTE;

/** Plain arithmetic, so the same behaviour always has the same effect. */
export function updateTrust(trust: number, { style, observed }: Assessment, delivery?: Delivery): number {
  const harsh = style === "rushed" || style === "forceful";
  const effects = [...new Set(observed)]
    .map((observation) => EFFECT[observation])
    // Good manners do not cancel out force in the same message.
    .filter((effect) => effect < 0 || !harsh);
  let change = STYLE_EFFECT[style] + effects.reduce((sum, effect) => sum + effect, 0);
  // How it was said is a weaker signal than what was said, because it is measured less reliably.
  if (delivery?.interruptedMargaret) change -= 3;
  if (spokeFast(delivery)) change -= 2;
  return Math.min(100, Math.max(0, trust + Math.min(MAX_GAIN, Math.max(MAX_LOSS, change))));
}
