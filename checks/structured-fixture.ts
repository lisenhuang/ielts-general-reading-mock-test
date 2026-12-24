import type { StructuredContent, Group, TaskType } from '../lib/structured';
export function syntheticContent(): StructuredContent {
  let n = 1;
  const groups = (types: [TaskType, number][]): Group[] => types.map(([type, count]) => {
    const questions = Array.from({ length: count }, () => { const number = n++; return { number, prompt: type === 'completion' ? `A synthetic sentence with {{${number}}} inside it.` : `Synthetic question ${number}: choose an answer.`, ...(type === 'mcq' ? { options: ['A','B','C','D'].map(value => ({ value, text: `Dummy choice ${value}` })) } : {}) }; });
    return { type, instruction: type === 'completion' ? 'Complete the sentences. ONE WORD ONLY.' : 'Answer the synthetic practice questions.', questions, ...(type === 'matching' ? { options: ['A','B','C'].map(value => ({ value, text: `Dummy heading ${value}` })) } : {}) };
  });
  return { sections: [groups([['tfng',1],['matching',13]]), groups([['completion',12],['short',1]]), groups([['matching',5],['completion',5],['mcq',3]])].map((groups, i) => ({ blocks: [{ kind: 'heading', text: `Synthetic passage ${i+1}` }, ...Array.from({ length: 10 }, (_, j) => ({ kind: 'paragraph' as const, text: `Sample paragraph ${j+1}. This is invented demonstration text for checking reading tools and independent scrolling. Select these words to highlight them or attach a note. Nothing here is from a published test.` }))], groups })) };
}
