import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TESTS, template, validateContent, isCorrect, type TestContent } from '../lib/tests';
import { grade, type Progress } from '../lib/storage';
// Machine-only validation markers. No passages or substitute questions are provided.
export function structuralContent(id: 'practice-1' | 'practice-2' = 'practice-1'): TestContent {
  const result = template(id);
  result.title = id;
  for (const s of result.sections) {
    s.title = s.id; s.passage = '⟦STRUCTURE⟧\n\n⟦STRUCTURE⟧';
    for (const g of s.questionGroups) for (const q of g.questions) { q.prompt = '⟦FIELD⟧ {{answer}}'; q.answer = '⟦KEY⟧'; q.explanation = 'Structural fixture'; }
  }
  return result as TestContent;
}
test('only the two authorized slots exist and templates are empty', () => {
  assert.deepEqual(TESTS.map(t => t.id), ['practice-1', 'practice-2']);
  for (const { id } of TESTS) { const skeleton = template(id); assert.equal(skeleton.sections.length, 3); assert.equal(skeleton.sections.flatMap(s => s.questionGroups.flatMap(g => g.questions)).length, 40); assert.ok(skeleton.sections.every(s => s.passage === '' && s.questionGroups.every(g => g.questions.every(q => !q.answer && !q.prompt)))); assert.ok(validateContent(skeleton, id).errors.length); }
});
test('reject missing sections, answers, duplicate numbers and wrong slot', () => {
  assert.ok(validateContent(structuralContent(), 'practice-1').content);
  const data = structuralContent(); data.sections[0].questionGroups[0].questions[0].answer = '';
  assert.match(validateContent(data, 'practice-1').errors.join(' '), /answer must not be empty/);
  data.sections[0].questionGroups[0].questions[1].number = 1;
  assert.match(validateContent(data, 'practice-1').errors.join(' '), /no duplicates/);
  assert.ok(validateContent(data, 'practice-2').errors.some(e => e.includes('id must be')));
  data.sections.pop(); assert.ok(validateContent(data, 'practice-1').errors.some(e => e.includes('Exactly 3')));
});
test('every choice type validates its correct answer against available options', () => {
  for (const type of ['multiple-choice', 'matching', 'true-false-not-given', 'yes-no-not-given'] as const) {
    const data = structuralContent(); const g = data.sections[0].questionGroups[0]; g.type = type;
    const options = type === 'true-false-not-given' ? ['TRUE', 'FALSE', 'NOT GIVEN'] : type === 'yes-no-not-given' ? ['YES', 'NO', 'NOT GIVEN'] : ['⟦A⟧', '⟦B⟧'];
    g.options = options; for (const q of g.questions) { q.options = options; q.answer = options[0]; }
    assert.ok(validateContent(data, 'practice-1').content, type);
    g.questions[0].answer = '⟦INVALID⟧'; assert.ok(validateContent(data, 'practice-1').errors.some(e => e.includes('answer must match')));
  }
});
test('grading normalizes case/whitespace, accepts alternatives, rejects blanks', () => {
  const question = { number: 1, prompt: '', answer: '  A   B ', alternatives: [' C D '] };
  assert.equal(isCorrect(question, 'a b'), true); assert.equal(isCorrect(question, ' c    d '), true); assert.equal(isCorrect(question, ''), false); assert.equal(isCorrect(question, 'a-b'), false);
});
test('grades exactly 40, caps time at an hour and preserves hidden snapshot', () => {
  const data = structuralContent(); const p: Progress = { id: 'structural-check', startedAt: 1000, deadline: 3601000, answers: { 1: '⟦key⟧' }, flags: [], current: 1, annotations: [] };
  const a = grade(data, p, 2, 4000000); assert.equal(a.score, 1); assert.equal(a.questions.length, 40); assert.equal(a.timeUsed, 3600); assert.equal(a.date, new Date(p.deadline).toISOString()); assert.equal(a.revealed, false); assert.equal(a.number, 2);
  data.sections[0].questionGroups[0].questions[0].answer = '⟦CHANGED⟧'; assert.equal(a.questions[0].answer, '⟦KEY⟧');
});
