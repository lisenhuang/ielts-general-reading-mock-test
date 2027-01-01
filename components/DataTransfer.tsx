'use client';
import { useRef, useState } from 'react';
import { collectData, exportFilename, importData, parseDataFile, planImport, type Counts, type DataFile } from '@/lib/data-transfer';
import Modal from './Modal';

export default function DataTransfer({onImport}:{onImport:()=>void}) {
  const input=useRef<HTMLInputElement>(null);
  const [pending,setPending]=useState<{file:DataFile;counts:Counts}|null>(null);
  const [mode,setMode]=useState<'merge'|'replace'>('merge');
  const [error,setError]=useState(''),[message,setMessage]=useState('');
  function report(e:unknown) {setError(e instanceof Error?e.message:'Browser storage is unavailable. No data was changed.');}
  function download() {
    setError('');setMessage('');
    try {
      const now=new Date(),file=collectData(localStorage,now);
      const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download=exportFilename(now);link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(e) {report(e);}
  }
  async function choose(file?:File) {
    if(!file)return;
    setError('');setMessage('');
    try {const data=parseDataFile(await file.text());setPending({file:data,counts:planImport(localStorage,data,'merge').counts});setMode('merge');} catch(e) {report(e);}
  }
  function apply() {
    if(!pending)return;
    try {
      const counts=importData(localStorage,pending.file,mode);
      setPending(null);setError('');setMessage(`Import complete. ${Object.entries(counts).map(([name,c])=>`${name}: ${c.added} imported, ${c.skipped} skipped`).join('; ')}.`);onImport();
    } catch(e) {setPending(null);report(e);}
  }
  return <section aria-label="Data export and import"><div className="records-filters"><button onClick={download}>Export my data</button><button onClick={()=>input.current?.click()}>Import my data</button><input ref={input} type="file" accept=".json,application/json" aria-label="Import JSON file" hidden onChange={e=>{const file=e.target.files?.[0];e.target.value='';void choose(file);}}/></div>
    {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    {pending&&<Modal title="Import my data" onClose={()=>setPending(null)}><p>Merge adds new attempts and keeps existing attempts with the same ID. Drafts, backups, results and settings are filled in only where missing.</p>
      <ul>{Object.entries(pending.counts).map(([name,c])=><li key={name}>{name}: {c.added} new, {c.skipped} already present</li>)}</ul>
      <label className="setting-option"><input type="radio" name="import-mode" checked={mode==='merge'} onChange={()=>setMode('merge')}/>Merge (recommended)</label>
      <label className="setting-option"><input type="radio" name="import-mode" checked={mode==='replace'} onChange={()=>setMode('replace')}/>Replace all my data</label>
      {mode==='replace'&&<p role="alert">All current attempts, drafts, backups, results and settings will be deleted and replaced by this file, including removal of data missing from the file. This cannot be undone.</p>}
      <button onClick={()=>setPending(null)}>Cancel</button><button onClick={apply}>{mode==='merge'?'Confirm Merge':'Confirm Replace all my data'}</button>
    </Modal>}
  </section>;
}
