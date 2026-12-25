"use client";
import React, {useEffect, useRef, useState} from 'react';
import { launchFlowRelayDemo, useViewportVideo, useVisibilityCallback } from '../useInView';

const iconSvg = (d, color) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`)}`;

const receivers = [
  {name:'Ledger Receiver', logo:iconSvg('<polyline points="20 6 9 17 4 12"/>', '#15803d'), text:'(/api/demo/receivers/ledger) returns 200 OK immediately on attempt 1.'},
  {name:'Shop Floor Sync', logo:iconSvg('<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>', '#b45309'), text:'(/api/demo/receivers/shop-floor) returns 503 on attempt 1, then succeeds with 200 OK on automatic retry.'},
  {name:'Legacy ERP Bridge', logo:iconSvg('<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>', '#be123c'), text:'(/api/demo/receivers/legacy-erp) returns 502 until dead-lettered, then returns 200 OK when you click Replay.'}
];
const ease='cubic-bezier(.87,0,.13,1)';

function ReceiverQuotes({ sectionRef }){
  const [order,setOrder]=useState([0,1,2]);
  const [active,setActive]=useState(0);
  const nodes=useRef([]), timer=useRef(), busy=useRef(false), current=useRef(order);
  const inViewRef=useRef(false);
  const rotateRef=useRef();

  function schedule(){clearTimeout(timer.current);if(!inViewRef.current)return;timer.current=setTimeout(()=>rotateRef.current(current.current[2]),3500)}
  function rotate(id){
    if(busy.current || current.current[0]===id)return;
    clearTimeout(timer.current);busy.current=true;
    const previous=current.current, next=[id,...previous.filter(x=>x!==id)];
    setActive(id);
    const width=nodes.current[id]?.offsetWidth||43.2, stride=width-11.2;
    const animations=previous.map((n,i)=>{
      const dx=(next.indexOf(n)-i)*stride, el=nodes.current[n];
      if(!el)return {cancel:()=>{}};
      el.style.zIndex=n===id?'0':String(3-next.indexOf(n));
      if(n!==id)return el.animate([{transform:'translateX(0)'},{transform:`translateX(${dx}px)`}],{duration:800,easing:ease,fill:'forwards'});
      el.animate([{scale:'1',offset:0,easing:'cubic-bezier(.215,.61,.355,1)'},{scale:'.8',offset:.25},{scale:'.8',offset:.7,easing:'cubic-bezier(.215,.61,.355,1)'},{scale:'1',offset:1}],{duration:800,fill:'forwards'});
      const anim=el.animate([{translate:'0px',offset:0,easing:ease},{translate:`${dx-width*.25}px`,offset:.7,easing:'cubic-bezier(.215,.61,.355,1)'},{translate:`${dx}px`,offset:1}],{duration:800,fill:'forwards'});
      setTimeout(()=>{if(el)el.style.zIndex='3'},480);return anim;
    });
    setTimeout(()=>{
      current.current=next;setOrder(next);
      animations.forEach(a=>a.cancel?.());nodes.current.forEach(el=>el?.getAnimations().forEach(a=>a.cancel()));
      next.forEach((n,i)=>{if(nodes.current[n])nodes.current[n].style.zIndex=String(3-i)});
      busy.current=false;schedule();
    },800);
  }
  rotateRef.current=rotate;
  useVisibilityCallback(sectionRef, visible => { inViewRef.current = visible; if(visible) schedule(); else clearTimeout(timer.current); });
  useEffect(()=>()=>clearTimeout(timer.current),[]);

  return <div className="call-out">
    <div className="company-logos" aria-label="Simulated demo receivers">
      {order.map((id,i)=><button key={id} ref={el=>nodes.current[id]=el} onClick={()=>{clearTimeout(timer.current);rotate(id)}} className={'company-logo '+(active===id?'selected':'')} style={{zIndex:3-i}} aria-label={`Show ${receivers[id].name}`} aria-pressed={active===id}><img src={receivers[id].logo} alt={receivers[id].name}/></button>)}
    </div>
    <div className="quotes" aria-live="polite">{receivers.map((c,i)=><div key={c.name} className={'quote '+(active===i?'active':'')} aria-hidden={active!==i}><p><strong>{c.name}</strong> {c.text}</p></div>)}</div>
  </div>
}

function Arrow(){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 18L19 12L13 6M18.5 12H5"/></svg>}

export default function App(){
  const sectionRef=useRef(null);
  const video=useRef(null);
  useViewportVideo(video);

  return <main ref={sectionRef} id="demo"><section className="section_home-reps" aria-label="Built-in demo workspace"><div className="container"><div className="home-reps_content">
    <div className="home-reps_top">
      <div className="eyebrow">BUILT-IN LIVE DEMO</div>
      <h1>Test the full relay <span>with zero external setup</span></h1>
      <div className="action"><button type="button" className="trial-link" onClick={()=>launchFlowRelayDemo('/dashboard')}><span className="link-text">Open Northfield Millwork demo</span><span className="arrow-clip"><span><Arrow/></span><span><Arrow/></span></span></button></div>
      <p className="description">FlowRelay seeds a fictional cabinetry shop workspace with three local simulated receivers so you can fire payloads and watch retries and dead-letter recovery run live.</p>
      <div className="customer"><ReceiverQuotes sectionRef={sectionRef}/></div>
    </div>
    <div className="home-reps_media"><video ref={video} src="https://assets.21st.dev/42nd/studio/89742c33c9649a93aa235ae4074d42ed46bc0cdcb6e8c358bc258f23c1ce425c/assets/reps.webm" poster="https://assets.21st.dev/42nd/studio/89742c33c9649a93aa235ae4074d42ed46bc0cdcb6e8c358bc258f23c1ce425c/assets/reps-poster.avif" loop muted playsInline preload="none" aria-label="Animated clay machines moving webhook packets across ingest, filter, retry, and recovery stages"/></div>
  </div></div></section></main>
}
