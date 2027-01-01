export type TaskType = 'tfng' | 'ynng' | 'matching' | 'mcq' | 'completion' | 'short';
export interface Option { value: string; text: string }
export interface Block { kind: 'heading' | 'subheading' | 'paragraph' | 'list' | 'table'; text?: string; label?: string; items?: string[]; rows?: string[][] }
export interface Question { number: number; prompt: string; options?: Option[] }
export interface Group { matchingStyle?: 'table' | 'dropdown' | 'bank'; completionStyle?: 'text' | 'bank'; choose?: 2 | 3; reuseOptions?: boolean; type: TaskType; instruction: string; title?: string; options?: Option[]; questions: Question[]; blocks?: Block[] }
export interface StructuredContent { sections: { blocks: Block[]; groups: Group[] }[] }
export interface Annotation { id: string; anchor: string; start: number; end: number; note?: string }
export const partFor = (number: number) => number <= 14 ? 0 : number <= 27 ? 1 : 2;
export function annotationSegments(text: string, annotations: Annotation[]) {
  const points = [...new Set([0, text.length, ...annotations.flatMap(a => [Math.max(0, a.start), Math.min(text.length, a.end)])])].filter(n => n >= 0 && n <= text.length).sort((a, b) => a - b);
  return points.slice(0, -1).map((start, i) => ({ start, end: points[i + 1], text: text.slice(start, points[i + 1]), marked: annotations.some(a => a.start <= start && a.end >= points[i + 1]) }));
}
export function validateContent(value: unknown): asserts value is StructuredContent {
  const c = value as StructuredContent;
  const fail = () => { throw new Error('Invalid structured content'); };
  if (!c || !Array.isArray(c.sections) || c.sections.length !== 3) fail();
  let number = 1;
  const nonempty = (s: unknown) => typeof s === 'string' && !!s.trim();
  const blocks = (bs: Block[]) => {
    if (!Array.isArray(bs) || !bs.length) fail();
    bs.forEach(b => {
      if (!['heading', 'subheading', 'paragraph', 'list', 'table'].includes(b.kind)) fail();
      if (b.kind === 'list' ? !b.items?.length || !b.items.every(nonempty) : b.kind === 'table' ? !b.rows?.length || !b.rows.every(r => r.length && r.every(nonempty)) : !nonempty(b.text)) fail();
    });
  };
  c.sections.forEach((s, si) => {
    blocks(s.blocks);
    if (!Array.isArray(s.groups) || !s.groups.length || s.groups.flatMap(g => g.questions).length !== [14, 13, 13][si]) fail();
    s.groups.forEach(g => {
      if (!['tfng', 'ynng', 'matching', 'mcq', 'completion', 'short'].includes(g.type) || !nonempty(g.instruction) || !g.questions?.length) fail();
      if (g.matchingStyle && !['table','dropdown','bank'].includes(g.matchingStyle)) fail();
      if (g.completionStyle && !['text','bank'].includes(g.completionStyle)) fail();
      if (g.choose && (g.type !== 'mcq' || ![2,3].includes(g.choose) || g.questions.length !== g.choose)) fail();
      if ((g.matchingStyle === 'bank' || g.completionStyle === 'bank' || g.choose) && !g.options?.length) fail();
      if (g.blocks) blocks(g.blocks);
      g.questions.forEach(q => {
        if (q.number !== number++ || !nonempty(q.prompt)) fail();
        if (g.type === 'mcq' || g.type === 'matching') {
          const opts = q.options || g.options;
          if (!opts?.length || !opts.every(o => nonempty(o.value) && nonempty(o.text)) || new Set(opts.map(o => o.value)).size !== opts.length) fail();
        }
        if (g.type === 'completion') {
          const source = g.blocks ? JSON.stringify(g.blocks) : q.prompt;
          if (source.split(`{{${q.number}}}`).length !== 2) fail();
        }
      });
    });
  });
  if (/ieltsxpress|watermark/i.test(JSON.stringify(c))) fail();
}

export function matchingStyle(g: Group) { return g.matchingStyle || ((g.options || g.questions[0].options)?.every(o => /^[A-Z]$/.test(o.value) && o.text.trim() === o.value) ? 'table' : 'dropdown'); }
export function questionUnits(groups: Group[]) { return groups.flatMap(g => g.choose ? [{ numbers: g.questions.map(q=>q.number), label: `${g.questions[0].number}-${g.questions.at(-1)!.number}` }] : g.questions.map(q=>({numbers:[q.number],label:String(q.number)}))); }

export function validAnnotations(value: unknown, writing = false): value is Annotation[] {
  return Array.isArray(value) && value.length <= 2000 && value.every(a =>
    a && typeof a === 'object' && typeof a.id === 'string' && a.id.length <= 200000 &&
    typeof a.anchor === 'string' && a.anchor.length <= 200000 && (!writing || /^t[12]-[a-z]+-\d+$/.test(a.anchor)) &&
    Number.isSafeInteger(a.start) && Number.isSafeInteger(a.end) && a.start >= 0 && a.end > a.start && a.end <= 200000 &&
    (a.note === undefined || (typeof a.note === 'string' && a.note.length <= 5000)));
}
export const copyAnnotations = (annotations?: Annotation[]) => (annotations || []).map(a => ({...a}));

/** Only recover missing annotations, from surviving data for this exact attempt. */
export function recoverAnnotations<T extends {id: string; annotations?: Annotation[]}>(attempt: T, sources: unknown[], writing = false): T {
  if (attempt.annotations !== undefined) return attempt;
  const annotations: Annotation[] = [];
  for (const source of sources) {
    const saved = source as {id?: unknown; annotations?: unknown} | null;
    if (saved?.id !== attempt.id || !validAnnotations(saved.annotations, writing)) continue;
    for (const a of saved.annotations) {
      if (!annotations.some(existing => existing.id === a.id)) annotations.push({...a});
    }
  }
  return annotations.length && annotations.length <= 2000 ? {...attempt, annotations} : attempt;
}
