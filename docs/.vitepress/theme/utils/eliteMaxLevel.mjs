// Elite Challenge "assume Lv.100" planning helpers.
// The solver receives a derived Box at Lv.100 while the UI keeps the player's
// actual levels and flags every member that still needs training.
export function maxLevelBox(box) {
  if (!box || !Array.isArray(box.mons)) return box;
  return { ...box, mons: box.mons.map((m) => ({ ...m, level: 100 })) };
}

export function boxIndex(orderKey) {
  const match = /:(\d+)$/.exec(String(orderKey ?? ''));
  return match ? Number(match[1]) : null;
}

export function originalLevel(box, orderKey) {
  const index = boxIndex(orderKey);
  return index != null && Array.isArray(box?.mons) ? box.mons[index]?.level ?? null : null;
}

export function pendingLevelUps(box, order = []) {
  if (!Array.isArray(box?.mons) || !Array.isArray(order)) return [];
  return order.map((key, index) => ({ key, index, level: originalLevel(box, key) }))
    .filter((row) => row.level != null && row.level < 100);
}
