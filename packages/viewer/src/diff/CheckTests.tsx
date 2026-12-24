// The tests on To Check (V120): what older ones expect now that they did not before, for the person
// to say whether that was wanted; and what the change's new ones promise, to read.
import type { ReactNode } from 'react';
import type { ChangedExpectation, NewTest } from '@symbiote/core';
import { DoneIcon, IdleIcon } from '../ui/icons.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import type { ShowLine } from './CheckPlace.js';

/** A test's own title, without the blocks round it. */
const titleOf = (name: string) => name.split(' › ').at(-1) ?? name;

export function OlderTests({
  expectations,
  onShow,
  children,
}: {
  expectations: readonly ChangedExpectation[];
  onShow: ShowLine;
  /** The person's answer. */
  children: ReactNode;
}) {
  return (
    <div className="check-read wide">
      <h2 className="check-title">Older tests expect something else now</h2>
      <p className="check-about">This worked in another way before. Did you want the change?</p>
      <ul className="check-expects">
        {expectations.map(({ gone, parts, tests }, i) => {
          const [first] = tests;
          const many = tests.length > 1 && plural(tests.length, 'test');
          return (
            <li key={i}>
              <code>
                {parts.map(({ kind, text }, at) =>
                  kind === 'new' ? (
                    <ins key={at}>{text}</ins>
                  ) : kind === 'old' ? (
                    <del key={at}>{text}</del>
                  ) : (
                    text
                  ),
                )}
              </code>
              {first && (
                <p>
                  {/* The count stands first: nothing can follow a link of two lines on its line. */}
                  {many ? (
                    <span {...tip(tests.map((test) => test.name).join('\n'))}>
                      {gone ? `No longer expected in ${many}, such as ` : `${many}, such as `}
                    </span>
                  ) : (
                    gone && 'No longer expected: '
                  )}
                  <button
                    type="button"
                    className="link"
                    {...tip(`${first.name}\n${first.path}, line ${first.line}`)}
                    onClick={() => onShow({ side: 'head', path: first.path, line: first.line })}
                  >
                    {titleOf(first.name)}
                  </button>
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {children}
    </div>
  );
}

export function NewTests({ tests, onShow }: { tests: readonly NewTest[]; onShow: ShowLine }) {
  const proven = tests.filter((test) => test.failsOnOld).length;
  return (
    <div className="check-read wide">
      <h2 className="check-title">What the new tests promise</h2>
      <p className="check-about">
        Each should fail on the old code.{' '}
        {proven === tests.length ? 'They all do.' : `${proven} of ${tests.length} do.`}
      </p>
      <ul className="check-promises">
        {tests.map((test) => (
          <li key={`${test.path}:${test.line}:${test.name}`}>
            {test.failsOnOld ? <DoneIcon /> : <IdleIcon />}
            <button
              type="button"
              className="link"
              {...tip(`${test.path}, line ${test.line}`)}
              onClick={() => onShow({ side: 'head', path: test.path, line: test.line })}
            >
              {test.name}
            </button>
            {!test.failsOnOld && (
              <span className="check-about">
                {test.failsOnOld === false
                  ? 'Passes on the old code too'
                  : 'Not tried on the old code'}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
