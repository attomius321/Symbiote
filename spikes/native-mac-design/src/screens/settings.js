// Settings: its list takes the sidebar's place (the person's list and groups, no icons, V62), and a
// page is grouped rows, as in System Settings.
(() => {
  const { bar, win, lights, tb, seg } = K;
  const LIST = [
    ['This repository', [['checks', 'Checks'], ['hiveset', 'Hive Mode', 'Off']]],
    ['Agents', [['', 'Workspace Agents'], ['', 'Nucleus'], ['', 'Merger'], ['', 'Scribe'], ['', 'Suggest Settings']]],
    ['Prompts', [['', 'Workspaces', '8'], ['', 'Reviews', '5']]],
    ['This machine', [['', 'Skill Library'], ['settings', 'Appearance']]],
  ];
  const list = (on) => `<aside class="side" aria-label="Settings">
    <div class="side-top">${lights()}<span class="grow"></span></div>
    <div class="nav-tools"><div class="in find">${icon('search', 15)}<span class="ph">Search</span></div></div>
    <div class="side-scroll sl">${LIST.map(([h, rows]) => `<div class="sl-head">${h}</div>${rows.map(([id, l, b]) => `<button class="row ${id && id === on ? 'on' : ''}" ${id ? `data-go="${id}"` : ''}><span>${l}</span>${b ? `<span class="badge">${b}</span>` : ''}</button>`).join('')}`).join('')}</div>
  </aside>`;
  const g = (l, v, n = '') => `<div class="g"><span class="lab two"><b>${l}</b>${n ? `<span>${n}</span>` : ''}</span><span class="val">${v}</span></div>`;
  const thumb = (cls, l, on) => `<button class="mode ${on ? 'on' : ''}" data-theme-pick="${cls}"><span class="th ${cls}"><i></i><u></u></span><span>${l}</span></button>`;
  const DOTS = [['blue', 'Blue', '#0a6cff'], ['purple', 'Purple', '#8246e0'], ['pink', 'Pink', '#d3286d'], ['red', 'Red', '#d42238'], ['orange', 'Orange', '#e07b1c'], ['green', 'Green', '#2f9e50'], ['graphite', 'Graphite', '#7a7a82']];
  SCREENS.settings = () => {
    const d = document.documentElement.dataset;
    const now = DOTS.find(([id]) => id === d.accent) ?? DOTS[0];
    return win(
      list('settings'),
      `${bar({ back: 'overview', title: 'Appearance', sub: '' })}<div class="panes"><div class="pane"><div class="sform">
        <div class="group"><div class="g modes"><span class="lab two"><b>Theme</b><span>Auto follows the system</span></span><span class="val">${thumb('light', 'Light', d.theme === 'light')}${thumb('dark', 'Dark', d.theme !== 'light')}${thumb('auto', 'Auto', false)}</span></div></div>
        <div class="group">${g('Accent colour', `<span class="dots">${DOTS.map(([id, l, c]) => `<button title="${l}" aria-label="${l}" data-accent-pick="${id}" class="${id === now[0] ? 'on' : ''}" style="--c:${c}"></button>`).join('')}</span>`, 'Selection, the default button, and what waits for you')}${g('Text size', seg([['', 'Compact'], ['d', 'Default'], ['l', 'Large']], 'd', 'box'), 'Body text at 14, 15 or 16 points; the terminal keeps its own')}${g('Commit details', seg([['r', 'Right'], ['b', 'Below']], 'r', 'box'), 'In Git, beside the commits; under them in a narrow window')}${g('Window buttons', seg([['l', 'Left'], ['r', 'Right']], 'l', 'box'), 'Close, minimize and zoom, where Symbiote draws the window’s frame')}</div>
      </div></div></div>`,
    );
  };
  SCREENS.settings.after = (app) => {
    const root = document.documentElement;
    for (const b of app.querySelectorAll('[data-accent-pick]')) b.onclick = () => { root.dataset.accent = b.dataset.accentPick; app.redraw(); };
    for (const b of app.querySelectorAll('[data-theme-pick]')) b.onclick = () => { root.dataset.theme = b.dataset.themePick === 'light' ? 'light' : 'dark'; app.redraw(); };
  };
  SCREENS.checks = () =>
    win(
      list('checks'),
      `${bar({ back: 'overview', title: 'Checks', sub: '', end: `<button class="tb text">Reset…</button>` })}<div class="panes"><div class="pane"><div class="sform">
        <section><h3 class="gh">Commands</h3>
        <div class="group listbox">${['npm run lint', 'npm run typecheck', 'npm test'].map((c, i) => `<div class="g ${i === 2 ? 'on' : ''}"><span class="num dim">${i + 1}</span><code>${c}</code></div>`).join('')}<div class="g foot"><button class="btn sq" title="Add a command">${icon('plus', 13)}</button><button class="btn sq" title="Remove it">${icon('minus', 13)}</button><span class="grow"></span><button class="btn sq" title="Move up">${icon('up', 13)}</button><button class="btn sq off" title="Move down">${icon('down', 13)}</button></div></div>
        <p class="gn">The merger runs them in this order before a merge lands; the first that fails stops it. Hive runs them on every commit.</p></section>
        <section><h3 class="gh">This file</h3>
        <div class="group">${g('Kept in', '<span>symbiote/config.json</span>', 'Ignored by git here: the checks stay on this machine')}${g('Found in the project', '<button class="btn">Use npm test</button>', 'package.json, scripts.test')}</div></section>
        <div class="acts"><span class="grow"></span><button class="btn off">Revert</button><button class="btn go off">Save</button></div>
      </div></div></div>`,
    );
})();
