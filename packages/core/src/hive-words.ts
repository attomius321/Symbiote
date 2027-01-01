// Hive's words (V112a, decision 1147): what each thing Hive, the issue queue and the merge queue
// record says, in one set. The Overview's feed (V91) reads Hive's events in them, and Live's wires
// (V112) are made of them on the server. The viewer imports this module at runtime through
// `@symbiote/core/hive-words`, its one runtime import from core: so it imports nothing, not even a
// type, and a browser bundle takes it alone (`packages/core/test/hive-words.test.ts` refuses one).

/** Violet the person's turn, amber the agent's, green done, red failed, cyan paused (V88). */
export type HiveTone = 'you' | 'run' | 'ok' | 'fail' | 'info' | 'idle';

/** The Overview's feed's icons (V91), and those Live's wires add (V112a). */
export type HiveIcon =
  | 'question'
  | 'permission'
  | 'plan'
  | 'review'
  | 'answered'
  | 'start'
  | 'merge'
  | 'check'
  | 'bug'
  | 'stopped'
  | 'pause'
  | 'request'
  | 'run'
  | 'tag'
  | 'classify'
  | 'queued'
  | 'spend'
  | 'push'
  | 'send'
  | 'trust'
  | 'sandbox'
  | 'held';

/**
 * A thing said: its icon, its tone and its words. `detail` is what a wire adds after the words
 * (a commit, a stop's kind); the feed has its own line under them.
 */
export interface HiveWords {
  icon: HiveIcon;
  tone: HiveTone;
  what: string;
  detail?: string;
}

type Data = Record<string, unknown>;

const text = (data: Data, key: string) =>
  typeof data[key] === 'string' && data[key] !== '' ? data[key] : undefined;
const number = (data: Data, key: string) =>
  typeof data[key] === 'number' && Number.isFinite(data[key]) ? data[key] : undefined;
const short = (sha: unknown) => (typeof sha === 'string' && sha ? sha.slice(0, 7) : undefined);
const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;
/** Dollars as the Overview writes them: two decimals. */
export const dollars = (n: number) => `$${n.toFixed(2)}`;
/** 1st, 2nd, 3rd, 4th… 11th, 12th, 13th, 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  const last = n % 10;
  const end =
    tens >= 11 && tens <= 13
      ? 'th'
      : last === 1
        ? 'st'
        : last === 2
          ? 'nd'
          : last === 3
            ? 'rd'
            : 'th';
  return `${n}${end}`;
}

/** What Hive asks of a writer by each of its messages (`hive.*`), `into` the branch it lands in. */
export function hiveMessageWords(key: string, into = 'its branch'): string {
  switch (key) {
    case 'hive.check':
      return "Sent the check's failure";
    case 'hive.review':
      return "Sent the review's defects";
    case 'hive.commit':
      return 'Asked to commit';
    case 'hive.resume':
      return 'Asked to go on';
    case 'hive.land':
      return `Asked to merge ${into} in`;
    case 'hive.plan':
      return 'Approved its plan';
    case 'hive.decide':
      return 'Told to decide: no one answers';
    default:
      return 'Sent a message';
  }
}

/**
 * Why Hive stopped a workspace, by its `stuck` event's kind (HV11, decision 1072); `rounds` its
 * round cap. Never the note: it may hold Claude Code's own error text.
 */
export function stopDetail(data: Data, rounds?: number): string | undefined {
  switch (text(data, 'stop')) {
    case 'budget': {
      const spent = number(data, 'spent');
      const budget = number(data, 'budget');
      return spent !== undefined && budget !== undefined
        ? `${dollars(spent)} of ${dollars(budget)}`
        : 'its budget reached';
    }
    case 'rounds':
      return rounds ? `${rounds} of ${rounds} rounds` : 'its rounds used';
    case 'sandbox':
      return 'a host refused';
    case 'asked':
      return 'it kept asking';
    case 'failed':
      return 'its writer failed';
    case 'request-closed':
      return 'its request was closed';
    case 'landing':
      return 'its landing failed';
    case 'unseen':
      return 'its message was not seen';
    case 'check':
      return 'its check fails with nothing changed';
    default:
      return undefined;
  }
}

/** A pause's words, by its reason (HV5, HV7a). */
export function pauseWords(reason: unknown): HiveWords {
  if (reason === 'trust') {
    return { icon: 'trust', tone: 'you', what: 'Start held: folder not trusted' };
  }
  if (reason === 'unknown') return { icon: 'pause', tone: 'info', what: 'Paused: usage not known' };
  // Decisions 1365, 1405.
  if (reason === 'check') {
    return { icon: 'pause', tone: 'info', what: 'Paused: its check failed, and runs again' };
  }
  return { icon: 'pause', tone: 'info', what: 'Paused for usage' };
}

/**
 * One of Hive's events (`hive/<branch>.jsonl`) in words; null for those Hive writes for its own
 * bookkeeping: a step's mark, a message's delivery, Hive off and on, what it stopped or killed.
 */
export function hiveWords(kind: string, data: Data = {}): HiveWords | null {
  switch (kind) {
    case 'started':
      return { icon: 'start', tone: 'idle', what: 'Started from its brief' };
    case 'writer-started':
      return { icon: 'run', tone: 'run', what: 'Started its writer' };
    case 'message': {
      const key = text(data, 'key') ?? '';
      return {
        icon: 'send',
        tone: key === 'hive.land' ? 'fail' : 'run',
        what: hiveMessageWords(key, text(data, 'into')),
      };
    }
    case 'send-failed':
      return { icon: 'send', tone: 'fail', what: 'Message not delivered' };
    case 'turn-ended':
      return { icon: 'answered', tone: 'idle', what: 'Turn ended' };
    case 'pushed': {
      const sha = short(data.commit);
      return data.ok === false
        ? { icon: 'push', tone: 'fail', what: 'Push refused', ...(sha ? { detail: sha } : {}) }
        : { icon: 'push', tone: 'idle', what: 'Pushed', ...(sha ? { detail: sha } : {}) };
    }
    case 'check-started': {
      const sha = short(data.commit);
      return { icon: 'check', tone: 'run', what: 'Check started', ...(sha ? { detail: sha } : {}) };
    }
    case 'check':
      return data.ok === true
        ? {
            icon: 'check',
            tone: 'ok',
            what: 'Check passed',
            ...(number(data, 'back')
              ? { detail: 'nothing had changed, its round is given back' }
              : {}),
          }
        : {
            icon: 'check',
            tone: 'fail',
            what: text(data, 'failed') ? `Check failed: ${text(data, 'failed')}` : 'Check failed',
          };
    case 'check-stopped':
      return { icon: 'check', tone: 'fail', what: 'Check stopped' };
    case 'review-started': {
      const sha = short(data.commit);
      return {
        icon: 'review',
        tone: 'run',
        what: 'Review started',
        ...(sha ? { detail: sha } : {}),
      };
    }
    case 'review': {
      const kept = number(data, 'kept') ?? 0;
      const unproven = number(data, 'unproven') ?? 0;
      if (data.verdict === 'changes' && kept > 0) {
        return {
          icon: 'bug',
          tone: 'fail',
          what:
            kept === 1
              ? '1 defect proven by a failing test'
              : `${kept} defects proven by failing tests`,
          ...(unproven > 0 ? { detail: `${unproven} more not proven` } : {}),
        };
      }
      if (data.verdict === 'changes' && unproven > 0) {
        const why = unproven === 1 ? 'its test gave no answer' : 'tests gave no answer';
        const what = `${plural(unproven, 'defect')} not proven: ${why}`;
        return { icon: 'bug', tone: 'idle', what };
      }
      if (data.verdict === 'approved') {
        const minor = number(data, 'minor') ?? 0;
        return {
          icon: 'review',
          tone: 'ok',
          what: 'Review passed: no defect proven',
          ...(minor > 0 ? { detail: `${plural(minor, 'small one')} left` } : {}),
        };
      }
      return { icon: 'review', tone: 'fail', what: 'Review failed' };
    }
    case 'review-stopped':
      return { icon: 'review', tone: 'fail', what: 'Review stopped' };
    case 'land-queued':
      return {
        icon: 'merge',
        tone: 'run',
        what: `Queued to land in ${text(data, 'into') ?? 'its branch'}`,
      };
    case 'landed': {
      const pushed =
        data.pushed === true ||
        (typeof data.pushed === 'object' && (data.pushed as { ok?: unknown } | null)?.ok === true);
      const into = text(data, 'into');
      return {
        icon: 'merge',
        tone: 'ok',
        what: `Landed${into ? ` in ${into}` : ''}${pushed ? ', pushed' : ''}`,
      };
    }
    case 'land-failed':
      return {
        icon: 'merge',
        tone: 'fail',
        what: `Landing failed${text(data, 'outcome') ? `: ${text(data, 'outcome')}` : ''}`,
      };
    case 'stuck': {
      const detail = stopDetail(data, number(data, 'rounds'));
      return { icon: 'stopped', tone: 'fail', what: 'Stopped', ...(detail ? { detail } : {}) };
    }
    case 'answered':
      return { icon: 'answered', tone: 'ok', what: 'Answered with a report' };
    case 'paused':
      return pauseWords(data.reason);
    case 'goes-on':
      return { icon: 'run', tone: 'info', what: 'Goes on' };
    case 'restarted':
      return { icon: 'run', tone: 'run', what: 'Started its writer again' };
    case 'rounds-again':
      return { icon: 'run', tone: 'run', what: 'Started its rounds again' };
    case 'request-opened':
      return { icon: 'request', tone: 'run', what: 'Opened its request' };
    case 'request-updated':
      return { icon: 'request', tone: 'run', what: 'Updated its request' };
    case 'request-reviewed': {
      const posted = number(data, 'posted') ?? 0;
      return { icon: 'review', tone: 'idle', what: `Review posted: ${plural(posted, 'finding')}` };
    }
    case 'request-review-failed':
      return { icon: 'review', tone: 'fail', what: 'Review not posted' };
    case 'request-merged':
      return { icon: 'request', tone: 'ok', what: 'Its request was merged' };
    case 'request-closed':
      return { icon: 'request', tone: 'fail', what: 'Its request was closed' };
    default:
      return null;
  }
}

const issues = (numbers: readonly number[]) => numbers.map((n) => `#${n}`).join(', ');

/**
 * An issue's event (`issues/<number>.jsonl`, HV9b–HV13b) in words, for the issues it names; null
 * for its answers on the forge and the classifier's judgements. The decisions' words are the
 * Issues page's chips (decision 1055): taken, asked, refused, failed.
 */
export function issueWords(
  event: string,
  data: Data,
  numbers: readonly number[],
): HiveWords | null {
  const named = issues(numbers);
  switch (event) {
    case 'let-in':
      return { icon: 'tag', tone: 'ok', what: `Let in ${named}` };
    case 'left-out':
      return { icon: 'tag', tone: 'idle', what: `Left out ${named}` };
    case 'out':
      return { icon: 'queued', tone: 'idle', what: `${named} left the queue` };
    case 'classified':
    case 'classified-again':
      switch (data.decision) {
        case 'take':
          return { icon: 'classify', tone: 'ok', what: `${named} taken` };
        case 'ask':
          return { icon: 'classify', tone: 'info', what: `${named} asked its author` };
        case 'refuse':
          return { icon: 'classify', tone: 'idle', what: `${named} refused` };
        default:
          return { icon: 'classify', tone: 'fail', what: `${named}: classification failed` };
      }
    case 'failed':
      return { icon: 'classify', tone: 'fail', what: `${named}: classification failed` };
    case 'paused':
      return {
        icon: 'held',
        tone: 'info',
        what: `${named}: ${data.step === 'classify' ? 'classification' : 'start'} held`,
      };
    case 'goes-on':
      return { icon: 'run', tone: 'info', what: `${named} goes on` };
    default:
      return null;
  }
}

/** Why an issue waits in the queue (HV13b's `IssueQueueWait`), as a relation that holds. */
export function waitWords(wait: Data): HiveWords | null {
  switch (wait.kind) {
    case 'at-once':
      return {
        icon: 'queued',
        tone: 'idle',
        what: `Waits: ${number(wait, 'atOnce') ?? 1} at once`,
      };
    case 'pause':
      return { icon: 'held', tone: 'info', what: 'Start held for usage' };
    case 'bar':
      return {
        icon: 'queued',
        tone: 'idle',
        what: `Waits: ${number(wait, 'judged') ?? 0} of ${number(wait, 'needed') ?? 0} takes judged`,
      };
    case 'turn':
      return { icon: 'queued', tone: 'idle', what: 'Waits its turn' };
    case 'cannot':
      return { icon: 'stopped', tone: 'fail', what: 'Cannot classify' };
    default:
      return null;
  }
}

/** An issue's step in the queue that holds now (HV13b's `IssueQueueState`); null for the others. */
export function queueStateWords(state: string): HiveWords | null {
  switch (state) {
    case 'classifying':
      return { icon: 'classify', tone: 'run', what: 'Classifying' };
    case 'starting':
      return { icon: 'start', tone: 'run', what: 'Starting' };
    case 'held':
      return { icon: 'held', tone: 'you', what: 'Held for your Start in Hive' };
    default:
      return null;
  }
}

/** A landing in the merge queue (V26a's entry), `place` among the queued, as a relation. */
export function queuedWords(state: string, place: number, into: string): HiveWords {
  return state === 'merging'
    ? { icon: 'merge', tone: 'run', what: `Merging into ${into}` }
    : { icon: 'queued', tone: 'run', what: `Queued ${ordinal(place)}` };
}

/** An open request as Hive last read it (HV8): it waits for the person's merge. */
export function requestWords(number: number, conflict: boolean, into: string): HiveWords {
  return conflict
    ? { icon: 'request', tone: 'you', what: `#${number}: conflicts with ${into}` }
    : { icon: 'request', tone: 'you', what: `#${number}: waits for your merge` };
}

/** The writer's spend as Hive last read it (HV5, decision 801), against its budget. */
export function spendWords(spent: number, budget: number | null): HiveWords {
  return {
    icon: 'spend',
    tone: 'idle',
    what: `Spent ${dollars(spent)}${budget ? ` of ${dollars(budget)}` : ''}`,
  };
}

/** A wire's words: what was said, and what it adds. */
export const wireWords = (words: Pick<HiveWords, 'what' | 'detail'>) =>
  words.detail ? `${words.what} · ${words.detail}` : words.what;
