import layout from '../../data/pokedex-grid.json' with { type: 'json' };
import pokedex from '../../data/pokedex-full.json' with { type: 'json' };

// Only registered form mappings count. Seasonal entries can share a number
// without being forms, and older builds only credit Unown A.
const unown = new Set(pokedex.dexRules?.unownSpeciesIds ?? [201]);
const baseFor = new Map();
for (const { id, megaTag } of pokedex.list) {
  const base = layout.baseById[id];
  if (base !== undefined && !megaTag && (base !== 201 || unown.has(id))) baseFor.set(id, base);
}

function expand(ids) {
  const result = new Set(ids);
  for (const id of ids) {
    const base = baseFor.get(id);
    if (base !== undefined) result.add(base);
  }
  return result;
}

/** @returns {(id: number) => 'caught' | 'seen' | 'unknown' | undefined} */
export function dexImageState(display) {
  if (!display) return () => undefined;
  const caught = expand(display.caught);
  const seen = expand(display.seen);
  return id => caught.has(id) ? 'caught' : seen.has(id) ? 'seen' : 'unknown';
}
