// Collects every piece of locked content, so it can be compared word for word with the original.
export function collect(b) {
  const types = [...new Set(b.TILES), 'water'], modes = Object.keys(b.MODES), out = {
    size: [b.COLS, b.ROWS, b.COUNT, b.WIN, b.MAX_PLAYERS], tiles: b.TILES, modes: b.MODES, dares: b.DARES, rules: b.RULES, chug: Object.fromEntries(modes.map((m) => [m, b.chugSeconds(m)])), cards: {}, faces: {},
  };
  for (const m of modes) for (const t of types) { out.cards[`${m}/${t}`] = b.card(t, m); out.faces[`${m}/${t}`] = b.face(t, m); }
  return out;
}
