/**
 * The names of the commits' columns (V119: a table, as a Mac's), over the box that scrolls the rows.
 * Drawn, not read: a row says who and when by itself.
 */
export function CommitsHead() {
  return (
    <div className="commits-columns" aria-hidden="true">
      <span />
      <span>Description</span>
      <span>Commit</span>
      <span className="commit-author">Author</span>
      <span>Date</span>
    </div>
  );
}
