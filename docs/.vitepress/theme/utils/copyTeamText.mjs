// Copy text that can be pasted directly into the PokeCatch team importer:
// one optional header line (ignored by the importer), then members separated by
// " / " with optional hints inside parentheses ("Lv.100 · R2 · 闪 · ...").
export function copyTeamText(header, members) {
  const line = members
    .map(({ name, tags = [] }) => (tags.length ? `${name} (${tags.join(' · ')})` : name))
    .join(' / ');
  return [header, line].filter(Boolean).join('\n');
}
