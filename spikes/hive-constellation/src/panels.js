// Picks what the details card shows (`?pick=<id>`, else the state's own pick) and marks it on the
// canvas: a group (`g2`), a shared participant (`limits`), or Hive. `<group>.jump` is the group
// picked with its Terminal button focused and the writer's hover card: the jump's first frame.
window.panelFor = function (S, pick) {
  const id = pick ?? S.pick;
  if (!id) return;
  const base = id.replace(/\.jump$/, '');
  S.panel = S.panels?.[id] ?? S.panels?.[base] ?? S.panels?.[S.pick];
  for (const g of S.groups ?? []) g.picked = g.id === base;
  for (const [k, n] of Object.entries(S.core ?? {})) n.picked = k === base;
  S.hover = id.endsWith('.jump') ? S.hovers?.jump : S.hovers?.[1];
};
