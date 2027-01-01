'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { readingBand } from '@/lib/band';
import { partFor, type Annotation, type StructuredContent } from '@/lib/structured';
import { read, write } from '@/lib/storage';
import { validEvidence, type Evidence } from '@/lib/evidence';
import type { C19Draft } from '@/lib/c19';
import C19Reading from './C19Reading';
import Modal from './Modal';
import { ReviewContext, type ReviewData } from './ReviewFeedback';
type Props = { annotations?: Annotation[]; onAnnotationsChange?: (annotations: Annotation[]) => void; content: StructuredContent; data: ReviewData; score: number; embedded?: boolean; onRetake: () => void; onHistory: () => void; onExit: () => void; extra?: ReactNode };
export default function Review({ annotations, onAnnotationsChange, content, data, score, embedded, onRetake, onHistory, onExit, extra }: Props) {
  const [current, setCurrent] = useState(1);
  const [mobile, setMobile] = useState('answers');
  const [evidence,setEvidence] = useState<Evidence>();
  const [locateVersion,setLocateVersion] = useState(0);
  const [announcement,setAnnouncement] = useState('');
  const [dialog, setDialog] = useState('');
  const [full, setFull] = useState(false);
  const [settings, setSettings] = useState({size:'regular',scheme:'light'});
  const [error, setError] = useState('');
  useEffect(()=>{ if (embedded) return; try { const s=read<typeof settings>('settings','display',settings); if (['regular','large','extra'].includes(s.size) && ['light','dark','yellow'].includes(s.scheme)) setSettings(s); } catch { setError('Display preferences could not be restored.'); } const change=()=>setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange',change); return ()=>document.removeEventListener('fullscreenchange',change); },[embedded]);
  function setting(next: typeof settings) { setSettings(next); try { write('settings','display',next); } catch { setError('Display preferences could not be saved.'); } }
  const part = partFor(current);
  const questions = content.sections[part].groups.flatMap(g=>g.questions);
  function clear(){setEvidence(undefined);setAnnouncement('Evidence highlight cleared.');}
  function locate(number:number){const anchor=data.answers[number-1].evidence;if(!validEvidence(anchor,content.sections))return;setCurrent(number);setEvidence(anchor);setMobile('pages');setLocateVersion(v=>v+1);setAnnouncement(`Question ${number}: ${anchor.kind==='absence'?'relevant paragraph':'evidence'} located in Part ${anchor.section+1}.`);}
  const reviewData = {...data,evidence,locate,clear,locateVersion};
  const draft: C19Draft = { id:'review', deadline:0, answers:data.selected, review:[], current, page:1, annotations };
  function jump(n:number) { setCurrent(n); setMobile('answers'); }
  const workspace = <ReviewContext.Provider value={reviewData}><section className="review-workspace" aria-label="Read-only answer review">
    {!embedded && <div className="test-part-banner"><div><strong>Part {part+1}</strong><span>Read the text and answer questions {questions[0].number}–{questions.at(-1)!.number}.</span></div><button onClick={onExit}>Exit</button></div>}
    <div className="c19-mobile-tabs"><button onClick={()=>setMobile('pages')}>Passage</button><button onClick={()=>setMobile('answers')}>Questions</button></div>
    <span className="sr-only" aria-live="polite">{announcement}</span>{evidence&&<button className="clear-evidence" onClick={clear}>Clear evidence highlight</button>}<C19Reading content={content} draft={draft} update={d=>{setCurrent(d.current);if(d.annotations !== annotations)onAnnotationsChange?.(d.annotations || []);}} busy mobile={mobile} />
    <footer className="review-footer"><div className="part-tabs" role="tablist" aria-label="Review parts">{content.sections.map((s,i)=>{const qs=s.groups.flatMap(g=>g.questions);return <button key={i} role="tab" aria-selected={part===i} className={part===i?'selected':''} onClick={()=>jump(qs[0].number)}>Part {i+1}<span>{qs.filter(q=>data.selected[q.number-1]?.trim()).length} of {qs.length}</span></button>;})}</div>
    <nav className="question-nav" aria-label="Review question navigator">{questions.map(q=><button key={q.number} aria-label={`Question ${q.number}: ${data.wrong.includes(q.number)?'incorrect':'correct'}`} aria-current={current===q.number?'step':undefined} className={`${data.wrong.includes(q.number)?'review-nav-wrong':'review-nav-right'} ${current===q.number?'current':''}`} onClick={()=>jump(q.number)}>{q.number}</button>)}<button aria-label="Previous question" disabled={current===1} onClick={()=>jump(current-1)}>←</button><button aria-label="Next question" disabled={current===40} onClick={()=>jump(current+1)}>→</button></nav>
    <div className="review-summary" aria-label="Review score summary"><strong>Band {readingBand(score).toFixed(1)} <small>(approx.)</small></strong><span>Total <b>40</b></span><span className="review-wrong">Wrong <b>{40-score}</b></span><span className="review-right">Correct <b>{score}</b></span><button onClick={onRetake}>Try again</button><button onClick={onHistory}>History</button><button onClick={onExit}>Exit</button>{extra}<small>General Training · varies by version</small></div></footer>
  </section></ReviewContext.Provider>;
  if (embedded) return workspace;
  return <div className={`test-screen scheme-${settings.scheme} text-${settings.size}`}><header className="test-topbar"><div className="test-identity"><strong>IELTS General Training <span>Reading</span></strong><small>Candidate: Practice candidate</small></div><div className="timer" role="timer">Finished</div><div className="test-tools"><span className="save-status">✓ Saved</span><button onClick={async()=>{try {if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{setError('Full screen is unavailable.');}}}>{full?'Exit full screen':'Full screen'}</button><button onClick={()=>setDialog('hidden')}>Hide</button><button onClick={()=>setDialog('settings')}>Settings</button><button onClick={()=>setDialog('help')}>Help</button></div></header>{error && <div role="alert">{error}</div>}{workspace}{dialog && <Modal title={dialog==='hidden'?'Screen hidden':dialog==='settings'?'Display settings':'Review help'} onClose={()=>setDialog('')}>
    {dialog==='hidden'?<><button onClick={()=>setDialog('')}>Resume review</button><style>{'.test-screen .modal { width:100vw;max-width:none;height:100dvh;max-height:none;margin:0; }'}</style></>:dialog==='help'?<p>Your submitted answers are read-only. Select passage or question text to add highlights and notes; click/tap a dashed-underlined phrase to see, edit or delete its note. Annotation changes save to this attempt immediately. Use Part tabs and question numbers to navigate, Explanation to view answer details, and Show in passage to locate evidence.</p>:<>{(['size','scheme'] as const).map(key=><fieldset key={key}><legend>{key==='size'?'Text size':'Colour scheme'}</legend>{(key==='size'?['regular','large','extra']:['light','dark','yellow']).map(value=><label className="setting-option" key={value}><input type="radio" name={key} checked={settings[key]===value} onChange={()=>setting({...settings,[key]:value})}/>{value}</label>)}</fieldset>)}</>}
  </Modal>}</div>;
}
