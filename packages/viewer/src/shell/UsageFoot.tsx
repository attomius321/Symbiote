import { relativeDate } from '../history/commits.js';
import { GaugeIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import {
  AGENT_NAMES,
  shownWindows,
  showsAge,
  usageTitle,
  usageTone,
  windowTitle,
} from './usage.js';
import { useUsage } from './useUsage.js';

/**
 * The subscriptions' use (V29c), at the sidebar's foot (V119, decision 1264): each window's percent,
 * a warning's colour from 80 %, red at its limit; the agent's name where there are two. Its plan,
 * when each window starts again and how old the numbers are stand in its tip.
 */
export function UsageFoot() {
  const report = useUsage();
  if (!report || report.subscriptions.length === 0) return null;
  const now = Date.now();
  const several = report.subscriptions.length > 1;
  return (
    <div className="usage-box">
      <GaugeIcon />
      <ul className="usage" aria-label="Usage">
        {report.subscriptions.map((subscription) => {
          const title = usageTitle(subscription, now);
          return (
            <li
              key={subscription.agent}
              className="usage-subscription"
              {...tip(title, { side: 'right' })}
              aria-label={title.replaceAll('\n', '. ')}
              tabIndex={0}
            >
              {several && <span className="usage-name">{AGENT_NAMES[subscription.agent]}</span>}
              {shownWindows(subscription).map((w) => (
                <span
                  key={w.minutes}
                  className={`usage-window tone-${usageTone(w.usedPercent, subscription.limited, w.warning)}`}
                >
                  {windowTitle(w.minutes)} <b>{Math.round(w.usedPercent)} %</b>
                </span>
              ))}
              {showsAge(subscription) && (
                <span className="usage-age">{relativeDate(subscription.at, now)}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
