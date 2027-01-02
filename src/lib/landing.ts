import { TEMAS, type TemaId } from "./evento";

/** How many people offer and look for each topic. */
export type Counts = Record<string, { ofrecen: number; buscan: number }>;

/** Below this, the landing asks for people instead of showing a number that looks empty. */
export const MIN_OFFERS = 3;

export const hasEnough = (counts: Counts, id: string) => counts[id].ofrecen >= MIN_OFFERS;

/** The topic most people look for among those without enough offers. Null when every topic has enough. */
export function mostNeeded(counts: Counts): TemaId | null {
  const short = TEMAS.filter((t) => !hasEnough(counts, t.id));
  if (short.length === 0) return null;
  return short.reduce((a, b) => (counts[b.id].buscan > counts[a.id].buscan ? b : a)).id;
}

/** The one the landing opens with: the most offered, or the most needed when none has enough. */
export function firstTopic(counts: Counts): TemaId {
  const top = TEMAS.reduce((a, b) => (counts[b.id].ofrecen > counts[a.id].ofrecen ? b : a)).id;
  return hasEnough(counts, top) ? top : mostNeeded(counts)!;
}
