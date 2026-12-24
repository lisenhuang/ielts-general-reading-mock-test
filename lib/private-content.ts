import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SESSION_COOKIE, verifySession } from '@/lib/auth';
import { validateContent } from '@/lib/structured';
import { privateTests, type PrivateTestId } from './private-tests';
const headers = { 'Cache-Control': 'private, no-store' };
export async function privateContent(request: NextRequest, id: PrivateTestId) {
  if (!await verifySession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.json({ error: 'Please log in.' }, { status: 401, headers });
  try {
    const path = process.env[`${privateTests[id].env}_CONTENT_FILE`] || join(process.env.PRIVATE_CONTENT_DIR || '/private', privateTests[id].directory, 'content.json');
    const data: unknown = JSON.parse(await readFile(/* turbopackIgnore: true */ path, 'utf8'));
    validateContent(data);
    // Explicit projection excludes accidental answer-key fields in the private source.
    const block = (b: typeof data.sections[number]['blocks'][number]) => ({ kind: b.kind, text: b.text, label: b.label, items: b.items, rows: b.rows });
    const options = (opts?: { value: string; text: string }[]) => opts?.map(o => ({ value: o.value, text: o.text }));
    return NextResponse.json({ sections: data.sections.map(s => ({ blocks: s.blocks.map(block), groups: s.groups.map(g => ({ type: g.type, matchingStyle: g.matchingStyle, completionStyle: g.completionStyle, choose: g.choose, reuseOptions: g.reuseOptions, instruction: g.instruction, title: g.title, options: options(g.options), blocks: g.blocks?.map(block), questions: g.questions.map(q => ({ number: q.number, prompt: q.prompt, options: options(q.options) })) })) })) }, { headers });
  } catch { return NextResponse.json({ error: 'Private test content is unavailable. Please retry.' }, { status: 503, headers }); }
}
