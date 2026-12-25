"use client";
import React, {useState,useRef,useLayoutEffect,useEffect} from 'react';
import { useVisibilityCallback } from '../useInView';
import {useCases} from './data';

export default function App(){
 const [active,setActive]=useState(0),[previous,setPrevious]=useState(null),[version,setVersion]=useState(0);
 const [position,setPosition]=useState(7),[dragX,setDragX]=useState(null),[dragging,setDragging]=useState(false);
 const track=useRef(),wrap=useRef(),timer=useRef(),finish=useRef(),gesture=useRef(),activeRef=useRef(0),posRef=useRef(7),offset=useRef(0);
 const [center,setCenter]=useState(0),[instant,setInstant]=useState(true);
 const sectionRef = useRef(null);
 const inViewRef = useRef(false);

 const centerFor=(p)=>{const el=track.current?.children[p];return el?wrap.current.clientWidth/2-el.offsetLeft-el.offsetWidth/2:0};
 function schedule(){clearTimeout(timer.current);if(!inViewRef.current)return;timer.current=setTimeout(()=>select((activeRef.current+1)%7,1),8000)}
 function select(n,delta){
  clearTimeout(timer.current);clearTimeout(finish.current);
  const current=activeRef.current;
  if(n===current){schedule();return}
  if(delta===undefined){delta=n-current;if(delta>3.5)delta-=7;if(delta< -3.5)delta+=7}
  setPrevious(current);setActive(n);activeRef.current=n;setVersion(v=>v+1);setInstant(false);
  posRef.current+=delta;setPosition(posRef.current);setDragX(null);
  finish.current=setTimeout(()=>{setPrevious(null);posRef.current=7+n;setInstant(true);setPosition(posRef.current);schedule()},1150);
 }
 useLayoutEffect(()=>{const update=()=>setCenter(centerFor(posRef.current));document.fonts?.ready.then(update);update();window.addEventListener('resize',update);return()=>window.removeEventListener('resize',update)},[]);
 useLayoutEffect(()=>{const x=centerFor(position);if(wrap.current)wrap.current.scrollLeft=0;offset.current=x;setCenter(x)},[position]);
 useVisibilityCallback(sectionRef, visible => { inViewRef.current = visible; if(visible) schedule(); else clearTimeout(timer.current); });
 useEffect(()=>()=>{clearTimeout(timer.current);clearTimeout(finish.current)},[]);

 function down(e){if(e.button!==0)return;clearTimeout(timer.current);gesture.current={start:e.clientX,last:e.clientX,time:performance.now(),velocity:0,base:offset.current,moved:false};}
 function move(e){let g=gesture.current;if(!g)return;const dx=e.clientX-g.start;if(Math.abs(dx)>4&&!g.moved){g.moved=true;setDragging(true);wrap.current.setPointerCapture(e.pointerId);setInstant(true)}if(g.moved){const now=performance.now();g.velocity=(e.clientX-g.last)/Math.max(1,now-g.time);g.time=now;g.last=e.clientX;let x=g.base+dx*.92;setDragX(x);offset.current=x;}}
 function up(e){const g=gesture.current;if(!g)return;gesture.current=null;if(!g.moved){schedule();return}setDragging(false);const elapsed=performance.now()-g.time;const projected=offset.current+(elapsed<100?g.velocity*180:0);let closest=7,dist=Infinity;for(let i=0;i<35;i++){const d=Math.abs(centerFor(i)-projected);if(d<dist){dist=d;closest=i}}let n=closest%7;let delta=closest-posRef.current;setDragX(null);setInstant(false);if(n===activeRef.current){posRef.current=closest;setPosition(closest);setCenter(centerFor(closest));finish.current=setTimeout(()=>{posRef.current=7+n;setInstant(true);setPosition(7+n);schedule()},700)}else select(n,delta);}
 return <main ref={sectionRef} id="use-cases"><section className="use-cases" aria-labelledby="section-title"><div className="container">
  <h2 id="section-title">Small teams<br/>relay on FlowRelay</h2>
  <div className="descriptions" aria-live="polite">{useCases.map((c,i)=><p key={i} style={{maxWidth:c.textWidth}} className={i===active?'description current':i===previous?'description exiting':'description'}>{c.description}</p>)}</div>
  <div className={'tab-window'+(dragging?' dragging':'')} ref={wrap} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
   <div ref={track} className="tab-track" style={{transform:`translate3d(${dragX??center}px,0,0)`,transition:instant||dragging?'none':undefined}} role="tablist" aria-label="FlowRelay workflows">
    {Array.from({length:35},(_,index)=>{let i=index%7,c=useCases[i];return <button role="tab" key={index} aria-selected={i===active} tabIndex={index>=7&&index<14?0:-1} data-case={i} className={'tab'+(index===position?' selected':'')} style={{'--accent':c.tabColor}} onClick={()=>{if(dragging||gesture.current?.moved)return;select(i)}} onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();select((activeRef.current+(e.key==='ArrowRight'?1:6))%7,e.key==='ArrowRight'?1:-1)}}}>{c.name}</button>})}
   </div><div className="edge left"/><div className="edge right"/>
  </div>
  <div className="gallery" role="tabpanel" aria-label={useCases[active].name}>
   {useCases.map((c,i)=><div key={i} className={'scene'+(i===active?' active':i===previous?' leaving':'')} style={{'--accent':c.color}} aria-hidden={i!==active}>
    <div className="color-panel"><div className="finger under"/><div className="finger"/><div className="noise"/></div>
    <div className="artwork" key={i===active?version:undefined}>
     {c.images.map((im,j)=><img draggable="false" key={im.src+j} src={im.src} alt={im.alt} loading="lazy" className={'art '+im.className} style={{'--delay':`${.2+(c.images.length-j)*.05}s`}}/>)}
     <div className="table-fade"><div className="white-fade"/><div className="tint-fade"/></div>
     <img className="mobile-art fr-shot-mobile" src={c.mobile} alt={c.name+' preview'} draggable="false" loading="lazy"/>
    </div>
   </div>)}
  </div>
 </div></section></main>
}
