'use client';
import { useEffect, useState } from 'react';
export function usePaneRatio() {
 const [ratio,setRatio]=useState(50);
 useEffect(()=>{try{const n=Number(localStorage.getItem('ielts:pane-ratio'));if(n>=30&&n<=70)setRatio(n);}catch{}},[]);
 const change=(n:number)=>{const value=Math.max(30,Math.min(70,n));setRatio(value);try{localStorage.setItem('ielts:pane-ratio',String(value));}catch{}};
 return [ratio,change] as const;
}
export default function Divider({ratio,change}:{ratio:number;change:(n:number)=>void}) {
 return <div className="split-divider" role="separator" aria-label="Resize passage and questions" aria-orientation="vertical" aria-valuenow={Math.round(ratio)} aria-valuemin={30} aria-valuemax={70} tabIndex={0} onDoubleClick={()=>change(50)} onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home'].includes(e.key)){e.preventDefault();change(e.key==='Home'?50:ratio+(e.key==='ArrowLeft'?-2:2));}}} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){const r=e.currentTarget.parentElement!.getBoundingClientRect();change((e.clientX-r.left)/r.width*100);}}} onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}><span aria-hidden="true">⋮</span></div>;
}
