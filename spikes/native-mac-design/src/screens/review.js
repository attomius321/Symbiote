// A review: the sidebar becomes the review's navigator (files with their findings under them, as
// Xcode lists issues), the toolbar holds Files or Graph and Finish Review.
(() => {
  const { bar, seg, sec, kv, win, lights, tb, esc, pm } = K;
  const FILES = [
    ['rules.ts', 'src/pricing', 21, 4, 'M', [['error', '<code>applyPercent</code> was removed but is still used by <code>receiptLines</code>']]],
    ['discount.test.ts', 'test', 10, 0, 'A', [['warn', '<code>aCodeIsFoundWhateverItsCase</code> is new and nothing uses it'], ['warn', '<code>underTheMinimumNothingChanges</code> is new and nothing uses it']]],
    ['orders.ts', 'src/api', 11, 2, 'M', [['warn', '<code>postCode</code> is new and nothing uses it']]],
    ['cart.ts', 'src/cart', 10, 2, 'M', [['warn', '<code>cartTotal</code> changed its signature; <code>cartSummary</code> is not updated']]],
    ['checkout.ts', 'src/checkout', 1, 1, 'M', []],
  ];
  const nav = (on) => `<aside class="side" aria-label="Review">
    <div class="side-top">${lights()}<span class="grow"></span>${tb('sidebar', 'Hide the sidebar  ⌃⌘S', 'plain').replace('<button', '<button data-toggle="side"')}</div>
    <div class="nav-tools">${seg([['', 'Files'], ['c', 'Changes 13']], '', 'box wide')}</div>
    <div class="side-scroll sl">
      ${FILES.map(([n, d, a, r, k, finds], i) => `<div class="tree"><button class="row fr ${on === 'files' && i === 0 ? 'on' : ''}"><span class="tw">${finds.length ? icon('down', 11) : ''}</span>${icon('file', 17)}<span class="cut">${n} <span class="dim">${d}</span></span><span class="badge">${pm(a, r)}</span></button>
        ${finds.map(([s, w], j) => `<button class="find-row ${on === 'graph' && i === 0 ? 'on' : ''}">${state(s, 15)}<span>${w}</span></button>`).join('')}</div>`).join('')}
    </div>
    <div class="side-foot"><span>0 of 5 files viewed</span><span class="meter grow"><i style="width:0"></i></span></div>
  </aside>`;
  const head = (on) =>
    bar({
      back: 'overview',
      title: 'Add a discount code',
      sub: 'feature/discount-code into main, 3 commits',
      end: `${seg([['files', 'Files'], ['graph', 'Graph']], on)}<div class="tools">${tb('up', 'Previous finding  ⇧F8')}${tb('down', 'Next finding  F8')}</div><div class="tools">${tb('code', 'Open in VS Code  ⌘O')}${tb('more', 'More')}</div><button class="tb go" data-go="finish">Finish Review…</button><button class="tb ${on === 'graph' ? 'on' : ''}" title="Inspector  ⌥⌘I" data-toggle="insp">${icon('inspector')}</button>`,
    });

  // Code colours by a small tokenizer: enough for this file.
  const hi = (s) =>
    esc(s).replace(
      /(\/\*\*.*?\*\/)|('[^']*')|\b(export|function|const|interface|return|if|null|readonly|import|from|type|new|throw)\b|\b(\d+)\b|\b(Cents|Discount|number|string|boolean)\b|\b([a-zA-Z]+)(?=\()/g,
      (m, com, str, key, num, type, fn) => (com ? `<i class="c">${m}</i>` : str ? `<i class="s">${m}</i>` : key ? `<i class="k">${m}</i>` : num ? `<i class="n">${m}</i>` : type ? `<i class="t">${m}</i>` : fn ? `<i class="f">${m}</i>` : m),
    );
  const D = [
    ['@', '', '', '1 unchanged line'],
    [' ', 2, 2, ''], [' ', 3, 3, 'export const VAT = 21;'], [' ', 4, 4, ''],
    ['-', 5, '', '/** A percentage of an amount, in whole cents. */'],
    ['-', 6, '', 'export function applyPercent(amount: Cents, percent: number): Cents {', 'Removed but still used by receiptLines'],
    ['-', 7, '', '  return round((amount * percent) / 100);'],
    ['+', '', 5, 'export interface Discount {'], ['+', '', 6, '  code: string;'], ['+', '', 7, '  percent: number;'], ['+', '', 8, '  minimum: Cents;'], ['+', '', 9, '}'], ['+', '', 10, ''],
    ['+', '', 11, 'const DISCOUNTS: readonly Discount[] = ['], ['+', '', 12, "  { code: 'WELCOME10', percent: 10, minimum: 2000 },"], ['+', '', 13, "  { code: 'WINTER15', percent: 15, minimum: 5000 },"], ['+', '', 14, '];'], ['+', '', 15, ''],
    ['+', '', 16, '/** The discount a code gives, or null for a code that is not known. */'],
    ['+', '', 17, 'export function findDiscount(code: string): Discount | null {'], ['+', '', 18, '  const typed = code.trim().toUpperCase();'], ['+', '', 19, '  return DISCOUNTS.find((discount) => discount.code === typed) ?? null;'], ['+', '', 20, '}'], ['+', '', 21, ''],
    ['+', '', 22, 'export function applyDiscount(amount: Cents, discount: Discount): Cents {'], ['+', '', 23, '  if (amount < discount.minimum) return amount;'], ['+', '', 24, '  return amount - round((amount * discount.percent) / 100);'],
    [' ', 8, 25, '}'], [' ', 9, 26, ''], [' ', 10, 27, 'export function vatOf(amount: Cents): Cents {'],
    ['-', 11, '', '  return applyPercent(amount, VAT);'], ['+', '', 28, '  return round((amount * VAT) / 100);'], [' ', 12, 29, '}'],
  ];
  const cls = { '+': 'ad', '-': 'de', '@': 'hu', ' ': '' };
  const diff = () => `<div class="diff">${D.map(([k, a, b, s, issue]) => `<div class="dl ${cls[k]}"><span>${a}</span><span>${b}</span><u>${k === '@' ? '' : k}</u><code>${k === '@' ? esc(s) : hi(s) || ' '}</code>${issue ? `<b class="issue">${state('error', 14)}<span class="cut">${issue}</span></b>` : ''}</div>`).join('')}</div>`;
  const path = `<div class="path"><span class="dim">src</span>${icon('right', 10)}<span class="dim">pricing</span>${icon('right', 10)}<b>rules.ts</b><span class="dim">Modified</span>${pm(21, 4)}<span class="grow"></span><label><span class="cb"></span>Viewed</label></div>`;
  SCREENS.files = () => win(nav('files'), `${head('files')}<div class="panes"><div class="tabbed">${path}<div class="pane code">${diff()}</div></div></div>`);

  // Finish Review: a popover from its button, the three verdicts as radio buttons.
  const verdict = (on, l, n) => `<label class="ver"><span class="rb ${on ? 'on' : ''}"></span><span><b>${l}</b><span>${n}</span></span></label>`;
  const finish = `<div class="over finish"><h2>Finish the review</h2><div class="in area" style="min-height:76px"><span class="ph">Summary for the agent (optional)</span></div>
    ${verdict(false, 'Comment', 'The agent answers each comment.')}${verdict(false, 'Approve', 'Symbiote’s merger merges it into main.')}${verdict(true, 'Request changes', 'The agent fixes each comment in new commits.')}
    <div class="acts"><span class="dim">2 comments drafted</span><span class="grow"></span><button class="btn">Cancel</button><button class="btn go" title="⌘↩">Request Changes</button></div></div>`;
  SCREENS.finish = () => win(nav('files'), `${head('files')}<div class="panes"><div class="tabbed">${path}<div class="pane code">${diff()}</div></div>${finish}</div>`);

  // The graph: the change's own code, files as plain outlines, the picked symbol ringed.
  const node = (x, y, w, name, sig, kind, mark, cl = '') => `<g class="nd ${cl}" transform="translate(${x} ${y})"><rect width="${w}" height="58" rx="9"/><text x="12" y="24" class="nm">${name}</text>${mark ? `<text x="${w - 12}" y="24" class="mk" text-anchor="end">${mark}</text>` : ''}<text x="12" y="44" class="sg">${esc(sig)}</text></g>`;
  const box = (x, y, w, h, l) => `<g class="fl"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="13"/><text x="${x + 14}" y="${y + 24}">${l}</text></g>`;
  const wire = (d, cl) => `<path d="${d}" class="wr ${cl}" marker-end="url(#ah-${cl})"/>`;
  const canvas = () => `<svg class="canvas" viewBox="0 0 664 560" preserveAspectRatio="xMidYMid meet" role="img" aria-label="applyPercent, removed, still used by receiptLines">
    <defs>${['ad', 'de', 'un'].map((c) => `<marker id="ah-${c}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1l6 3-6 3" class="wr ${c}" style="stroke-dasharray:none"/></marker>`).join('')}</defs>
    ${box(22, 66, 264, 106, 'src/checkout/receipt.ts')}${box(22, 252, 264, 214, 'src/pricing/rules.ts')}${box(378, 176, 264, 184, 'src/pricing/money.ts')}
    ${wire('M236 164V292', 'de')}${wire('M236 384V356', 'de')}
    ${wire('M276 312C330 300 330 246 388 241', 'de')}${wire('M276 330C336 330 336 318 388 318', 'de')}${wire('M276 420C346 420 340 330 388 326', 'ad')}
    ${node(32, 104, 244, 'receiptLines', '(order: Order): string[]', 'function', '')}
    ${node(32, 294, 244, 'applyPercent', '(amount: Cents, percent: n…', 'function', 'Removed', 'rem pick')}
    ${node(32, 386, 244, 'vatOf', '(amount: Cents): Cents', 'function', 'Edited', 'edt')}
    ${box(-380, 176, 324, 196, 'test/discount.test.ts')}${node(-370, 214, 304, 'aCodeIsFoundWhateverItsCase', '(): void', 'function', 'New', 'nw')}${node(-370, 296, 304, 'underTheMinimumNothingChanges', '(): void', 'function', 'New', 'nw')}
    ${box(716, 66, 284, 202, 'src/cart/cart.ts')}${wire('M944 162V194', 'un')}${node(726, 104, 264, 'cartSummary', '(cart: Cart): string', 'function', '')}${node(726, 196, 264, 'cartTotal', '(cart: Cart, code?: string)…', 'function', 'Edited', 'edt')}
    ${box(716, 320, 284, 106, 'src/api/orders.ts')}${node(726, 358, 264, 'postCode', '(req: Request, res: Respon…', 'function', 'New', 'nw')}
    ${node(390, 212, 242, 'Cents', '= number', 'type', '')}${node(390, 288, 242, 'round', '(amount: number): Cents', 'function', '')}
  </svg>`;
  const link = (st, n, d) => `<div class="f">${state(st, 15)}<span class="cut"><span>${n}</span> <span class="d">${d}</span></span></div>`;
  const small = [['-', 6, 'export function applyPercent('], ['-', '', '  amount: Cents, percent: number'], ['-', '', '): Cents {'], ['-', 7, '  return round((amount *'], ['-', '', '    percent) / 100);'], ['-', 8, '}']];
  const symbol = `<aside class="pane insp" aria-label="Inspector">
    <section class="isec"><h3 class="sym"><code>applyPercent</code><span class="r red">Removed</span></h3><p class="say dim">Function in src/pricing/rules.ts, line 6 at befde3a</p><div class="finding">${state('error', 16)}<p>It was removed but <code>receiptLines</code> still uses it.</p></div></section>
    ${sec('Its code', `<div class="diff mini">${small.map(([k, n, s]) => `<div class="dl de"><span>${n}</span><u>${n ? k : ''}</u><code>${hi(s)}</code></div>`).join('')}</div>`, { r: '<button class="link">Show in the file</button>' })}
    ${sec('Comment', `<div class="in area" style="min-height:64px"><span class="ph">Comment on applyPercent</span></div><div class="acts tight"><label><span class="cb"></span>Reviewed</label><span class="grow"></span><button class="btn off">Add Comment</button></div>`)}
    ${sec('Still calls it', link('error', 'receiptLines', 'src/checkout/receipt.ts:5'), { n: 1 })}
    ${sec('No longer calls it', link('ok', 'vatOf', 'src/pricing/rules.ts:27'), { n: 1 })}
    ${sec('No longer calls or uses', link('ok', 'Cents', 'src/pricing/money.ts:1') + link('ok', 'round', 'src/pricing/money.ts:10'), { n: 2 })}
  </aside>`;
  const about = `<section class="about"><p class="lead">A code takes a percentage off the total, from a minimum. <button class="link">Show the brief</button></p><p class="dim">It changes 9 functions, 2 types and 1 constant in 4 files, and 2 tests. 7 unchanged places call or use it.</p></section>`;
  SCREENS.graph = () => win(nav('graph'), `${head('graph')}<div class="panes with-insp g"><div class="tabbed">${about}<div class="stage">${canvas()}<div class="zoom">${tb('minus', 'Zoom out  ⌘−')}<button class="tb text">100 %</button>${tb('plus', 'Zoom in  ⌘+')}</div><button class="pop shows">Show</button></div></div>${symbol}</div>`);
})();
