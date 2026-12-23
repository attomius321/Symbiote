import type { RefObject } from 'react';
import type { WorkspaceOptions } from '@symbiote/core';
import { AttachIcon, CloseIcon, FailedIcon, FileIcon, ImageIcon } from '../ui/icons.js';
import { documentSize, isImageName, type DocumentEntry } from './documents.js';
import { tip } from '../ui/tip.js';
import { Loading } from '../ui/Loading.js';

/**
 * The files given with the brief (V40): each with its size once kept, a wheel on its way, or why it was
 * not added; ✕ takes one off. Attach Files… picks more (`input`, the page's one picker); a drop or a
 * paste anywhere on the page adds them as well (StartPage).
 */
export function StartDocuments({
  entries,
  options,
  folder,
  input,
  onAdd,
  onRemove,
}: {
  entries: readonly DocumentEntry[];
  options: WorkspaceOptions['documents'];
  /** Where they will go, for this branch. */
  folder: string;
  input: RefObject<HTMLInputElement | null>;
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
}) {
  return (
    <div className="start-files" role="group" aria-label="Documents">
      {entries.length > 0 && (
        <ul className="group">
          {entries.map((entry) => (
            <li key={entry.key} className="group-row">
              {entry.state === 'failed' ? (
                <FailedIcon />
              ) : isImageName(entry.name) ? (
                <ImageIcon />
              ) : (
                <FileIcon />
              )}
              <span className="start-file-name" {...tip(entry.name)}>
                {entry.name}
              </span>
              <span className="group-end">
                {entry.state === 'uploading' ? (
                  <Loading inline>Adding…</Loading>
                ) : entry.state === 'failed' ? (
                  <span className="error">{entry.error}</span>
                ) : (
                  documentSize(entry.size)
                )}
                <button
                  type="button"
                  className="icon-button plain"
                  aria-label={`Remove ${entry.name}`}
                  {...tip('Remove')}
                  onClick={() => onRemove(entry.key)}
                >
                  <CloseIcon />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="button secondary"
        {...tip(
          `Files for the agent: screenshots, PDFs, notes, samples\nAt the start they go beside the workspace’s record, in ${folder}, and its first prompt names each one. Up to ${options.maxFiles} files, ${documentSize(options.maxBytes)} each, ${documentSize(options.maxTotal)} in all; drop or paste them anywhere on the page. Clean up removes them.`,
        )}
        onClick={() => input.current?.click()}
      >
        <AttachIcon />
        Attach Files…
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        aria-label="Attach files"
        onChange={(event) => {
          onAdd(Array.from(event.target.files ?? []));
          // The same file picked again is a change.
          event.target.value = '';
        }}
      />
    </div>
  );
}
