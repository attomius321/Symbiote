// What a page shows of a repository without a commit, and the way out (NU11): Set Up.
import type { ReactNode } from 'react';
import { SETUP_PAGE } from '../shell/pages.js';
import { CommitIcon } from '../ui/icons.js';
import { Nothing } from '../ui/Nothing.js';

/** The way to the Set Up page; `beside` a filled button, which a view has one of. */
export const SetUpLink = ({ beside = false }: { beside?: boolean }) => (
  <a className={beside ? 'button secondary' : 'button'} href={SETUP_PAGE}>
    Set Up Project
  </a>
);

/** "No Commits Yet", what the page would show with one, and Set Up Project. */
export const NoCommits = ({
  beside = false,
  children,
}: {
  beside?: boolean;
  children: ReactNode;
}) => (
  <Nothing icon={<CommitIcon />} title="No Commits Yet" action={<SetUpLink beside={beside} />}>
    <p>{children}</p>
  </Nothing>
);
