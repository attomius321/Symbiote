// New Workspace: a page, as the person asked in V30, laid out as a Mac form. The brief on the left,
// how it runs in the inspector.
(() => {
  const { bar, seg, win, side, tb } = K;
  const label = (l, n = '') => `<div class="flab"><b>${l}</b>${n ? `<span class="dim">${n}</span>` : ''}</div>`;
  const set = (l, v) => `<div class="g"><span class="lab">${l}</span><span class="val">${v}</span></div>`;
  SCREENS.start = () =>
    win(
      side('start'),
      `${bar({ title: 'New Workspace', sub: 'An agent works on a branch of its own', end: `<button class="tb text" title="Fill in the agent and its settings from the brief">Suggest Settings</button><button class="tb text" title="esc" data-go="overview">Cancel</button><button class="tb go" title="⌘↩">Start Workspace</button>` })}
      <div class="panes with-insp startp"><div class="pane"><div class="form">
        ${seg([['', 'Feature'], ['fix', 'Fix'], ['ref', 'Refactor'], ['ch', 'Chore'], ['sp', 'Spike']], '', 'box wide')}
        ${label('Title')}<div class="in tall">Save a cart for later</div>
        ${label('Goal')}<div class="in area focus grows"><span>A signed-in customer can save the cart and find it again on another visit or device. A saved cart keeps its lines and its discount code; prices come from the catalog when it loads, and a product removed since is dropped with a note.<span class="caret"></span></span></div>
        ${label('Done when', 'Optional')}<div class="in area" style="min-height:74px"><span class="ph">How will you know it works? A check the agent can run</span></div>
        <p class="gn first">The merge also runs <code>npm run test</code>, from package.json.</p>
        <button class="disc">${icon('right', 12)}<span>Where to look, out of scope, notes</span></button>
        <button class="btn addf">${icon('clip', 16)}Attach Files…</button>
      </div></div>
      <aside class="pane insp forms" aria-label="How it runs">
        <h3 class="gh">Source</h3><div class="group">${set('Start from', '<button class="pop">main</button>')}${set('Branch', '<span class="in mini-in">feature/save-a-cart-for-later</span>')}</div>
        <h3 class="gh">Agent</h3><div class="group">${set('Agent', '<button class="pop">Claude Code</button>')}${set('Model', '<button class="pop">Default</button>')}${set('Effort', '<button class="pop">Default</button>')}${set('Permissions', '<button class="pop">Ask</button>')}</div>
        <div class="group" style="margin-top:20px"><div class="g"><span class="lab two"><b>Plan first</b></span><span class="val"><span class="sw on"></span></span></div></div>
        <p class="gn">The agent waits for your OK on its plan. You review its commits, and your Approve merges them into main.</p>
      </aside></div>`,
    );
})();
