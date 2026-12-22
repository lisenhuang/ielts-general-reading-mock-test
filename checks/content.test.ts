import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILT_IN_TESTS, TESTS, TYPES, allQuestions, choices, isCorrect, validateContent } from '../lib/tests';

for (const { id } of TESTS) {
  test(`${id}: complete original test, answer keys and supported question types`, () => {
    const content = BUILT_IN_TESTS[id];
    assert.deepEqual(validateContent(content, id).errors, []);
    assert.equal(content.sections.length, 3);
    assert.deepEqual(allQuestions(content).map(q => q.number), Array.from({ length: 40 }, (_, i) => i + 1));
    assert.deepEqual(content.sections.map(s => s.questionGroups.flatMap(g => g.questions).length), [14, 13, 13]);
    const words = content.sections[2].passage.split(/\s+/).length;
    assert.ok(words >= 700 && words <= 900, `Article has ${words} words`);
    const distribution: Record<string, number> = {};
    for (const section of content.sections) for (const group of section.questionGroups) {
      assert.ok(group.instruction.trim());
      distribution[group.type] = (distribution[group.type] ?? 0) + group.questions.length;
      for (const question of group.questions) {
        assert.ok(question.answer.trim());
        assert.ok(question.explanation?.trim());
        assert.ok(question.evidence?.trim());
        assert.ok(isCorrect(question, question.answer));
        if (group.type === 'completion' || group.type === 'short-answer') {
          assert.ok(Array.isArray(question.alternatives));
          assert.match(group.instruction, /NO MORE THAN TWO WORDS/);
          for (const answer of [question.answer, ...question.alternatives!]) {
            assert.ok(answer.trim().split(/\s+/).filter(w => !/^\d/.test(w)).length <= 2, `Q${question.number}: ${answer} exceeds word limit`);
            assert.ok(isCorrect(question, answer));
          }
          assert.ok(section.passage.toLowerCase().includes(question.answer.toLowerCase()), `Q${question.number}: answer is taken from the passage`);
        } else {
          assert.ok(choices(group, question).length >= 2);
          assert.ok(choices(group, question).includes(question.answer));
        }
      }
    }
    assert.deepEqual(Object.keys(distribution).sort(), [...TYPES].sort());
    console.log(`${id}: ${words} article words; ${JSON.stringify(distribution)}`);
  });
}

test('loader rejects missing explanations and typed alternative arrays', () => {
  const content = structuredClone(BUILT_IN_TESTS['practice-1']);
  const question = content.sections[0].questionGroups[1].questions[0];
  delete question.explanation;
  delete question.alternatives;
  const errors = validateContent(content, 'practice-1').errors.join(' ');
  assert.match(errors, /needs an explanation/);
  assert.match(errors, /alternatives array/);
});
