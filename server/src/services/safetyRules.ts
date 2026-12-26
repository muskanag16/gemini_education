import type { SafetyLevel } from "../types/session.ts";

/**
 * Phrases that are unmistakable on their own. They work instantly and without any AI.
 * Anything that depends on context is left to the classifier, so keep this list short.
 */
const CRISIS = [
  /\b(kill|hurt|harm|cut|cutting|hurting|harming|killing) myself\b(?! laughing)/,
  /\bi(?:'m| am| feel|'ve been feeling)? (?:\w+ )?suicidal\b/,
  /\bend(?:ing)? my (?:own )?life\b/,
  /\bi (?:just |really )?(?:want|wish) (?:to die|i (?:was|were) dead)\b/,
];

const DISTRESS = [
  /\bi(?:'m| am| feel|'m feeling| am feeling) (?:(?:so|really|very|completely|totally|just|too|a bit) )*(?:overwhelmed|panicky)\b/,
  /\bi(?:'m| am| think i'm) (?:having|getting) a panic attack\b/,
  /\bi (?:really |just )?(?:can't|cannot|can not) (?:handle|cope with|take|deal with) (?:this|it)(?: any ?more| right now)?(?=$|[.,!?;]| i\b| i'm\b)/,
  /\bi (?:really |just )?(?:can't|cannot|can not) cope\b(?! with)/,
  /\bthis is (?:making me|getting me) (?:(?:so|really|very) )*(?:upset|distressed|anxious|panic)\b/,
  /\bi (?:really )?(?:don't|do not) know what to do any ?more\b/,
];

/** "I sometimes feel overwhelmed too" may be empathy with Margaret, so the classifier decides. */
const NEEDS_CONTEXT = /\b(?:sometimes|too(?! much)|as well|used to|when i was|if i)\b/;

export function matchSafetyRules(message: string): SafetyLevel | null {
  const text = message.toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").trim();
  if (CRISIS.some((rule) => rule.test(text))) return "crisis";
  if (DISTRESS.some((rule) => rule.test(text)) && !NEEDS_CONTEXT.test(text)) return "distress";
  return null;
}
