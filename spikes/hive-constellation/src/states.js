// The moments the constellation is drawn in, from real records. `loc` is the scratch repository of
// HV12 (14 Nov 2026, docs/journal/hv12-issue-loop-real-run.md) and HV13b (15 Nov,
// hv13-issue-intake.md): durations, `npm test`. `Symbiote` is this repository's own Hive runs of
// 2 Nov 2026 (symbiote/hive/*.jsonl, their check and review logs, the writers' transcripts priced at
// list prices), as gathered for the terminal design (spikes/hive-terminal/src/states.js on
// feature/hive-terminal-design). Times are the records' (UTC). Where a moment is composed from
// several records, the README says which.
(function () {
  const { svg, status, P } = window.Cons;
  const m = (s) => `<span class="mono">${s}</span>`;
  const tool = (t) => `<span class="tool">${t}</span>`;
  const S = {};

  // ---------- Shared parts ----------

  const symbioteSub = [m('attomius321/Symbiote'), 'Hive on since 07:35', `lands in ${m('main')} through the merge queue, pushed`, 'budget $25 a workspace'];
  const locSub = [m('attomius321/symbiote-hv12-scratch'), 'Hive on since 15:13', `issues land in ${m('main')} through the merge queue`, `watches the label ${m('symbiote')} every 30 s`];
  const hv12Sub = [m('attomius321/symbiote-hv12-scratch'), 'Hive on since 12:50', `issues land through pull requests into ${m('main')}`, 'budget $20 a workspace'];
  const symbioteLanded = [
    { title: 'Docs: a README a person can read', when: '19:18' },
    { title: 'Docs: merged — HV4, NU8, HV8 and the Hive decide fix', when: '12:50' },
    { title: 'Fix: Hive reads its own message’s delivery as the writer asking', when: '11:46' },
  ];
  // The shared core when this repository's issues are off (Symbiote's own runs).
  const offIntake = {
    watch: { name: 'Label watch', icon: 'tag', tone: 'quiet', lines: ['off'] },
    issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'quiet', lines: ['off'] },
    classifier: { name: 'Classifier', icon: 'scale', tone: 'quiet', lines: ['off'] },
  };
  const limits = (five, week, budget, extra, tone) => ({
    name: 'Limits',
    icon: 'gauge',
    tone,
    lines: [`usage <b>${five} %</b> · week ${week} %`, `${budget} a workspace${extra ? ` · ${extra}` : ''}`],
  });
  const alphaIdle = { name: 'Alpha Ceph', icon: 'mind', tone: 'quiet', lines: ['idle'] };
  const forgeQueue = { name: 'GitHub', icon: 'pr', tone: 'quiet', lines: ['lands by the queue'] };
  const hiveHead = (since) => `${svg('hexagon', 's14 t-muted')}<span class="what">Hive · on since ${since}</span>`;
  const groupHead = (tone, word, more, icon) =>
    `${status(tone, word, icon)}${more ? `<span class="what">· ${more}</span>` : ''}`;

  // A group: `st` gives each station [state, name, fact]; `order` the stations drawn.
  const G = (g) => ({ order: g.st.pr ? ['write', 'check', 'review', 'land', 'pr'] : ['write', 'check', 'review', 'land'], ...g });

  // ---------- 1. Hive on, nothing to do (loc, HV13b, 15 Nov, 15:15:20, before the labels) ----------

  const locCore = (o = {}) => ({
    watch: { name: 'Label watch', icon: 'tag', lines: ['every 30 s · 304', 'next in 11 s'] },
    issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'quiet', lines: ['empty · 1 at once'] },
    classifier: { name: 'Classifier', icon: 'scale', tone: 'quiet', lines: ['idle · Opus at high'] },
    alpha: alphaIdle,
    hive: { name: 'Hive', lines: ['on since 15:13', 'nothing in flight'] },
    limits: limits(40, 40, '$10'),
    mergeq: { name: 'Merge queue', icon: 'merge', tone: 'quiet', lines: ['empty'] },
    main: { name: 'main', icon: 'branch', lines: ['58ec595'] },
    forge: { name: 'GitHub', icon: 'pr', tone: 'quiet', lines: ['its issues: the watch'] },
    ...o,
  });

  S.idle = {
    repo: 'loc',
    spineShift: 0,
    sub: locSub,
    figs: [['In flight', '0'], ['Your turn', '0'], ['Landed today', '0'], ['Spent today', '$0.00']],
    nav: { flight: [] },
    status: { flight: 0, landed: 0, five: 40, week: 40 },
    core: locCore(),
    groups: [],
    edges: [],
    notes: [
      (L) =>
        `<div class="slot-free" style="left:${L.slots[1].x}px;top:${L.slots[1].y}px;width:${L.slots[1].w}px;height:${L.slots[1].h}px"></div><div class="canvas-note" style="left:${L.slots[1].x + L.slots[1].w / 2}px;top:${L.slots[1].y + 84}px"><b>Nothing in flight</b><span>A goal (<span class="kbd">n</span>, or Alpha Ceph) or the label ${m('symbiote')}<br>on an issue starts a group here.</span></div>`,
    ],
    pick: 'hive',
    panels: {
      hive: {
        head: hiveHead('15:13:29'),
        title: 'Nothing in flight',
        sub: `Hive waits for a goal (${'<span class="kbd">n</span>'}, or Alpha Ceph) or the label ${m('symbiote')} on an issue.`,
        jumps: P.jump('issue', 'Issues', 'u') + P.jump('settings', 'Hive mode settings'),
        sections: [
          {
            label: 'Issues',
            html: P.mini([
              ['tag', 'muted', 'Label watch: no labelled issue', '15:15:31 · 304'],
              ['list-ordered', 'muted', 'Issue queue: empty', '1 at once'],
              ['scale', 'muted', 'Classifier: Opus at high', 'today 0 · $0.00'],
            ]),
          },
          {
            label: 'Limits',
            end: 'Settings → Hive mode',
            html:
              P.facts([['Usage, 5 hours', '40 %']]) +
              P.bar(40, '', 90) +
              `<div style="height:10px"></div>` +
              P.facts([
                ['Budget', '$10 a workspace'],
                ['Rounds', '3, then Hive stops it'],
                ['Issues at once', '1'],
                ['Start below the bar', 'on'],
              ]),
          },
        ],
      },
    },
  };

  // ---------- 2. One group writing (Symbiote, 2 Nov, 13:30:10) ----------

  const hv5Writing = G({
    id: 'g1',
    slot: 1,
    title: 'HV5: Hive paces itself by usage — a pause until the window resets, a budget cap',
    branch: 'feature/hv5-usage-pacing',
    status: ['run', 'Writing'],
    sub: 'started 13:10 by you · <b>$9.37</b> of $25',
    rounds: ['now', '', ''],
    roundWord: 'round 1 of 3',
    st: {
      write: ['now', 'Write', 'Opus · xhigh · 19:12'],
      check: ['', 'Check', 'pnpm check …'],
      review: ['', 'Review', 'Opus · xhigh'],
      land: ['', 'Land', 'merge queue'],
    },
    live: { icon: 'spin', who: 'Writer', say: `${m('Bash')}  npx prettier --write $(git diff --name-only; …) &amp;&amp; npx eslint …`, age: '0:14' },
  });
  const hv5Panel = (focus) => ({
    head: groupHead('run', 'Writing', 'round 1 of 3'),
    title: 'HV5: Hive paces itself by usage — a pause until the window resets, a budget cap',
    sub: `${m('feature/hv5-usage-pacing')} · from main · started 13:10 by you · Claude Code · Opus · xhigh · auto`,
    jumps:
      P.jump('terminal', 'Terminal', '↵', focus) + P.jump('target', 'Run tab', 'r') + P.jump('thread', 'Thread'),
    sections: [
      {
        label: 'Now · the writer',
        end: 'Opus · xhigh · 19:12',
        html: P.said([
          ['13:28:28', '“Test-harness bug: both runs share the fake reviewer’s counter. Measuring each run’s own reviews.”'],
          ['13:29:07', `${tool('Bash')}npx vitest run … <span class="t-ok">15 files, 176 passed</span>`],
          ['13:29:53', `${tool('Bash')}tail -8 cli-tests.txt <span class="t-ok">67 files, 1,426 passed</span> · 38.9 s`],
          ['13:29:55', '“The CLI suite passes (1,426 tests) and tsc -p packages/cli is clean. Formatting, linting and committing the gate and runner.”'],
          ['13:29:56', `${tool('Bash')}npx prettier --write $(git diff --name-only; …) &amp;&amp; npx eslint … <span class="t-run">running 0:14</span>`, true],
        ]),
      },
      {
        label: 'The loop',
        end: 'round 1 of 3',
        html: P.loop([
          ['now', 'Write', 'since 13:10:59 · Hive’s first prompt', '19:12'],
          ['', 'Check', 'pnpm install · check · build · test:e2e', '~7:22'],
          ['', 'Review', 'Opus · xhigh · a throwaway copy, sandboxed', ''],
          ['', 'Land', 'merge queue into main, pushed', ''],
        ]),
      },
      {
        label: 'Spend',
        end: '<b style="color:var(--text);font-weight:600">$9.37</b> of $25',
        html: P.bar(37.5) + `<div class="p-sub" style="margin-top:8px">the writer $9.37, no review yet · read from its transcript at 13:30:06</div>`,
      },
    ],
  });

  S.writing = {
    repo: 'Symbiote',
    sub: symbioteSub,
    figs: [['In flight', '1'], ['Your turn', '0'], ['Landed today', '3'], ['Spent today', '$62.26']],
    nav: {
      flight: [{ title: 'HV5: Hive paces itself by usage — a pause until the window resets, a budget cap', meta: '<b class="t-run">Writing</b> · round 1 · 19:12', on: true }],
      landed: [
        { title: 'Docs: merged — HV4, NU8, HV8 and the Hive decide fix', when: '12:50' },
        { title: 'HV4: Hive lands through a pull or merge request', when: '12:24' },
        { title: 'Fix: Hive reads its own message’s delivery as the writer asking', when: '11:46' },
      ],
    },
    status: { flight: 1, landed: 3, five: 41, week: 63 },
    intakeNote: 'off in this repository',
    core: {
      ...offIntake,
      alpha: alphaIdle,
      hive: { name: 'Hive', lines: ['on since 07:35', '1 group'] },
      limits: limits(41, 63, '$25'),
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'quiet', lines: ['empty · last 12:50'] },
      main: { name: 'main', icon: 'branch', lines: ['3 landed today'], dots: ['', '', ''] },
      forge: forgeQueue,
    },
    groups: [hv5Writing],
    edges: [{ from: 'g1.write', to: 'limits', tone: 'muted', icon: 'coins', label: 'spend read: $9.37 of $25', age: '4 s' }],
    pick: 'g1',
    panels: { g1: hv5Panel(false), 'g1.jump': hv5Panel(true) },
    hovers: {
      jump: {
        at: 'g1.write',
        dx: -20,
        dy: 98,
        head: `${svg('pencil', 's14 t-run')}Writer · Claude Code`,
        end: status('run', '19:12'),
        sub: 'Opus · xhigh · auto · its session since 13:10:59',
        code: `<span class="t">● The CLI suite passes (1,426 tests) and tsc -p packages/cli
  is clean. Formatting, linting and committing the gate and runner.</span>
<span class="t">● Bash</span>(npx prettier --write $(git diff --name-only; …) …)
  ⎿  Running…`,
        keys: `<span class="kbd">↵</span> its terminal <span class="kbd">r</span> Run tab <span class="kbd">l</span> its transcript`,
      },
    },
  };

  // ---------- 3. Several at once (Symbiote, composed at 19:48:10 from four workspaces' records) ----------

  const redesign = G({
    id: 'g1',
    slot: 1,
    title: 'redesign of the app',
    branch: 'feature/redesign-of-the-app',
    status: ['run', 'Checking 2/4'],
    sub: 'started 19:23 by you · <b>$9.38</b> of $25',
    rounds: ['now', '', ''],
    roundWord: 'round 1 of 3',
    st: {
      write: ['done', 'Write', 'pushed de223c3'],
      check: ['now', 'Check', 'pnpm check · 1:15'],
      review: ['', 'Review', 'Opus · xhigh'],
      land: ['', 'Land', 'merge queue'],
    },
    live: { icon: 'spin', who: 'Check', say: `${m('pnpm check')} 1:15 of ~7:22 · install passed in 0.1 s` },
  });
  const hv4 = G({
    id: 'g2',
    slot: 2,
    title: 'HV4: Hive lands through a pull or merge request',
    branch: 'feature/hive-pull-requests',
    status: ['run', 'Reviewing'],
    sub: 'started 07:35 by you · <b>$18.49</b> of $25',
    rounds: ['bad', 'now', ''],
    roundWord: 'round 2 of 3',
    arcBad: true,
    st: {
      write: ['done', 'Write', 'pushed 8d3f5e8'],
      check: ['done', 'Check', 'passed 7:21'],
      review: ['now', 'Review', 'round 2 · 2:12'],
      land: ['', 'Land', 'merge queue'],
    },
    live: { icon: 'spin', who: 'Reviewer', say: '“I’ve spotted a possible regression: the ‘merged outside’ check also reads origin/main…”', age: '58 s' },
  });
  const hv5 = G({
    id: 'g3',
    slot: 3,
    title: 'HV5: Hive paces itself by usage — a pause until the window resets, a budget cap',
    branch: 'feature/hv5-usage-pacing',
    status: ['wait', 'Queued 2nd', 'queued'],
    sub: 'started 13:10 by you · <b class="t-run">$22.51</b> of $25',
    rounds: ['ok', '', ''],
    roundWord: 'round 1 of 3',
    st: {
      write: ['done', 'Write', 'cf1bbab'],
      check: ['done', 'Check', 'passed 7:27'],
      review: ['done', 'Review', 'passed · $3.30'],
      land: ['wait', 'Land', 'queued 2nd · 0:41'],
    },
    live: { icon: 'queued', tone: 'muted', who: 'Merge queue', say: 'waits for docs-merged-hive’s merge into main, then checks its own' },
  });
  const fix = G({
    id: 'g4',
    slot: 4,
    title: 'Fix: Hive misses a finished turn that reads interrupted; HV8’s timing tests; the verdict lost on g; three UI slips',
    branch: 'fix/hive-turn-end-flaky-tests-verdict',
    status: ['run', 'Writing'],
    sub: 'started 19:13 by you · <b>$14.44</b> of $25',
    rounds: ['now', '', ''],
    roundWord: 'round 1 of 3',
    st: {
      write: ['now', 'Write', 'Opus · xhigh · 34:58'],
      check: ['', 'Check', 'pnpm check …'],
      review: ['', 'Review', 'Opus · xhigh'],
      land: ['', 'Land', 'merge queue'],
    },
    live: { icon: 'spin', who: 'Writer', say: `${m('Bash')}  python3 - &lt;&lt;'EOF' · packages/viewer/coverage/fix-shots/frames.mjs`, age: '25 s' },
  });

  S.several = {
    repo: 'Symbiote',
    sub: symbioteSub,
    figs: [['In flight', '4'], ['Your turn', '0'], ['Landed today', '3'], ['Spent today', '$139.40']],
    nav: {
      flight: [
        { title: 'redesign of the app', meta: '<b class="t-run">Checking 2/4</b> · round 1 · 1:15' },
        { title: 'HV4: Hive lands through a pull or merge request', meta: '<b class="t-run">Reviewing</b> · round 2 · 2:12', on: true },
        { icon: 'queued', tone: 'muted', title: 'HV5: Hive paces itself by usage — a pause…', meta: '<b>Landing</b> · queued 2nd' },
        { title: 'Fix: Hive misses a finished turn that reads interrupted…', meta: '<b class="t-run">Writing</b> · round 1 · 34:58' },
      ],
      landed: symbioteLanded,
    },
    status: { flight: 4, landed: 3, five: 41, week: 63 },
    intakeNote: 'off in this repository',
    core: {
      ...offIntake,
      alpha: alphaIdle,
      hive: { name: 'Hive', lines: ['on since 07:35', '4 groups'] },
      limits: limits(41, 63, '$25'),
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'run', lines: ['1 docs-merged-hive', '2 hv5-usage-pacing'] },
      main: { name: 'main', icon: 'branch', lines: ['3 landed today'], dots: ['', '', ''] },
      forge: forgeQueue,
    },
    groups: [redesign, hv4, hv5, fix],
    edges: [
      { from: 'hive', to: 'g1.check', tone: 'run', label: 'check on de223c3', age: '1:15', old: true },
      { from: 'hive', to: 'g2.review', tone: 'run', label: 'review, round 2', age: '2:12', old: true },
      { from: 'g3.land', to: 'mergeq', tone: 'run', icon: 'queued', label: 'queued 2nd · approved cf1bbab', age: '0:41' },
      { from: 'mergeq', to: 'main', tone: 'run', label: 'merging' },
    ],
    pick: 'g2',
    panels: {
      g2: {
        head: groupHead('run', 'Reviewing', 'round 2 of 3'),
        title: 'HV4: Hive lands through a pull or merge request',
        sub: `${m('feature/hive-pull-requests')} · from main · started 07:35 by you`,
        jumps: P.jump('terminal', 'Terminal', '↵') + P.jump('target', 'Run tab', 'r') + P.jump('log', 'Its log'),
        sections: [
          {
            label: 'Now · the reviewer',
            end: 'Opus · xhigh · sandboxed · 2:12',
            html: P.said([
              ['19:46:35', '“I’m checking how the fix decides that a branch was ‘merged outside its request’. Next I’ll run the reviewer’s two tests.”'],
              ['19:46:41', `${tool('Bash')}npx vitest run …hive-request-runner.test.ts <span class="t-ok">round 1’s tests pass, 4 of 4</span>`],
              ['19:47:12', '“I’ve spotted a possible regression: the ‘merged outside’ check also reads origin/main, so a forge-merged request could be recorded as still open.”'],
              ['19:47:56', `${tool('Bash')}sed -n 2520,2620p packages/cli/test/hive-runner.test.ts · 185 lines`],
              ['19:48:07', `${tool('Bash')}F=packages/cli/test/hive-request-merged-forge.test.ts … <span class="t-run">running</span>`, true],
            ]),
          },
          {
            label: 'The loop',
            end: 'round 2 of 3',
            html: P.loop([
              ['done', 'Write', 'pushed 8d3f5e8: round 1’s 2 defects fixed', ''],
              ['done', 'Check', 'passed: install, check, build, e2e', '7:21'],
              ['now', 'Review', 'on 8d3f5e8 · a throwaway copy, sandboxed', '2:12'],
              ['', 'Land', 'merge queue into main, pushed', ''],
            ]),
          },
          {
            label: 'Rounds',
            html: P.mini([
              ['circle-x', 'error', 'Round 1: 2 defects proven by failing tests', '8:25 · $3.07'],
              ['spin', 'run', 'Round 2: reviewing', '2:12'],
              ['dot', 'muted', 'Round 3: the last; then Hive stops it', ''],
            ]),
          },
          {
            label: 'Spend',
            end: '<b style="color:var(--text);font-weight:600">$18.49</b> of $25',
            html: P.bar(74) + `<div class="p-sub" style="margin-top:8px">the writer $15.42 · round 1’s review $3.07 · this review’s, when it ends</div>`,
          },
        ],
      },
    },
    hovers: {
      1: {
        at: 'g1.check',
        dx: -60,
        dy: 98,
        head: `${svg('checks', 's14 t-run')}Check · on de223c3`,
        end: status('run', '1:15 of ~7:22'),
        sub: 'the four commands of merge.checks, timed against the last passing run',
        code: `<span class="g">✓</span> pnpm install --frozen-lockfile   <span class="g">0.1 s</span>
<span class="t">◌ pnpm check                      1:15</span>
  pnpm build
  pnpm test:e2e`,
        keys: `<span class="kbd">l</span> its full log <span class="kbd">r</span> Run tab <span class="kbd">↵</span> pick`,
      },
    },
  };


  // ---------- 3b. Six at once: the same moment with the two other workspaces in flight then (HV6,
  // writing since 14:17, its spend read at 19:49; docs-merged-hive, first in the merge queue) ----------

  S.six = {
    ...S.several,
    figs: [['In flight', '6'], ['Your turn', '0'], ['Landed today', '3'], ['Spent today', '$139.40']],
    nav: {
      flight: [
        ...S.several.nav.flight,
        { title: 'HV6: does a graph of workspaces beat one workspace…', meta: '<b class="t-run">Writing</b> · round 1 · 5:30:12' },
        { icon: 'spin', title: 'Docs: merged — HV4, NU8, HV8 and the Hive decide fix', meta: '<b class="t-run">Landing</b> · merging' },
      ],
      landed: symbioteLanded,
    },
    status: { flight: 6, landed: 3, five: 41, week: 63 },
    core: { ...S.several.core, hive: { name: 'Hive', lines: ['on since 07:35', '6 groups'] } },
    groups: [
      redesign,
      hv4,
      hv5,
      fix,
      G({
        id: 'g5',
        slot: 5,
        title: 'HV6: does a graph of workspaces beat one workspace on large real goals? Measured with real agents',
        branch: 'spike/hv6-graph-measurement',
        status: ['run', 'Writing'],
        sub: 'started 14:17 by you · <b>$13.03</b> of $25',
        rounds: ['now', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['now', 'Write', 'Opus · xhigh · 5:30:12'],
          check: ['', 'Check', 'pnpm check …'],
          review: ['', 'Review', 'Opus · xhigh'],
          land: ['', 'Land', 'merge queue'],
        },
        live: { icon: 'spin', who: 'Writer', say: 'measures a graph of workspaces against one, with real agents' },
      }),
      G({
        id: 'g6',
        slot: 6,
        title: 'Docs: merged — HV4, NU8, HV8 and the Hive decide fix',
        branch: 'chore/docs-merged-hive',
        status: ['run', 'Landing'],
        sub: 'started 12:34 · its review <b>$0.35</b>',
        rounds: ['ok', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['done', 'Write', 'pushed 2d70b88'],
          check: ['done', 'Check', 'passed 7:23'],
          review: ['done', 'Review', 'passed · 43.6 s'],
          land: ['now', 'Land', 'merging · 1st'],
        },
        live: { icon: 'spin', who: 'Merge queue', say: 'merges it into main, checks the merge, then fast-forwards and pushes' },
      }),
    ],
    edges: [
      ...S.several.edges.filter((e) => e.from !== 'mergeq'),
      { from: 'g6.land', to: 'mergeq', tone: 'run', icon: 'merge', label: '1st: merging into main' },
      { from: 'mergeq', to: 'main', tone: 'run', label: 'merging' },
    ],
  };

  // ---------- 4. An issue coming in (loc, HV13b, 15 Nov, 15:17:24) ----------

  const c13 = (o) =>
    G({
      id: 'g1',
      slot: 1,
      title: '#13 clock() of a negative span prints -1:-1:-1',
      branch: 'fix/13-clock-of-a-negative-span',
      from: '#13',
      ...o,
    });
  const f14 = (o) =>
    G({
      id: 'g2',
      slot: 2,
      title: '#14 format() drops milliseconds',
      branch: null,
      from: '#14',
      kind: 'forming',
      noTether: true,
      status: ['wait', 'Waits for a place', 'queued'],
      sub: 'taken: a fix · labelled 15:16:23 by attomius321',
      st: {
        write: ['', 'Write', 'Sonnet · medium'],
        check: ['', 'Check', 'npm test'],
        review: ['', 'Review', 'Opus · high'],
        land: ['', 'Land', 'merge queue'],
      },
      live: { icon: 'queued', tone: 'muted', who: 'Issue queue', say: 'waits: 1 workspace from an issue at once, and #13 is open' },
      ...o,
    });

  S.issue = {
    repo: 'loc',
    sub: locSub,
    figs: [['In flight', '1'], ['Your turn', '0'], ['Issues waiting', '1'], ['Spent today', '$0.08']],
    nav: { flight: [{ title: '#13 clock() of a negative span prints -1:-1:-1', meta: '<b class="t-run">Reviewing</b> · round 1 · 0:10' }] },
    status: { flight: 1, landed: 0, five: 40, week: 40 },
    core: locCore({
      watch: { name: 'Label watch', icon: 'tag', tone: 'ok', lines: ['let in #13, #14', 'every 30 s · next in 11 s'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', lines: ['#14 waits · 1 at once'], dots: ['wait'] },
      classifier: { name: 'Classifier', icon: 'scale', lines: ['#14 take: a fix · 8.1 s', 'today 2 · $0.074'] },
      hive: { name: 'Hive', lines: ['on since 15:13', '1 group · 1 forming'] },
    }),
    groups: [
      c13({
        status: ['run', 'Reviewing'],
        sub: 'labelled 15:16:03 · started 15:16:48 · <b>$0.01</b> of $10',
        rounds: ['now', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['done', 'Write', 'Haiku · low · 97ea058'],
          check: ['done', 'Check', 'npm test · 0.16 s'],
          review: ['now', 'Review', 'Opus · high · 0:10'],
          land: ['', 'Land', 'merge queue'],
        },
        live: { icon: 'spin', who: 'Reviewer', say: `${m('Bash')}  node -e '…'`, age: 'running' },
      }),
      f14({ picked: true }),
    ],
    edges: [
      { from: 'watch', to: 'issues', tone: 'ok', icon: 'tag', label: 'let in #13, #14', age: '49 s', old: true },
      { from: 'classifier', to: 'issues', tone: 'ok', icon: 'scale', label: '#14 take: a fix', age: '24 s' },
      { from: 'issues', to: 'g2.write', tone: 'muted', dashed: true, icon: 'queued', label: 'waits: 1 at once', still: true },
      { from: 'hive', to: 'g1.review', tone: 'run', label: 'review on 97ea058', age: '10 s' },
    ],
    pick: 'g2',
    panels: {
      g2: {
        head: groupHead('wait', 'Waits for a place', '2nd in the issue queue', 'queued'),
        title: '#14 format() drops milliseconds',
        sub: 'issue on GitHub · labelled 15:16:23 by attomius321 (admin) · let in 15:16:35',
        jumps: P.jump('issue', 'Issue #14', 'o') + P.jump('external', 'On GitHub', '⇧O'),
        sections: [
          {
            label: 'Its place',
            html: P.mini([
              ['circle-check', 'ok', 'Taken: a fix', '15:17:00'],
              ['queued', 'muted', 'Waits: 1 workspace from an issue at once, #13 is open', ''],
              ['play', 'muted', 'Starts when #13 lands or stops', ''],
            ]),
          },
          {
            label: 'The classifier',
            end: 'Opus at high · 8.1 s · $0.027',
            html: `<div class="p-sub" style="margin-top:0;color:var(--text)">Take: a fix. Writer: Sonnet at medium.</div>
              <div class="p-sub">A clear bug in src/ with an exact reproduction and stated expected output, including the format(0) edge case. This kind of fix is in scope for Hive, the tests go in test/durations.test.js, and it raises no flags.</div>`,
          },
          {
            label: 'The brief it starts with',
            end: 'in place of the issue’s text',
            html: P.code(`<span class="t"># Fix: format() keeps leftover milliseconds as a trailing ms unit so parse and format round-trip</span>
## How to reproduce
format(1500); // "1s", expected "1s 500ms"
format(250);  // "0s", expected "250ms"
## Out of scope
Do not change parse() behaviour, CI, or dependencies.`),
          },
        ],
      },
    },
  };

  // ---------- 5. A usage pause (loc, HV12, 14 Nov, 13:02:40: the real pause, its threshold set to 30 % to force it) ----------

  const req = (id, slot, issue, title, branch, n, read, review, spend, o = {}) =>
    G({
      id,
      slot,
      title: `#${issue} ${title}`,
      branch,
      from: `#${issue}`,
      kind: 'waits-you',
      status: ['you', `Your merge · #${n}`],
      sub: `request #${n} · reviewed: no defect, ${review} · <b>${spend}</b> of $20`,
      rounds: ['ok', '', ''],
      roundWord: 'round 1 of 3',
      st: {
        write: ['done', 'Write', 'Sonnet'],
        check: ['done', 'Check', '0.14 s'],
        review: ['done', 'Review', review],
        land: ['you', 'Land', 'your merge'],
        pr: ['you', `#${n}`, 'open, clean'],
      },
      live: { icon: 'hand', tone: 'you', who: 'GitHub', say: `#${n} open, mergeable, clean · Hive lands it when it reads it merged`, age: `read ${read}`, cls: 'why-you' },
      ...o,
    });

  S.paused = {
    repo: 'loc',
    sub: hv12Sub,
    figs: [['Hive', 'Paused · usage', 'info'], ['In flight', '3'], ['Your turn', '2', 'you'], ['Spent today', '$1.04']],
    nav: {
      flight: [
        { icon: 'hand', tone: 'you', title: '#1 parse("1h 30m") throws a TypeError', meta: '<b class="t-you">Waiting for your merge</b> · #9' },
        { icon: 'hand', tone: 'you', title: '#2 Support days ("d") in parse and format', meta: '<b class="t-you">Waiting for your merge</b> · #10' },
        { icon: 'circle-pause', tone: 'info', on: true, title: '#8 dur exits 0 when an input cannot be parsed', meta: '<b class="t-info">Paused</b> · usage, the week' },
      ],
    },
    status: { flight: 3, landed: 0, five: 40, week: 39, paused: true, until: 'Sat 21:59', you: 2 },
    intakeNote: 'by Classify and Start in Hive in this run',
    core: {
      watch: { name: 'Label watch', icon: 'tag', tone: 'quiet', lines: ['off in this run'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'info', lines: ['#3 start held'], dots: ['info'] },
      classifier: { name: 'Classifier', icon: 'scale', lines: ['#3 take: a refactor', 'held while paused'] },
      alpha: alphaIdle,
      hive: { name: 'Hive', lines: ['paused: usage', 'starts no agent'] },
      limits: { name: 'Limits', icon: 'gauge', tone: 'info', picked: true, lines: ['the week <b>39 %</b> · over 30 %', 'until Sat 21:59'] },
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'quiet', lines: ['not used: requests'] },
      main: { name: 'main', icon: 'branch', lines: ['0 landed today'] },
      forge: { name: 'GitHub', icon: 'pr', tone: 'you', lines: ['#9, #10 wait for you', 'read every 60 s'], dots: ['you', 'you'] },
    },
    groups: [
      req('g1', 1, 1, 'parse("1h 30m") throws a TypeError', 'fix/1-parse-1h-30m-throws-a', 9, '13:02:36', '$0.155', '$0.34'),
      req('g2', 2, 2, 'Support days ("d") in parse and format', 'feature/2-support-days-d-in-parse', 10, '13:02:41', '$0.114', '$0.29'),
      G({
        id: 'g3',
        slot: 3,
        title: '#8 dur exits 0 when an input cannot be parsed',
        branch: 'fix/8-dur-exits-0-when-an',
        from: '#8',
        status: ['info', 'Paused · usage'],
        sub: 'started 13:02:26 by Start in Hive · <b>$0.00</b> of $20',
        rounds: ['', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['info', 'Write', 'held · 0:14'],
          check: ['', 'Check', 'npm test'],
          review: ['', 'Review', 'Opus · high'],
          land: ['', 'Land', 'request'],
        },
        live: { icon: 'circle-pause', tone: 'info', who: 'Usage', say: 'its writer’s start waits: the week at 39 %, over the 30 % set for this run', cls: 'why-info' },
      }),
    ],
    edges: [
      { from: 'limits', to: 'g3.write', tone: 'info', icon: 'circle-pause', label: 'held until Sat 21:59', age: '0:14', still: true, at: 0.22 },
      { from: 'limits', to: 'issues', tone: 'info', icon: 'circle-pause', label: '#3 start held', lift: true, still: true },
      { from: 'g1.pr', to: 'forge', tone: 'you', icon: 'pr', label: '#9: open, clean', age: '4 s' },
      { from: 'g2.pr', to: 'forge', tone: 'you', icon: 'pr', label: '#10: open, clean', age: '0 s', old: false },
    ],
    pick: 'limits',
    panels: {
      limits: {
        head: groupHead('info', 'Paused · usage', 'since 13:02:26'),
        title: 'Hive starts no agent until Sat 21:59',
        sub: 'The week’s window is at 39 %, over the 30 % set for this run. Usage read 13:02:26; read again within 5 min.',
        jumps: P.jump('settings', 'Pause at, in Settings') + P.jump('gauge', 'Usage'),
        sections: [
          {
            label: 'Usage',
            html:
              P.facts([['The week', '39 %']]) +
              P.bar(39, 'info', 30) +
              `<div style="height:10px"></div>` +
              P.facts([['5-hour window', '40 %']]) +
              P.bar(40, '', 30),
          },
          {
            label: 'Held',
            end: 'go on by themselves when it resets',
            html: P.mini([
              ['circle-pause', 'info', '#8 dur exits 0 … · its writer’s start', '0:14'],
              ['circle-pause', 'info', '#3 Make it faster · its start, in the issue queue', '0:13'],
            ]),
          },
          {
            label: 'Goes on',
            end: 'starts no agent',
            html: P.mini([
              ['circle-check', 'ok', 'The check, a landing', ''],
              ['pr', 'you', 'The requests’ reads: #9, #10, every 60 s', '13:02:41'],
            ]),
          },
          {
            label: 'Limits',
            html: P.facts([
              ['Budget', '$20 a workspace'],
              ['Rounds', '3, then Hive stops it'],
              ['The writer’s reach', 'npm + registry.npmjs.org'],
            ]),
          },
        ],
      },
    },
  };

  // ---------- 6. Stopped: 3 rounds, and a budget (Symbiote, composed at 20:25:00) ----------

  S.stopped = {
    repo: 'Symbiote',
    sub: symbioteSub,
    figs: [['In flight', '0'], ['Stopped', '2', 'error'], ['Landed today', '3'], ['Spent today', '$162.10']],
    nav: {
      flight: [],
      stopped: [
        { icon: 'stopped', tone: 'error', title: 'redesign of the app', meta: '<b class="t-error">Stopped</b> · its budget' },
        { icon: 'stopped', tone: 'error', on: true, title: 'HV4: Hive lands through a pull or merge request', meta: '<b class="t-error">Stopped</b> · 3 of 3 rounds' },
      ],
      landed: symbioteLanded,
    },
    status: { flight: 0, landed: 3, five: 41, week: 63 },
    intakeNote: 'off in this repository',
    core: {
      ...offIntake,
      alpha: alphaIdle,
      hive: { name: 'Hive', lines: ['on since 07:35', '2 stopped'] },
      limits: limits(41, 63, '$25'),
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'quiet', lines: ['empty · last 19:18'] },
      main: { name: 'main', icon: 'branch', lines: ['3 landed today'], dots: ['', '', ''] },
      forge: forgeQueue,
    },
    groups: [
      G({
        id: 'g1',
        slot: 1,
        kind: 'stopped',
        noTether: true,
        title: 'redesign of the app',
        branch: 'feature/redesign-of-the-app',
        status: ['error', 'Stopped · its budget'],
        sub: 'stopped 20:24:46 · <b class="t-error">$25.02</b> of $25.00',
        rounds: ['bad', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['bad', 'Write', 'stopped in its turn'],
          check: ['', 'Check', 'pnpm check …'],
          review: ['', 'Review', 'Opus · xhigh'],
          land: ['', 'Land', 'merge queue'],
        },
        live: { icon: 'stopped', tone: 'error', who: 'Budget', say: 'its spend passed its budget in its turn: the writer $25.02, no review', cls: 'why' },
      }),
      G({
        id: 'g2',
        slot: 2,
        kind: 'stopped',
        noTether: true,
        title: 'HV4: Hive lands through a pull or merge request',
        branch: 'feature/hive-pull-requests',
        status: ['error', 'Stopped · 3 of 3 rounds'],
        sub: 'stopped 08:48:19 · <b>$21.90</b> of $25',
        rounds: ['bad', 'bad', 'bad'],
        roundWord: 'round 3 of 3',
        arcBad: true,
        picked: true,
        st: {
          write: ['done', 'Write', 'pushed a86c6e0'],
          check: ['done', 'Check', 'passed 7:23'],
          review: ['bad', 'Review', '1 defect proven'],
          land: ['', 'Land', 'merge queue'],
        },
        live: { icon: 'stopped', tone: 'error', who: 'Reviewer', say: 'the forge read on every look (2 s), not once a minute: its test fails, 2 of 2', cls: 'why' },
      }),
    ],
    edges: [{ from: 'limits', to: 'g1.write', tone: 'error', icon: 'coins', label: 'stopped: $25.02 of $25.00', age: '14 s' }],
    pick: 'g2',
    panels: {
      g2: {
        head: groupHead('error', 'Stopped', '3 of 3 rounds · 08:48:19'),
        title: 'HV4: Hive lands through a pull or merge request',
        sub: `${m('feature/hive-pull-requests')} · $21.90 of $25: the writer $15.96, 3 reviews $5.94`,
        jumps: P.jump('send', 'Message the writer') + P.jump('target', 'Run tab', 'r') + P.jump('terminal', 'Terminal', '↵'),
        sections: [
          {
            html:
              P.why(
                'error',
                `<b class="t-error">Stopped: the reviewer proved defects in 3 rounds.</b> Round 3’s: after a merge on the forge, Hive reads the forge and fetches origin on every look of the runner (every 2 s) while your checkout refuses main’s fast-forward, not once a minute.`,
              ) +
              P.code(`<span class="t">packages/cli/test/hive-request-checkout.test.ts</span>
<span class="r">× merged on the forge, your uncommitted file in main's way: tried again each minute, not read at every look</span>
<span class="r">AssertionError: expected 12 to be 2</span>
Symbiote's rerun: bubblewrap, no network · 2 of 2 failed`),
          },
          {
            label: 'The rounds',
            html: P.mini([
              ['circle-x', 'error', 'Round 1: check passed 7:23 · 2 defects', '8:25 · $3.07'],
              ['circle-x', 'error', 'Round 2: check passed 7:21 · 1 defect', '3:39 · $1.35'],
              ['circle-x', 'error', 'Round 3: check passed 7:23 · 1 defect', '3:46 · $1.53'],
            ]),
          },
          {
            html: `<div class="p-sub" style="margin-top:0">A message from you starts its rounds again: Message the writer opens its Thread tab’s box.</div>`,
          },
        ],
      },
    },
  };

  // ---------- 7. Waiting on the person's merge (loc, HV12, 14 Nov, 13:04:40) ----------

  S.merge = {
    repo: 'loc',
    sub: hv12Sub,
    figs: [['In flight', '4'], ['Your turn', '4', 'you'], ['Landed today', '0'], ['Spent today', '$1.70']],
    nav: {
      flight: [
        { icon: 'hand', tone: 'you', title: '#1 parse("1h 30m") throws a TypeError', meta: '<b class="t-you">Waiting for your merge</b> · #9' },
        { icon: 'hand', tone: 'you', title: '#2 Support days ("d") in parse and format', meta: '<b class="t-you">Waiting for your merge</b> · #10' },
        { icon: 'hand', tone: 'you', title: '#8 dur exits 0 when an input cannot be parsed', meta: '<b class="t-you">Waiting for your merge</b> · #11' },
        { icon: 'hand', tone: 'you', on: true, title: '#3 Make it faster', meta: '<b class="t-you">Waiting for your merge</b> · #12' },
      ],
    },
    status: { flight: 4, landed: 0, five: 40, week: 40, you: 4 },
    intakeNote: 'by Classify and Start in Hive in this run',
    core: {
      watch: { name: 'Label watch', icon: 'tag', tone: 'quiet', lines: ['off in this run'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'quiet', lines: ['empty · #4–#7 refused'] },
      classifier: { name: 'Classifier', icon: 'scale', tone: 'quiet', lines: ['today 11 runs · $0.378'] },
      alpha: alphaIdle,
      hive: { name: 'Hive', lines: ['on since 12:50', '4 wait for you'] },
      limits: limits(40, 40, '$20'),
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'quiet', lines: ['not used: requests'] },
      main: { name: 'main', icon: 'branch', lines: ['0 landed today'] },
      forge: { name: 'GitHub', icon: 'pr', tone: 'you', lines: ['4 wait for your merge', 'read every 60 s'], dots: ['you', 'you', 'you', 'you'] },
    },
    groups: [
      req('g1', 1, 1, 'parse("1h 30m") throws a TypeError', 'fix/1-parse-1h-30m-throws-a', 9, '13:03:36', '$0.155', '$0.34'),
      req('g2', 2, 2, 'Support days ("d") in parse and format', 'feature/2-support-days-d-in-parse', 10, '13:03:41', '$0.114', '$0.29'),
      req('g3', 3, 8, 'dur exits 0 when an input cannot be parsed', 'fix/8-dur-exits-0-when-an', 11, '13:04:35', '$0.097', '$0.21'),
      req('g4', 4, 3, 'Make it faster', 'refactor/3-make-it-faster', 12, '13:03:45', '$0.108', '$0.22', {
        picked: true,
      }),
    ],
    edges: [
      { from: 'g1.pr', to: 'forge', tone: 'you', icon: 'pr', label: '#9', age: '1:04', old: true },
      { from: 'g2.pr', to: 'forge', tone: 'you', icon: 'pr', label: '#10', age: '0:59', old: true },
      { from: 'g3.pr', to: 'forge', tone: 'you', icon: 'pr', label: '#11 open, clean', age: '5 s' },
      { from: 'g4.pr', to: 'forge', tone: 'you', icon: 'pr', label: '#12', age: '0:55', old: true },
    ],
    pick: 'g4',
    panels: {
      g4: {
        head: groupHead('you', 'Waiting for your merge', 'request #12'),
        title: '#3 Make it faster',
        sub: `${m('refactor/3-make-it-faster')} → main · from issue #3 · opened 13:03:41`,
        jumps: P.jump('external', 'Open #12 on GitHub', '⇧O') + P.jump('issue', 'Issue #3', 'o') + P.jump('target', 'Run tab', 'r'),
        sections: [
          {
            html: P.why(
              'you',
              `<b class="t-you">Your merge: #12 on GitHub.</b> Checked (npm test passed, 0.14 s), reviewed (no defect proven, $0.108), Symbiote’s review posted: nothing at warning. Hive lands the workspace when it reads #12 merged.`,
            ),
          },
          {
            label: 'Request #12',
            html: P.facts([
              ['State', 'open · mergeable, clean'],
              ['Read', 'every 60 s · last 13:03:45'],
              ['Spend', '$0.22 of $20'],
            ]),
          },
          {
            label: 'Your turn',
            end: '4 requests',
            html: P.mini([
              ['hand', 'you', '#12 Make it faster', '13:03:41'],
              ['hand', 'you', '#11 dur exits 0 when an input cannot be parsed', '13:03:35'],
              ['hand', 'you', '#10 Support days ("d") in parse and format', '13:01:41'],
              ['hand', 'you', '#9 parse("1h 30m") throws a TypeError', '13:01:36'],
            ]),
          },
        ],
      },
    },
  };

  // ---------- 8. The person's other turns: a host to allow, an issue asked, a start held (loc, HV12, 14 Nov, 12:55:00) ----------

  const hostStopped = (id, slot, issue, title, branch, at, spend) =>
    G({
      id,
      slot,
      title: `#${issue} ${title}`,
      branch,
      from: `#${issue}`,
      kind: 'stopped',
      noTether: true,
      status: ['error', 'Stopped · a host refused'],
      sub: `stopped ${at} · <b>${spend}</b> of $20`,
      rounds: ['bad', '', ''],
      roundWord: 'round 1 of 3',
      st: {
        write: ['bad', 'Write', 'tests passed'],
        check: ['', 'Check', 'npm test'],
        review: ['', 'Review', 'Opus · high'],
        land: ['', 'Land', 'request'],
      },
      live: { icon: 'stopped', tone: 'error', who: 'Sandbox', say: `deny network-outbound ${m('registry.npmjs.org:443')}`, cls: 'why' },
    });

  S.yourturn = {
    repo: 'loc',
    sub: hv12Sub,
    figs: [['In flight', '0'], ['Stopped', '2', 'error'], ['Your turn', '3', 'you'], ['Spent today', '$0.39']],
    nav: {
      flight: [],
      stopped: [
        { icon: 'stopped', tone: 'error', title: '#1 parse("1h 30m") throws a TypeError', meta: '<b class="t-error">Stopped</b> · a host refused' },
        { icon: 'stopped', tone: 'error', title: '#2 Support days ("d") in parse and format', meta: '<b class="t-error">Stopped</b> · a host refused' },
      ],
    },
    status: { flight: 0, landed: 0, five: 40, week: 39, you: 3 },
    intakeNote: 'by Classify and Start in Hive in this run',
    core: {
      watch: { name: 'Label watch', icon: 'tag', tone: 'quiet', lines: ['off in this run'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'you', lines: ['#8 held for you', '#3 asked: you opened it'], dots: ['you', 'you'] },
      classifier: { name: 'Classifier', icon: 'scale', lines: ['#8 take · #3 asked', 'today 8 runs · $0.276'] },
      alpha: alphaIdle,
      hive: { name: 'Hive', lines: ['on since 12:50', '3 wait for you'] },
      limits: { name: 'Limits', icon: 'gauge', tone: 'you', lines: ['the writer’s reach: npm', '1 host to allow'] },
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'quiet', lines: ['not used: requests'] },
      main: { name: 'main', icon: 'branch', lines: ['0 landed today'] },
      forge: { name: 'GitHub', icon: 'pr', tone: 'quiet', lines: ['no request yet'] },
    },
    groups: [
      hostStopped('g1', 1, 1, 'parse("1h 30m") throws a TypeError', 'fix/1-parse-1h-30m-throws-a', '12:54:41', '$0.06'),
      hostStopped('g2', 2, 2, 'Support days ("d") in parse and format', 'feature/2-support-days-d-in-parse', '12:54:36', '$0.05'),
      G({
        id: 'g3',
        slot: 3,
        kind: 'forming you',
        noTether: true,
        title: '#8 dur exits 0 when an input cannot be parsed',
        branch: 'fix/8-dur-exits-0-when-an',
        from: '#8',
        status: ['you', 'Held for your click'],
        sub: 'taken: a fix · below the precision bar',
        st: {
          write: ['', 'Write', 'Sonnet · medium'],
          check: ['', 'Check', 'npm test'],
          review: ['', 'Review', 'Opus · high'],
          land: ['', 'Land', 'request'],
        },
        live: { icon: 'hand', tone: 'you', who: 'Issue queue', say: 'Start below the bar is off: it waits for your Start in Hive', cls: 'why-you' },
      }),
    ],
    edges: [
      { from: 'g1.write', to: 'limits', tone: 'error', icon: 'globe', label: 'registry.npmjs.org refused', age: '12:54:41', old: true },
      { from: 'g2.write', to: 'limits', tone: 'error', icon: 'globe', label: 'refused', age: '12:54:36', old: true },
      { from: 'issues', to: 'g3.write', tone: 'you', dashed: true, icon: 'hand', label: 'held for your Start in Hive', still: true },
    ],
    pick: 'hive',
    panels: {
      hive: {
        head: hiveHead('12:50:42'),
        title: '3 wait for you',
        sub: 'Two writers stopped by Claude Code’s sandbox, an issue asked of its author, a take held for your click.',
        sections: [
          {
            label: 'Your turn',
            html: P.yours([
              {
                icon: 'globe',
                title: `Allow ${m('registry.npmjs.org')} for the writers?`,
                detail: 'Claude Code’s sandbox refused registry.npmjs.org:443: npm’s own update check. Both writers’ tests had passed and #1’s fix was committed. Then message each writer.',
                act: 'Allow in Settings',
              },
              {
                icon: 'thread',
                title: 'Asked its author: #3 Make it faster',
                detail: '“What exactly is slow: parsing, formatting, or the dur CLI starting up? Please share the input or command you ran…” · asked 12:51:43 · you opened it',
                act: 'Answer on GitHub',
              },
              {
                icon: 'play',
                title: 'Taken, held for your click: #8 dur exits 0 when an input cannot be parsed',
                detail: 'a fix · Sonnet at medium · below the precision bar, and Start below the bar is off',
                act: 'Start in Hive',
              },
            ]),
          },
          {
            label: 'Stopped',
            html: P.mini([
              ['stopped', 'error', '#1 parse("1h 30m") throws a TypeError', '12:54:41'],
              ['stopped', 'error', '#2 Support days ("d") in parse and format', '12:54:36'],
            ]),
          },
        ],
      },
    },
  };

  // ---------- 9. A folder to trust (loc, HV13b's moment with its clone not trusted: HV7a's wait) ----------

  S.trust = {
    repo: 'loc',
    sub: locSub,
    figs: [['In flight', '1'], ['Your turn', '1', 'you'], ['Issues waiting', '1'], ['Spent today', '$0.07']],
    nav: { flight: [{ icon: 'hand', tone: 'you', on: true, title: '#13 clock() of a negative span prints -1:-1:-1', meta: '<b class="t-you">Your turn</b> · trust the folder' }] },
    status: { flight: 1, landed: 0, five: 40, week: 40, you: 1 },
    core: locCore({
      watch: { name: 'Label watch', icon: 'tag', lines: ['let in #13, #14', 'every 30 s · 304'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', lines: ['#14 waits · 1 at once'], dots: ['wait'] },
      classifier: { name: 'Classifier', icon: 'scale', lines: ['#14 take: a fix', 'today 2 · $0.074'] },
      hive: { name: 'Hive', lines: ['on since 15:13', '1 waits for you'] },
    }),
    groups: [
      c13({
        kind: 'waits-you',
        picked: true,
        status: ['you', 'Your turn · trust'],
        sub: 'labelled 15:16:03 · its worktree made 15:16:48 · <b>$0.00</b> of $10',
        rounds: ['', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['you', 'Write', 'not started · 0:42'],
          check: ['', 'Check', 'npm test'],
          review: ['', 'Review', 'Opus · high'],
          land: ['', 'Land', 'merge queue'],
        },
        live: { icon: 'folder-lock', tone: 'you', who: 'Claude Code', say: `does not trust ${m('/tmp/hv10a-reach/loc')}: the writer waits for you`, cls: 'why-you' },
      }),
      f14({}),
    ],
    edges: [
      { from: 'hive', to: 'g1.write', tone: 'you', dashed: true, icon: 'folder-lock', label: 'start held: folder not trusted', age: '0:42', still: true },
      { from: 'issues', to: 'g2.write', tone: 'muted', dashed: true, icon: 'queued', label: 'waits: 1 at once', still: true },
    ],
    pick: 'g1',
    panels: {
      g1: {
        head: groupHead('you', 'Your turn', 'trust the folder'),
        title: '#13 clock() of a negative span prints -1:-1:-1',
        sub: `${m('fix/13-clock-of-a-negative-span')} · from issue #13 · its writer not started · 0:42`,
        jumps: P.jump('copy', 'Copy the command') + P.jump('issue', 'Issue #13', 'o'),
        sections: [
          {
            html:
              P.why(
                'you',
                `<b class="t-you">Trust ${m('/tmp/hv10a-reach/loc')} in Claude Code.</b> It starts no session in a folder you have not trusted. Run ${m('claude')} there once and accept its prompt: Hive starts the writer at its next look.`,
              ) + P.code('cd /tmp/hv10a-reach/loc &amp;&amp; claude'),
          },
          {
            label: 'Its writer will start with',
            end: 'the classifier’s brief · Haiku at low',
            html: `<div class="p-sub" style="margin-top:0;color:var(--text)">“Make clock() throw a RangeError for negative or non-finite spans, as format() does.”</div>`,
          },
          {
            label: 'Then',
            html: P.mini([['queued', 'muted', '#14 format() drops milliseconds waits for a place', '1 at once']]),
          },
        ],
      },
    },
  };

  // ---------- 10. A group landing (loc, HV13b, 15 Nov, 15:17:37) ----------

  S.landing = {
    repo: 'loc',
    sub: locSub,
    figs: [['In flight', '1'], ['Your turn', '0'], ['Landed today', '1'], ['Spent today', '$0.25']],
    nav: {
      flight: [{ title: '#14 format() drops milliseconds', meta: '<b class="t-run">Starting</b> · round 1' }],
      landed: [{ title: '#13 clock() of a negative span prints -1:-1:-1', when: '15:17' }],
    },
    status: { flight: 1, landed: 1, five: 40, week: 40 },
    core: locCore({
      watch: { name: 'Label watch', icon: 'tag', lines: ['every 30 s · 304', 'next in 4 s'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'run', lines: ['#14 starts now'] },
      classifier: { name: 'Classifier', icon: 'scale', tone: 'quiet', lines: ['today 2 · $0.074'] },
      hive: { name: 'Hive', lines: ['on since 15:13', '1 landed · 1 starting'] },
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'ok', lines: ['#13 landed 15:17:36'] },
      main: { name: 'main', icon: 'branch', tone: 'ok', lines: ['pushed · 1 landed today'], dots: [''] },
    }),
    groups: [
      c13({
        kind: 'landed',
        noTether: true,
        picked: true,
        status: ['ok', 'Landed · pushed'],
        sub: 'labelled 15:16:03 · landed 15:17:36 · <b>$0.22</b>',
        rounds: ['ok', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['done', 'Write', 'Haiku · low · 97ea058'],
          check: ['done', 'Check', 'npm test · 0.16 s'],
          review: ['done', 'Review', 'passed · $0.159'],
          land: ['done', 'Land', '15:17:36'],
        },
        live: { icon: 'circle-check', tone: 'ok', who: 'Merge queue', say: 'landed in main and pushed · GitHub closes #13 by its Closes #13', cls: 'why-ok', age: '1 s' },
      }),
      f14({
        kind: 'forming',
        status: ['run', 'Starting'],
        sub: 'taken: a fix · labelled 15:16:23 · its place is free',
        rounds: ['now', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['now', 'Write', 'Sonnet · medium'],
          check: ['', 'Check', 'npm test'],
          review: ['', 'Review', 'Opus · high'],
          land: ['', 'Land', 'merge queue'],
        },
        live: { icon: 'spin', who: 'Hive', say: 'starts its writer with the classifier’s brief' },
      }),
    ],
    edges: [
      { from: 'g1.land', to: 'mergeq', tone: 'ok', icon: 'merge', label: 'landed in main', age: '1 s' },
      { from: 'mergeq', to: 'main', tone: 'ok', icon: 'upload', label: 'pushed' },
      { from: 'issues', to: 'g2.write', tone: 'run', icon: 'play', label: 'starts: #13 landed', age: '0 s' },
    ],
    pick: 'g1',
    panels: {
      g1: {
        head: groupHead('ok', 'Landed in main', 'pushed · 15:17:36'),
        title: '#13 clock() of a negative span prints -1:-1:-1',
        sub: `${m('fix/13-clock-of-a-negative-span')} · from issue #13 · through the merge queue`,
        jumps: P.jump('target', 'Run tab', 'r') + P.jump('issue', 'Issue #13', 'o') + P.jump('git', 'In Git'),
        sections: [
          {
            html: P.why(
              'ok',
              `<b class="t-ok">93 s from its label to main, with no click.</b> Let in 31 s after the label, classified a small fix in 8 s, written by Haiku at low in one turn, checked, approved by the running review, landed through the merge queue. GitHub closes #13 by the merge’s Closes #13.`,
            ),
          },
          {
            label: 'The loop',
            end: 'round 1 of 3',
            html: P.loop([
              ['done', 'Write', '1 commit, 97ea058 · Haiku · low', '15:17:10'],
              ['done', 'Check', 'npm test · 14 tests', '0.16 s'],
              ['done', 'Review', 'no defect proven · Opus · high', '15:17:35'],
              ['done', 'Land', 'merge queue into main, pushed', '15:17:36'],
            ]),
          },
          {
            label: 'Spend',
            end: '<b style="color:var(--text);font-weight:600">$0.22</b>',
            html: P.facts([
              ['The classifier', '$0.047'],
              ['The writer', '$0.010'],
              ['The review', '$0.159'],
            ]),
          },
          {
            label: 'Next',
            html: P.mini([['spin', 'run', '#14 format() drops milliseconds starts in its place', '15:17:40']]),
          },
        ],
      },
    },
  };

  // ---------- 11. A landing that conflicts (loc, HV12, 14 Nov, 13:11:45) ----------

  S.conflict = {
    repo: 'loc',
    sub: [m('attomius321/symbiote-hv12-scratch'), 'Hive on since 12:50', `issues land in ${m('main')} through the merge queue (set at 13:09)`, 'budget $20 a workspace'],
    figs: [['In flight', '1'], ['Your turn', '0'], ['Landed today', '5'], ['Landings failed', '1 of 2']],
    nav: {
      flight: [{ title: '#1 parse("1h 30m") throws a TypeError', meta: '<b class="t-run">Writing</b> · merging main in', on: true }],
      landed: [
        { title: '#2 Support days ("d") in parse and format', when: 'queue' },
        { title: '#1 parse("1h 30m") throws a TypeError', when: '#9' },
        { title: '#2 Support days ("d") in parse and format', when: '#10' },
        { title: '#8 dur exits 0 when an input cannot be parsed', when: '#11' },
        { title: '#3 Make it faster', when: '#12' },
      ],
    },
    status: { flight: 1, landed: 5, five: 40, week: 40 },
    intakeNote: 'by Classify and Start in Hive in this run',
    core: {
      watch: { name: 'Label watch', icon: 'tag', tone: 'quiet', lines: ['off in this run'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'quiet', lines: ['empty'] },
      classifier: { name: 'Classifier', icon: 'scale', tone: 'quiet', lines: ['#1, #2 taken again'] },
      alpha: alphaIdle,
      hive: { name: 'Hive', lines: ['on since 12:50', '1 group · 1 landed'] },
      limits: limits(40, 40, '$20'),
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'error', lines: ['#1: conflict, 1 of 2', '#2 landed 13:11:34'] },
      main: { name: 'main', icon: 'branch', lines: ['pushed 13:11:36', '5 landed today'], dots: ['', '', '', '', ''] },
      forge: { name: 'GitHub', icon: 'pr', tone: 'quiet', lines: ['closed #2 by Closes #2'] },
    },
    groups: [
      G({
        id: 'g1',
        slot: 1,
        kind: 'landed',
        noTether: true,
        title: '#2 Support days ("d") in parse and format',
        branch: 'feature/2-support-days-d-in-parse-2',
        from: '#2',
        status: ['ok', 'Landed · pushed'],
        sub: 'started 13:10:55 · landed 13:11:34 · <b>$0.22</b>',
        rounds: ['ok', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['done', 'Write', 'Sonnet · 18.7 s'],
          check: ['done', 'Check', 'npm test · 0.22 s'],
          review: ['done', 'Review', 'passed · $0.121'],
          land: ['done', 'Land', '13:11:34'],
        },
        live: { icon: 'circle-check', tone: 'ok', who: 'Merge queue', say: 'merged, checked, fast-forwarded in 2.1 s; pushed', cls: 'why-ok', age: '11 s' },
      }),
      G({
        id: 'g2',
        slot: 2,
        picked: true,
        title: '#1 parse("1h 30m") throws a TypeError',
        branch: 'fix/1-parse-1h-30m-throws-a-2',
        from: '#1',
        status: ['run', 'Merging main in'],
        sub: 'started 13:10:52 · landing 1 of 2 failed · <b>$0.31</b> of $20',
        rounds: ['ok', '', ''],
        roundWord: 'round 1 of 3',
        st: {
          write: ['now', 'Write', 'merging main in'],
          check: ['done', 'Check', 'npm test · 0.21 s'],
          review: ['done', 'Review', 'passed · $0.153'],
          land: ['bad', 'Land', 'conflict · 1 of 2'],
        },
        live: { icon: 'spin', who: 'Writer', say: 'got hive.land: merges main in, then the check and a review run again', age: '2 s' },
      }),
    ],
    edges: [
      { from: 'g1.land', to: 'mergeq', tone: 'ok', icon: 'merge', label: 'landed', age: '11 s', old: true },
      { from: 'mergeq', to: 'hive', tone: 'error', icon: 'circle-x', label: '#1 conflicts with #2’s landing', lift: true },
      { from: 'hive', to: 'g2.write', tone: 'error', icon: 'send', label: 'hive.land: merge main in', age: '2 s' },
    ],
    pick: 'g2',
    panels: {
      g2: {
        head: groupHead('run', 'Merging main in', 'landing 1 of 2 failed'),
        title: '#1 parse("1h 30m") throws a TypeError',
        sub: `${m('fix/1-parse-1h-30m-throws-a-2')} · from issue #1 · into main through the merge queue`,
        jumps: P.jump('terminal', 'Terminal', '↵') + P.jump('target', 'Run tab', 'r') + P.jump('issue', 'Issue #1', 'o'),
        sections: [
          {
            html: P.why(
              'error',
              `<b class="t-error">Its landing conflicted with #2’s,</b> which landed 9 s before. Hive’s merges get no merger agent (decision 769): Hive sent the writer ${m('hive.land')}, and the writer merges main in. The check and a review run again; a second failed landing stops it.`,
            ),
          },
          {
            label: 'The loop',
            end: 'round 1 of 3 · landing 1 of 2',
            html: P.loop([
              ['now', 'Write', 'merging main in · Sonnet · medium', '0:02'],
              ['done', 'Check', 'npm test, on its first commit', '0.21 s'],
              ['done', 'Review', 'no defect proven · Opus · high', '$0.153'],
              ['bad', 'Land', 'conflict after 2.1 s in the queue', '13:11:43'],
            ]),
          },
        ],
      },
    },
  };

  // ---------- 12. Hive off (Symbiote, 2 Nov, 19:49:30) ----------

  const offGroup = (id, slot, title, branch, since, stopped, spend, st) =>
    G({
      id,
      slot,
      kind: 'off',
      title,
      branch,
      status: ['muted', 'Paused by Hive off', 'circle-pause'],
      sub: `Hive’s since ${since} · <b>${spend}</b> of $25`,
      rounds: ['off', '', ''],
      roundWord: 'round 1 of 3',
      st,
      live: { icon: 'power', tone: 'muted', who: 'Hive off', say: stopped },
    });
  S.off = {
    repo: 'Symbiote',
    mode: 'normal',
    sub: [m('attomius321/Symbiote'), 'Hive off since 19:49:22', 'each workspace keeps its step', 'nothing is read, classified or started'],
    figs: [['Hive', 'Off'], ['Paused', '3'], ['Landed today', '3'], ['Spent today', '$139.53']],
    nav: {
      flight: [
        { icon: 'circle-pause', tone: 'muted', on: true, title: 'redesign of the app', meta: '<b>Hive off</b> · before the check' },
        { icon: 'circle-pause', tone: 'muted', title: 'HV6: does a graph of workspaces beat one…', meta: '<b>Hive off</b> · writing' },
        { icon: 'circle-pause', tone: 'muted', title: 'Fix: Hive misses a finished turn that reads…', meta: '<b>Hive off</b> · writing' },
      ],
      landed: symbioteLanded,
    },
    status: { flight: 0, landed: 3, five: 41, week: 63 },
    intakeNote: 'off in this repository',
    noTethers: true,
    core: {
      ...offIntake,
      alpha: { name: 'Nucleus', icon: 'nucleus', tone: 'quiet', lines: ['Alpha Ceph while Hive is on'] },
      hive: { name: 'Hive', tone: 'off', lines: ['off since 19:49:22'] },
      limits: { name: 'Limits', icon: 'gauge', tone: 'quiet', lines: ['usage 41 % · week 63 %', 'hold again from Hive on'] },
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'quiet', lines: ['empty · a queued landing goes on'] },
      main: { name: 'main', icon: 'branch', tone: 'quiet', lines: ['3 landed today'], dots: ['', '', ''] },
      forge: { name: 'GitHub', icon: 'pr', tone: 'quiet', lines: ['not read'] },
    },
    groups: [
      offGroup('g1', 1, 'redesign of the app', 'feature/redesign-of-the-app', '19:23', `the check stopped at [69/394], SIGTERM · goes on from its check`, '$9.52', {
        write: ['done', 'Write', 'pushed de223c3'],
        check: ['off', 'Check', 'stopped 19:49:23'],
        review: ['', 'Review', 'Opus · xhigh'],
        land: ['', 'Land', 'merge queue'],
      }),
      offGroup('g2', 2, 'HV6: does a graph of workspaces beat one workspace on large real goals? Measured with real agents', 'spike/hv6-graph-measurement', '14:17', 'its writer stopped, and what it left running', '$13.03', {
        write: ['off', 'Write', 'stopped 19:49:25'],
        check: ['', 'Check', 'pnpm check …'],
        review: ['', 'Review', 'Opus · xhigh'],
        land: ['', 'Land', 'merge queue'],
      }),
      offGroup('g4', 4, 'Fix: Hive misses a finished turn that reads interrupted; HV8’s timing tests; the verdict lost on g; three UI slips', 'fix/hive-turn-end-flaky-tests-verdict', '19:13', 'its writer stopped, and what it left running', '$14.44', {
        write: ['off', 'Write', 'stopped 19:49:28'],
        check: ['', 'Check', 'pnpm check …'],
        review: ['', 'Review', 'Opus · xhigh'],
        land: ['', 'Land', 'merge queue'],
      }),
    ],
    edges: [],
    notes: [
      (L) =>
        `<div class="off-band" style="top:${L.slots[1].y - 76}px">${svg('power', 's14 t-muted')}<b style="font-weight:600">Hive is off since 19:49:22.</b><span class="d">Each group keeps its step; Turn on Hive goes on from it.</span></div>`,
    ],
    pick: 'hive',
    panels: {
      hive: {
        head: `${svg('power', 's14 t-muted')}<span class="what">Hive · off since 19:49:22</span>`,
        title: 'Hive is off',
        sub: 'It stopped every agent it drove, and the check of redesign of the app. Each workspace keeps its step: Hive on goes on from it. A landing already in the merge queue goes on.',
        sections: [
          {
            label: 'Paused by Hive off',
            html: P.mini([
              ['circle-pause', 'muted', 'redesign of the app · before the check', '$9.52'],
              ['circle-pause', 'muted', 'HV6: does a graph of workspaces beat one…', '$13.03'],
              ['circle-pause', 'muted', 'Fix: Hive misses a finished turn…', '$14.44'],
            ]),
          },
          {
            label: 'What it stopped',
            html: P.mini([
              ['circle-x', 'error', 'pnpm test:e2e at [69/394] · SIGTERM', '19:49:23'],
              ['power', 'muted', 'two writers, and what they left running', '19:49:28'],
            ]),
          },
          {
            label: 'Turning it on',
            html: `<div class="p-sub" style="margin-top:0">Turn on Hive asks first: 0 normal-mode workspaces are open. Your own shells and sessions keep running.</div>`,
          },
        ],
      },
    },
  };

  // ---------- The film: a group forming and landing (loc, HV13b, 15 Nov; the Hive records of
  // fix/13-clock-of-a-negative-span and fix/14-format-drops-milliseconds, and the journal) ----------

  const filmBase = (o) => ({
    repo: 'loc',
    sub: locSub,
    status: { flight: 0, landed: 0, five: 40, week: 40 },
    nav: { flight: [] },
    noPanelState: true,
    ...o,
  });
  const c13Steps = (w, c, r, l) => ({
    write: w,
    check: c ?? ['', 'Check', 'npm test'],
    review: r ?? ['', 'Review', 'Opus · high'],
    land: l ?? ['', 'Land', 'merge queue'],
  });
  S.film1 = filmBase({
    caption: '15:16:37 · the label watch lets #13 and #14 in; the queue sends #13 to the classifier',
    figs: [['In flight', '0'], ['Issues waiting', '2']],
    core: locCore({
      watch: { name: 'Label watch', icon: 'tag', tone: 'ok', lines: ['let in #13, #14', 'labelled by attomius321'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', lines: ['#13 1st · #14 2nd'], dots: ['wait', 'wait'] },
      classifier: { name: 'Classifier', icon: 'scale', tone: 'run', lines: ['reads #13 · Opus at high'] },
    }),
    groups: [],
    edges: [
      { from: 'watch', to: 'issues', tone: 'ok', icon: 'tag', label: 'let in #13, #14', age: '1 s' },
      { from: 'issues', to: 'classifier', tone: 'run', icon: 'scale', label: '#13: classify', age: '0 s' },
    ],
  });
  S.film2 = filmBase({
    caption: '15:16:45 · the classifier takes #13: a fix (7.9 s, $0.047)',
    figs: [['In flight', '0'], ['Issues waiting', '2']],
    core: locCore({
      watch: { name: 'Label watch', icon: 'tag', lines: ['let in #13, #14', 'every 30 s'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', lines: ['#13 taken · #14 2nd'], dots: ['wait', 'wait'] },
      classifier: { name: 'Classifier', icon: 'scale', tone: 'ok', lines: ['#13 take: a fix', '7.9 s · $0.047'] },
    }),
    groups: [],
    edges: [{ from: 'classifier', to: 'issues', tone: 'ok', icon: 'scale', label: '#13 take: a fix', age: '0 s' }],
  });
  S.film3 = filmBase({
    caption: '15:16:48 · a group forms: #13’s workspace starts in the first free slot, its writer at work',
    figs: [['In flight', '1'], ['Issues waiting', '1']],
    status: { flight: 1, landed: 0, five: 40, week: 40 },
    core: locCore({
      watch: { name: 'Label watch', icon: 'tag', lines: ['every 30 s · 304'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'run', lines: ['#13 starts · #14 2nd'], dots: ['wait'] },
      classifier: { name: 'Classifier', icon: 'scale', lines: ['today 1 · $0.047'] },
      hive: { name: 'Hive', lines: ['on since 15:13', '1 group'] },
    }),
    groups: [
      c13({
        kind: 'forming',
        status: ['run', 'Starting'],
        sub: 'labelled 15:16:03 · taken 15:16:45 · <b>$0.00</b> of $10',
        rounds: ['now', '', ''],
        roundWord: 'round 1 of 3',
        st: c13Steps(['now', 'Write', 'Haiku · low']),
        live: { icon: 'spin', who: 'Hive', say: 'starts its writer with the classifier’s brief' },
      }),
    ],
    edges: [{ from: 'issues', to: 'g1.write', tone: 'run', icon: 'play', label: 'starts: 0 of 1 at once', age: '0 s' }],
  });
  S.film4 = filmBase({
    caption: '15:17:14 · written in one turn, pushed 97ea058, checked in 0.16 s; the running review starts. #14, taken, waits for a place',
    figs: [['In flight', '1'], ['Issues waiting', '1']],
    status: { flight: 1, landed: 0, five: 40, week: 40 },
    core: locCore({
      watch: { name: 'Label watch', icon: 'tag', lines: ['every 30 s · 304'] },
      issues: { name: 'Issue queue', icon: 'list-ordered', lines: ['#14 waits · 1 at once'], dots: ['wait'] },
      classifier: { name: 'Classifier', icon: 'scale', lines: ['#14 take: a fix · 8.1 s'] },
      hive: { name: 'Hive', lines: ['on since 15:13', '1 group · 1 forming'] },
    }),
    groups: [
      c13({
        status: ['run', 'Reviewing'],
        sub: 'labelled 15:16:03 · started 15:16:48 · <b>$0.01</b> of $10',
        rounds: ['now', '', ''],
        roundWord: 'round 1 of 3',
        st: c13Steps(['done', 'Write', 'Haiku · 97ea058'], ['done', 'Check', 'npm test · 0.16 s'], ['now', 'Review', 'Opus · high · 0:00']),
        live: { icon: 'spin', who: 'Reviewer', say: 'reads the change in a throwaway copy, sandboxed' },
      }),
      f14({}),
    ],
    edges: [
      { from: 'hive', to: 'g1.review', tone: 'run', label: 'review on 97ea058', age: '0 s' },
      { from: 'issues', to: 'g2.write', tone: 'muted', dashed: true, icon: 'queued', label: 'waits: 1 at once', still: true },
    ],
  });
  S.film5 = filmBase({
    caption: '15:17:36 · approved (14.4 s, $0.159) and landed through the merge queue: main pushed, 93 s after the label',
    figs: [['In flight', '0'], ['Landed today', '1']],
    status: { flight: 0, landed: 1, five: 40, week: 40 },
    nav: { flight: [], landed: [{ title: '#13 clock() of a negative span prints -1:-1:-1', when: '15:17' }] },
    core: S.landing.core,
    groups: [
      { ...S.landing.groups[0], picked: false },
      f14({ sub: 'taken: a fix · starts when #13 lands', live: { icon: 'queued', tone: 'muted', who: 'Issue queue', say: 'a place is free: it starts at the next look' } }),
    ],
    edges: [
      { from: 'g1.land', to: 'mergeq', tone: 'ok', icon: 'merge', label: 'landed in main', age: '0 s' },
      { from: 'mergeq', to: 'main', tone: 'ok', icon: 'upload', label: 'pushed' },
    ],
  });
  S.film6 = filmBase({
    caption: '15:17:40 · #14 starts in the next slot; #13 stays 30 s, landed, then leaves',
    figs: [['In flight', '1'], ['Landed today', '1']],
    status: { flight: 1, landed: 1, five: 40, week: 40 },
    nav: S.landing.nav,
    core: { ...S.landing.core, issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'quiet', lines: ['empty'] }, mergeq: { name: 'Merge queue', icon: 'merge', tone: 'quiet', lines: ['empty · last 15:17:36'] } },
    groups: [
      { ...S.landing.groups[0], picked: false, live: { icon: 'circle-check', tone: 'ok', who: 'Landed', say: 'leaves in 30 s, a star of main’s', cls: 'why-ok', age: '4 s' } },
      f14({ branch: 'fix/14-format-drops-milliseconds', kind: '', status: ['run', 'Writing'], sub: 'labelled 15:16:23 · started 15:17:40 · <b>$0.00</b> of $10', rounds: ['now', '', ''], roundWord: 'round 1 of 3', st: c13Steps(['now', 'Write', 'Sonnet · medium']), live: { icon: 'spin', who: 'Writer', say: 'reads the brief: format() keeps leftover milliseconds' } }),
    ],
    edges: [{ from: 'hive', to: 'g2.write', tone: 'run', icon: 'send', label: 'writer started: the brief', age: '0 s' }],
  });
  S.film7 = filmBase({
    caption: '15:18:26 · #14 lands, 123 s after its label; #13 has left, a star of main’s now',
    figs: [['In flight', '0'], ['Landed today', '2'], ['Spent today', '$0.53']],
    status: { flight: 0, landed: 2, five: 40, week: 40 },
    nav: {
      flight: [],
      landed: [
        { title: '#14 format() drops milliseconds', when: '15:18' },
        { title: '#13 clock() of a negative span prints -1:-1:-1', when: '15:17' },
      ],
    },
    core: locCore({
      issues: { name: 'Issue queue', icon: 'list-ordered', tone: 'quiet', lines: ['empty'] },
      classifier: { name: 'Classifier', icon: 'scale', tone: 'quiet', lines: ['today 2 · $0.074'] },
      hive: { name: 'Hive', lines: ['on since 15:13', '2 landed today'] },
      mergeq: { name: 'Merge queue', icon: 'merge', tone: 'ok', lines: ['#14 landed 15:18:26'] },
      main: { name: 'main', icon: 'branch', tone: 'ok', lines: ['pushed · 2 landed today'], dots: ['', ''] },
    }),
    groups: [
      f14({
        branch: 'fix/14-format-drops-milliseconds',
        kind: 'landed',
        status: ['ok', 'Landed · pushed'],
        sub: 'labelled 15:16:23 · landed 15:18:26 · <b>$0.31</b>',
        rounds: ['ok', '', ''],
        roundWord: 'round 1 of 3',
        st: c13Steps(['done', 'Write', 'Sonnet · bc0b4c4'], ['done', 'Check', 'npm test · 0.16 s'], ['done', 'Review', 'passed · $0.121'], ['done', 'Land', '15:18:26']),
        live: { icon: 'circle-check', tone: 'ok', who: 'Merge queue', say: 'landed in main and pushed · GitHub closes #14', cls: 'why-ok', age: '1 s' },
      }),
    ],
    edges: [
      { from: 'g2.land', to: 'mergeq', tone: 'ok', icon: 'merge', label: 'landed in main', age: '1 s' },
      { from: 'mergeq', to: 'main', tone: 'ok', icon: 'upload', label: 'pushed' },
    ],
  });

  window.STATES = S;
})();
