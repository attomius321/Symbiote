import type { ReviewFile } from '@symbiote/core';
import { Lines } from '../workspaces/FileRow.js';

/** The files' lines in all, git's: "+47 −2"; nothing where git has not counted them. */
export function FileTotals({ files }: { files: readonly ReviewFile[] }) {
  if (!files.some((f) => f.added !== undefined)) return null;
  return (
    <span className="file-totals">
      <Lines
        added={files.reduce((n, f) => n + (f.added ?? 0), 0)}
        removed={files.reduce((n, f) => n + (f.removed ?? 0), 0)}
      />
    </span>
  );
}
