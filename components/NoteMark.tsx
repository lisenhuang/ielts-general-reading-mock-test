'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Annotation } from '@/lib/structured';

/** Shared by passage, question and prompt annotations, including saved attempts. */
export default function NoteMark({ annotation, className = '', children, edit, remove }: {
  annotation?: Annotation; className?: string; children: ReactNode;
  edit?: (annotation: Annotation) => void; remove?: (annotation: Annotation) => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ left: 8, top: 8 });
  const mark = useRef<HTMLElement>(null), popup = useRef<HTMLDivElement>(null);
  const pinned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();
  const cancel = () => { if (timer.current) clearTimeout(timer.current); };
  const close = (focus = false) => { cancel(); pinned.current = false; setOpen(false); if (focus) mark.current?.focus({ preventScroll: true }); };
  const leave = () => { cancel(); timer.current = setTimeout(() => { if (!pinned.current && !popup.current?.contains(document.activeElement)) setOpen(false); }, 200); };
  const show = () => { if (!window.getSelection()?.isCollapsed) return; cancel(); setOpen(true); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  function place() {
    if (!mark.current || !popup.current) return;
    const r = mark.current.getBoundingClientRect(), p = popup.current.getBoundingClientRect();
    const pane = mark.current.closest('.c19-page-pane, .c19-answer-pane')?.getBoundingClientRect();
    if (r.bottom < Math.max(0, pane?.top ?? 0) || r.top > Math.min(innerHeight, pane?.bottom ?? innerHeight)) { close(); return; }
    setPosition({ left: Math.max(8, Math.min(r.left, innerWidth - p.width - 8)), top: Math.max(8, Math.min(r.bottom + p.height + 8 <= innerHeight ? r.bottom + 6 : r.top - p.height - 6, innerHeight - p.height - 8)) });
  }
  useLayoutEffect(() => { if (open) place(); }, [open, annotation?.note]);
  useEffect(() => {
    if (!open) { pinned.current = false; return; }
    const outside = (e: Event) => { if (!mark.current?.contains(e.target as Node) && !popup.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(true); } };
    const scroll = (e: Event) => { if (!popup.current?.contains(e.target as Node)) place(); };
    const resize = () => setOpen(false);
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, true); window.addEventListener('resize', resize);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key); window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', resize); };
  }, [open]);
  if (!annotation?.note) return <mark className={className}>{children}</mark>;
  return <><mark ref={mark} className={`${className} has-note`} tabIndex={0} role="button" aria-label={`Note: ${annotation.note}`} aria-expanded={open} aria-controls={open ? id : undefined}
    onFocus={e => e.stopPropagation()}
    onClick={e => { e.stopPropagation(); e.preventDefault(); pinned.current = true; show(); }}
    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pinned.current = true; cancel(); setOpen(true); requestAnimationFrame(() => popup.current?.focus()); } }}
    onPointerEnter={e => { if (e.pointerType === 'mouse' && matchMedia('(hover: hover) and (pointer: fine)').matches) show(); }} onPointerLeave={leave}
  >{children}</mark>{open && createPortal(<div ref={popup} id={id} role="dialog" aria-label="Note preview" tabIndex={-1} className="note-popup" style={position} onPointerEnter={cancel} onPointerLeave={leave} onClick={e=>e.stopPropagation()}>
    <button className="note-popup-close" aria-label="Close note" onClick={() => close(true)}>×</button>
    <p>{annotation.note}</p><div className="note-popup-actions">
      {edit && <button onClick={() => { close(true); edit(annotation); }}>Edit note</button>}
      {remove && <button onClick={() => { close(true); remove(annotation); }}>Delete note</button>}
    </div>
  </div>, document.body)}</>;
}
