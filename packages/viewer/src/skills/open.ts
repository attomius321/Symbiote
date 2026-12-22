// What the Skills page has open: a skill, by its path, or one of its own — the form for a new skill,
// Scribe's conversation, the skill library (SK1) — and the address of each. Pure.
import type { SkillsState } from '@symbiote/core';
import { skillOfUrl } from './skills.js';

export const NEW = 'new';
export const SCRIBE = 'scribe';
export const LIBRARY = 'library';

const OWN: readonly string[] = [SCRIBE, NEW, LIBRARY];
const ownOf = (params: URLSearchParams) => OWN.find((name) => params.has(name));

/** The address of what is open. */
export function addressOf(open: string): string {
  return OWN.includes(open) ? `?${open}` : `?skill=${encodeURIComponent(open)}`;
}

/** Whether an address names something to open: a narrow window shows that, not the list. */
export function namesOne(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.has('skill') || ownOf(params) !== undefined;
}

/** What an address opens: what it names, else the first skill; with none yet, the form for one. */
export function openOf(search: string, state: SkillsState): string {
  const own = ownOf(new URLSearchParams(search));
  if (own && (own !== LIBRARY || state.library)) return own;
  return (
    skillOfUrl(
      search,
      state.skills.map((skill) => skill.path),
    ) ?? NEW
  );
}
