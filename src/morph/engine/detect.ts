// Domain-free rule detection: weighted lexicon scoring, intent selection, rule confidence, follow-up and
// presentation words. Pure and isomorphic. A domain adds its own slots (subjects, dates, amounts) around it;
// detectWith() is the plain form for a domain that needs nothing more.
import type { EngineSlots, Lexicon } from "./types";

export const normalise = (q: string) => q.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();

/** A request that only adjusts the view already on screen ("hide notices", "make it compact", "also …"). */
export function isFollowUp(text: string) {
  return /^(and |also |now |then |but |make (it|this)|show (me )?(only|just)|only |just |hide |remove |drop |without |less |more |bigger|larger|smaller|compact|go back|add |include |swap |instead )/.test(text)
    || /\b(make it|this view|the view|same but|instead)\b/.test(text);
}

export type Scored<I extends string> = { intent: I; score: number };

/** Each rule counts once. Scores follow `order` (the catalog's objective order; ties keep it), else the lexicon's. */
export function scoreIntents<I extends string>(lexicon: Lexicon<I>, text: string, order: readonly I[] = Object.keys(lexicon) as I[]): Scored<I>[] {
  return order.map((intent) => ({ intent, score: lexicon[intent].reduce((sum, [re, w]) => sum + (re.test(text) ? w : 0), 0) }));
}

/** Highest first; an equal score goes to the objective mentioned first. */
export function rankIntents<I extends string>(lexicon: Lexicon<I>, scores: Scored<I>[], text: string): Scored<I>[] {
  const firstMention = (intent: I) => Math.min(...lexicon[intent].map(([re]) => { const i = text.search(re); return i < 0 ? Infinity : i; }));
  return [...scores].sort((a, b) => b.score - a.score || firstMention(a.intent) - firstMention(b.intent));
}

/** Every objective scoring at least 2.5 and within reach (55 %) of the best, in rank order. */
export const chooseIntents = <I extends string>(ranked: Scored<I>[]) =>
  ranked.filter((s) => s.score >= 2.5 && s.score >= (ranked[0]?.score ?? 0) * 0.55).map((s) => s.intent);

/** 0..1: how sure the rules are. Several strongly named objectives count as one confident compound request. */
export function ruleConfidence<I extends string>(ranked: Scored<I>[], chosen: I[]) {
  const best = ranked[0]?.score ?? 0, second = ranked[1]?.score ?? 0;
  const compound = chosen.length > 1 && chosen.every((i) => (ranked.find((s) => s.intent === i)?.score ?? 0) >= 3);
  return compound ? 0.8 : best === 0 ? 0 : Math.min(1, (best / 4) * (1 - second / (best * 2.2)) + (best >= 5 ? 0.15 : 0));
}

/** Steps named in a phrase ("the ledger and notices"). */
export const stepsNamed = <S extends string>(words: [RegExp, S][], phrase: string) => [...new Set(words.filter(([re]) => re.test(phrase)).map(([, id]) => id))];

/** Presentation words any domain understands. */
export function presentation(text: string) {
  return {
    compact: /\b(compact|dense|denser|less clutter(ed)?|minimal|tighter|condensed)\b/.test(text),
    comfortable: /\b(comfortable|spacious|roomier|more space)\b/.test(text),
    large: /\b(bigger|larger|large) (text|font|type)\b|\bcan'?t read\b|\bhard to read\b|\bzoom in\b/.test(text),
    normalText: /\b(normal|smaller|regular) (text|font)\b/.test(text),
    urgent: /\b(urgent|urgently|asap|right now|immediately|panic|emergency|quick(ly)?|hurry|last minute|tonight)\b/.test(text),
  };
}

export type Detected<I extends string, S extends string> = { slots: EngineSlots<I, S>; scores: Scored<I>[]; confidence: number; followUp: boolean; needsModel: boolean };

/** Plain detection for a domain: objectives, follow-ups, hide/only and presentation. */
export function detectWith<I extends string, S extends string>(domain: { lexicon: Lexicon<I>; stepWords: [RegExp, S][] }, query: string, prior: EngineSlots<I, S> | null = null): Detected<I, S> {
  const text = normalise(query);
  const followUp = Boolean(prior?.intents.length) && isFollowUp(text);
  const slots: EngineSlots<I, S> = followUp && prior ? structuredClone(prior) : { intents: [], hide: [], only: [], density: prior?.density ?? "comfortable", textScale: prior?.textScale ?? "normal", urgent: false };
  const ranked = rankIntents(domain.lexicon, scoreIntents(domain.lexicon, text), text);
  const chosen = chooseIntents(ranked).slice(0, 3);
  if (!followUp) slots.intents = chosen;
  else if (chosen.length && /^(and |also |add |include |plus )/.test(text)) slots.intents = [...new Set([...slots.intents, ...chosen])].slice(0, 3);
  const p = presentation(text);
  if (p.compact) slots.density = "compact"; if (p.comfortable) slots.density = "comfortable";
  if (p.large) slots.textScale = "large"; if (p.normalText) slots.textScale = "normal";
  slots.urgent = p.urgent || (followUp && prior ? prior.urgent : false);
  const negated = text.match(/\b(?:hide|remove|drop|without|no|skip the|don'?t show)\s+(?:the\s+|my\s+)?([a-z ]{3,40})/);
  if (negated) slots.hide = [...new Set([...slots.hide, ...stepsNamed(domain.stepWords, negated[1])])];
  const only = text.match(/\b(?:only|just)\s+(?:show\s+)?(?:me\s+)?(?:the\s+|my\s+)?([a-z ]{3,40})/);
  if (only && followUp) { const picked = stepsNamed(domain.stepWords, only[1]); if (picked.length) slots.only = picked; }
  const confidence = followUp ? 1 : ruleConfidence(ranked, chosen);
  return { slots, scores: ranked, confidence: Number(confidence.toFixed(2)), followUp, needsModel: !followUp && (!slots.intents.length || confidence < 0.55) };
}
