/** A page's views (V119, decision 1259): a segmented control on its toolbar, the one shown raised. */
export function Views<View extends string>({
  names,
  views = Object.keys(names) as View[],
  shown,
  onShow,
  label = 'Views',
}: {
  /** Each view's name, in order. */
  names: Readonly<Record<View, string>>;
  /** Those there are now; all of them otherwise. */
  views?: readonly View[];
  shown: View;
  onShow: (view: View) => void;
  label?: string;
}) {
  return (
    <div className="scopes" role="tablist" aria-label={label}>
      {views.map((view) => (
        <button
          key={view}
          type="button"
          role="tab"
          className={shown === view ? 'scope active' : 'scope'}
          aria-selected={shown === view}
          onClick={() => onShow(view)}
        >
          {names[view]}
        </button>
      ))}
    </div>
  );
}
