// Which screen, theme and accent: from the address, so a proof and the live page draw the same thing.
//   index.html?screen=workspace&theme=light&accent=purple&insp=0&side=0&inactive=1
//   glass=0…100 draws it in glass, from clear to tinted. find=cart opens ⌘K with that word typed.
{
  const q = new URLSearchParams(location.search);
  const root = document.documentElement;
  const app = document.getElementById('app');
  const st = { screen: q.get('screen') ?? 'workspace', side: q.get('side') !== '0', insp: q.get('insp') !== '0', pop: q.get('pop') === '1', menu: q.get('menu') === '1', find: q.get('find') };
  root.dataset.theme = q.get('theme') ?? 'dark';
  root.dataset.accent = q.get('accent') ?? 'blue';
  root.classList.toggle('inactive', q.get('inactive') === '1');
  const glass = (g) => { if (g === null) { delete root.dataset.glass; return; } root.dataset.glass = ''; root.style.setProperty('--g', g / 100); };
  if (q.has('glass')) glass(Number(q.get('glass')));
  let picked = root.dataset.accent;
  // Under 1,280 px the inspector hides until it is asked for, as a Mac app's side panes do.
  const narrow = matchMedia('(max-width: 1279px)');
  st.asked = q.get('insp') === '1';
  let was = '';
  const draw = () => {
    const screen = SCREENS[st.screen] ?? SCREENS.workspace;
    if (screen.hive !== undefined || st.hive) root.dataset.accent = screen.hive ? 'red' : picked;
    st.hive = screen.hive;
    root.dataset.mode = screen.hive ? 'hive' : 'normal';
    // Lines from the end a person scrolled to stay where they are when the same screen is drawn again.
    const from = st.drawn === st.screen ? [...app.querySelectorAll('.term')].map((t) => t.scrollHeight - t.clientHeight - t.scrollTop) : [];
    st.drawn = st.screen;
    app.innerHTML = screen();
    const win = app.querySelector('.win');
    win?.classList.toggle('noside', !st.side);
    win?.classList.toggle('noinsp', !st.insp);
    win?.classList.toggle('narrow', narrow.matches && !st.asked);
    win?.classList.toggle('popped', st.pop);
    win?.classList.toggle('menued', st.menu);
    app.querySelector('.main').classList.toggle('under', 'glass' in root.dataset && !!screen.under);
    const pop = st.pop && app.querySelector('.askpop');
    const act = app.querySelector('.act')?.getBoundingClientRect();
    if (pop && act) pop.style.left = `${Math.round(act.left + (act.width - pop.offsetWidth) / 2 - (pop.offsetParent?.getBoundingClientRect().left ?? 0))}px`;
    if ('glass' in root.dataset) for (const el of app.querySelectorAll('.over, .menu')) if (el.offsetWidth) window.glassRim?.(el);
    SCREENS[st.screen]?.after?.(app);
    // A terminal stands at its last line. It has whole rows only, so what is left over goes below them; in glass rows run under the toolbar.
    [...app.querySelectorAll('.term')].forEach((t, i) => {
      if (!('glass' in root.dataset)) t.style.paddingBottom = `${10 + ((t.clientHeight - 10) % 18)}px`;
      t.scrollTop = t.scrollHeight - t.clientHeight - (from[i] >= 18 ? from[i] : 0);
    });
    // What has just opened comes in; what a redraw finds open stays still.
    const open = `${st.pop} ${st.menu} ${st.find !== null}`;
    win?.classList.toggle('opening', open !== was);
    was = open;
    if (st.find !== null) openFind(win, st.find, (to) => { st.find = null; if (to.toggle === 'insp' && app.querySelector('.narrow')) st.asked = st.insp = true; else if (to.toggle) st[to.toggle] = !st[to.toggle]; else if (SCREENS[to.go]) st.screen = to.go; draw(); });
    if (parent !== window) parent.postMessage({ symbiote: st.screen, theme: root.dataset.theme, accent: picked }, '*'); // the page around it follows
  };
  app.redraw = draw;
  app.addEventListener('click', (e) => {
    if (e.target.closest('.cmdk')) return;
    if (st.find !== null) { st.find = null; draw(); return; }
    const b = e.target.closest('[data-go],[data-toggle]');
    if (!b && ((!st.pop && !st.menu) || e.target.closest('.askpop, .morepop'))) return;
    const to = b?.dataset.toggle;
    if (to !== 'pop') st.pop = false;
    if (to !== 'menu') st.menu = false;
    if (to === 'insp' && app.querySelector('.narrow')) st.asked = st.insp = true;
    else if (to) st[to] = !st[to];
    else if (SCREENS[b?.dataset.go]) st.screen = b.dataset.go;
    draw();
  });
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); st.find = st.find === null ? '' : null; st.pop = st.menu = false; draw(); return; }
    if (e.key !== 'Escape') return;
    if (st.pop || st.menu || st.find !== null) { st.pop = st.menu = false; st.find = null; draw(); } else if (parent !== window) parent.postMessage({ symbiote: st.screen, escape: true }, '*');
  });
  addEventListener('message', (e) => {
    if (e.source !== parent) return;
    const m = e.data ?? {};
    if (m.theme) root.dataset.theme = m.theme;
    if ('glass' in m) { const had = 'glass' in root.dataset; glass(m.glass); if (had !== ('glass' in root.dataset)) draw(); }
    if (m.find !== undefined) { st.find = m.find; st.pop = st.menu = false; draw(); }
    if (m.wall) { root.style.setProperty('--wall-size', m.wall.size); root.style.setProperty('--wall-at', m.wall.at); }
    if (m.accent) { picked = m.accent; if (!st.hive) root.dataset.accent = m.accent; }
    if ('side' in m) { st.side = m.side; draw(); }
    if (m.screen && SCREENS[m.screen]) { st.screen = m.screen; st.pop = st.menu = false; st.find = null; draw(); }
  });
  narrow.onchange = () => { st.asked = false; draw(); };
  let height = innerHeight;
  addEventListener('resize', () => { if (innerHeight !== height) { height = innerHeight; draw(); } });
  draw();
  document.fonts.ready.then(draw);
}
