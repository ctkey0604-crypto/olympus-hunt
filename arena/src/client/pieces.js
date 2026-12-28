// The list of everything built, made once a frame and shared. (It was made afresh ten times a frame, and a late match has 150 pieces.)
export const Tick = { n: 0 };                              // (main.js: one more every frame)
const kept = { m: null, n: -1, list: [] };
export function piecesOf(m) { if (kept.m !== m || kept.n !== Tick.n) { kept.m = m; kept.n = Tick.n; kept.list = Object.values(m.builds); } return kept.list; }
