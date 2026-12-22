import type { Graph } from '@symbiote/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FlowLayout, LayoutOptions } from './flow.js';
import { LayoutCache, layoutKey, workerLayouts, type LayoutRunner } from './layouts.js';

/**
 * The layout to draw for a view, made in a worker (V8e). The last one drawn stays until the one
 * asked for arrives (`pending`); a view laid out before comes back at once. `options` must keep
 * its identity while the view is the same (a memo).
 *
 * `coming`: a graph is on its way, and the worker starts now (V119). One started with the graph
 * waits for the page's first frame of it: a worker's start needs the main thread too.
 */
export function useLayout(
  graph: Graph | undefined,
  options: LayoutOptions,
  coming = false,
): { layout: FlowLayout | undefined; pending: boolean } {
  const key = layoutKey(options);
  const cache = useMemo(() => (graph ? new LayoutCache() : undefined), [graph]);
  const [runner, setRunner] = useState<{ graph: Graph; layouts: LayoutRunner }>();
  /** Started, and no graph's yet. */
  const spare = useRef<Worker | null>(null);
  useEffect(() => {
    if (!coming) return;
    const worker = startWorker();
    spare.current = worker;
    const drop = () => {
      if (spare.current === worker) spare.current = null;
    };
    // One that did not load is no graph's: the graph starts its own, whose failure is answered.
    worker?.addEventListener('error', drop);
    return () => {
      if (spare.current === worker) worker?.terminate();
      drop();
    };
  }, [coming]);
  useEffect(() => {
    if (!graph) return;
    const worker = spare.current ?? startWorker();
    spare.current = null;
    const layouts = workerLayouts(graph, worker);
    setRunner({ graph, layouts });
    return () => layouts.close();
  }, [graph]);

  const [drawn, setDrawn] = useState<{ graph: Graph; layout: FlowLayout }>();
  const [failure, setFailure] = useState<{ error: unknown }>();
  if (failure) throw failure.error;
  useEffect(() => {
    if (!cache || !runner || runner.graph !== graph) return;
    const show = (layout: FlowLayout) =>
      setDrawn((current) => (current?.layout === layout ? current : { graph, layout }));
    const asked = cache.ask(key);
    if ('layout' in asked) show(asked.layout);
    else if (asked.request) {
      runner.layouts.layout(options).then(
        (layout) => {
          if (cache.answer(key, layout)) show(layout);
        },
        (error: unknown) => setFailure({ error }),
      );
    }
  }, [graph, cache, runner, key, options]);

  const kept = cache?.get(key);
  const last = drawn && drawn.graph === graph ? drawn.layout : undefined;
  return { layout: kept ?? last, pending: !kept };
}

function startWorker(): Worker | null {
  try {
    return new Worker(new URL('./layout-worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}
