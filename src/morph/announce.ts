/**
 * The one sentence a screen reader hears when a view is composed or recomposed (document 32 C3). Built from the
 * composed layout only, so it says exactly what is on screen: the objective, how many steps, which comes first.
 */
export function layoutAnnouncement(title: string, stages: string[], urgent = false): string {
  if (!stages.length) return `${title}: nothing to show.`;
  const count = `${stages.length} step${stages.length === 1 ? "" : "s"}`;
  return `Layout changed for ${title.charAt(0).toLowerCase()}${title.slice(1)}: ${count}, ${stages[0]} first${urgent ? ", most urgent first" : ""}.`;
}
