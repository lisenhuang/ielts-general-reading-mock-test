import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : /\.[jt]sx?$/.test(path) ? [path] : [];
  });
}

test('all test text inputs disable writing assistance; login retains password autocomplete', () => {
  let textFields = 0;
  let passwordFields = 0;
  for (const file of [...sourceFiles('app'), ...sourceFiles('components')]) {
    const source = readFileSync(file, 'utf8');
    // Current JSX fields are self-closing; also cover paired input/textarea tags.
    for (const match of source.matchAll(/<(input|textarea)\b([\s\S]*?)(?:\/>|<\/\1>)/g)) {
      const [, tag, attributes] = match;
      const value = (name: string) => attributes.match(new RegExp(`\\b${name}=["']([^"']*)["']`))?.[1];
      const location = `${file}:${source.slice(0, match.index).split('\n').length}`;
      if (tag === 'input' && value('type') === 'password') {
        passwordFields++;
        assert.equal(value('autoComplete'), 'current-password', location);
      } else if (tag === 'textarea' || !['radio', 'checkbox', 'hidden', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image'].includes(value('type') || 'text')) {
        textFields++;
        for (const name of ['autoComplete', 'autoCorrect', 'autoCapitalize']) {
          assert.equal(value(name), 'off', `${location}: ${name}`);
        }
        for (const name of ['data-gramm', 'data-gramm_editor', 'data-enable-grammarly']) {
          assert.equal(value(name), 'false', `${location}: ${name}`);
        }
        assert.match(attributes, /\bspellCheck=\{false\}/, `${location}: spellCheck={false}`);
      }
    }
  }
  assert.ok(textFields >= 4, 'Writing, Reading and both note editors must be checked');
  assert.equal(passwordFields, 1, 'login password must be checked');
});
