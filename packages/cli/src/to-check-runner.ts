// How `symbiote view` checks a change (V120): `symbiote to-check` in a process of its own, after all
// else the machine does, which tells each step on its channel.
import type { ToCheckProgress } from './to-check.js';

/** What the check's process tells `symbiote view`. */
export interface CheckMessage {
  check: ToCheckProgress | 'waiting';
}
