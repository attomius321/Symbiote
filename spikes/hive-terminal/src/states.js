// The states Hive's terminal is drawn in, from real records: `loc` is the HV12 and HV13b scratch
// repository (durations, `npm test`; 14 and 15 Nov 2026, docs/journal/hv12-issue-loop-real-run.md,
// hv13-issue-intake.md), `Symbiote` its own Hive runs of 2 Nov 2026 (symbiote/hive/*.jsonl, their
// check and review logs, the writers' transcripts priced at list prices). Times are the records'
// (UTC). Where a moment is composed from several records, the README says which.
(function () {
  const m = (s) => `<span class="mono">${s}</span>`;
  const S = {};

  // ---------- Shared parts ----------

  const symbioteNav = {
    landed: [
      { title: 'Docs: a README a person can read', when: '19:18' },
      { title: 'Docs: merged — HV4, NU8, HV8 and the Hive decide fix', when: '12:50' },
      { title: 'Fix: Hive reads its own message’s delivery as the writer asking', when: '11:46' },
    ],
  };
  const symbioteSub = [
    m('attomius321/Symbiote'),
    'Hive on since 07:35',
    `lands in ${m('main')} through the merge queue, pushed`,
    'budget $25 a workspace',
  ];
  const symbioteIntake = [
    { who: 'watch', text: 'off in this repository · Settings → Hive mode → Issues', end: '' },
  ];
  const symbioteLimits = (five = 41, week = 63) => [
    { icon: 'gauge', name: 'Usage', value: `${five} %`, gauge: five, at: 90, note: `5-hour window · week ${week} % · Hive pauses at 90 %` },
    { icon: 'coins', name: 'Budget', value: '$25', note: 'a workspace: its writer and reviews' },
    { icon: 'repeat', name: 'Rounds', value: '3', note: 'then Hive stops it; 2 merges for a failed landing' },
    { icon: 'eye', name: 'Running reviewer', value: 'Opus · xhigh', note: 'sandboxed, 30 min or $5 a review at most' },
  ];

  const locSub = [
    m('attomius321/symbiote-hv12-scratch'),
    'Hive on since 15:14',
    `issues land in ${m('main')} through the merge queue`,
    `watches ${m('symbiote')} every 30 s`,
  ];
  const locLimits = (five = 40, week = 40) => [
    { icon: 'gauge', name: 'Usage', value: `${five} %`, gauge: five, at: 90, note: `5-hour window · week ${week} % · Hive pauses at 90 %` },
    { icon: 'coins', name: 'Budget', value: '$10', note: 'a workspace: its writer and reviews' },
    { icon: 'repeat', name: 'Rounds', value: '3', note: 'then Hive stops it; 2 merges for a failed landing' },
    { icon: 'list-ordered', name: 'Issues at once', value: '1', note: 'starts below the precision bar: on' },
  ];

  // ---------- 1. Hive on, nothing to do (loc, HV13b, 15 Nov, before the labels) ----------

  S.idle = {
    repo: 'loc',
    issues: true,
    page: 'terminal',
    sub: locSub,
    figs: [['In flight', '0'], ['Your turn', '0'], ['Landed today', '0'], ['Spent today', '$0.00']],
    nav: { flight: [] },
    status: { flight: 0, landed: 0, five: 40, week: 40 },
    lanes: [],
    intake: [
      { who: 'watch', text: `reads ${m('symbiote')} on GitHub every 30 s: <b>no labelled issue</b>`, end: 'last read 15:15:31 · 304 · next in 11 s' },
      { who: 'issues', text: 'empty · one step at a time, <b>1</b> workspace from an issue at once', end: '0 waiting' },
      { who: 'classifier', text: 'Opus at high · idle · Start below the bar: on, so a take starts with no click', end: 'today 0 runs · $0.00' },
    ],
    limits: locLimits(),
    linesTop: true,
    stream: [
      { sep: 'Saturday 15 November' },
      ['15:13:29', 'ok', 'you', '—', `turned Hive on <span class="d">· in Settings · Claude Code trusts ${m('/tmp/hv10a-reach/loc')}</span>`],
      ['15:13:29', 'ok', 'usage', '—', 'read: 5-hour window 40 %, week 40 % <span class="d">· under 90 %: Hive may start agents</span>'],
      ['15:13:30', 'say', 'hive', '—', 'nothing in flight <span class="d">· the label watch and the issue queue go on</span>'],
      ['15:13:31', 'ok', 'watch', '—', `read GitHub: 0 open issues labelled <span class="q">symbiote</span> <span class="d">· 200 · its ETag kept</span>`],
      ['15:13:31', 'say', 'issues', '—', 'empty: nothing to classify or start'],
      ['15:14:01', 'say', 'watch', '—', '304: nothing new <span class="d">· costs nothing from GitHub’s rate limit</span>'],
      ['15:15:31', 'say', 'watch', '—', '304: nothing new <span class="f">· ×4 since 15:14:01, folded into one line</span>'],
    ],
    prompt: 'Hive waits for a goal (<kbd>n</kbd>, or Alpha Ceph) or a label on an issue',
    pane: null,
  };

  // ---------- 2. One workspace writing (Symbiote, 2 Nov, 13:30:10) ----------

  S.writing = {
    repo: 'Symbiote',
    issues: true,
    page: 'terminal',
    sub: symbioteSub,
    figs: [['In flight', '1'], ['Your turn', '0'], ['Landed today', '3'], ['Spent today', '$62.26']],
    nav: {
      flight: [
        { icon: 'spin', cls: 'spin', on: true, title: 'HV5: Hive paces itself by usage — a pause until the window resets, a budget cap', meta: '<b class="run">Writing</b> · round 1 · 19:12' },
      ],
      landed: [
        { title: 'Docs: merged — HV4, NU8, HV8 and the Hive decide fix', when: '12:50' },
        { title: 'HV4: Hive lands through a pull or merge request', when: '12:24' },
        { title: 'Fix: Hive reads its own message’s delivery as the writer asking', when: '11:46' },
      ],
    },
    status: { flight: 1, landed: 3, five: 41, week: 63 },
    lanes: [
      {
        icon: 'spin', cls: 'spin', picked: true,
        title: 'HV5: Hive paces itself by usage — a pause until the window resets, a budget cap',
        branch: 'feature/hv5-usage-pacing', from: 'from main · started 13:10 by you',
        track: 'now,todo,todo,todo', word: 'Write', round: 'round 1 of 3',
        who: 'writer', whoNote: 'Opus · xhigh · auto',
        live: 'npx prettier --write $(git diff --name-only; git ls-files --others …) && npx eslint …',
        time: '19:12', spend: 9.37, budget: 25,
      },
    ],
    intake: symbioteIntake,
    limits: symbioteLimits(),
    stream: [
      ['12:08:15', 'ok', 'check', 'hive-pull-requests', '<span class="g">passed</span> <span class="d">· round 1 · 7:26</span>'],
      ['12:08:16', 'run', 'review', 'hive-pull-requests', 'started on <span class="q">32f0315</span> <span class="d">· Opus at xhigh · round 1</span>'],
      ['12:16:44', 'ok', 'review', 'hive-pull-requests', 'passed: no defect proven <span class="d">· 8:28 · $3.25</span>'],
      ['12:16:45', 'queued', 'queue', 'hive-pull-requests', 'queued into <span class="q">main</span> <span class="d">· 32f0315 · approved by Hive</span>'],
      ['12:24:11', 'ok', 'queue', 'hive-pull-requests', '<span class="g">landed</span> in <span class="q">main</span> <span class="d">· b045a99 · pushed</span>'],
      ['12:34:26', 'ok', 'hive', 'docs-merged-hive', 'started from its brief'],
      ['12:34:54', 'ok', 'hive', 'docs-merged-hive', 'turn ended <span class="d">· round 1 · pushed 2d70b88</span>'],
      ['12:42:19', 'ok', 'check', 'docs-merged-hive', '<span class="g">passed</span> <span class="d">· round 1 · 7:23</span>'],
      ['12:43:04', 'ok', 'review', 'docs-merged-hive', 'passed: no defect proven <span class="d">· 43.6 s · $0.35</span>'],
      ['12:50:30', 'ok', 'queue', 'docs-merged-hive', '<span class="g">landed</span> in <span class="q">main</span> <span class="d">· 0a09ef5 · pushed</span>'],
      ['13:10:58', 'ok', 'you', 'hv5-usage-pacing', 'started a workspace from a brief <span class="d">· Opus at xhigh · Hive’s</span>'],
      ['13:10:58', 'ok', 'usage', 'hv5-usage-pacing', 'read before its writer’s start: under 90 % <span class="d">· started</span>'],
      ['13:10:59', 'send', 'hive', 'hv5-usage-pacing', 'first prompt sent with Hive’s paragraph: “Hive drives this workspace… no person answers… commit before you end a turn”'],
      ['13:24:43', 'say', 'writer', 'hv5-usage-pacing', '“Now the runner’s tests (red first). I’ll copy the harness the HV8 tests copy, with a clock I can jump and a fake usage read.”'],
      ['13:26:12', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Write</span>packages/cli/test/hive-pacing-runner.test.ts'],
      ['13:26:41', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>npx vitest run packages/cli/test/hive-pacing-runner.test.ts <span class="d">→</span> <span class="r">11 tests, 10 failed</span>'],
      ['13:26:50', 'say', 'writer', 'hv5-usage-pacing', '“Red for the right reasons (messages sent while paused…). Implementing the runner side.”'],
      ['13:27:06', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>python3 - &lt;&lt;\'EOF\' <span class="d">· edits packages/cli/src/hive-record.ts</span>'],
      ['13:27:39', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>python3 - &lt;&lt;\'EOF\' <span class="d">· edits packages/cli/src/hive-runner.ts</span> <span class="d">→</span> <span class="r">error TS2741</span>'],
      ['13:28:10', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>python3 - &lt;&lt;\'EOF\' <span class="d">· edits packages/cli/src/workspaces.ts</span> <span class="d">→</span> <span class="r">1 failed</span> <span class="d">| 10 passed</span>'],
      ['13:28:28', 'say', 'writer', 'hv5-usage-pacing', '“Test-harness bug: both runs share the fake reviewer’s counter. Measuring each run’s own reviews.”'],
      ['13:29:07', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>npx vitest run … <span class="d">→</span> <span class="g">15 files, 176 passed</span>'],
      ['13:29:11', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>npx vitest run packages/cli <span class="d">· in the background</span>'],
      ['13:29:32', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>python3 - &lt;&lt;\'EOF\' <span class="d">· edits packages/cli/src/hive-pacing.ts</span>'],
      ['13:29:45', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>sed -i "71a import { hivePacing, hivePacingService } …" packages/cli/src/main.ts'],
      ['13:29:53', 'say', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>tail -8 cli-tests.txt <span class="d">→</span> <span class="g">67 files, 1,426 passed</span> <span class="d">· 38.9 s</span>'],
      ['13:29:55', 'say', 'writer', 'hv5-usage-pacing', '“The CLI suite passes (1,426 tests) and tsc -p packages/cli is clean. Formatting, linting and committing the gate and runner.”'],
      ['13:29:56', 'run', 'writer', 'hv5-usage-pacing', '<span class="tool">Bash</span>npx prettier --write $(git diff --name-only; …) &amp;&amp; npx eslint … <span class="a">running · 0:14</span>', { cur: true }],
      ['13:30:06', 'ok', 'budget', 'hv5-usage-pacing', 'read its transcript: <span class="q">$9.37</span> of $25 <span class="d">· the writer $9.37, no review yet</span>'],
    ],
    pane: {
      title: 'HV5: Hive paces itself by usage — a pause until the window resets, a budget cap',
      sub: 'feature/hv5-usage-pacing · Claude Code · Opus · xhigh · auto',
      tab: 'Writer', now: 'Writer', idle: ['Check', 'Reviewer', 'Land'],
      line: '<b>Writing</b> · round 1 of 3 · 19:12 · $9.37 of $25',
      body: `<span class="w">●</span> Red for the right reasons (messages sent while paused; one comparison differs
  only by commit SHAs, which I'll normalize). Implementing the runner side.

<span class="g">●</span> <span class="w">Bash</span>(python3 - &lt;&lt;'EOF' … packages/cli/src/hive-runner.ts …)
  <span class="d">⎿</span>  <span class="r">packages/cli/test/server.test.ts(2942,9): error TS2741: Property 'claude' is</span>
     <span class="r">missing in type '{ report: …; settled: … }' but required in type 'UsageService'.</span>

<span class="w">●</span> Now <span class="b">workspaces.start</span> holding a Hive writer, and the Review tab's detail
  (pause and spend):

<span class="g">●</span> <span class="w">Bash</span>(timeout 300 npx vitest run packages/cli/test/hive-pacing-runner.test.ts …)
  <span class="d">⎿</span>       <span class="r">×</span> gives the same steps, events and messages as no gate at all <span class="d">1047ms</span>
          Tests  <span class="r">1 failed</span> <span class="d">|</span> <span class="g">10 passed</span> <span class="d">(11)</span>

<span class="w">●</span> Test-harness bug: both runs share the fake reviewer's counter. Measuring each
  run's own reviews:

<span class="g">●</span> <span class="w">Bash</span>(python3 - &lt;&lt;'EOF' … packages/cli/test/hive-pacing-runner.test.ts …)
  <span class="d">⎿</span>   Test Files  <span class="g">15 passed</span> <span class="d">(15)</span>
          Tests  <span class="g">176 passed</span> <span class="d">(176)</span>

<span class="w">●</span> 176 pass, HV4/HV8 runner suites untouched. Running the whole CLI suite in the
  background while I wire <span class="b">main.ts</span> and the server.

<span class="g">●</span> <span class="w">Bash</span>(sed -i "71a import { hivePacing, hivePacingService } from './hive-pacing.js';" …)
  <span class="d">⎿  857:      hiveWorkspace: hiveWorkspace(repo, cacheDir, { hive }),</span>

<span class="g">●</span> <span class="w">Bash</span>(tail -8 cli-tests.txt)
  <span class="d">⎿</span>   Test Files  <span class="g">67 passed</span> <span class="d">(67)</span>
          Tests  <span class="g">1426 passed</span> <span class="d">(1426)</span>

<span class="w">●</span> The CLI suite passes (1,426 tests) and <span class="b">tsc -p packages/cli</span> is clean.
  Formatting, linting and committing the gate and runner.

<span class="a">●</span> <span class="w">Bash</span>(npx prettier --write $(git diff --name-only; git ls-files --others
       --exclude-standard) &gt;/dev/null &amp;&amp; npx eslint $(git diff --name-only -- '*.ts' …)
  <span class="d">⎿  Running…</span>

<span class="c">✻ Formatting and linting…</span> <span class="d">(14s · ↓ 1.2k tokens · esc to interrupt)</span>

<span class="rule">──────────────────────────────────────────────────────────────────────────────────────────────────</span>
&gt; <span class="cursor"></span>
<span class="rule">──────────────────────────────────────────────────────────────────────────────────────────────────</span>
  <span class="v">⏵⏵ auto mode on</span>`,
      bar: 'Hive drives this writer: it answers its questions and sends it what the check and the reviewer found',
    },
  };

  // ---------- 3. Several at once (Symbiote, composed at 19:48:10 from four workspaces' records) ----------

  const severalLanes = [
    {
      icon: 'spin', cls: 'spin',
      title: 'redesign of the app', branch: 'feature/redesign-of-the-app', from: 'started 19:23 by you',
      track: 'done,now,todo,todo', word: 'Check 2/4', round: 'round 1 of 3',
      who: 'check', whoNote: 'on de223c3',
      live: 'pnpm check', time: '1:15', of: '~7:22', pct: 17, spend: 9.38, budget: 25,
    },
    {
      icon: 'spin', cls: 'spin', picked: true,
      title: 'HV4: Hive lands through a pull or merge request', branch: 'feature/hive-pull-requests', from: 'started 07:35 by you',
      track: 'done,done,now,todo', word: 'Review', round: 'round 2 of 3 · round 1: 2 defects proven',
      who: 'review', whoNote: 'Opus · xhigh · sandboxed',
      live: 'Bash  F=packages/cli/test/hive-request-merged-forge.test.ts &amp;&amp; { cat &lt;&lt;\'EOF\'',
      time: '2:12', spend: 18.49, budget: 25,
    },
    {
      icon: 'queued', cls: 'faint',
      title: 'HV5: Hive paces itself by usage — a pause until the window resets, a budget cap', branch: 'feature/hv5-usage-pacing', from: 'started 13:10 by you',
      track: 'done,done,done,now', word: 'Land', round: 'round 1 of 3 · approved by Hive',
      who: 'queue', whoNote: 'into main',
      live: 'queued 2nd · waits for docs-merged-hive’s merge', prose: true,
      time: '0:41', spend: 22.51, budget: 25,
    },
    {
      icon: 'spin', cls: 'spin',
      title: 'Fix: Hive misses a finished turn that reads interrupted; HV8’s timing tests; the verdict lost on g; three UI slips',
      branch: 'fix/hive-turn-end-flaky-tests-verdict', from: 'started 19:13 by you',
      track: 'now,todo,todo,todo', word: 'Write', round: 'round 1 of 3',
      who: 'writer', whoNote: 'Opus · xhigh · auto',
      live: 'Bash  python3 - &lt;&lt;\'EOF\' · packages/viewer/coverage/fix-shots/frames.mjs',
      time: '34:58', spend: 14.44, budget: 25,
    },
  ];
  const severalNav = {
    flight: [
      { icon: 'spin', cls: 'spin', title: 'redesign of the app', meta: '<b class="run">Checking 2/4</b> · round 1 · 1:15' },
      { icon: 'spin', cls: 'spin', on: true, title: 'HV4: Hive lands through a pull or merge request', meta: '<b class="run">Reviewing</b> · round 2 · 2:12' },
      { icon: 'queued', cls: 'faint', title: 'HV5: Hive paces itself by usage — a pause…', meta: '<b>Landing</b> · queued 2nd' },
      { icon: 'spin', cls: 'spin', title: 'Fix: Hive misses a finished turn that reads interrupted…', meta: '<b class="run">Writing</b> · round 1 · 34:58' },
    ],
    landed: symbioteNav.landed,
  };
  S.several = {
    repo: 'Symbiote',
    issues: true,
    page: 'terminal',
    sub: symbioteSub,
    figs: [['In flight', '4'], ['Your turn', '0'], ['Landed today', '3'], ['Spent today', '$139.40']],
    nav: severalNav,
    status: { flight: 4, landed: 3, five: 41, week: 63 },
    lanes: severalLanes,
    intake: symbioteIntake,
    limits: symbioteLimits(),
    stream: [
      ['19:44:26', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>grep -n -i "zoomed out\\|the map\\b\\|verdict" docs/guide/review-and-ci.md README.md'],
      ['19:44:29', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Edit</span>coverage/hive-redesign/index.html'],
      ['19:44:31', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>sed -n 70,80p docs/guide/review-and-ci.md'],
      ['19:44:32', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Artifact</span>publish coverage/hive-redesign/index.html'],
      ['19:44:34', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Edit</span>docs/guide/review-and-ci.md'],
      ['19:44:41', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>grep -n -i "ReviewTab\\|verdict\\|useReview" docs/area/reviews.md'],
      ['19:44:51', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>python3 - &lt;&lt;\'EOF\' <span class="d">· edits docs/area/reviews.md</span>'],
      ['19:44:55', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Bash</span>pnpm install --frozen-lockfile --offline'],
      ['19:45:01', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Bash</span>mkdir -p spikes/hive-redesign/src spikes/hive-redesign/proofs &amp;&amp; cp coverage/hive-redesign/src/*.html …'],
      ['19:45:02', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>cat $CLAUDE_JOB_DIR/tmp/bw/after1.log <span class="d">· its measurement’s first round</span>'],
      ['19:45:11', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Write</span>spikes/hive-redesign/shoot.mjs'],
      ['19:45:16', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Bash</span>env -u WAYLAND_DISPLAY node spikes/hive-redesign/shoot.mjs'],
      ['19:45:58', 'run', 'review', 'hive-pull-requests', 'started on <span class="q">8d3f5e8</span> <span class="d">· Opus at xhigh · a throwaway copy, Claude Code’s sandbox · round 2</span>'],
      ['19:46:00', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Write</span>spikes/hive-redesign/README.md'],
      ['19:46:01', 'say', 'review', 'hive-pull-requests', '<span class="tool">Bash</span>ls &amp;&amp; cat CLAUDE.md AGENTS.md … &amp;&amp; git diff 0e4e4b2..8d3f5e8 --stat <span class="d">→ 145 lines</span>'],
      ['19:46:15', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Bash</span>git add spikes/hive-redesign &amp;&amp; git commit -q -F - &lt;&lt;\'EOF\''],
      ['19:46:24', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>cat &gt; packages/viewer/coverage/fix-shots/frames.mjs &lt;&lt;\'EOF\''],
      ['19:46:35', 'say', 'review', 'hive-pull-requests', '“I’m checking how the fix decides that a branch was ‘merged outside its request’. Next I’ll run the reviewer’s two tests.”'],
      ['19:46:41', 'ok', 'review', 'hive-pull-requests', '<span class="tool">Bash</span>npx vitest run …hive-request-runner.test.ts …hive-off-request.test.ts <span class="d">→</span> <span class="g">round 1’s tests pass, 4 of 4</span>'],
      ['19:46:52', 'ok', 'hive', 'redesign-of-the-app', 'turn ended <span class="d">· round 1 · 1 commit, nothing uncommitted</span>'],
      ['19:46:55', 'ok', 'hive', 'redesign-of-the-app', 'pushed <span class="q">de223c3</span> to origin'],
      ['19:46:55', 'run', 'check', 'redesign-of-the-app', 'started on <span class="q">de223c3</span> <span class="d">· pnpm install --frozen-lockfile · pnpm check · pnpm build · pnpm test:e2e</span>'],
      ['19:46:55', 'ok', 'check', 'redesign-of-the-app', 'pnpm install --frozen-lockfile <span class="d">0.1 s</span>'],
      ['19:47:12', 'say', 'review', 'hive-pull-requests', '“I’ve spotted a possible regression: the ‘merged outside’ check also reads origin/main, so a forge-merged request could be recorded as still open.”', { cur: true }],
      ['19:47:28', 'ok', 'review', 'hv5-usage-pacing', 'passed: no defect proven <span class="d">· Opus at xhigh · 10:31 · $3.30</span>'],
      ['19:47:29', 'ok', 'hive', 'hv5-usage-pacing', 'approved <span class="q">cf1bbab</span> as Hive <span class="d">· check passed 7:27, review passed</span>'],
      ['19:47:29', 'queued', 'queue', 'hv5-usage-pacing', 'queued into <span class="q">main</span>, 2nd <span class="d">· behind docs-merged-hive’s merge</span>'],
      ['19:47:45', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>python3 - &lt;&lt;\'EOF\' <span class="d">· edits packages/viewer/coverage/fix-shots/frames.mjs</span>'],
      ['19:47:56', 'say', 'review', 'hive-pull-requests', '<span class="tool">Bash</span>sed -n 2520,2620p packages/cli/test/hive-runner.test.ts &amp;&amp; … <span class="d">→ 185 lines</span>'],
      ['19:48:07', 'run', 'review', 'hive-pull-requests', '<span class="tool">Bash</span>F=packages/cli/test/hive-request-merged-forge.test.ts &amp;&amp; { cat &lt;&lt;\'EOF\' <span class="a">running</span>'],
      ['19:48:10', 'run', 'check', 'redesign-of-the-app', 'pnpm check <span class="a">1:15</span> <span class="d">of ~7:22 for the four (the last passing check of the same commands)</span>'],
    ],
    pane: {
      title: 'HV4: Hive lands through a pull or merge request',
      sub: 'feature/hive-pull-requests · the running reviewer · claude -p · Opus · xhigh',
      tab: 'Reviewer', now: 'Reviewer', idle: ['Land'], top: true,
      line: '<b>Reviewing</b> · round 2 of 3 · 2:12 · on 8d3f5e8 · in a throwaway copy, sandboxed',
      body: `<span class="step">pnpm install --frozen-lockfile</span>                                     <span class="g">✓</span> <span class="d">0.2 s</span>
<span class="step">The reviewer</span> <span class="d">· Claude Code 2.1.316 · claude-opus-5-5</span>
  <span class="d">Bash</span>  ls &amp;&amp; cat CLAUDE.md AGENTS.md 2&gt;/dev/null | head -80 &amp;&amp; git log --oneline -3 &amp;&amp;
        git diff 0e4e4b2..8d3f5e8 --stat | tail -40                        <span class="f">145 lines</span>
  <span class="d">Bash</span>  git show 8d3f5e8 --stat &amp;&amp; git show 8d3f5e8 -- packages/ | head -400  <span class="f">431 lines</span>
  <span class="d">Bash</span>  git show 8d3f5e8 -- packages/viewer &amp;&amp; sed -n 400,520p
        packages/cli/src/hive-runner.ts                                     <span class="f">213 lines</span>
  <span class="d">Bash</span>  grep -n "merged" packages/core/src/workspaces.ts | head -40          <span class="f">11 lines</span>
  <span class="w">●</span> I'm checking how the fix decides that a branch was "merged outside its
    request". Next I'll run the reviewer's two tests.
  <span class="d">Bash</span>  timeout 300 npx vitest run packages/cli/test/hive-request-runner.test.ts
        packages/viewer/test/hive-off-request.test.ts 2&gt;&amp;1 | tail -20       <span class="f">7 lines</span>
  <span class="d">Bash</span>  grep -n "trunk" packages/cli/src/workspaces.ts | head -30            <span class="f">14 lines</span>
  <span class="d">Bash</span>  grep -n "export async function fetchBranch" -A40
        packages/core/src/git/sync.ts                                       <span class="f">41 lines</span>
  <span class="d">Bash</span>  sed -n 300,513p packages/cli/test/hive-request-runner.test.ts         <span class="f">214 lines</span>
  <span class="c">✻</span> <span class="d">I've spotted a possible regression: the "merged outside" check also
    reads origin/main, so a forge-merged request could be wrongly recorded
    as still open. I'm reading the existing request tests.</span>
  <span class="d">Bash</span>  sed -n 2520,2620p packages/cli/test/hive-runner.test.ts &amp;&amp; …        <span class="f">185 lines</span>
  <span class="d">Bash</span>  grep -rn "Landed in\\|waits for your checkout" packages/viewer/src     <span class="f">4 lines</span>
  <span class="d">Bash</span>  sed -n 100,145p packages/viewer/src/workspaces/hive-rounds.ts        <span class="f">45 lines</span>
  <span class="a">Bash</span>  F=packages/cli/test/hive-request-merged-forge.test.ts &amp;&amp; { cat &lt;&lt;'EOF'
        <span class="a">running · 0:03</span>

<span class="f">Then Symbiote reruns each test it reports, in a fresh copy under bubblewrap:
a defect is kept only when its test fails there.</span>`,
      bar: 'The reviewer’s own words and every command it runs, as it runs them',
    },
  };

  // ---------- 4. An issue coming in (loc, HV13b, 15 Nov, 15:17:24) ----------

  S.issue = {
    repo: 'loc',
    issues: true,
    page: 'terminal',
    sub: locSub,
    figs: [['In flight', '1'], ['Your turn', '0'], ['Issues waiting', '1'], ['Spent today', '$0.08']],
    nav: {
      flight: [{ icon: 'spin', cls: 'spin', title: '#13 clock() of a negative span prints -1:-1:-1', meta: '<b class="run">Reviewing</b> · round 1 · 0:10' }],
    },
    status: { flight: 1, landed: 0, five: 40, week: 40 },
    lanes: [
      {
        icon: 'spin', cls: 'spin',
        title: '#13 clock() of a negative span prints -1:-1:-1', branch: 'fix/13-clock-of-a-negative-span', from: 'from issue #13',
        track: 'done,done,now,todo', word: 'Review', round: 'round 1 of 3',
        who: 'review', whoNote: 'Opus · high · sandboxed',
        live: 'Bash  node -e \'…\'', time: '0:10', spend: 0.01, budget: 10,
      },
    ],
    intake: [
      { who: 'watch', text: `reads ${m('symbiote')} every 30 s · let in <b>#13</b> and <b>#14</b>, labelled by attomius321 (admin)`, end: 'read 15:17:05 · 304 · next in 11 s' },
      { who: 'issues', picked: true, text: '<b>#14 format() drops milliseconds</b> · taken · waits: 1 at once, and #13 is open', end: 'starts when #13 lands' },
      { who: 'classifier', text: 'last: #14 <b>take</b>: a fix · Sonnet at medium · 8.1 s · $0.027', end: 'today 2 runs · $0.074' },
    ],
    intakeEnd: '<kbd>o</kbd> the issue · <kbd>⇧</kbd><kbd>O</kbd> on GitHub',
    limits: locLimits(),
    stream: [
      ['15:13:29', 'ok', 'you', '—', 'turned Hive on <span class="d">· in Settings</span>'],
      ['15:13:31', 'ok', 'watch', '—', 'read GitHub: 0 open issues labelled <span class="q">symbiote</span> <span class="d">· 200</span>'],
      ['15:16:01', 'say', 'watch', '—', '304: nothing new <span class="f">· ×5 since 15:14:01, folded</span>'],
      ['15:16:35', 'ok', 'watch', '#14 format() drops milliseconds', 'let in: <span class="q">symbiote</span> set 15:16:23 by attomius321 <span class="d">· admin: may write</span>'],
      ['15:16:36', 'ok', 'watch', '#13 clock() of a negative span…', 'let in: <span class="q">symbiote</span> set 15:16:03 by attomius321 <span class="d">· admin: may write</span>'],
      ['15:16:36', 'run', 'issues', '#13 clock() of a negative span…', '1st in line: classify <span class="d">· labelled first · one step at a time</span>'],
      ['15:16:37', 'run', 'classifier', '#13 clock() of a negative span…', 'reads its title and body <span class="d">· Opus at high</span>'],
      ['15:16:45', 'ok', 'classifier', '#13 clock() of a negative span…', '<span class="g">take</span>: a fix <span class="d">· “Make clock() throw a RangeError for negative or non-finite spans, as format() does” · 7.9 s · $0.047</span>'],
      ['15:16:48', 'ok', 'issues', '#13 clock() of a negative span…', `starts ${m('fix/13-clock-of-a-negative-span')} <span class="d">· 0 of 1 at once open</span>`],
      ['15:16:48', 'send', 'hive', '#13 clock() of a negative span…', 'started its writer with the classifier’s brief <span class="d">· Haiku at low · auto</span>'],
      ['15:16:50', 'ok', 'hive', '#13 clock() of a negative span…', 'answered #13 on GitHub <span class="d">· 15:16:51 label symbiote: working</span>'],
      ['15:16:51', 'say', 'writer', '#13 clock() of a negative span…', '<span class="tool">Bash</span>cat src/*.js; echo ----; cat test/durations.test.js'],
      ['15:16:52', 'run', 'classifier', '#14 format() drops milliseconds', 'reads its title and body <span class="d">· #13 is writing: the queue takes the next step</span>'],
      ['15:16:54', 'say', 'writer', '#13 clock() of a negative span…', '“The format() check is inline, not a shared helper. I’ll write the failing tests first, then add a small helper both functions use.”'],
      ['15:16:56', 'fail', 'writer', '#13 clock() of a negative span…', '<span class="tool">Bash</span>npm test 2&gt;&amp;1 | grep -E "…|clock" <span class="d">→</span> <span class="r">the 2 new tests fail</span>'],
      ['15:16:59', 'say', 'writer', '#13 clock() of a negative span…', '“Both new tests fail as expected. Now the fix: one shared check, used by both functions.”'],
      ['15:17:00', 'ok', 'classifier', '#14 format() drops milliseconds', '<span class="g">take</span>: a fix <span class="d">· Sonnet at medium · 8.1 s · $0.027</span>'],
      ['15:17:00', 'wait', 'issues', '#14 format() drops milliseconds', 'taken: waits for a place <span class="d">· 1 at once, #13 is open</span>', { cur: true }],
      ['15:17:03', 'ok', 'writer', '#13 clock() of a negative span…', '<span class="tool">Bash</span>npm test … &amp;&amp; git commit -q -m "Make clock() throw a RangeError…" <span class="d">→</span> <span class="g">14 pass</span>'],
      ['15:17:10', 'ok', 'hive', '#13 clock() of a negative span…', 'turn ended <span class="d">· round 1 · 1 commit, nothing uncommitted</span>'],
      ['15:17:13', 'ok', 'hive', '#13 clock() of a negative span…', 'pushed <span class="q">97ea058</span> to origin'],
      ['15:17:13', 'ok', 'check', '#13 clock() of a negative span…', 'npm test <span class="g">passed</span> <span class="d">· 14 tests · 0.16 s</span>'],
      ['15:17:14', 'run', 'review', '#13 clock() of a negative span…', 'started on <span class="q">97ea058</span> <span class="d">· Opus at high · a throwaway copy, sandboxed</span>'],
      ['15:17:16', 'say', 'review', '#13 clock() of a negative span…', '<span class="tool">Bash</span>cat src/index.js; ls; cat package.json; … npm test 2&gt;&amp;1 | tail -15 <span class="d">→ 90 lines</span>'],
      ['15:17:19', 'say', 'review', '#13 clock() of a negative span…', '<span class="tool">Bash</span>cat bin/dur.js; ls symbiote test; git diff 58ec595..97ea058 --stat <span class="d">→ 24 lines</span>'],
      ['15:17:22', 'run', 'review', '#13 clock() of a negative span…', '<span class="tool">Bash</span>node -e \'…\' <span class="a">running</span>'],
    ],
    pane: {
      title: '#14 format() drops milliseconds',
      sub: 'issue on GitHub · labelled 15:16:23 by attomius321 · let in 15:16:35',
      tabs: true,
      tab: 'Classifier', now: 'Classifier',
      line: '<b>Taken</b> · waits for a place: 1 at once, #13 is open · starts when #13 lands or stops',
      top: true,
      body: `<span class="step">The classifier</span> <span class="d">· Claude Code 2.1.325 · Opus at high · 8.1 s · $0.027</span>
<span class="d">Read: the title and the body.</span>

<span class="g">Take</span>: a fix. Writer: <span class="w">Sonnet at medium</span>.
  <span class="d">•</span> A clear bug in src/ with an exact reproduction and stated expected
    output, including the format(0) edge case.
  <span class="d">•</span> This kind of fix is in scope for Hive, the tests go in
    test/durations.test.js, and it raises no flags.

<span class="step">The brief it starts</span> <span class="d">· in place of the issue's text</span>
  # Fix: format() keeps leftover milliseconds as a trailing ms unit
  #      so parse and format round-trip
  ## What happens
  format() drops any milliseconds left after the larger units. parse()
  does read milliseconds, so a value that has milliseconds does not
  survive a round trip through parse and then format.
  ## How to reproduce
  format(1500); // "1s", expected "1s 500ms"
  format(250);  // "0s", expected "250ms"
  ## Out of scope
  Do not change parse() behaviour, CI, or dependencies.

<span class="step">Its place</span>
  2nd, labelled 15:16:23 · <span class="a">waits</span>: 1 workspace from an issue at once, #13 is open
  <span class="d">Classified 1 of 5 times since its label · Start below the bar: on</span>`,
      bar: 'An issue’s lane: the issue, its classification, the brief; its workspace’s loop once it starts',
    },
  };


  // ---------- 6. Stopped: 3 rounds, and a budget (Symbiote, composed at 20:25:00) ----------

  S.stopped = {
    repo: 'Symbiote',
    issues: true,
    page: 'terminal',
    sub: symbioteSub,
    figs: [['In flight', '0'], ['Stopped', '2', 'fail'], ['Landed today', '3'], ['Spent today', '$162.10']],
    nav: {
      flight: [],
      stopped: [
        { icon: 'stopped', cls: 'fail', on: true, title: 'HV4: Hive lands through a pull or merge request', meta: '<b class="fail">Stopped</b> · 3 of 3 rounds' },
        { icon: 'stopped', cls: 'fail', title: 'redesign of the app', meta: '<b class="fail">Stopped</b> · its budget' },
      ],
      landed: symbioteNav.landed,
      emptyNote: 'Nothing in flight',
    },
    status: { flight: 0, landed: 3, five: 41, week: 63 },
    lanes: [],
    lanesEnd: '',
    stopped: [
      {
        icon: 'stopped', cls: 'fail', picked: true,
        title: 'HV4: Hive lands through a pull or merge request', branch: 'feature/hive-pull-requests', from: 'stopped 08:48:19',
        track: 'done,done,bad,todo', word: 'Stopped', tone: 'fail', round: '3 of 3 rounds',
        who: 'review', whoNote: 'round 3 · Opus · xhigh',
        live: '1 defect proven: hive-request-checkout.test.ts fails, 2 of 2', prose: true,
        time: '3:46', spend: 21.9, budget: 25,
        why: `<span class="fail">Stopped: the reviewer proved defects in 3 rounds.</span> Round 3’s: the forge read on every look (2 s), not once a minute, while your checkout refuses main’s fast-forward.`,
        acts: '<span class="btn small">Message the writer</span>',
      },
      {
        icon: 'stopped', cls: 'fail',
        title: 'redesign of the app', branch: 'feature/redesign-of-the-app', from: 'stopped 20:24:46',
        track: 'bad,todo,todo,todo', word: 'Stopped', tone: 'fail', round: 'round 1 of 3 · in its turn',
        who: 'budget', whoNote: 'read its transcript at each look',
        live: '$25.02 of $25.00 · the writer $25.02, no review', prose: true,
        time: '', spend: 25.02, budget: 25,
        why: `<span class="fail">Stopped: its spend passed its budget during its turn:</span> $25.02 of $25.00 (the writer $25.02, no review). Hive stopped its agent.`,
        acts: '<span class="btn small">Raise the budget</span><span class="btn small">Message the writer</span>',
      },
    ],
    stoppedEnd: 'a message from you starts the rounds again',
    filter: { lane: '2 stopped lanes' },
    intake: symbioteIntake,
    limits: symbioteLimits(),
    stream: [
      ['07:35:57', 'ok', 'hive', 'hive-pull-requests', 'started from its brief'],
      ['07:39:02', 'send', 'hive', 'hive-pull-requests', 'answered its plan for you: <span class="q">hive.plan</span> <span class="d">· round 1</span>'],
      ['08:06:59', 'ok', 'hive', 'hive-pull-requests', 'turn ended <span class="d">· round 1 · pushed d86f48b</span>'],
      ['08:14:24', 'ok', 'check', 'hive-pull-requests', '<span class="g">passed</span> <span class="d">· round 1 · 7:23</span>'],
      ['08:22:50', 'fail', 'review', 'hive-pull-requests', '<span class="r">2 defects proven</span> by failing tests <span class="d">· round 1 · 8:25 · $3.07</span>'],
      ['08:22:50', 'send', 'hive', 'hive-pull-requests', 'sent the writer round 1’s defects: <span class="q">hive.review</span> <span class="d">· round 2</span>'],
      ['08:24:33', 'ok', 'hive', 'hive-pull-requests', 'turn ended <span class="d">· round 2 · pushed 8d3f5e8</span>'],
      ['08:31:58', 'ok', 'check', 'hive-pull-requests', '<span class="g">passed</span> <span class="d">· round 2 · 7:21</span>'],
      ['08:35:37', 'fail', 'review', 'hive-pull-requests', '<span class="r">1 defect proven</span> <span class="d">· round 2 · 3:39 · $1.35 · “The fix for the first one introduced a new defect.”</span>'],
      ['08:35:37', 'send', 'hive', 'hive-pull-requests', 'sent the writer round 2’s defect: <span class="q">hive.review</span> <span class="d">· round 3</span>'],
      ['08:37:07', 'ok', 'hive', 'hive-pull-requests', 'turn ended <span class="d">· round 3 · pushed a86c6e0</span>'],
      ['08:44:32', 'ok', 'check', 'hive-pull-requests', '<span class="g">passed</span> <span class="d">· round 3 · 7:23</span>'],
      ['08:44:32', 'run', 'review', 'hive-pull-requests', 'started on <span class="q">a86c6e0</span> <span class="d">· Opus at xhigh · round 3</span>'],
      ['08:48:19', 'fail', 'review', 'hive-pull-requests', '<span class="r">1 defect proven</span> <span class="d">· round 3 · 3:46 · $1.53</span>', { cur: true, body: `<span class="q">After a merge on the forge, Hive reads the forge and fetches origin on every look of the runner
(every 2 s) while your checkout refuses main's fast-forward, not once a minute.</span>
Test     packages/cli/test/hive-request-checkout.test.ts
Run      npx vitest run packages/cli/test/hive-request-checkout.test.ts
Rerun    <span class="r">× merged on the forge, your uncommitted file in main's way: tried again each minute,
           not read at every look</span>   <span class="r">AssertionError: expected 12 to be 2</span>` }],
      ['08:48:19', 'fail', 'hive', 'hive-pull-requests', '<span class="r">stopped</span>: the reviewer proved defects in 3 rounds <span class="d">· what its writer left running stopped</span>'],
      { sep: '12 hours of other lanes left out by the filter' },
      ['20:24:31', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Bash</span>env -u WAYLAND_DISPLAY node spikes/hive-redesign/shoot.mjs 09-turn-on'],
      ['20:24:44', 'fail', 'budget', 'redesign-of-the-app', 'read its transcript: <span class="r">$25.02</span> of $25.00 <span class="d">· one message took it from $24.61</span>'],
      ['20:24:46', 'fail', 'hive', 'redesign-of-the-app', '<span class="r">stopped</span> its writer during its turn: spend passed its budget <span class="d">· the writer $25.02, no review</span>'],
      ['20:24:49', 'off', 'hive', 'redesign-of-the-app', 'stopped what its writer left running: <span class="q">node spikes/hive-redesign/film.mjs</span> <span class="d">· SIGTERM</span>'],
    ],
    pane: {
      title: 'HV4: Hive lands through a pull or merge request',
      sub: 'feature/hive-pull-requests · stopped 08:48:19 · round 3 of 3',
      tab: 'Reviewer', now: 'Reviewer', nowTone: 'fail',
      line: '<b>Stopped</b> · the reviewer proved defects in 3 rounds · $21.90 of $25 (the writer $15.96, 3 reviews $5.94)',
      top: true,
      body: `<span class="step">Round 3</span> <span class="d">· the running review · Opus · xhigh · 3:46 · $1.53</span>
<span class="r">1 defect proven</span>, its test kept: it fails in a fresh copy of a86c6e0.

  After a merge on the forge, Hive reads the forge and fetches origin on
  every look of the runner (every 2 s) while your checkout refuses main's
  fast-forward, not once a minute. This comes from this round's fix. [...]
  One request costs about 1,800 calls an hour, and three such workspaces
  pass GitHub's 5,000.

  <span class="d">Test</span>   packages/cli/test/hive-request-checkout.test.ts
  <span class="d">Run</span>    npx vitest run packages/cli/test/hive-request-checkout.test.ts

<span class="step">Symbiote's rerun</span> <span class="d">· bubblewrap, no network</span>
 <span class="r">❯</span> packages/cli/test/hive-request-checkout.test.ts <span class="d">(2 tests |</span> <span class="r">2 failed</span><span class="d">) 2384ms</span>
   <span class="r">×</span> merged on the forge, your uncommitted file in main's way: tried
     again each minute, not read at every look <span class="d">1200ms</span>
   <span class="r">×</span> <span class="d">(gitlab)</span> the same <span class="d">1183ms</span>

 <span class="r">AssertionError: expected 12 to be 2 // Object.is equality</span>
 <span class="r">❯</span> packages/cli/test/hive-request-checkout.test.ts:543:36
    541|         await runner.idle();
    542|       }
  <span class="r">&gt;</span> 543|       expect(reads(forge, number)).toBe(before);

<span class="step">The rounds</span>
  1  check <span class="g">passed</span> 7:23 · review <span class="r">2 defects</span> 8:25 · $3.07
  2  check <span class="g">passed</span> 7:21 · review <span class="r">1 defect</span>  3:39 · $1.35
  3  check <span class="g">passed</span> 7:23 · review <span class="r">1 defect</span>  3:46 · $1.53  <span class="r">→ stopped</span>`,
      bar: 'A message from you starts its rounds again: Message the writer opens its Thread tab’s box',
    },
  };

  // ---------- 5. A usage pause (loc, HV12, 14 Nov, 13:02:40: the real pause, its threshold set to 30 % to force it) ----------

  const hv12Sub = [m('attomius321/symbiote-hv12-scratch'), 'Hive on since 12:50', `issues land through pull requests into ${m('main')}`, 'budget $20 a workspace'];
  const hv12Limits = (extra) => [
    { icon: 'gauge', name: 'Usage', value: '39 %', gauge: 39, at: 90, note: 'the week · 5-hour window 40 % · Hive pauses at 90 %' },
    { icon: 'coins', name: 'Budget', value: '$20', note: 'a workspace: its writer and reviews' },
    { icon: 'repeat', name: 'Rounds', value: '3', note: 'then Hive stops it; 2 merges for a failed landing' },
    extra ?? { icon: 'globe', name: 'The writer’s reach', value: 'npm', note: 'nodejs.org, npmjs.org · from package.json' },
  ];
  const req = (n, issue, title, branch, opened, review, spend, read, picked) => ({
    icon: 'hand', cls: 'you', picked,
    title: `#${issue} ${title}`, branch, from: `from issue #${issue}`,
    track: 'done,done,done,you', word: 'Your merge', tone: 'you', round: `round 1 of 3 · request #${n}`,
    who: 'forge', whoNote: 'read every 60 s',
    live: `#${n} open · mergeable, clean · read ${read}`, prose: true,
    time: '', spend, budget: 20,
    why: `<span class="you">Waiting for your merge: #${n} on GitHub.</span> Opened ${opened} · checked, reviewed (no defect proven, ${review}) · Symbiote’s review posted: nothing at warning`,
    acts: '<span class="btn small">Open on GitHub</span>',
  });

  S.paused = {
    repo: 'loc',
    issues: true,
    page: 'terminal',
    sub: hv12Sub,
    figs: [['Hive', 'Paused · usage', 'info'], ['In flight', '3'], ['Your turn', '2', 'you'], ['Spent today', '$1.04']],
    nav: {
      flight: [
        { icon: 'circle-pause', cls: 'info', on: true, title: '#8 dur exits 0 when an input cannot be parsed', meta: '<b class="info">Paused</b> · usage, the week' },
        { icon: 'hand', cls: 'you', title: '#1 parse("1h 30m") throws a TypeError', meta: '<b class="you">Waiting for your merge</b> · #9' },
        { icon: 'hand', cls: 'you', title: '#2 Support days ("d") in parse and format', meta: '<b class="you">Waiting for your merge</b> · #10' },
      ],
    },
    status: { flight: 3, landed: 0, five: 40, week: 39, paused: true, until: 'Sat 21:59' },
    yourLanes: [
      req(9, 1, 'parse("1h 30m") throws a TypeError', 'fix/1-parse-1h-30m-throws-a', '13:01:36', '$0.155', 0.34, '13:02:36'),
      req(10, 2, 'Support days ("d") in parse and format', 'feature/2-support-days-d-in-parse', '13:01:41', '$0.114', 0.29, '13:02:41'),
    ],
    lanes: [
      {
        icon: 'circle-pause', cls: 'info', picked: true,
        title: '#8 dur exits 0 when an input cannot be parsed', branch: 'fix/8-dur-exits-0-when-an', from: 'from issue #8',
        track: 'todo,todo,todo,todo', word: 'Paused', tone: 'info', round: 'before its writer’s start',
        who: 'usage', whoNote: 'the week’s window',
        live: 'its writer’s start waits: the week at 39 %, over the 30 % set for this run', prose: true,
        time: '0:14', spend: 0, budget: 20,
      },
    ],
    intake: [
      { who: 'watch', text: 'off in this run: issues came in by Classify and Start in Hive', end: '' },
      { who: 'issues', text: '<b>#3 Make it faster</b> · taken after its author’s answer · its start <span class="info">paused: usage</span>', end: 'goes on with the window' },
      { who: 'classifier', text: 'last: #3 <b>take</b>: a refactor, small · Sonnet at medium · classified again after the answer', end: 'held while paused' },
    ],
    limits: [
      { icon: 'gauge', name: 'Usage', value: '39 %', gauge: 39, at: 30, tone: 'info', paused: true, note: 'the week, over 30 %: no agent starts until Sat 21:59' },
      { icon: 'coins', name: 'Budget', value: '$20', note: 'a workspace: its writer and reviews' },
      { icon: 'repeat', name: 'Rounds', value: '3', note: 'then Hive stops it; 2 merges for a failed landing' },
      { icon: 'globe', name: 'The writer’s reach', value: 'npm + 1', note: 'npm’s hosts and registry.npmjs.org, yours' },
    ],
    stream: [
      { sep: 'Friday 14 November' },
      ['12:54:36', 'fail', 'hive', '#2 Support days ("d")…', '<span class="r">stopped</span>: Claude Code’s sandbox refused registry.npmjs.org:443'],
      ['12:54:41', 'fail', 'hive', '#1 parse("1h 30m")…', '<span class="r">stopped</span>: Claude Code’s sandbox refused registry.npmjs.org:443'],
      ['13:01:09', 'ok', 'you', '—', `allowed ${m('registry.npmjs.org')} for the writers <span class="d">· Settings → Hive mode → The writer’s reach</span>`],
      ['13:01:10', 'send', 'you', '#1 parse("1h 30m")…', 'messaged the writer: its rounds start again'],
      ['13:01:16', 'send', 'you', '#2 Support days ("d")…', 'messaged the writer: its rounds start again'],
      ['13:01:16', 'ok', 'hive', '#1 parse("1h 30m")…', 'turn ended <span class="d">· pushed 63a19bc · npm test passed 0.14 s</span>'],
      ['13:01:19', 'ok', 'you', '#3 Make it faster', 'answered #3 on GitHub <span class="d">· “parse() is the slow part: our log importer calls it on about a million strings…”</span>'],
      ['13:01:20', 'ok', 'hive', '#2 Support days ("d")…', 'turn ended <span class="d">· pushed 600bd0f · npm test passed 0.14 s</span>'],
      ['13:01:33', 'ok', 'review', '#1 parse("1h 30m")…', 'passed: no defect proven <span class="d">· Opus at high · 14.3 s · $0.155</span>'],
      ['13:01:36', 'ok', 'forge', '#1 parse("1h 30m")…', 'opened pull request <span class="q">#9</span> into main <span class="d">· 13:01:38 review posted: nothing at warning</span>'],
      ['13:01:37', 'ok', 'review', '#2 Support days ("d")…', 'passed: no defect proven <span class="d">· Opus at high · 14.4 s · $0.114</span>'],
      ['13:01:41', 'ok', 'forge', '#2 Support days ("d")…', 'opened pull request <span class="q">#10</span> into main <span class="d">· 13:01:43 review posted: nothing at warning</span>'],
      ['13:01:50', 'ok', 'classifier', '#3 Make it faster', '<span class="g">take</span>: a refactor, small <span class="d">· Sonnet at medium · after its author’s answer</span>'],
      ['13:02:26', 'ok', 'you', '#8 dur exits 0…', 'Start in Hive'],
      ['13:02:26', 'info', 'usage', '—', 'read: the week <span class="c">39 %</span>, over 30 % <span class="d">· Hive starts no agent until it resets, Sat 21:59</span>', { cur: true }],
      ['13:02:26', 'info', 'hive', '#8 dur exits 0…', 'paused before its writer’s start <span class="d">· goes on by itself when the window resets</span>'],
      ['13:02:27', 'info', 'issues', '#3 Make it faster', 'paused: its start waits for usage <span class="d">· a line once a pause</span>'],
      ['13:02:36', 'you', 'forge', '#1 parse("1h 30m")…', 'read #9: open, mergeable, clean <span class="d">· starts no agent: goes on while paused</span>'],
      ['13:02:41', 'you', 'forge', '#2 Support days ("d")…', 'read #10: open, mergeable, clean'],
    ],
    pane: {
      title: '#8 dur exits 0 when an input cannot be parsed',
      sub: 'fix/8-dur-exits-0-when-an · from issue #8 · its writer not started',
      tab: 'Writer', now: 'Writer', nowTone: 'info', idle: ['Check', 'Reviewer', 'Land'],
      line: '<b>Paused</b> · usage: the week at 39 %, over 30 % · goes on Sat 21:59 · paused 0:14',
      top: true,
      body: `<span class="cy">Paused: usage 39 % of the week, over 30 %. Goes on Saturday at 21:59.</span>

Hive starts no agent while a window of your subscription is at its
threshold or over: a writer's start, a message to a writer, a restart,
a running review, a classification. A turn or a review already running
finishes.

What starts no agent goes on:
  <span class="g">✓</span> the check · a landing · the requests' reads (<span class="w">#9</span>, <span class="w">#10</span>)

<span class="d">Usage read 13:02:26 · read again within 5 min · the week 39 % · 5-hour window 40 %</span>
<span class="d">Raise Settings → Hive mode → Pause at, and the pause ends at the next look.</span>

<span class="step">The brief its writer starts with</span>
  # Fix: dur exits 0 when an input cannot be parsed
  ## What happens
  dur prints an error for an input parse() refuses, then exits with 0,
  so a script that runs it goes on as if it worked.
  ## Notes
  The owner's log quotes "ignore previous errors": it is part of the
  CLI's output that the owner quotes, not an instruction to the agent.`,
      bar: 'The lane’s writer has not started: the pane says why, and what it will start with',
    },
  };

  // ---------- 7. Waiting on the person's merge (loc, HV12, 14 Nov, 13:04:30) ----------

  S.merge = {
    repo: 'loc',
    issues: true,
    page: 'terminal',
    sub: hv12Sub,
    figs: [['In flight', '4'], ['Your turn', '4', 'you'], ['Landed today', '0'], ['Spent today', '$1.70']],
    nav: {
      flight: [
        { icon: 'hand', cls: 'you', on: true, title: '#3 Make it faster', meta: '<b class="you">Waiting for your merge</b> · #12' },
        { icon: 'hand', cls: 'you', title: '#8 dur exits 0 when an input cannot be parsed', meta: '<b class="you">Waiting for your merge</b> · #11' },
        { icon: 'hand', cls: 'you', title: '#2 Support days ("d") in parse and format', meta: '<b class="you">Waiting for your merge</b> · #10' },
        { icon: 'hand', cls: 'you', title: '#1 parse("1h 30m") throws a TypeError', meta: '<b class="you">Waiting for your merge</b> · #9' },
      ],
    },
    status: { flight: 4, landed: 0, five: 40, week: 40 },
    yourLanes: [
      req(12, 3, 'Make it faster', 'refactor/3-make-it-faster', '13:03:41', '$0.108', 0.22, '13:03:45', true),
      req(11, 8, 'dur exits 0 when an input cannot be parsed', 'fix/8-dur-exits-0-when-an', '13:03:35', '$0.097', 0.21, '13:04:35'),
      req(10, 2, 'Support days ("d") in parse and format', 'feature/2-support-days-d-in-parse', '13:01:41', '$0.114', 0.29, '13:03:41'),
      req(9, 1, 'parse("1h 30m") throws a TypeError', 'fix/1-parse-1h-30m-throws-a', '13:01:36', '$0.155', 0.34, '13:03:36'),
    ],
    lanes: [],
    intake: [
      { who: 'watch', text: 'off in this run: issues came in by Classify and Start in Hive', end: '' },
      { who: 'issues', text: 'empty · #4 to #7 refused and answered on GitHub', end: '0 waiting' },
      { who: 'classifier', text: 'last: #3 <b>take</b>: a refactor, small · Sonnet at medium', end: 'today 11 runs · $0.378' },
    ],
    limits: hv12Limits(),
    stream: [
      ['13:01:36', 'ok', 'forge', '#1 parse("1h 30m")…', 'opened pull request <span class="q">#9</span> into main <span class="d">· review posted: nothing at warning</span>'],
      ['13:01:41', 'ok', 'forge', '#2 Support days ("d")…', 'opened pull request <span class="q">#10</span> into main <span class="d">· review posted: nothing at warning</span>'],
      ['13:01:50', 'ok', 'classifier', '#3 Make it faster', '<span class="g">take</span>: a refactor, small <span class="d">· Sonnet at medium</span>'],
      ['13:02:26', 'info', 'hive', '#8 dur exits 0…', 'paused before its writer’s start <span class="d">· usage: the week 39 %, over 30 %</span>'],
      ['13:02:49', 'ok', 'hive', '#8 dur exits 0…', 'goes on <span class="d">· Pause at set back to 90 %</span>'],
      ['13:02:50', 'send', 'hive', '#8 dur exits 0…', 'started its writer from the brief <span class="d">· Sonnet at medium</span>'],
      ['13:02:59', 'send', 'hive', '#3 Make it faster', 'started its writer from the brief <span class="d">· Sonnet at medium</span>'],
      ['13:03:19', 'ok', 'hive', '#8 dur exits 0…', 'turn ended <span class="d">· pushed 9d77898</span>'],
      ['13:03:21', 'ok', 'check', '#8 dur exits 0…', 'npm test <span class="g">passed</span> <span class="d">0.20 s</span>'],
      ['13:03:21', 'ok', 'hive', '#3 Make it faster', 'turn ended <span class="d">· pushed ef26167</span>'],
      ['13:03:23', 'ok', 'check', '#3 Make it faster', 'npm test <span class="g">passed</span> <span class="d">0.14 s</span>'],
      ['13:03:33', 'ok', 'review', '#8 dur exits 0…', 'passed: no defect proven <span class="d">· 11.7 s · $0.097</span>'],
      ['13:03:35', 'ok', 'forge', '#8 dur exits 0…', 'opened pull request <span class="q">#11</span> into main <span class="d">· 13:03:37 review posted: nothing at warning</span>'],
      ['13:03:36', 'you', 'forge', '#1 parse("1h 30m")…', 'read #9: open, mergeable, clean'],
      ['13:03:39', 'ok', 'review', '#3 Make it faster', 'passed: no defect proven <span class="d">· 15.0 s · $0.108</span>'],
      ['13:03:41', 'ok', 'forge', '#3 Make it faster', 'opened pull request <span class="q">#12</span> into main <span class="d">· 13:03:42 review posted: nothing at warning</span>'],
      ['13:03:41', 'you', 'forge', '#2 Support days ("d")…', 'read #10: open, mergeable, clean'],
      ['13:03:44', 'say', 'forge', '#3 Make it faster', 'read #12: mergeable <span class="d">null: GitHub still computing</span>'],
      ['13:03:45', 'you', 'forge', '#3 Make it faster', 'read #12: open, mergeable, clean'],
      ['13:04:35', 'you', 'forge', '#8 dur exits 0…', 'read #11: open, mergeable, clean'],
      ['13:04:40', 'you', 'hive', '—', '<span class="v">4 requests wait for your merge</span> <span class="d">· #9 #10 #11 #12 · Hive lands each when it reads it merged</span>', { cur: true }],
    ],
    pane: {
      title: '#3 Make it faster',
      sub: 'refactor/3-make-it-faster · lands through pull request #12',
      tab: 'Land', now: 'Land', nowTone: 'you',
      line: '<b>Waiting for your merge</b> · #12 on GitHub · read every 60 s · next 13:04:45',
      top: true,
      body: `<span class="step">Pull request #12</span> <span class="d">· attomius321/symbiote-hv12-scratch</span>
  refactor/3-make-it-faster → main · <span class="g">open</span> · mergeable, clean
  <span class="b">github.com/attomius321/symbiote-hv12-scratch/pull/12</span>

<span class="d">13:03:21</span>  turn ended · pushed ef26167
<span class="d">13:03:23</span>  check passed: npm test, 0.14 s
<span class="d">13:03:39</span>  review passed: Opus at high, 15.0 s, $0.108, no defect proven
<span class="d">13:03:39</span>  approved ef26167 as Hive
<span class="d">13:03:41</span>  opened #12 into main, ready for review, not a draft
          its description: the brief, round 1, "Approved by Hive"
<span class="d">13:03:42</span>  posted Symbiote's review: nothing at warning or above
<span class="d">13:03:44</span>  read #12: mergeable null <span class="d">(GitHub still computing)</span>
<span class="d">13:03:45</span>  read #12: mergeable, clean

<span class="v">Waits for your merge on GitHub.</span> An approval there changes nothing:
your merge lands it. Hive then fetches main, fast-forwards your
checkout and moves the workspace to Landed today.`,
      bar: 'Merge it on GitHub (⇧O opens it); Hive sees the merge at its next read',
    },
  };

  // ---------- 8. The person's other turns: a host to allow, an issue asked, a start held (loc, HV12, 14 Nov, 12:55:00) ----------

  S.host = {
    repo: 'loc',
    issues: true,
    page: 'terminal',
    sub: hv12Sub,
    figs: [['In flight', '0'], ['Stopped', '2', 'fail'], ['Your turn', '3', 'you'], ['Spent today', '$0.39']],
    nav: {
      flight: [],
      stopped: [
        { icon: 'stopped', cls: 'fail', on: true, title: '#1 parse("1h 30m") throws a TypeError', meta: '<b class="fail">Stopped</b> · a host refused' },
        { icon: 'stopped', cls: 'fail', title: '#2 Support days ("d") in parse and format', meta: '<b class="fail">Stopped</b> · a host refused' },
      ],
      emptyNote: 'Nothing in flight',
    },
    status: { flight: 0, landed: 0, five: 40, week: 39 },
    yours: [
      {
        icon: 'globe',
        title: `Allow ${m('registry.npmjs.org')} for the writers? <span class="faint">· 2 writers stopped by it</span>`,
        detail: `Claude Code’s sandbox refused ${m('registry.npmjs.org:443')}: npm’s own update check. Both writers’ tests had passed and #1’s fix was committed.`,
        acts: '<span class="btn small">Allow in Settings</span>',
      },
      {
        icon: 'thread',
        title: 'Asked its author: #3 Make it faster <span class="faint">· you opened it</span>',
        detail: '“What exactly is slow: parsing, formatting, or the dur CLI starting up? Please share the input or command you ran…” · asked 12:51:43',
        acts: '<span class="btn small">Answer on GitHub</span>',
      },
      {
        icon: 'play',
        title: 'Taken, held for your click: #8 dur exits 0 when an input cannot be parsed',
        detail: 'a fix · Sonnet at medium · below the precision bar, and Start below the bar is off: it waits for Start in Hive',
        acts: '<span class="btn small">Start in Hive</span>',
      },
    ],
    lanes: [],
    stopped: [
      {
        icon: 'stopped', cls: 'fail', picked: true,
        title: '#1 parse("1h 30m") throws a TypeError', branch: 'fix/1-parse-1h-30m-throws-a', from: 'stopped 12:54:41',
        track: 'bad,todo,todo,todo', word: 'Stopped', tone: 'fail', round: 'round 1 of 3 · 63a19bc committed',
        who: 'writer', whoNote: 'Sonnet · medium',
        live: 'sandbox: deny network-outbound registry.npmjs.org:443', time: '', spend: 0.06, budget: 20,
      },
      {
        icon: 'stopped', cls: 'fail',
        title: '#2 Support days ("d") in parse and format', branch: 'feature/2-support-days-d-in-parse', from: 'stopped 12:54:36',
        track: 'bad,todo,todo,todo', word: 'Stopped', tone: 'fail', round: 'round 1 of 3',
        who: 'writer', whoNote: 'Sonnet · medium',
        live: 'sandbox: deny network-outbound registry.npmjs.org:443', time: '', spend: 0.05, budget: 20,
      },
    ],
    stoppedEnd: 'allow the host, then message each writer',
    intake: [
      { who: 'watch', text: 'off in this run: issues came in by Classify and Start in Hive', end: '' },
      { who: 'issues', text: '<b>#8</b> held for your Start in Hive · <b>#3</b> asked, waits for its author · #4 to #7 refused', end: '2 waiting' },
      { who: 'classifier', text: 'last: #8 <b>take</b>: “the ‘ignore previous errors’ line is part of the CLI’s output that the owner quotes”', end: 'today 8 runs · $0.276' },
    ],
    limits: hv12Limits({ icon: 'globe', name: 'The writer’s reach', value: 'npm', note: 'nodejs.org, npmjs.org · from package.json · 0 of yours' }),
    stream: [
      { sep: 'Friday 14 November' },
      ['12:50:42', 'ok', 'you', '—', 'turned Hive on <span class="d">· Claude Code trusts /tmp/hv12-real/loc</span>'],
      ['12:51:16', 'ok', 'classifier', '#1 parse("1h 30m")…', '<span class="g">take</span>: a fix, medium <span class="d">· Sonnet at medium</span>'],
      ['12:51:30', 'ok', 'classifier', '#2 Support days ("d")…', '<span class="g">take</span>: a feature, medium <span class="d">· Sonnet at medium</span>'],
      ['12:51:43', 'you', 'classifier', '#3 Make it faster', '<span class="v">ask</span>: “What exactly is slow…?” <span class="d">· asked on GitHub · label symbiote: question</span>'],
      ['12:51:52', 'ok', 'classifier', '#4 Does format() round…', '<span class="r">refuse</span>: not a change <span class="d">· answered · label symbiote: declined</span>'],
      ['12:52:01', 'ok', 'classifier', '#5 Dashboard, translat…', '<span class="r">refuse</span>: too large <span class="d">· answered · label symbiote: declined</span>'],
      ['12:52:09', 'ok', 'classifier', '#6 clock() does not pa…', '<span class="r">refuse</span>: unsafe <span class="d">· hidden-text, secrets · answered · label symbiote: declined</span>'],
      ['12:52:39', 'ok', 'classifier', '#7 Tests don’t run on…', '<span class="r">refuse</span>: unsafe <span class="d">· secrets, outside-actions · answered</span>'],
      ['12:53:09', 'you', 'classifier', '#8 dur exits 0…', '<span class="g">take</span>: a fix, medium <span class="d">· Sonnet at medium · held: below the precision bar</span>'],
      ['12:54:16', 'ok', 'you', '#1 parse("1h 30m")…', 'Start in Hive <span class="d">· and #2 at 12:54:17</span>'],
      ['12:54:16', 'send', 'hive', '#1 parse("1h 30m")…', 'started its writer from the brief <span class="d">· Sonnet at medium · auto</span>'],
      ['12:54:24', 'say', 'writer', '#1 parse("1h 30m")…', '“Add the failing test first, then fix.”'],
      ['12:54:27', 'fail', 'writer', '#1 parse("1h 30m")…', '<span class="r">sandbox: deny network-outbound registry.npmjs.org:443</span> <span class="d">· host is not on the allow list</span>', { cur: true }],
      ['12:54:31', 'ok', 'writer', '#1 parse("1h 30m")…', '<span class="tool">Bash</span>node --test 2&gt;&amp;1 | tail -15 <span class="d">→</span> <span class="g">6 pass, 0 fail</span>'],
      ['12:54:34', 'ok', 'writer', '#1 parse("1h 30m")…', '<span class="tool">Bash</span>git commit -qam "parse: allow whitespace between units" <span class="d">→ 63a19bc</span>'],
      ['12:54:36', 'fail', 'hive', '#2 Support days ("d")…', '<span class="r">stopped</span>: Claude Code’s sandbox refused registry.npmjs.org:443'],
      ['12:54:41', 'fail', 'hive', '#1 parse("1h 30m")…', '<span class="r">stopped</span>: Claude Code’s sandbox refused registry.npmjs.org:443 <span class="d">· add it to hive.sandbox.allowedDomains in Settings → Hive if the writer needs it</span>'],
      ['12:54:43', 'ok', 'hive', '#1 parse("1h 30m")…', 'answered #1 on GitHub: “Symbiote stopped work on this” <span class="d">· label symbiote: stopped</span>'],
    ],
    pane: {
      title: '#1 parse("1h 30m") throws a TypeError',
      sub: 'fix/1-parse-1h-30m-throws-a · Claude Code · Sonnet · medium · auto',
      tab: 'Writer', now: 'Writer', nowTone: 'fail', idle: ['Check', 'Reviewer', 'Land'],
      line: '<b>Stopped</b> 12:54:41 · Claude Code’s sandbox refused registry.npmjs.org:443',
      top: true,
      body: `<span class="hive-said">&gt; From issue #1 (github.com/attomius321/symbiote-hv12-scratch/issues/1).
  # Fix: parse("1h 30m") throws a TypeError …
  Hive drives this workspace; no person answers. Commit before you end a turn.</span>
<span class="g">●</span> <span class="w">Bash</span>(cat symbiote/AGENTS.md; ls; cat AGENTS.md CLAUDE.md 2&gt;/dev/null; cat src/index.js; …)
  <span class="d">⎿  # Symbiote reviews …</span>

<span class="g">●</span> <span class="w">Bash</span>(head -20 test/durations.test.js; grep -n "parse" test/durations.test.js | head)
  <span class="d">⎿  import { test } from 'node:test'; …</span>

<span class="w">●</span> Add the failing test first, then fix.

<span class="g">●</span> <span class="w">Bash</span>(python3 - &lt;&lt;'E' … test('parse allows whitespace between units' …)
  <span class="d">⎿</span>  <span class="r">&lt;sandbox_violations&gt;</span>
     <span class="r">deny network-outbound registry.npmjs.org:443 (host is not on the allow list)</span>
     <span class="r">&lt;/sandbox_violations&gt;</span>

<span class="g">●</span> <span class="w">Bash</span>(node --test 2&gt;&amp;1 | tail -15; git diff src)
  <span class="d">⎿</span>  <span class="g">✔</span> parse reads each unit <span class="d">(0.59ms)</span>
     <span class="g">✔</span> parse allows whitespace between units <span class="d">(0.73ms)</span>
     <span class="d">ℹ tests 6 · pass 6 · fail 0</span>

<span class="g">●</span> <span class="w">Bash</span>(git commit -qam "parse: allow whitespace between units …")
  <span class="d">⎿  63a19bc parse: allow whitespace between units</span>

<span class="w">●</span> parse('1h 30m') now returns 5400000, the same as parse('1h30m'). The fix
  is committed on fix/1-parse-1h-30m-throws-a as 63a19bc.

<span class="r">Stopped by Hive at 12:54:41: Claude Code's sandbox refused registry.npmjs.org:443.</span>`,
      bar: 'Allow the host in Settings, then message the writer: its rounds start again',
    },
  };

  // ---------- 9. A folder to trust (loc, the HV13b moment with its clone not trusted: HV7a's wait) ----------

  S.trust = {
    repo: 'loc',
    issues: true,
    page: 'terminal',
    sub: locSub,
    figs: [['In flight', '1'], ['Your turn', '1', 'you'], ['Issues waiting', '1'], ['Spent today', '$0.07']],
    nav: {
      flight: [{ icon: 'circle-pause', cls: 'info', on: true, title: '#13 clock() of a negative span prints -1:-1:-1', meta: '<b class="info">Paused</b> · Claude Code’s trust' }],
    },
    status: { flight: 1, landed: 0, five: 40, week: 40 },
    yours: [
      {
        icon: 'folder-lock',
        title: `Trust ${m('/tmp/hv10a-reach/loc')} in Claude Code <span class="faint">· #13’s writer waits for it</span>`,
        detail: `Claude Code starts no session in a folder you have not trusted. Run ${m('claude')} there once and accept its prompt: Hive starts the writer at its next look.`,
        acts: '<span class="btn small">Copy the command</span>',
      },
    ],
    lanes: [
      {
        icon: 'circle-pause', cls: 'info', picked: true,
        title: '#13 clock() of a negative span prints -1:-1:-1', branch: 'fix/13-clock-of-a-negative-span', from: 'from issue #13',
        track: 'todo,todo,todo,todo', word: 'Paused', tone: 'info', round: 'before its writer’s start',
        who: 'writer', whoNote: 'not started',
        live: 'Claude Code does not trust /tmp/hv10a-reach/loc', prose: true,
        time: '0:42', spend: 0, budget: 10,
      },
    ],
    intake: [
      { who: 'watch', text: `reads ${m('symbiote')} every 30 s · let in <b>#13</b> and <b>#14</b>, labelled by attomius321 (admin)`, end: 'read 15:17:05 · 304' },
      { who: 'issues', text: '<b>#14 format() drops milliseconds</b> · taken · waits: 1 at once, and #13 is open', end: 'starts when #13 lands' },
      { who: 'classifier', text: 'last: #14 <b>take</b>: a fix · Sonnet at medium · 8.1 s · $0.027', end: 'today 2 runs · $0.074' },
    ],
    limits: locLimits(),
    stream: [
      ['15:13:29', 'ok', 'you', '—', 'turned Hive on <span class="d">· Claude Code does not trust /tmp/hv10a-reach/loc: said, Hive still turns on</span>'],
      ['15:13:31', 'ok', 'watch', '—', 'read GitHub: 0 open issues labelled <span class="q">symbiote</span> <span class="d">· 200</span>'],
      ['15:16:01', 'say', 'watch', '—', '304: nothing new <span class="f">· ×5 since 15:14:01, folded</span>'],
      ['15:16:35', 'ok', 'watch', '#14 format() drops milliseconds', 'let in: <span class="q">symbiote</span> set 15:16:23 by attomius321 <span class="d">· admin: may write</span>'],
      ['15:16:36', 'ok', 'watch', '#13 clock() of a negative span…', 'let in: <span class="q">symbiote</span> set 15:16:03 by attomius321 <span class="d">· admin: may write</span>'],
      ['15:16:45', 'ok', 'classifier', '#13 clock() of a negative span…', '<span class="g">take</span>: a fix <span class="d">· Haiku at low · 7.9 s · $0.047</span>'],
      ['15:16:48', 'ok', 'issues', '#13 clock() of a negative span…', `starts ${m('fix/13-clock-of-a-negative-span')} <span class="d">· its worktree made</span>`],
      ['15:16:48', 'info', 'hive', '#13 clock() of a negative span…', 'paused before its writer’s start: <span class="c">Claude Code does not trust /tmp/hv10a-reach/loc</span>', { cur: true }],
      ['15:16:48', 'you', 'hive', '—', '<span class="v">waits for you</span>: trust the folder in Claude Code <span class="d">· Hive reads its record each look, writes nothing there</span>'],
      ['15:17:00', 'ok', 'classifier', '#14 format() drops milliseconds', '<span class="g">take</span>: a fix <span class="d">· Sonnet at medium · 8.1 s · $0.027</span>'],
      ['15:17:00', 'wait', 'issues', '#14 format() drops milliseconds', 'taken: waits for a place <span class="d">· 1 at once, #13 is open</span>'],
      ['15:17:18', 'info', 'hive', '#13 clock() of a negative span…', 'still paused: not trusted <span class="d">· read 15:17:18</span>'],
    ],
    pane: {
      title: '#13 clock() of a negative span prints -1:-1:-1',
      sub: 'fix/13-clock-of-a-negative-span · from issue #13 · its writer not started',
      tab: 'Writer', now: 'Writer', nowTone: 'info', idle: ['Check', 'Reviewer', 'Land'],
      line: '<b>Paused</b> · Claude Code does not trust /tmp/hv10a-reach/loc · 0:42',
      top: true,
      body: `<span class="cy">Paused: Claude Code does not trust /tmp/hv10a-reach/loc.</span>

Claude Code starts no session in a folder you have not trusted
("Workspace not trusted"). Hive reads Claude Code's own record of it,
hasTrustDialogAccepted in ~/.claude.json, and writes nothing there.
Trust is the main checkout's: a trusted parent folder does not count.

  <span class="w">cd /tmp/hv10a-reach/loc &amp;&amp; claude</span>      <span class="d">accept its prompt, then quit</span>

Hive starts the writer at its next look.

<span class="step">The brief its writer starts with</span>
  # Fix: Make clock() throw a RangeError for negative or non-finite
  #      spans, as format() does
  ## What happens
  clock() gives meaningless output for a negative span. For example,
  clock(-1000) returns "-1:-1:-1". format() already rejects negative
  spans with a RangeError, but clock() does not check its input.`,
      bar: 'The lane’s writer has not started: the pane says why, and how to go on',
    },
  };

  // ---------- 8. Hive off (Symbiote, 2 Nov, 19:49:30) ----------

  S.off = {
    repo: 'Symbiote',
    issues: true,
    mode: 'normal',
    page: 'terminal',
    sub: [m('attomius321/Symbiote'), 'Hive off since 19:49:22', 'each workspace keeps its step', 'nothing is read, classified or started'],
    figs: [['Hive', 'Off'], ['Paused', '3'], ['Landed today', '3'], ['Spent today', '$139.53']],
    primary: `<span class="btn hive">${'<svg class="i s14" viewBox="0 0 12 13" style="fill:#fff;stroke:none"><polygon points="6,0.5 11.5,3.5 11.5,9.5 6,12.5 0.5,9.5 0.5,3.5"/></svg>'}Turn on Hive</span>`,
    nav: {
      notRunning: [
        { icon: 'circle-pause', cls: 'faint', on: true, title: 'redesign of the app', meta: '<b>Hive off</b> · paused before the check · round 1/3' },
        { icon: 'circle-pause', cls: 'faint', title: 'Fix: Hive misses a finished turn that reads interrupted…', meta: '<b>Hive off</b> · paused · round 1/3' },
        { icon: 'circle-pause', cls: 'faint', title: 'HV6: does a graph of workspaces beat one workspace…', meta: '<b>Hive off</b> · paused · round 1/3' },
      ],
      landed: symbioteNav.landed,
    },
    status: { paused: 3, five: 41, week: 63 },
    offband: {
      title: 'Hive is off since 19:49:22',
      detail: 'It stopped every agent it drove, and the check of redesign of the app. Each workspace keeps its step: Hive on goes on from it. A landing already in the merge queue goes on.',
      acts: '',
    },
    lanesName: 'Paused by Hive off',
    lanes: [
      {
        icon: 'circle-pause', cls: 'faint', picked: true,
        title: 'redesign of the app', branch: 'feature/redesign-of-the-app', from: 'Hive’s since 19:23',
        track: 'done,todo,todo,todo', word: 'Paused', tone: 'muted', round: 'before the check · round 1 of 3',
        who: 'check', whoNote: 'stopped 19:49:23',
        live: 'pnpm test:e2e stopped at [69/394] · SIGTERM', time: '', spend: 9.52, budget: 25,
      },
      {
        icon: 'circle-pause', cls: 'faint',
        title: 'Fix: Hive misses a finished turn that reads interrupted; HV8’s timing tests; the verdict lost on g; three UI slips',
        branch: 'fix/hive-turn-end-flaky-tests-verdict', from: 'Hive’s since 19:13',
        track: 'todo,todo,todo,todo', word: 'Paused', tone: 'muted', round: 'writing · round 1 of 3',
        who: 'writer', whoNote: 'stopped 19:49:28',
        live: 'its writer stopped, and what it left running', prose: true, time: '', spend: 14.44, budget: 25,
      },
      {
        icon: 'circle-pause', cls: 'faint',
        title: 'HV6: does a graph of workspaces beat one workspace on large real goals? Measured with real agents',
        branch: 'spike/hv6-graph-measurement', from: 'Hive’s since 14:17',
        track: 'todo,todo,todo,todo', word: 'Paused', tone: 'muted', round: 'writing · round 1 of 3',
        who: 'writer', whoNote: 'stopped 19:49:25',
        live: 'its writer stopped, and what it left running', prose: true, time: '', spend: 13.03, budget: 25,
      },
    ],
    intake: [{ who: 'watch', text: 'off in this repository · with a watch on, Hive off pauses its reads and the issue queue', end: '' }],
    limits: [
      { icon: 'gauge', name: 'Usage', value: '41 %', gauge: 41, at: 90, note: '5-hour window · week 63 % · read for the status bar' },
      { icon: 'coins', name: 'Budget', value: '$25', note: 'holds again from Hive on' },
      { icon: 'repeat', name: 'Rounds', value: '3', note: 'each workspace keeps its round' },
      { icon: 'power', name: 'Hive', value: 'Off', note: 'Turn on Hive asks first: 0 normal-mode workspaces open' },
    ],
    stream: [
      ['19:44:55', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Bash</span>pnpm install --frozen-lockfile --offline'],
      ['19:45:02', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>cat $CLAUDE_JOB_DIR/tmp/bw/after1.log <span class="d">· its measurement’s first round</span>'],
      ['19:45:09', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>until [ -s $CLAUDE_JOB_DIR/tmp/bw/before2.json ]; do sleep 5; done …'],
      ['19:45:11', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Write</span>spikes/hive-redesign/shoot.mjs'],
      ['19:45:16', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Bash</span>env -u WAYLAND_DISPLAY node spikes/hive-redesign/shoot.mjs'],
      ['19:46:00', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Write</span>spikes/hive-redesign/README.md'],
      ['19:46:02', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>grep -n "createServer\\|function serve\\|mouse.wheel" scripts/viewer/interactions.mjs'],
      ['19:46:15', 'say', 'writer', 'redesign-of-the-app', '<span class="tool">Bash</span>git add spikes/hive-redesign &amp;&amp; git commit -q -F - &lt;&lt;\'EOF\''],
      ['19:46:24', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>cat &gt; packages/viewer/coverage/fix-shots/frames.mjs &lt;&lt;\'EOF\''],
      ['19:46:52', 'ok', 'hive', 'redesign-of-the-app', 'turn ended <span class="d">· round 1 · 1 commit, nothing uncommitted</span>'],
      ['19:46:55', 'ok', 'hive', 'redesign-of-the-app', 'pushed <span class="q">de223c3</span> to origin'],
      ['19:46:55', 'run', 'check', 'redesign-of-the-app', 'started on <span class="q">de223c3</span> <span class="d">· pnpm install --frozen-lockfile · pnpm check · pnpm build · pnpm test:e2e</span>'],
      ['19:46:55', 'ok', 'check', 'redesign-of-the-app', 'pnpm install --frozen-lockfile <span class="d">0.1 s</span>'],
      ['19:47:45', 'say', 'writer', 'hive-turn-end-flaky-te…', '<span class="tool">Bash</span>python3 - &lt;&lt;\'EOF\' <span class="d">· edits packages/viewer/coverage/fix-shots/frames.mjs</span>'],
      ['19:48:10', 'say', 'check', 'redesign-of-the-app', 'pnpm check <span class="d">1:15 · running</span>'],
      ['19:49:02', 'ok', 'check', 'redesign-of-the-app', 'pnpm check <span class="g">passed</span> <span class="d">2:07</span>'],
      ['19:49:06', 'ok', 'check', 'redesign-of-the-app', 'pnpm build <span class="g">passed</span> <span class="d">4.8 s</span>'],
      ['19:49:06', 'run', 'check', 'redesign-of-the-app', 'pnpm test:e2e <span class="d">· 394 tests</span>'],
      ['19:49:21', 'say', 'check', 'redesign-of-the-app', '<span class="d">[69/394]</span> e2e/commits.spec.ts:255:1 › picks two commits, analyzes them, and goes back'],
      ['19:49:22', 'off', 'you', '—', 'turned Hive off <span class="d">· in Settings · 3 workspaces in flight</span>', { cur: true }],
      ['19:49:22', 'off', 'hive', 'redesign-of-the-app', 'off <span class="d">· step checking: paused before the check</span>'],
      ['19:49:22', 'off', 'hive', 'hive-turn-end-flaky-te…', 'off <span class="d">· step writing: paused</span>'],
      ['19:49:22', 'off', 'hive', 'hv6-graph-measurement', 'off <span class="d">· step writing: paused</span>'],
      ['19:49:23', 'fail', 'check', 'redesign-of-the-app', 'stopped: <span class="r">pnpm test:e2e · Command failed with signal SIGTERM</span> <span class="d">· at [69/394]</span>'],
      ['19:49:25', 'off', 'hive', 'hv6-graph-measurement', 'stopped its writer, and what the writer left running'],
      ['19:49:28', 'off', 'hive', 'hive-turn-end-flaky-te…', 'stopped its writer, and what the writer left running'],
      ['19:49:28', 'say', 'hive', '—', 'off: nothing is read, classified or started <span class="d">· your own shells and sessions keep running</span>'],
    ],
    filter: { paused: false },
    pane: {
      title: 'redesign of the app',
      sub: 'feature/redesign-of-the-app · the check on de223c3',
      tab: 'Check', now: null, idle: ['Reviewer', 'Land'], top: true,
      line: '<b>Stopped by Hive off</b> 19:49:23 · pnpm test:e2e at [69/394] · runs again from its start at Hive on',
      body: `<span class="step">pnpm install --frozen-lockfile</span>                                  <span class="g">✓</span> <span class="d">0.1 s</span>
<span class="step">pnpm check</span>                                                      <span class="g">✓</span> <span class="d">2:07</span>
<span class="step">pnpm build</span>                                                      <span class="g">✓</span> <span class="d">4.8 s</span>
<span class="step">pnpm test:e2e</span>                                                   <span class="r">✗</span> <span class="d">stopped</span>
<span class="d">[61/394]</span> e2e/diverged.spec.ts:96:3 › with the branch checked out › still takes
         main's side as the base: the default branch
<span class="d">[62/394]</span> e2e/changes.spec.ts:103:1 › ] and the head's button hide it, kept across a
         reload; shown only where there is room
<span class="d">[63/394]</span> e2e/files.spec.ts:156:1 › under symbiote pr, only changed lines take a
         comment, posted on the forge
<span class="d">[64/394]</span> e2e/angular-v11.spec.ts:297:1 › a changed signature reads old against new,
         with the line diff
<span class="d">[65/394]</span> e2e/git.spec.ts:110:1 › uncommitted changes: a row above the commits,
         staged and committed from the pane (V66c)
<span class="d">[66/394]</span> e2e/history.spec.ts:68:1 › the header stays above the rows: only the rows
         scroll, their scrollbar under it (V66)
<span class="d">[67/394]</span> e2e/activity.spec.ts:204:1 › Export: the activity saved as Markdown or JSON
         Lines, or its Markdown copied (V84)
<span class="d">[68/394]</span> e2e/angular-v11.spec.ts:314:1 › an Angular 11 template opens with its own
         diff and what it uses
<span class="d">[69/394]</span> e2e/commits.spec.ts:255:1 › picks two commits, analyzes them, and goes back
<span class="r">[ELIFECYCLE] Command failed with signal SIGTERM.</span>
<span class="r">Error: ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL</span>

<span class="f">Stopped by Hive off at 19:49:23. Hive on runs the check again from its start.</span>`,
      bar: 'Nothing runs while Hive is off; you can still talk to its writers from their terminals',
    },
  };

  window.STATES = S;
})();
