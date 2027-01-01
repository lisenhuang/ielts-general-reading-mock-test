'use client';
import { useRef, useState, useEffect } from 'react';
import { type Annotation } from '@/lib/structured';
import type { WritingTask } from '@/lib/writing';
import Modal from './Modal';
import NoteMark from './NoteMark';
import { locatedSegments } from '@/lib/evidence';
type Selection = {anchors:Omit<Annotation,'id'>[];x:number;y:number};
export default function WritingPrompt({task,annotations,update}:{task:WritingTask;annotations:Annotation[];update?:(annotations:Annotation[])=>void}) {
  const root=useRef<HTMLElement>(null);
  const [selection,setSelection]=useState<Selection|null>(null);
  const [editing,setEditing]=useState<Annotation|'new'|null>(null);
  const [note,setNote]=useState('');
  useEffect(()=>{setSelection(null);root.current?.scrollTo(0,0);},[task.task]);
  function capture() {
    if(!update)return;
    const sel=window.getSelection();
    if(!sel?.rangeCount || sel.isCollapsed || !root.current?.contains(sel.anchorNode) || !root.current.contains(sel.focusNode))return;
    const range=sel.getRangeAt(0), anchors:Selection['anchors']=[];
    root.current.querySelectorAll<HTMLElement>('[data-anchor]').forEach(el=>{
      if(!range.intersectsNode(el))return;
      const within=range.cloneRange();
      if(!el.contains(range.startContainer))within.setStart(el,0);
      if(!el.contains(range.endContainer))within.setEnd(el,el.childNodes.length);
      const prefix=document.createRange();prefix.selectNodeContents(el);prefix.setEnd(within.startContainer,within.startOffset);
      const start=prefix.toString().length,end=start+within.toString().length;
      if(end>start)anchors.push({anchor:el.dataset.anchor!,start,end});
    });
    if(anchors.length){const box=range.getBoundingClientRect();setSelection({anchors,x:Math.max(8,Math.min(innerWidth-200,box.left)),y:Math.max(80,Math.min(innerHeight-200,box.bottom+8))});}
  }
  function add(value?:string){if(!selection || annotations.length + selection.anchors.length > 2000)return;update?.([...annotations,...selection.anchors.map(a=>({...a,id:crypto.randomUUID(),...(value?{note:value}:{})}))]);setSelection(null);window.getSelection()?.removeAllRanges();}
  function text(value:string,kind:string,i:number){const anchor=`t${task.task}-${kind}-${i}`;return <span data-anchor={anchor}>{locatedSegments(value,annotations.filter(a=>a.anchor===anchor)).map(s=>s.annotation?<NoteMark key={s.start} annotation={s.annotation} edit={update ? a=>{setSelection(null);setEditing(a);setNote(a.note || '');} : undefined} remove={update ? a=>update(annotations.map(x=>x.id===a.id?{...x,note:undefined}:x)) : undefined}>{s.text}</NoteMark>:<span key={s.start}>{s.text}</span>)}</span>;}
  const notes=annotations.filter(a=>a.note && a.anchor.startsWith(`t${task.task}-`));
  return <><section ref={root} className="c19-page-pane c19-passage writing-prompt" aria-label={`Task ${task.task} prompt`} onMouseUp={e=>{if(!(e.target as Element).closest('button'))capture();}} onTouchEnd={()=>setTimeout(capture,180)} onKeyUp={capture} onContextMenu={e=>{if(update&&window.getSelection()?.toString()){e.preventDefault();capture();}}}>
    <div className="pane-label">TASK {task.task}<span>{update?'Select text to highlight or add notes':'Read-only attempt'}</span></div>
    <h2>Writing Task {task.task}</h2>
    {task.instructions.map((v,i)=><p key={i}>{text(v,'instructions',i)}</p>)}
    <div className="writing-task-box">{task.prompt.map((v,i)=><p key={i}>{text(v,'prompt',i)}</p>)}{task.bullets.length>0&&<ul>{task.bullets.map((v,i)=><li key={i}>{text(v,'bullets',i)}</li>)}</ul>}{task.question.map((v,i)=><p key={i}>{text(v,'question',i)}</p>)}</div>
    {task.closing.map((v,i)=><p key={i}>{text(v,'closing',i)}</p>)}
    {notes.length>0&&<aside className="passage-notes" aria-label="Prompt notes"><h3>Notes</h3>{notes.map(a=><div key={a.id}><p>{a.note}</p>{update&&<><button aria-label="Edit note" onClick={()=>{setEditing(a);setNote(a.note||'');}}>Edit</button><button aria-label="Delete note" onClick={()=>update(annotations.map(x=>x.id===a.id?{...x,note:undefined}:x))}>Delete</button></>}</div>)}</aside>}
  </section>
  {selection&&update&&<div role="toolbar" aria-label="Selection tools" className="selection-toolbar" style={{left:selection.x,top:selection.y}} onMouseDown={e=>e.preventDefault()}><button onClick={()=>add()}>Highlight</button><button onClick={()=>{setEditing('new');setNote('');}}>Notes</button><button onClick={()=>{update(annotations.filter(a=>!selection.anchors.some(s=>s.anchor===a.anchor&&a.start<s.end&&a.end>s.start)));setSelection(null);}}>Clear</button><button onClick={()=>{update([]);setSelection(null);}}>Clear all</button><button onClick={()=>setSelection(null)}>Close</button></div>}
  {editing&&<Modal title="Prompt note" onClose={()=>setEditing(null)}><label htmlFor="writing-note">Note</label><textarea autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false" id="writing-note" value={note} maxLength={5000} onChange={e=>setNote(e.target.value)}/><button onClick={()=>{if(editing==='new')add(note.trim());else update?.(annotations.map(a=>a.id===editing.id?{...a,note:note.trim()||undefined}:a));setEditing(null);}}>Save note</button></Modal>}
  </>;
}
