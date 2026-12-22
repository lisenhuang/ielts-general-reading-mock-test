'use client';
import { useState } from 'react';
import { TESTS, template, validateContent, type TestContent, type TestId } from '@/lib/tests';
import { download } from '@/lib/storage';
export default function Loader({ id, content, onLoad, onClear }: { id: TestId; content: TestContent | null; onLoad: (data: TestContent) => void; onClear: () => void }) {
  const [json, setJson] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  function load() {
    setNotice('');
    try {
      if (json.length > 5_000_000) throw new Error('The JSON must be smaller than 5 MB.');
      const result = validateContent(JSON.parse(json), id);
      setErrors(result.errors);
      if (result.content) { onLoad(result.content); setNotice('Content validated. If prompted, confirm replacement to apply it in this browser.'); }
    } catch (error) { setErrors([error instanceof SyntaxError ? 'Invalid JSON. Check commas, quotation marks, and brackets.' : error instanceof Error ? error.message : 'Could not load content.']); }
  }
  return <section className="loader-layout"><div><span className="eyebrow">YOUR CONTENT, YOUR BROWSER</span><h2>Load {TESTS.find(t => t.id === id)?.label}</h2><p>{content ? 'Content is loaded in this browser. You can export it or replace it with another validated JSON file.' : "Content is not loaded yet. No passages/questions/answers are included. Load a JSON prepared from the owner's own copy."}</p><div className="privacy-note"><span aria-hidden="true">⌂</span><div><strong>Stays on this device</strong><p>Files are read locally. Your passages, answers and history are never uploaded.</p></div></div><button className="secondary" onClick={() => download(template(id), `${id}-template.json`)}>↓ Download template JSON</button><p className="small muted">The template has 3 sections and 40 empty question entries. Fill every passage, question and answer before loading. See README for the format.</p>{content && <div className="button-row"><button onClick={() => download(content, `${id}.json`)}>Export loaded content</button><button className="danger-text" onClick={onClear}>Clear loaded content</button></div>}</div><div className="panel"><label className="file-picker">Choose a JSON file<input type="file" accept=".json,application/json" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; setNotice(''); if (file.size > 5_000_000) { setErrors(['The JSON file must be smaller than 5 MB.']); return; } try { setJson(await file.text()); setErrors([]); } catch { setErrors(['The file could not be read. Please choose it again.']); } }} /></label><div className="or-divider">or paste JSON</div><label htmlFor="json-input" className="sr-only">Test content JSON</label><textarea id="json-input" spellCheck={false} value={json} onChange={e => setJson(e.target.value)} placeholder="Paste your completed test JSON here" rows={15} /><div className="loader-actions"><span className="small muted">Validated before saving</span><button className="primary" disabled={!json.trim()} onClick={load}>Validate & load content →</button></div>{errors.length > 0 && <div className="error-box" role="alert"><strong>Content could not be loaded</strong><ul>{errors.map((error, i) => <li key={i}>{error}</li>)}</ul></div>}{notice && <p role="status" className="success-box">{notice}</p>}</div></section>;
}
