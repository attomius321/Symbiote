// AR3: API list prices, $ per million tokens (claude-api skill, cached 2026-11-03). Cache writes:
// 1.25× input for 5 minutes, 2× for 1 hour. AR1's table had Sonnet 5.5's cache read at $0.20; it is $0.10.
export const PRICES = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01 },
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2 },
  'claude-fable-5-1': { input: 10, output: 50, cacheRead: 0.25 },
};
export const price = (model) => PRICES[model] ?? null;
/** API-equivalent dollars of one request's usage. */
export function usd(model, u) {
  const p = PRICES[model];
  if (!p) return 0;
  return (
    (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead +
      u.cacheWrite5m * p.input * 1.25 + u.cacheWrite1h * p.input * 2) / 1e6
  );
}
