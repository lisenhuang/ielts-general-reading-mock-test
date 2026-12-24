import 'server-only';
import type { Evidence } from './evidence';
import { privateTests, type PrivateTestId } from './private-tests';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const scoringHeaders = { 'Cache-Control': 'private, no-store' };
export const MAX_ANSWER_LENGTH = 500;
export interface ScoringEntry { accepted: string[]; explanation: string; evidence?: Evidence }

export function normalizeAnswer(value: string): string {
  return value.toLowerCase().replace(/[‘’]/g, "'")
    .replace(/[-‐‑‒–—]/g, ' ').trim()
    .replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '')
    .replace(/\s+/g, ' ').replace(/^(?:a|an|the)\s+/, '');
}

export function compareAnswer(answer: string, accepted: readonly string[]): boolean {
  const normalized = normalizeAnswer(answer);
  if (!normalized) return false;
  return accepted.some(value => {
    const expected = normalizeAnswer(value);
    if (!expected) return false;
    if (normalized === expected) return true;
    const a = normalized.split(' '), b = expected.split(' ');
    const lastA = a.pop()!, lastB = b.pop()!;
    if (a.join(' ') !== b.join(' ')) return false;
    // Only simple final-word plurals; no stemming, typos or substring matches.
    const plural = (singular: string, other: string) => /^[a-z]{2,}$/.test(singular) &&
      (other === `${singular}s` || (/(?:s|x|z|ch|sh)$/.test(singular) && other === `${singular}es`));
    return plural(lastA, lastB) || plural(lastB, lastA);
  });
}

export function validAnswers(value: unknown): value is string[] {
  return Array.isArray(value) && value.length === 40 && value.every(a => typeof a === 'string' && a.length <= MAX_ANSWER_LENGTH);
}

export async function readScoring(id: PrivateTestId = 'c19-1'): Promise<ScoringEntry[]> {
  // Runtime only: never bundle, log or cache private scoring data.
  const path = process.env[`${privateTests[id].env}_SCORING_FILE`] || join(process.env.PRIVATE_CONTENT_DIR || '/private', privateTests[id].directory, 'scoring.json');
  const data: unknown = JSON.parse(await readFile(/* turbopackIgnore: true */ path, 'utf8'));
  const entries = (data as { answers?: unknown } | null)?.answers;
  if (!Array.isArray(entries) || entries.length !== 40 || !entries.every(entry =>
    entry && Array.isArray(entry.accepted) && entry.accepted.length > 0 &&
    entry.accepted.every((a: unknown) => typeof a === 'string' && a.length <= MAX_ANSWER_LENGTH && Boolean(normalizeAnswer(a))) &&
    typeof entry.explanation === 'string' && Boolean(entry.explanation.trim())
  )) throw new Error('Scoring unavailable.');
  return entries;
}
