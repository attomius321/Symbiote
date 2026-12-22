import { describe, expect, it, vi } from 'vitest';
import { approvePlan, takeApproval } from '../src/workspaces/respond.js';

// Approve Plan on the Overview (V119, decision 1268): the workspace opens and presses its own button,
// once, and only for the plan that was approved.
describe('approvePlan (V119)', () => {
  it('opens the workspace, whose page takes the approval once', () => {
    const navigate = vi.fn();
    approvePlan('feature/cart', navigate);
    expect(navigate).toHaveBeenCalledWith({ page: 'workspace', branch: 'feature/cart' });
    expect(takeApproval('feature/cart')).toBe(true);
    expect(takeApproval('feature/cart')).toBe(false);
  });

  it('ends with the first workspace that opens, so that it never waits for another plan', () => {
    approvePlan('feature/cart', undefined);
    expect(takeApproval('feature/other')).toBe(false);
    expect(takeApproval('feature/cart')).toBe(false);
  });
});
