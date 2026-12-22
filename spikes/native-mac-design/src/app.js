// Which screen, theme and accent: from the address, so a proof and the live page draw the same thing.
//   index.html?screen=workspace&theme=light&accent=purple&insp=0&side=0&inactive=1
{
  const q = new URLSearchParams(location.search);
  const root = document.documentElement;
  const app = document.getElementById('app');
  const st = { screen: q.get('screen') ?? 'workspace', side: q.get('side') !== '0', insp: q.get('insp') !== '0', pop: q.get('pop') === '1', menu: q.get('menu') === '1' };
  root.dataset.theme = q.get('theme') ?? 'dark';
  root.dataset.accent = q.get('accent') ?? 'blue';
  root.classList.toggle('inactive', q.get('inactive') === '1');
  let picked = root.dataset.accent;
  // Under 1,280 px the inspector hides until it is asked for, as a Mac app's side panes do.
  const narrow = matchMedia('(max-width: 1279px)');
  st.asked = q.get('insp') === '1';
  const draw = () => {
    const screen = SCREENS[st.screen] ?? SCREENS.workspace;
    if (screen.hive !== undefined || st.hive) root.dataset.accent = screen.hive ? 'red' : picked;
    st.hive = screen.hive;
    root.dataset.mode = screen.hive ? 'hive' : 'normal';
    app.innerHTML = screen();
    const win = app.querySelector('.win');
    win?.classList.toggle('noside', !st.side);
    win?.classList.toggle('noinsp', !st.insp);
    win?.classList.toggle('narrow', narrow.matches && !st.asked);
    win?.classList.toggle('popped', st.pop);
    win?.classList.toggle('menued', st.menu);
    const pop = st.pop && app.querySelector('.askpop');
    const from = app.querySelector('.act')?.getBoundingClientRect();
    if (pop && from) pop.style.left = `${Math.round(from.left + (from.width - pop.offsetWidth) / 2)}px`;
    SCREENS[st.screen]?.after?.(app);
    if (parent !== window) parent.postMessage({ symbiote: st.screen, theme: root.dataset.theme, accent: picked }, '*'); // the page around it follows
  };
  app.redraw = draw;
  app.addEventListener('click', (e) => {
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
    if (e.key !== 'Escape') return;
    if (st.pop || st.menu) { st.pop = st.menu = false; draw(); } else if (parent !== window) parent.postMessage({ symbiote: st.screen, escape: true }, '*');
  });
  addEventListener('message', (e) => {
    if (e.source !== parent) return;
    const m = e.data ?? {};
    if (m.theme) root.dataset.theme = m.theme;
    if (m.accent) { picked = m.accent; if (!st.hive) root.dataset.accent = m.accent; }
    if ('side' in m) { st.side = m.side; draw(); }
    if (m.screen && SCREENS[m.screen]) { st.screen = m.screen; st.pop = st.menu = false; draw(); }
  });
  narrow.onchange = () => { st.asked = false; draw(); };
  draw();
}
